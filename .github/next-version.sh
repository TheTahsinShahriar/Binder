#!/usr/bin/env bash
# Prints the next release version from Conventional Commits since the last tag,
# or nothing when there is nothing to release. FORCE=true forces a patch.
set -euo pipefail

last=$(git tag --list 'v[0-9]*' --sort=-v:refname | head -n1)
if [ -z "$last" ]; then
  node -p 'require("./package.json").version'
  exit 0
fi

subjects=$(git log "$last..HEAD" --format=%s)
bodies=$(git log "$last..HEAD" --format=%b)
IFS=. read -r major minor patch <<<"${last#v}"

if grep -qE '^[a-z]+(\([^)]*\))?!:' <<<"$subjects" || grep -q '^BREAKING CHANGE' <<<"$bodies"; then
  echo "$((major + 1)).0.0"
elif grep -qE '^feat(\([^)]*\))?:' <<<"$subjects"; then
  echo "$major.$((minor + 1)).0"
elif grep -qE '^(fix|perf)(\([^)]*\))?:' <<<"$subjects" || [ "${FORCE:-}" = true ]; then
  echo "$major.$minor.$((patch + 1))"
fi
