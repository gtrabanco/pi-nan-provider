/**
 * Resolve the `openai-completions` streaming API factory from the **same
 * `@earendil-works/pi-ai` package instance** the host resolved for this
 * extension's bare-root import — never from a bare subpath specifier.
 *
 * ## Why this module exists (issue #8)
 *
 * `src/provider-factory.ts` used to fall back to a bare SUBPATH import of the
 * `api/openai-completions.lazy` entry. That is not the same module as the bare
 * root on every runtime. On pi-web's
 * sessiond-on-Bun loader path the bare root `@earendil-works/pi-ai` is NOT
 * aliased to pi's `/compat` entrypoint: it resolves to the host's pi-ai 0.87
 * **core** build (whose namespace has no `openAICompletionsApi`), while the
 * bare subpath resolves, from the extension's own tree, to a stale hoisted
 * `@earendil-works/pi-ai@0.85.1`. That copy's `estimateMessageTokens` has no
 * `system` branch, so pi 0.87's string-content `system` transcript message is
 * iterated character-by-character and crashes on
 * `undefined is not an object (evaluating 'block.name.length')` — before the
 * request is ever sent, so it reads like a NaN/gateway failure.
 *
 * The anchor is the **host process entrypoint** (`process.argv[1]`), passed to
 * `import.meta.resolve(specifier, parent)`. An extension-relative resolve is
 * NOT enough: it returns whatever the extension's own tree holds, which under
 * pi-web is exactly the stale 0.85.1 copy (that was the v0.6.10 regression:
 * the "host-resolved root" was still the extension's copy). From the
 * host-resolved root derive a **file URL** for the sibling
 * `api/openai-completions.lazy.js` (then `compat.js`) and dynamic-import the
 * URL. A file URL bypasses package resolution entirely, so the loaded module is
 * guaranteed to be the host's instance.
 *
 * Under the bundled CLI / Node-mode aliases / compiled binary, the bare root
 * is the compat entrypoint and already exposes the factory, so the first
 * branch wins and nothing is resolved.
 *
 * **Contract:** no bare `@earendil-works/pi-ai/<subpath>` specifier is ever
 * imported from `src/` (static or dynamic). When neither the root nor the
 * host-derived candidates provide the factory, resolution fails loudly with
 * `PiAiStreamingApiResolutionError` instead of silently loading a stale copy.
 *
 * ## The anchor is authoritative (issue #90)
 *
 * A host anchor is available or it is not, and the two cases never borrow each
 * other's tree. **Anchor present:** one anchored resolve, and any failure — a
 * thrown resolver, an empty result, or a runtime with no `import.meta.resolve`
 * — raises `PiAiStreamingApiResolutionError` naming the anchor and the
 * specifier. The extension-relative retry that used to sit behind that failure
 * is gone: it is exactly the silent stale binding this module exists to
 * prevent, and it kept the crash readable as a NaN/gateway fault (the audit
 * reproduced `STALE-0.85-DECOY` binding with zero notices). **Anchor absent**
 * (`hostAnchorUrl(process.argv[1])` undefined, e.g. `bun -e` or a compiled
 * binary): no host instance can be named, so the extension tree is the only
 * readable one; the branch prints one informational notice naming the
 * specifier and then resolves extension-relative. `createRequire` stays in
 * that branch only — it cannot
 * anchor this package anyway, since pi-ai publishes only `types`/`import`
 * export conditions and `require.resolve` fails on the bare root.
 *
 * Known bound (measured, not assumed): Node exposes the resolver's second
 * argument only under `--experimental-import-meta-resolve` and ignores it
 * otherwise, so on Node this branch is only as anchored as the runtime is. It
 * does not reopen the hole in practice — on Node-mode pi the bare root is
 * aliased to `/compat`, so the root-export branch above wins and this resolver
 * is never reached; the anchored branch is pi-web-on-Bun territory, where the
 * two-argument resolve is honoured.
 *
 * Guarded by `test/issue-8-pi-ai-instance.test.ts` and
 * `test/extension-load.test.ts`.
 */

import * as piAi from "@earendil-works/pi-ai";
import type { ProviderStreams } from "@earendil-works/pi-ai";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

/** The only pi-ai specifier this package may import. */
export const PI_AI_PACKAGE_SPECIFIER = "@earendil-works/pi-ai";

