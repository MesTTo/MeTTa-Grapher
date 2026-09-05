#!/bin/bash
# Every layer of the port, compared against the Python, in one run.
#
# The fixtures under test/fixtures are the DURABLE form of this: they survive
# the Python's removal and the test suite reads them. This is the thing that
# regenerates them and re-checks the corpus-wide claims while the Python is
# still here.
# Everything is derived from where this script sits, or overridden by the
# environment, so it runs from a clone rather than from one machine's layout.
HERE=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$HERE" || exit 1
: "${METTA_PATH:=$(cd "$HERE/../PyPeTTa1/PeTTa" 2>/dev/null && pwd)}"
: "${PY:=$(command -v python3)}"
if [ -z "$METTA_PATH" ] || [ ! -f "$METTA_PATH/engine/metta.pl" ]; then
  echo "set METTA_PATH to a MeTTa Kernel checkout (no engine/metta.pl found)" >&2
  exit 1
fi
export METTA_PATH
export PYTHONPATH="$METTA_PATH/extensions/python:."
R=$METTA_PATH/examples
if ! "$PY" -c "import pettagrapher" >/dev/null 2>&1; then
  echo "set PY to an interpreter that can import pettagrapher and metta" >&2
  exit 1
fi

say() { printf '%-34s %s\n' "$1" "$2"; }

npm run build --silent >/dev/null 2>&1

# The pure modules: outlines, blending, shortening, roles, alignment.
diff <($PY -u ai-tmp/port/pure_py.py 2>/dev/null | tail -1 | $PY -c "import json,sys;print(json.dumps(json.loads(sys.stdin.read()),sort_keys=True))") \
     <(node build/probe/pure.js 2>/dev/null | tail -1 | $PY -c "import json,sys;print(json.dumps(json.loads(sys.stdin.read()),sort_keys=True))") >/dev/null \
  && say "outlines, colour, alignment" "identical" || say "outlines, colour, alignment" "DIFFERS"

# The overlap solver, over 22 arrangements.
diff <($PY -u ai-tmp/port/vpsc_py.py 2>/dev/null) <(node build/probe/vpsc.js 2>/dev/null) >/dev/null \
  && say "overlap solver, 22 fixtures" "identical as exact doubles" || say "overlap solver" "DIFFERS"

# The substitution motion, over 40 interpolated states.
$PY -u ai-tmp/port/sub_py.py 2>/dev/null | tail -1 > ai-tmp/port/sub-py.json
node build/probe/substitution.js 2>/dev/null | tail -1 > ai-tmp/port/sub-ts.json
say "substitution motion" "$($PY ai-tmp/port/compare_json.py ai-tmp/port/sub-py.json ai-tmp/port/sub-ts.json | head -1)"

# The frames between two settled ones, and the SVG each draws.
$PY -u ai-tmp/port/frames_py.py 2>/dev/null | tail -1 > ai-tmp/port/frames-py.json
node build/probe/frames.js 2>/dev/null | tail -1 > ai-tmp/port/frames-ts.json
say "frames, 30 of them" "$($PY -c "
import json
a=json.load(open('ai-tmp/port/frames-py.json')); b=json.load(open('ai-tmp/port/frames-ts.json'))
same=sum(1 for k in a if a[k]['svg']==b[k]['svg'])
print(f'{same} of {len(a)} draw the same SVG')")"

# The analysis channel.
$PY -u ai-tmp/port/analysis_py.py 2>/dev/null | tail -1 > ai-tmp/port/analysis-py.json
node build/probe/analysis.js 2>/dev/null | tail -1 > ai-tmp/port/analysis-ts.json
say "analysis channel" "$($PY ai-tmp/port/compare_json.py ai-tmp/port/analysis-py.json ai-tmp/port/analysis-ts.json | head -1)"

# Completions.
node build/probe/completions.js > ai-tmp/port/completions-ts.json 2>/dev/null
say "completions, 96 queries" "$($PY ai-tmp/port/compare_json.py ai-tmp/port/completions-py.json ai-tmp/port/completions-ts.json | head -1)"

# The corpus index.
$PY -u ai-tmp/port/corpus_py.py "$R" 2>/dev/null | tail -1 > ai-tmp/port/corpus-py.json
node build/probe/corpus.js "$R" 2>/dev/null | tail -1 > ai-tmp/port/corpus-ts.json
say "corpus index" "$($PY ai-tmp/port/compare_json.py ai-tmp/port/corpus-py.json ai-tmp/port/corpus-ts.json | head -1)"

# The whole corpus: the graph each program imports to, and the SVG it draws.
say "graphs, all 241 programs" "$(tail -1 ai-tmp/port/graph-compare2.txt)"
say "SVG, all 241 programs" "$(sed -n '2p' ai-tmp/port/svg-compare2.txt | sed 's/^ *//')"
say "traces, all 241 programs" "$(tail -2 ai-tmp/port/pairs.tsv >/dev/null; awk -F'\t' '$2==$3{s++} END {print s" of "NR" identical"}' ai-tmp/port/pairs.tsv)"
say "forms, all 241 programs" "$(sed -n '2,3p' ai-tmp/port/forms-compare4.txt | tr -d '\n' | sed 's/^ *//; s/  */ /g')"

echo
node --test "build/test/*.test.js" 2>&1 | grep -E "^# (tests|pass|fail)" | tr '\n' ' '
echo
