#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ ! -f dist/index.html ]; then
  echo "dist/index.html not found; run 'npm run build' or 'nix build' first." >&2
  exit 1
fi

touch dist/.nojekyll
TMP_IDX="$(mktemp)"
trap 'rm -f "$TMP_IDX"' EXIT
rm -f "$TMP_IDX"

GIT_INDEX_FILE="$TMP_IDX" git --work-tree="$ROOT_DIR/dist" add -f -A
TREE="$(GIT_INDEX_FILE="$TMP_IDX" git write-tree)"
PARENT_ARGS=()
if git show-ref --verify --quiet refs/heads/gh-pages; then
  PARENT_ARGS=(-p "$(git rev-parse refs/heads/gh-pages)")
fi
COMMIT="$(git -c commit.gpgsign=false commit-tree "$TREE" "${PARENT_ARGS[@]}" -m "chore: deploy static bundle to GitHub Pages")"
git update-ref refs/heads/gh-pages "$COMMIT"
git -c credential.helper='!gh auth git-credential' push -f origin gh-pages