/** Export name of the openai-completions lazy factory on compat/lazy entrypoints. */
export const OPENAI_COMPLETIONS_FACTORY_EXPORT = "openAICompletionsApi";

/** Package-relative path of the lazy openai-completions entrypoint. */
export const OPENAI_COMPLETIONS_LAZY_ENTRY = "api/openai-completions.lazy.js";

/** Package-relative path of pi-ai's compat entrypoint (secondary candidate). */
export const PI_AI_COMPAT_ENTRY = "compat.js";

/** pi-ai's lazy API factory shape (same as the compat root export). */
export type OpenAICompletionsApiFactory = () => ProviderStreams;

/** A dynamically imported module namespace. */
export type ModuleNamespace = Record<string, unknown>;

/**
 * The resolution seam. Production uses {@link defaultPiAiLoaderHost}; tests
 * inject a host to prove the loader binds to the resolved instance (and never
 * to the extension's own tree).
 */
export interface PiAiLoaderHost {
	/** The bare-root namespace this extension statically imported. */
	readonly namespace: ModuleNamespace;
	/** Resolve a specifier the way the host runtime does. */
	resolveSpecifier?(specifier: string): string;
	/** Load a module by absolute URL (a `file://` URL in the derived path). */
	importModule(url: string): Promise<ModuleNamespace>;
}

/**
 * Thrown when the openai-completions factory cannot be bound to the
 * host-resolved pi-ai instance. Carries the resolved root and the URLs that
 * were attempted so the failure is a one-line diagnosis.
 */
export class PiAiStreamingApiResolutionError extends Error {
	readonly resolvedRootUrl?: string;
	readonly attemptedUrls: readonly string[];
	/** Host entrypoint the resolution was anchored to, when one was available. */
	readonly anchorUrl?: string;

	constructor(
		message: string,
		options: {
			resolvedRootUrl?: string;
			attemptedUrls?: readonly string[];
			anchorUrl?: string;
		} = {},
	) {
		super(message);
		this.name = "PiAiStreamingApiResolutionError";
		this.resolvedRootUrl = options.resolvedRootUrl;
		this.attemptedUrls = options.attemptedUrls ?? [];
		this.anchorUrl = options.anchorUrl;
	}
}

/** Extract the openai-completions factory from a module namespace, if present. */
export function openAICompletionsApiFrom(namespace: unknown): OpenAICompletionsApiFactory | undefined {
	if (namespace === null || typeof namespace !== "object") return undefined;
	const candidate = (namespace as ModuleNamespace)[OPENAI_COMPLETIONS_FACTORY_EXPORT];
	return typeof candidate === "function" ? (candidate as OpenAICompletionsApiFactory) : undefined;
}

/**
 * `import.meta.resolve` is absent from bun-types' `ImportMeta`, so read it
 * through an explicit shape. Bun/Node expose it at runtime; when it is missing
 * or throws, `createRequire` resolves the same bare root from this module.
 *
 * Referenced directly (not via a variable or type cast) so pi's jiti loader
 * can rewrite it. PR #11 (jiti compatibility) and PR #12 (host-anchored
 * resolution) merge: the direct reference fixes jiti, the host anchor fixes
 * pi-web.
 */
function readImportMetaResolve(): ((specifier: string, parent?: string) => string) | undefined {
	if (typeof import.meta.resolve !== "function") return undefined;
	return (specifier, parent) =>
		parent === undefined ? import.meta.resolve(specifier) : import.meta.resolve(specifier, parent);
}

/**
 * File URL of the host process entrypoint (pi-web's `sessiond.js`, the pi CLI,
 * a test runner). Resolving FROM it pins the result to the host's module graph
 * instead of the extension's own tree.
 */
export function hostAnchorUrl(entry: string | undefined): string | undefined {
	if (typeof entry !== "string" || entry.length === 0) return undefined;
	try {
		return pathToFileURL(entry).href;
	} catch {
		return undefined;
	}
}

/** Injection seam for {@link resolvePiAiSpecifier}. */
export interface PiAiSpecifierResolution {
	/** Anchor URL to resolve FROM; omitted means extension-relative resolution. */
	anchorUrl?: string;
	/** `import.meta.resolve`, when the runtime exposes it. */
	resolve?: (specifier: string, parent?: string) => string;
	/** Last-resort CJS resolver; only used when no anchor is available. */
	fallback?: (specifier: string) => string;
	/** Notice sink for the anchor-absent branch; defaults to `console.log` (informational channel, never stderr). */
	warn?: (message: string) => void;
}

