/**
 * `/nan-settings nanGpuShell block` guard (issue #120, S7).
 *
 * When the persisted block is on, a `tool_call` hook rejects shell tool
 * invocations of `nan gpu` so the model cannot bypass the GPU tool gate by
 * running the CLI directly. Commands such as `nan --version` or unrelated
 * shell work are untouched; the human `/nan-gpu` slash command is an internal
 * surface, not a shell call, and stays available.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { readNanGpuShellBlocked } from "../nan-state.ts";

export const NAN_GPU_SHELL_BLOCK_REASON =
  "Blocked by /nan-settings nanGpuShell block: direct `nan gpu` shell calls are disabled. Use the /nan-gpu command (or re-enable with /nan-settings nanGpuShell allow).";

export function nanGpuShellBlocked(): boolean {
  return readNanGpuShellBlocked() === true;
}

/** Split a shell string into simple-command segments, respecting quotes and escapes. */
function splitSegments(command: string): string[] {
  const segments: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;
  /** Depth of double-quoted substitution: `$(...)` and backticks run as commands. */
  let dqSubDepth = 0;
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i]!;
    if (quote) {
      if (ch === "\\" && quote === '"' && i + 1 < command.length) {
        current += ch + command[i + 1]!;
        i += 1;
        continue;
      }
      if (quote === '"' && ch === "$" && command[i + 1] === "(") {
        // "$( … )" runs as a command even inside double quotes; the payload
        // becomes its own segment (the prefix before it stays one too), so a
        // nested `nan gpu` is detected. The `$` is never accumulated.
        if (current.trim() !== "") segments.push(current.trim());
        current = "";
        dqSubDepth += 1;
        continue;
      }
      if (dqSubDepth > 0 && ch === "(") {
        // The opening '(' of the substitution payload: drop it so the payload
        // tokenizes as its own command.
        continue;
      }
      if (dqSubDepth > 0 && ch === ")") {
        if (current.trim() !== "") segments.push(current.trim());
        current = "";
        dqSubDepth -= 1;
        continue;
      }
      if (ch === quote) {
        quote = null;
        current += ch;
        continue;
      }
      current += ch;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "\\" && i + 1 < command.length) {
      current += ch + command[i + 1]!;
      i += 1;
      continue;
    }
    if (
      ch === ";" ||
      ch === "\n" ||
      ch === "|" ||
      ch === "&" ||
      ch === "(" ||
      ch === ")"
    ) {
      if (current.trim() !== "") segments.push(current.trim());
      current = "";
      // Collapse the second character of && / || into the separator.
      if ((ch === "&" || ch === "|") && command[i + 1] === ch) i += 1;
      continue;
    }
    current += ch;
  }
  if (current.trim() !== "") segments.push(current.trim());
  return segments;
}

/** Quote-aware token splitter; quotes are stripped from the token value. */
function tokenize(segment: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let hasToken = false;
  let quote: "'" | '"' | null = null;
  const push = () => {
    if (hasToken) tokens.push(current);
    current = "";
    hasToken = false;
  };
  for (let i = 0; i < segment.length; i += 1) {
    const ch = segment[i]!;
    if (quote) {
      if (ch === "\\" && quote === '"' && i + 1 < segment.length) {
        current += segment[i + 1]!;
        i += 1;
      } else if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      hasToken = true;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      hasToken = true;
      continue;
    }
    if (ch === "\\" && i + 1 < segment.length) {
      current += segment[i + 1]!;
      i += 1;
      hasToken = true;
      continue;
    }
    if (/\s/.test(ch)) {
      push();
      continue;
    }
    current += ch;
    hasToken = true;
  }
  push();
  return tokens;
}

function commandBasename(token: string): string {
  const parts = token.split(/[\\/]/);
  return (parts[parts.length - 1] ?? "").toLowerCase();
}

const WRAPPERS = new Set([
  "sudo",
  "command",
  "exec",
  "env",
  "nohup",
  "time",
  "nice",
  "ionice",
  "stdbuf",
  "xargs",
  "timeout",
  "watch",
]);
const WRAPPER_VALUE_FLAGS = new Set([
  "-u",
  "-g",
  "-h",
  "-p",
  "-C",
  "-T",
  "-r",
  "-t",
  "-U",
  "-n",
  "-d",
  "-e",
  "-i",
  "-w",
]);
const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh"]);
const ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
/** Tokens that prefix a command but are not the command itself. */
const SEGMENT_KEYWORDS = new Set(["!", "{", "}"]);

