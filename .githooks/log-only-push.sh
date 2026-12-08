#!/bin/sh
# Decide whether a push needs the full pre-push gate (issue #77).
#
# Usage: log-only-push.sh <refs-file>
#
# <refs-file> holds git's pre-push stdin: one line per pushed ref, with
# "<local ref> <local sha> <remote ref> <remote sha>".
#
# Exit 0 — every changed path in every pushed range is a session-log path, so
#          catalog regeneration, tests and typecheck cannot be affected.
# Exit 1 — run the full gate. This is the default for anything undecidable: a
#          source change, a new remote branch (zero remote sha), an object this
#          clone does not have, a ref deletion, or an empty range.
#
# Log paths (single source of truth; AGENTS.md documents the same list):
#   docs/LOGS.md
#   .agentic-workflow/journal/**
#
# A path outside the list runs the gate, whatever else changed; the skip can
# only ever be narrower than the gate.
set -u

refs_file=$1
ZERO=0000000000000000000000000000000000000000
changed=0

while read -r local_ref local_sha remote_ref remote_sha; do
	[ -z "${local_ref:-}" ] && continue
	# A ref deletion changes no file, but it is not a log push either.
	[ "$local_sha" = "$ZERO" ] && exit 1
	# A new remote branch has no base to diff against.
	[ "$remote_sha" = "$ZERO" ] && exit 1
	# An object this clone does not have cannot be diffed: never guess.
	files=$(git diff --name-only "$remote_sha..$local_sha" 2>/dev/null) || exit 1
	while IFS= read -r path; do
		[ -z "$path" ] && continue
		changed=1
		case "$path" in
			docs/LOGS.md) ;;
			.agentic-workflow/journal/*) ;;
			*) exit 1 ;;
		esac
	done <<EOF
$files
EOF
done < "$refs_file"

# An empty range proves nothing: run the gate.
if [ "$changed" -eq 1 ]; then
	exit 0
fi
exit 1