/** The refusal block every loud resolution failure ends with. */
const STALE_COPY_REFUSAL = [
	"This provider refuses to load a stale @earendil-works/pi-ai from the extension's own npm tree (issue #8).",
	"On pi-web's sessiond-on-Bun loader the bare root is not mapped to pi's /compat entrypoint, so the",
	"factory must be imported from a file URL derived from import.meta.resolve(...) — never a bare subpath.",
];

function anchoredResolutionError(
	specifier: string,
	anchorUrl: string,
	cause: Error | undefined,
): PiAiStreamingApiResolutionError {
	const lines = [
		`Could not resolve "${specifier}" from the host entrypoint anchor ${anchorUrl}.`,
		cause ? `Cause: ${cause.message}` : undefined,
		"",
		"A host-anchored resolution is authoritative: it is never retried from the extension's own tree,",
		"because that retry binds a stale copy with no notice (issue #90).",
		...STALE_COPY_REFUSAL,
	];
	return new PiAiStreamingApiResolutionError(lines.filter((line) => line !== undefined).join("\n"), {
		anchorUrl,
	});
}

/**
 * Resolve a pi-ai specifier the way the host runtime does.
 *
 * The `anchorUrl` is the whole point. Under pi-web the extension's own tree
 * holds a stale hoisted `@earendil-works/pi-ai` (0.85.1), so an
 * extension-relative resolve returns a package the host never loaded, and the
 * derived "host-resolved root" is still that stale copy. Passing the host
 * entrypoint as the resolver's parent returns the instance the host itself
 * uses (the v0.6.10 fix anchored on `import.meta.resolve` alone and therefore
 * still selected the stale copy).
 *
 * With an anchor the resolution is authoritative: a failure throws instead of
 * retrying extension-relative (issue #90). Without one it warns once and reads
 * the only tree it can.
 *
 * @throws PiAiStreamingApiResolutionError when an anchor is present and the
 * anchored resolve throws, returns nothing, or the runtime has no resolver.
 */
export function resolvePiAiSpecifier(
	specifier: string,
	options: PiAiSpecifierResolution = {},
): string {
	const resolve = options.resolve ?? readImportMetaResolve();

	if (options.anchorUrl !== undefined) {
		if (resolve === undefined) {
			throw anchoredResolutionError(
				specifier,
				options.anchorUrl,
				new Error("import.meta.resolve is not available in this runtime"),
			);
		}
		let anchored: string | undefined;
		let cause: Error | undefined;
		try {
			const resolved = resolve(specifier, options.anchorUrl);
			if (typeof resolved === "string" && resolved.length > 0) anchored = resolved;
			else cause = new Error("the anchored resolver returned an empty URL");
		} catch (error) {
			cause = error instanceof Error ? error : new Error(String(error));
		}
		if (anchored !== undefined) return anchored;
		throw anchoredResolutionError(specifier, options.anchorUrl, cause);
	}

	const warn = options.warn ?? ((message: string) => console.log(message));
	warn(
		`[nan-provider] No host entrypoint anchor is available (process.argv[1] is unset or unusable), so "${specifier}" is resolved relative to this extension. If that tree holds a stale copy, pi can crash before a request is sent (issues #8/#90).`,
	);
	if (resolve !== undefined) {
		try {
			const resolved = resolve(specifier);
			if (typeof resolved === "string" && resolved.length > 0) return resolved;
		} catch {
			// Fall through to createRequire — the same tree, CJS resolution.
		}
	}
	return (options.fallback ?? ((value: string) => createRequire(import.meta.url).resolve(value)))(
		specifier,
	);
}

const defaultPiAiLoaderHost: PiAiLoaderHost = {
	namespace: piAi as unknown as ModuleNamespace,
	resolveSpecifier(specifier: string): string {
		return resolvePiAiSpecifier(specifier, { anchorUrl: hostAnchorUrl(process.argv[1]) });
	},
	importModule: (url: string) => import(url) as Promise<ModuleNamespace>,
};

/** Cached result of the default-host resolution; injected hosts bypass it. */
let defaultHostCache: OpenAICompletionsApiFactory | undefined;