/** Extract the payload of every `` `command` `` substitution in a segment. */
function backtickPayloads(segment: string): string[] {
  const payloads: string[] = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < segment.length; i += 1) {
    const ch = segment[i]!;
    if (ch === "\\" && depth > 0) {
      current += ch;
      if (i + 1 < segment.length) current += segment[i + 1]!;
      i += 1;
      continue;
    }
    if (ch === "`") {
      if (depth > 0 && current.trim() !== "") payloads.push(current);
      current = "";
      depth = depth > 0 ? 0 : 1;
      continue;
    }
    if (depth > 0) current += ch;
  }
  if (depth > 0 && current.trim() !== "") payloads.push(current);
  return payloads;
}

function segmentInvokesNanGpu(segment: string, depth: number): boolean {
  if (depth > 4) return false;
  // Command substitution payloads run as their own commands.
  for (const payload of backtickPayloads(segment)) {
    if (isNanGpuShellInvocation(payload, depth + 1)) return true;
  }
  const tokens = tokenize(segment);
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index]!;
    if (SEGMENT_KEYWORDS.has(token)) {
      index += 1;
      continue;
    }
    if (ENV_ASSIGNMENT.test(token)) {
      index += 1;
      continue;
    }
    const base = commandBasename(token);
    if (WRAPPERS.has(base)) {
      index += 1;
      // Skip wrapper options (and their values), env assignments, timeout duration and xargs placeholders.
      while (index < tokens.length) {
        const token = tokens[index]!;
        if (tokens[index]!.startsWith("-")) {
          if (WRAPPER_VALUE_FLAGS.has(token) && tokens[index + 1] !== undefined)
            index += 2;
          else index += 1;
          continue;
        }
        if (
          ENV_ASSIGNMENT.test(token) ||
          (base === "timeout" && /^\d/.test(token)) ||
          (base === "xargs" && token === "{}")
        ) {
          index += 1;
          continue;
        }
        break;
      }
      continue;
    }
    if (SHELLS.has(base)) {
      // Inspect `bash -c '...'` / `bash -lc '...'` argument payloads.
      for (let i = index + 1; i < tokens.length; i += 1) {
        const flag = tokens[i]!;
        if (/^-[a-zA-Z]*c[a-zA-Z]*$/.test(flag)) {
          const payload = tokens[i + 1];
          if (payload && isNanGpuShellInvocation(payload, depth + 1))
            return true;
        }
      }
      return false;
    }
    // The command word is data-dependent (unquoted expansion such as
    // `nan$IFS`, `nan${IFS}` or an unset-variable spacer): a static lexer
    // cannot resolve the executed program or whether the expansion word-splits
    // into `nan gpu`. Conservatively treat it as a match — while the block is
    // on the worst case is an over-blocked shell call, never an escaped one.
    if (token.includes("$")) return true;
    if (base === "nan") {
      let next = index + 1;
      while (next < tokens.length && tokens[next]!.startsWith("-")) next += 1;
      return next < tokens.length && tokens[next]!.toLowerCase() === "gpu";
    }
    // The first real command in this segment is something else (`echo`,
    // `git`, etc.); later `nan gpu` words are arguments, not invocations.
    return false;
  }
  return false;
}

/**
 * Whether a shell command invokes the `nan gpu` CLI. Recognizes compound
 * commands, env assignments, wrappers (`sudo`, `env`, `timeout`, `watch`,
 * ...), paths, quoted `"gpu"`, brace groups (`{ ...; }`), negation (`!`),
 * backtick command substitution and nested `bash -c`/`sh -c` payloads;
 * ignores `nan --version`, `nan status` and `echo nan gpu`.
 */
export function isNanGpuShellInvocation(command: string, depth = 0): boolean {
  if (typeof command !== "string" || command.trim() === "") return false;
  for (const segment of splitSegments(command)) {
    if (segmentInvokesNanGpu(segment, depth)) return true;
  }
  return false;
}

export function registerNanGpuShellGuard(pi: ExtensionAPI): void {
  if (typeof pi.on !== "function") return;
  pi.on("tool_call", (event) => {
    if (!nanGpuShellBlocked()) return;
    if (!event || typeof event !== "object") return;
    const toolName = String(
      (event as { toolName?: unknown }).toolName ?? "",
    ).toLowerCase();
    if (
      !["bash", "powershell", "shell"].includes(toolName) &&
      !toolName.includes("bash") &&
      !toolName.includes("shell")
    ) {
      return;
    }
    const input = (event as { input?: unknown }).input;
    if (!input || typeof input !== "object") return;
    const command = (input as { command?: unknown }).command;
    if (typeof command === "string" && isNanGpuShellInvocation(command)) {
      return { block: true, reason: NAN_GPU_SHELL_BLOCK_REASON };
    }
    return;
  });
}
