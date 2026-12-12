#!/bin/sh
# Run every test on the oldest runtimes the README promises: Node 18 and Python 3.8.
#
#   sh tools/tests/oldest.sh
#
# Python 3.8 is used from PATH (python3.8) when it is there, else fetched with uv (https://docs.astral.sh/uv/), else taken
# from pyenv. Node 18 is downloaded once from nodejs.org into ~/.cache/harold-oldest. Neither replaces the runtimes you
# use day to day: they are put first on PATH for this run only. Keep NODE_MIN and PY_MIN equal to the README's minimums
# (tools/tests/oldest-runtime.test.js checks that they are).
set -eu
NODE_MIN=18 NODE_VERSION=18.20.8 PY_MIN=3.8

tests=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$tests/../.." && pwd)
cache="${XDG_CACHE_HOME:-$HOME/.cache}/harold-oldest"
mkdir -p "$cache/bin"

py=$(command -v "python$PY_MIN" || true)
if [ -z "$py" ] && command -v uv >/dev/null 2>&1; then
  uv python install "$PY_MIN" >/dev/null 2>&1 || true
  py=$(uv python find "$PY_MIN" 2>/dev/null || true)
fi
if [ -z "$py" ] && command -v pyenv >/dev/null 2>&1; then
  p=$(pyenv prefix "$PY_MIN" 2>/dev/null || true)
  [ -n "$p" ] && py="$p/bin/python$PY_MIN"
fi
[ -n "$py" ] && [ -x "$py" ] || { echo "oldest.sh: no Python $PY_MIN here, and neither uv nor pyenv could provide it. Install uv and run this again." >&2; exit 2; }

case "$(uname -s)" in Linux) os=linux ;; Darwin) os=darwin ;; *) echo "oldest.sh: runs on Linux and macOS only" >&2; exit 2 ;; esac
case "$(uname -m)" in x86_64|amd64) arch=x64 ;; arm64|aarch64) arch=arm64 ;; *) echo "oldest.sh: unknown machine $(uname -m)" >&2; exit 2 ;; esac
nd="$cache/node-v$NODE_VERSION-$os-$arch"
if [ ! -x "$nd/bin/node" ]; then
  echo "Fetching Node $NODE_VERSION ..."
  curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-$os-$arch.tar.gz" | tar -xz -C "$cache"
fi

ln -sf "$py" "$cache/bin/python3"
ln -sf "$nd/bin/node" "$cache/bin/node"
PATH="$cache/bin:$PATH"; export PATH
echo "Running the tests on Node $(node --version | tr -d v) and $(python3 --version)"
cd "$root"
case "$(node --version)" in "v$NODE_MIN".*) ;; *) echo "oldest.sh: expected Node $NODE_MIN, got $(node --version)" >&2; exit 2 ;; esac
status=0
node --test "$tests"/*.test.js || status=1
python3 -m unittest discover -s "$tests" -p 'test_*.py' || status=1
[ "$status" = 0 ] && echo "oldest.sh: every test passed on Node $NODE_MIN and Python $PY_MIN" || echo "oldest.sh: tests failed on Node $NODE_MIN and Python $PY_MIN" >&2
exit "$status"