/** Build the candidate file URLs from the host-resolved package root. */
function candidateUrlsFor(rootUrl: string, lazyEntry: string = OPENAI_COMPLETIONS_LAZY_ENTRY): { rootDir: URL; candidates: string[] } {
	const rootDir = new URL("./", new URL(rootUrl));
	return {
		rootDir,
		candidates: [
			new URL(lazyEntry, rootDir).href,
			new URL(PI_AI_COMPAT_ENTRY, rootDir).href,
		],
	};
}

function loudError(
	rootUrl: string | undefined,
	attemptedUrls: readonly string[],
	lastError: Error | undefined,
): PiAiStreamingApiResolutionError {
	const lines = [
		`Could not resolve "${OPENAI_COMPLETIONS_FACTORY_EXPORT}" from the host-resolved "${PI_AI_PACKAGE_SPECIFIER}" instance.`,
		`Resolved root: ${rootUrl ?? "<unresolved>"}`,
		attemptedUrls.length > 0
			? `Attempted URLs:\n${attemptedUrls.map((url) => `  - ${url}`).join("\n")}`
			: "Attempted URLs: none (package root resolution failed)",
		lastError ? `Last error: ${lastError.message}` : undefined,
		"",
		...STALE_COPY_REFUSAL,
	];
	return new PiAiStreamingApiResolutionError(lines.filter((line) => line !== undefined).join("\n"), {
		resolvedRootUrl: rootUrl,
		attemptedUrls,
	});
}

/**
 * @param host Resolution seam; omit in production.
 * @returns The openai-completions lazy API factory from the host's pi-ai instance.
 * @throws PiAiStreamingApiResolutionError when no candidate can be bound.
 */
export async function resolveOpenAICompletionsApi(
	host?: PiAiLoaderHost,
): Promise<OpenAICompletionsApiFactory> {
	const usesDefaultHost = host === undefined;
	if (usesDefaultHost && defaultHostCache) return defaultHostCache;
	const activeHost = host ?? defaultPiAiLoaderHost;

	// 1. Compat root (bundled CLI / Node aliases / compiled binary): the bare
	//    root itself re-exports the factory — no resolution needed.
	const fromRoot = openAICompletionsApiFrom(activeHost.namespace);
	if (fromRoot) {
		if (usesDefaultHost) defaultHostCache = fromRoot;
		return fromRoot;
	}

	// 2. Core root (pi-web on Bun): anchor to the host-resolved package root.
	if (typeof activeHost.resolveSpecifier !== "function") {
		throw loudError(undefined, [], undefined);
	}

	let rootUrl: string | undefined;
	try {
		rootUrl = activeHost.resolveSpecifier(PI_AI_PACKAGE_SPECIFIER);
	} catch (error) {
		// A typed failure from the resolver already carries the anchor and the
		// specifier; re-wrapping it would drop exactly the diagnosis (issue #90).
		if (error instanceof PiAiStreamingApiResolutionError) throw error;
		throw loudError(undefined, [], error instanceof Error ? error : new Error(String(error)));
	}
	if (!rootUrl) throw loudError(undefined, [], undefined);

	// 3. Derive file URLs from the resolved root. The directory-prefix guard is
	//    the same-package-instance assertion: a candidate must stay inside the
	//    package the host resolved.
	const { rootDir, candidates } = candidateUrlsFor(rootUrl);
	const attemptedUrls: string[] = [];
	let lastError: Error | undefined;
	for (const candidate of candidates) {
		if (!candidate.startsWith(rootDir.href)) {
			throw loudError(
				rootUrl,
				attemptedUrls,
				new Error(`candidate "${candidate}" escapes the resolved package root "${rootDir.href}"`),
			);
		}
		attemptedUrls.push(candidate);
		try {
			const factory = openAICompletionsApiFrom(await activeHost.importModule(candidate));
			if (factory) {
				if (usesDefaultHost) defaultHostCache = factory;
				return factory;
			}
			lastError = new Error(`"${OPENAI_COMPLETIONS_FACTORY_EXPORT}" is not exported by ${candidate}`);
		} catch (error) {
			lastError = error instanceof Error ? error : new Error(String(error));
		}
	}

	throw loudError(rootUrl, attemptedUrls, lastError);
}

