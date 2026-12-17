#!/usr/bin/env bash
# Harold's connector: a copy of the harold-connector repository, deployed by Vercel from this folder (see vercel.json at
# the repository root). Vercel runs this script before every build: exit 0 skips the build, exit 1 builds.
#
# The connector commits Harold's records to this repository many times a day. Only a commit that changes the connector
# itself (this folder) or the deploy settings (vercel.json) needs a new build; everything else is skipped.

set -u
base="${VERCEL_GIT_PREVIOUS_SHA:-}"   # the commit of the last successful deployment, when Vercel knows it
if [ -n "$base" ] && ! git cat-file -e "${base}^{commit}" 2>/dev/null; then
  git fetch -q --depth=50 origin "$base" 2>/dev/null || base=""
fi
[ -n "$base" ] || base="HEAD^"
if ! git rev-parse -q --verify "${base}^{commit}" >/dev/null; then
  echo "No earlier commit to compare with: building."
  exit 1
fi
if git diff --quiet "$base" HEAD -- connector vercel.json; then
  echo "Only Harold's records changed since ${base}: skipping the build."
  exit 0
fi
echo "The connector or its deploy settings changed: building."
exit 1