// ── openai-responses resolution (issue #110) ────────────────────────────────
//
// The `-responses` twins stream through pi-ai's OpenAI Responses API. The
// resolution is the SAME contract as the completions factory above — one
// host-resolved package instance, root export first, host-anchored file-URL
// fallback, loud failure, never a bare subpath specifier (issues #8/#90). It
// differs only in the export name and the lazy entrypoint file.

/** Export name of the openai-responses lazy factory on compat/lazy entrypoints. */
export const OPENAI_RESPONSES_FACTORY_EXPORT = "openAIResponsesApi";

/** Package-relative path of the lazy openai-responses entrypoint. */
export const OPENAI_RESPONSES_LAZY_ENTRY = "api/openai-responses.lazy.js";

/** Extract the openai-responses factory from a module namespace, if present. */
export function openAIResponsesApiFrom(namespace: unknown): OpenAICompletionsApiFactory | undefined {
	if (namespace === null || typeof namespace !== "object") return undefined;
	const candidate = (namespace as ModuleNamespace)[OPENAI_RESPONSES_FACTORY_EXPORT];
	return typeof candidate === "function" ? (candidate as OpenAICompletionsApiFactory) : undefined;
}

/** Cached result of the default-host responses resolution; injected hosts bypass it. */
let defaultHostResponsesCache: OpenAICompletionsApiFactory | undefined;

/**
 * Resolve the `openai-responses` streaming API factory from the same
 * `@earendil-works/pi-ai` package instance the host resolved (issue #110).
 *
 * Same anchor contract as {@link resolveOpenAICompletionsApi}: the bare root
 * wins when it re-exports the factory (bundled CLI / Node aliases / compiled
 * binary); otherwise the loader resolves the package root FROM the host
 * entrypoint anchor, derives a file URL for `api/openai-responses.lazy.js`
 * (then `compat.js`), and imports that URL — never a bare subpath specifier.
 * Failure is loud (`PiAiStreamingApiResolutionError`).
 *
 * @param host Resolution seam; omit in production.
 * @throws PiAiStreamingApiResolutionError when no candidate can be bound.
 */
export async function resolveOpenAIResponsesApi(host?: PiAiLoaderHost): Promise<OpenAICompletionsApiFactory> {
	const usesDefaultHost = host === undefined;
	if (usesDefaultHost && defaultHostResponsesCache) return defaultHostResponsesCache;
	const activeHost = host ?? defaultPiAiLoaderHost;

	// 1. Compat root (bundled CLI / Node aliases / compiled binary).
	const fromRoot = openAIResponsesApiFrom(activeHost.namespace);
	if (fromRoot) {
		if (usesDefaultHost) defaultHostResponsesCache = fromRoot;
		return fromRoot;
	}

	// 2. Core root (pi-web on Bun): anchor to the host-resolved package root.
	if (typeof activeHost.resolveSpecifier !== "function") {
		throw loudError(undefined, [], undefined);
	}

	let rootUrl: string | undefined;
	try {
		rootUrl = activeHost.resolveSpecifier(PI_AI_PACKAGE_SPECIFIER);
	} catch (error) {
		if (error instanceof PiAiStreamingApiResolutionError) throw error;
		throw loudError(undefined, [], error instanceof Error ? error : new Error(String(error)));
	}
	if (!rootUrl) throw loudError(undefined, [], undefined);

	// 3. Derive file URLs from the resolved root, candidates first the
	//    responses lazy entry then compat, all inside the package directory
	//    prefix (the same-package-instance assertion).
	const { rootDir, candidates } = candidateUrlsFor(rootUrl, OPENAI_RESPONSES_LAZY_ENTRY);
	const attemptedUrls: string[] = [];
	let lastError: Error | undefined;
	for (const candidate of candidates) {
		if (!candidate.startsWith(rootDir.href)) {
			throw loudError(
				rootUrl,
				attemptedUrls,
				new Error(`candidate "${candidate}" escapes the resolved package root "${rootDir.href}"`),
			);
		}
		attemptedUrls.push(candidate);
		try {
			const factory = openAIResponsesApiFrom(await activeHost.importModule(candidate));
			if (factory) {
				if (usesDefaultHost) defaultHostResponsesCache = factory;
				return factory;
			}
			lastError = new Error(`"${OPENAI_RESPONSES_FACTORY_EXPORT}" is not exported by ${candidate}`);
		} catch (error) {
			lastError = error instanceof Error ? error : new Error(String(error));
		}
	}

	throw loudError(rootUrl, attemptedUrls, lastError);
}
