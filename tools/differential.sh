#!/bin/bash
# Purpose: compare the TSMeTTa port against the frozen Python reference.
#
# The fixtures under test/fixtures are the DURABLE form of this: they survive
# the Python's removal and the test suite reads them. This regenerates the
# comparisons and re-checks the corpus-wide claims while the Python is here.
#
# It FAILS rather than reporting: a build that does not build, a comparison that
# differs, or a test that does not pass all end the run non-zero. A gate that
# reports a green line whatever happened is worse than no gate.
#
# The four corpus sweeps take about ten minutes each, so they are RECORDED
# rather than re-run, and each line says when its record was written. `--sweep`
# re-runs them.
set -o pipefail

# Everything is derived from where this script sits, or overridden by the
# environment, so it runs from a clone rather than from one machine's layout.
HERE=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$HERE" || exit 1
: "${METTA_PATH:=$(cd "$HERE/$(node -p 'require("./package.json").referenceKernel.checkout')" 2>/dev/null && pwd)}"
: "${PY:=$(command -v python3)}"
if [ -z "$METTA_PATH" ] || [ ! -f "$METTA_PATH/engine/metta.pl" ]; then
  echo "no Python reference checkout: run npm run pin-reference, or set METTA_PATH" >&2
  exit 1
fi
export METTA_PATH
# The library and the engine have to come from the SAME tree. `conftest.py`
# resolves the library itself and inserts it at the front of `sys.path`, so
# PYTHONPATH alone did not decide it: with the engine pinned to a release and
# the library left on a checkout beside it, SWI-Prolog refused to load
# `json_codec` twice from two paths and six tests failed on a clash that said
# nothing about either tree [2026-09-06].
export METTA_PYTHON="$METTA_PATH/extensions/python"
export PYTHONPATH="$METTA_PYTHON:."
R=$METTA_PATH/examples
if ! "$PY" -c "import pettagrapher" >/dev/null 2>&1; then
  echo "set PY to an interpreter that can import pettagrapher and metta" >&2
  exit 1
fi
# One Python oracle, its answer captured, and the fixtures it may have rewritten
# copied into `build/` for the node probe beside it to read. Three lanes used to
# do that copy by hand and three did not, so a case fixture that MOVED was
# compared against the copy the last build made: this run's Python against the
# last build's cases, reported as a difference that was not one [2026-09-06].
oracle() {
  local script=$1 out=$2
  shift 2
  "$PY" -u "ai-tmp/port/$script" "$@" 2>/dev/null | tail -1 > "ai-tmp/port/$out"
  node tools/copy-fixtures.mjs
}

# The `ai-tmp/port/*_py.py` oracles below are NOT in the repository. `.gitignore`
# keeps them out on purpose: what the repository keeps is the measurement they
# recorded, under `test/fixtures`, which is what `npm test` reads and what
# survives the Python's removal. Said here so a clean checkout learns why this
# script cannot run rather than finding out through a comparison that fails.
if [ ! -f ai-tmp/port/pure_py.py ]; then
  echo "the oracle probes under ai-tmp/port are not here, and they are not part" >&2
  echo "of the repository. This script compares the port against the Python;" >&2
  echo "npm test checks the same ground against test/fixtures." >&2
  exit 1
fi

failures=0
say() {
  printf '%-34s %s\n' "$1" "$2"
  case "$2" in
    *DIFFERS*|*"did not"*) failures=$((failures + 1)) ;;
  esac
}
# A line that has to SAY something in particular, checked positively rather than
# by looking for the word DIFFERS. A check that fails only on a phrase it
# recognises passes on every phrase it does not, which is how the arrangement
# line passed while reporting nothing but the name of a notes file.
shaped() {
  local label=$1 answer=$2 wanted=$3
  printf '%-34s %s\n' "$label" "$answer"
  # shellcheck disable=SC2254 -- the pattern is a glob on purpose
  case "$answer" in
    $wanted) ;;
    *) printf '%-34s %s\n' "" "^ expected something matching: $wanted" >&2
       failures=$((failures + 1)) ;;
  esac
}
# A comparison line whose count is anything but zero is a failure.
count() {
  local label=$1 answer=$2
  printf '%-34s %s\n' "$label" "$answer"
  case "$answer" in
    "0 differences") ;;
    *) failures=$((failures + 1)) ;;
  esac
}
# When a record was written, so a stale one cannot pass as a fresh one, and a
# MISSING one fails: a gate that reports nothing about the corpus and exits zero
# is a gate that has not looked.
#
# It SETS `WHEN` rather than echoing it, because `x=$(recorded ...)` runs in a
# subshell and a counter incremented there is thrown away. That is exactly how
# the first version of this check passed while reporting NEVER RUN.
WHEN=""
recorded() {
  if [ -f "$1" ]; then
    WHEN=$(date -r "$1" "+%Y-%m-%d %H:%M")
  else
    WHEN="NEVER RUN"
    failures=$((failures + 1))
  fi
}

# A source holding a NUL byte is BINARY to grep, to diff and to every reader
# that stops at one, so searching it for a symbol answers nothing and reads
# exactly like a symbol that is not there: `align.ts` hid `pair` that way, and
# `substitution.ts` and `frames.ts` had the same byte.
if ! "$PY" - <<'NULCHECK'
import pathlib, subprocess, sys
listed = subprocess.run(
    ["git", "ls-files", "src", "probe", "test", "tools"],
    capture_output=True, text=True, check=True,
).stdout.split()
holding = [name for name in listed if b"\x00" in pathlib.Path(name).read_bytes()]
if holding:
    print("a NUL byte makes these sources unsearchable:", *holding, sep="\n  ", file=sys.stderr)
    sys.exit(1)
NULCHECK
then
  exit 1
fi

if ! npm run build --silent; then
  echo "the build failed, so nothing below would be measuring this tree" >&2
  exit 1
fi

# The four questions this port has to answer the way CPython answers them:
# ordering by code point, rounding half to even, reading a number with `float`'s
# grammar, and naming a value in a refusal with `repr`. Nothing here boots an
# engine, so it runs first and fast.
oracle python_py.py python-py.json
node build/probe/python.js 2>/dev/null | tail -1 > ai-tmp/port/python-ts.json
count "answering as CPython, 778 cases" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/python-py.json ai-tmp/port/python-ts.json | head -1)"

oracle pure_py.py pure-py.json
node build/probe/pure.js 2>/dev/null | tail -1 > ai-tmp/port/pure-ts.json
count "palette, outlines, alignment" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/pure-py.json ai-tmp/port/pure-ts.json | head -1)"

diff <("$PY" -u ai-tmp/port/vpsc_py.py 2>/dev/null) <(node build/probe/vpsc.js 2>/dev/null) >/dev/null \
  && say "overlap solver, 22 fixtures" "identical as exact doubles" \
  || say "overlap solver, 22 fixtures" "DIFFERS"

oracle sub_py.py sub-py.json
node build/probe/substitution.js 2>/dev/null | tail -1 > ai-tmp/port/sub-ts.json
count "substitution motion" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/sub-py.json ai-tmp/port/sub-ts.json | head -1)"

oracle frames_py.py frames-py.json
node build/probe/frames.js 2>/dev/null | tail -1 > ai-tmp/port/frames-ts.json
say "frames, 30 of them" "$("$PY" -c "
import json
a=json.load(open('ai-tmp/port/frames-py.json')); b=json.load(open('ai-tmp/port/frames-ts.json'))
same=sum(1 for k in a if a[k]['svg']==b[k]['svg'])
print(f'{same} of {len(a)} draw the same SVG' if same==len(a) else f'DIFFERS: only {same} of {len(a)}')")"

oracle analysis_py.py analysis-py.json
node build/probe/analysis.js 2>/dev/null | tail -1 > ai-tmp/port/analysis-ts.json
# One expected difference: the engine knows 276 heads under pymetta and 265
# under metta-node, all eleven of them bridges to something a Python host has.
say "analysis channel" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/analysis-py.json ai-tmp/port/analysis-ts.json \
  | head -1 | sed 's/^1 differences$/1 difference, the head surface/; s/^\([02-9]\|[1-9][0-9]\).*differences$/DIFFERS: &/')"

node build/probe/completions.js > ai-tmp/port/completions-ts.json 2>/dev/null
count "completions, 96 queries" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/completions-py.json ai-tmp/port/completions-ts.json | head -1)"

oracle corpus_py.py corpus-py.json "$R"
node build/probe/corpus.js "$R" 2>/dev/null | tail -1 > ai-tmp/port/corpus-ts.json
count "corpus index" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/corpus-py.json ai-tmp/port/corpus-ts.json | head -1)"

"$PY" -u ai-tmp/port/field_py.py > ai-tmp/port/field-py.json 2>/dev/null
node build/probe/field.js > ai-tmp/port/field-ts.json 2>/dev/null
# The arrangement reports a DISTRIBUTION rather than a count, because there is no
# CP-SAT for JavaScript and the packing is compared by how large it draws. So it
# is checked by shape: if the census cannot run, the line says so and fails.
census=$("$PY" ai-tmp/port/field_census.py 2>/dev/null) || census="the census did not run"
shaped "arrangement, 78 fixtures" "$census" "*identical,*repaired,*packed*"

oracle blocks_py.py blocks-py.json
node build/probe/blocks.js 2>/dev/null | tail -1 > ai-tmp/port/blocks-ts.json
count "blocks, 13 programs and 13 runs" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/blocks-py.json ai-tmp/port/blocks-ts.json | head -1)"

oracle settings_py.py settings-py.json
node build/probe/settings.js 2>/dev/null | tail -1 > ai-tmp/port/settings-ts.json
count "settings, 40 spaces of equations" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/settings-py.json ai-tmp/port/settings-ts.json | head -1)"

oracle regions_py.py regions-py.json
node build/probe/regions.js 2>/dev/null | tail -1 > ai-tmp/port/regions-ts.json
count "regions, 14 runs and 9 key sets" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/regions-py.json ai-tmp/port/regions-ts.json | head -1)"

oracle tray_py.py tray-py.json
node build/probe/tray.js 2>/dev/null | tail -1 > ai-tmp/port/tray-ts.json
count "the answer belt, 18 cases" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/tray-py.json ai-tmp/port/tray-ts.json | head -1)"

oracle viewport_py.py viewport-py.json
node build/probe/viewport.js 2>/dev/null | tail -1 > ai-tmp/port/viewport-ts.json
count "the view and the variable nets" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/viewport-py.json ai-tmp/port/viewport-ts.json | head -1)"

oracle stage_py.py stage-py.json
node build/probe/stage.js 2>/dev/null | tail -1 > ai-tmp/port/stage-ts.json
count "the stage pass, 7 runs" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/stage-py.json ai-tmp/port/stage-ts.json | head -1)"

oracle payload_py.py payload-py.json
node build/probe/payload.js 2>/dev/null | tail -1 > ai-tmp/port/payload-ts.json
count "the payload layer, 6 runs" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/payload-py.json ai-tmp/port/payload-ts.json | head -1)"

oracle graphframes_py.py graphframes-py.json
node build/probe/graph-frames.js 2>/dev/null | tail -1 > ai-tmp/port/graphframes-ts.json
count "the frame builder, 10 runs" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/graphframes-py.json ai-tmp/port/graphframes-ts.json | head -1)"

# A whole PROGRAM: one `!` call after another in source order, each call seeing
# what the calls before it left behind, with the calls that have not run yet
# still on screen. The oracle rewrites both program fixtures, so the copy the
# node probe reads is remade between the two.
oracle program_py.py program-py.json
node build/probe/program.js 2>/dev/null | tail -1 > ai-tmp/port/program-ts.json
count "the program walk, 15 programs" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/program-py.json ai-tmp/port/program-ts.json | head -1)"

# Every visual directive drawn, or refused with the message the Python gives.
# The 241-program sweep says nothing about a directive VALUE, and reading one is
# where `float` and `Number` disagree.
oracle directives_py.py directives-py.json
node build/probe/directives.js 2>/dev/null | tail -1 > ai-tmp/port/directives-ts.json
count "visual directives, 40 of them" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/directives-py.json ai-tmp/port/directives-ts.json | head -1)"

oracle requests_py.py requests-py.json
node build/probe/requests.js 2>/dev/null | tail -1 > ai-tmp/port/requests-ts.json
count "what the editor may ask for" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/requests-py.json ai-tmp/port/requests-ts.json | head -1)"

oracle animation_py.py animation-py.json
node build/probe/animation.js 2>/dev/null | tail -1 > ai-tmp/port/animation-ts.json
count "the block animation, 13 runs" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/animation-py.json ai-tmp/port/animation-ts.json | head -1)"

# What a PLAYER does: the frames of a real reduction, prepared, interpolated on
# the run's own pacing and drawn, every drawing compared as the whole string.
# The oracle rewrites both player fixtures, so the copy the node probe reads is
# remade between the two.
oracle player_py.py player-py.json
node build/probe/player.js 2>/dev/null | tail -1 > ai-tmp/port/player-ts.json
count "the player, 736 drawings" "$("$PY" ai-tmp/port/compare_json.py ai-tmp/port/player-py.json ai-tmp/port/player-ts.json | head -1)"

# The browser bundle, opened as a FILE by a real browser, which is what a reader
# of a gallery page does. `--check` FAILS when it cannot find one rather than
# passing quietly; set PETTAGRAPHER_CHROME to a Chrome or Chromium executable.
# The bundle's own boundary is enforced a step earlier, by `npm run build`:
# tools/bundle-browser.mjs refuses to write a bundle holding a module a browser
# cannot run, so a violation never reaches this line.
node tools/browser-page.mjs --check > ai-tmp/port/browser-check.txt 2>&1
browser=$?
printf '%-34s %s\n' "the browser bundle" \
  "$("$PY" -c "
import json
meta = json.load(open('build/browser/pettagrapher.meta.json'))
said = open('ai-tmp/port/browser-check.txt').read().strip().splitlines()[-1]
print(f\"{len(meta['inputs'])} modules, {meta['bytes']['minified'] // 1024} KiB minified, {said}\")
")"
if [ "$browser" -ne 0 ]; then failures=$((failures + 1)); fi

# The WORKSPACE in a browser: the engine booting in the page, once, and drawing
# every program the plane opens with. Nothing above the bundler can see this,
# and the move to metta-node 0.8.0 broke it without failing a single test.
node tools/bundle-workspace.mjs > ai-tmp/port/workspace-bundle.txt 2>&1 \
  && node tools/workspace-page.mjs --check > ai-tmp/port/workspace-check.txt 2>&1
workspace=$?
printf '%-34s %s\n' "the workspace in a browser" \
  "$(tail -1 ai-tmp/port/workspace-check.txt 2>/dev/null)"
if [ "$workspace" -ne 0 ]; then failures=$((failures + 1)); fi

echo
echo "recorded corpus sweeps, each about ten minutes; --sweep re-runs them"
# `recorded` is called in the parent shell, because a counter incremented inside
# a command substitution is incremented in a subshell and thrown away.
# A recorded sweep has to say what it found as well as when it was written. A
# record that is present but empty, or truncated, otherwise printed a blank line
# and passed.
# The buckets every one of these comparisons counts when it does NOT agree.
# Matching the shape of the summary line is not enough on its own: "226 of 241
# identical" matches the same pattern "241 of 241 identical" does, so a real
# regression reads as a pass. A record that mentions any of these has something
# in it that did not agree, whatever its first line says.
DISAGREED='different|drew nothing|timed out|refused on one side|missing'
sweep() {
  recorded "$2"
  printf '%-34s %-46s %s\n' "$1" "$3" "$WHEN"
  case "$3" in
    $4) ;;
    *) printf '%-34s %s\n' "" "^ expected something matching: $4" >&2
       failures=$((failures + 1)) ;;
  esac
  # The traces lane is the one that legitimately differs -- two engines, and the
  # record says how many -- so it states its own count above and is not held to
  # this.
  case "$2" in
    *pairs.tsv) return ;;
  esac
  if grep -Eq "$DISAGREED" "$2" 2>/dev/null; then
    printf '%-34s %s\n' "" "^ and the record counts: $(grep -Eo "$DISAGREED" "$2" | sort -u | tr '\n' ' ')" >&2
    failures=$((failures + 1))
  fi
}
# The re-run comes BEFORE the four lines that read the records, so a sweep
# that comes back with differences is judged by the same invocation that
# produced it. The other way round, the lines report the record from before
# the re-run and a fresh regression passes.
if [ "$1" = "--sweep" ]; then
  # Each of the four, into the record the line above reads, so a re-run
  # actually replaces what is being reported rather than sitting beside it.
  # `ai-tmp/port/sweep.sh` used to stand here: nothing read its output, and its
  # Python lane had been failing to import `pettagrapher` for long enough that
  # every one of its 241 files was a traceback while it reported "py done: 241
  # files" by counting files rather than successes.
  echo "re-running the corpus sweeps"
  again() {
    local label=$1 record=$2
    shift 2
    printf '  %s ' "$label"
    # Into a temporary and moved only on success, so a sweep that dies part way
    # leaves the record it could not replace rather than truncating it to a
    # blank line that the reader above would print as a passing result.
    if "$@" > "$record.tmp" 2>ai-tmp/port/sweep.err; then
      mv "$record.tmp" "$record"
      printf 'done\n'
    else
      rm -f "$record.tmp"
      printf 'FAILED: %s\n' "$(tail -1 ai-tmp/port/sweep.err)" >&2
      failures=$((failures + 1))
    fi
  }
  again graphs ai-tmp/port/graph-compare2.txt \
    "$PY" -u ai-tmp/port/compare_graphs.py
  again SVG ai-tmp/port/svg-compare2.txt \
    "$PY" -u ai-tmp/port/compare_svg.py
  again forms ai-tmp/port/forms-compare4.txt \
    "$PY" -u ai-tmp/port/compare_forms.py
  ./ai-tmp/port/recheck.sh || failures=$((failures + 1))
fi
sweep "graphs, all 241 programs" ai-tmp/port/graph-compare2.txt \
  "$(tail -1 ai-tmp/port/graph-compare2.txt 2>/dev/null)" \
  "*of 241*identical*"
sweep "SVG, all 241 programs" ai-tmp/port/svg-compare2.txt \
  "$(sed -n '2p' ai-tmp/port/svg-compare2.txt 2>/dev/null | sed 's/^ *//')" \
  "*identical*"
sweep "traces, all 241 programs" ai-tmp/port/pairs.tsv \
  "$(awk -F'\t' '$2==$3{s++} END {print s" of "NR" identical"}' ai-tmp/port/pairs.tsv 2>/dev/null)" \
  "*of 241 identical*"
sweep "forms, all 241 programs" ai-tmp/port/forms-compare4.txt \
  "$(sed -n '2,3p' ai-tmp/port/forms-compare4.txt 2>/dev/null | tr -d '\n' | sed 's/^ *//; s/  */ /g')" \
  "*identical*"

echo
if ! METTA_PATH="$METTA_PATH" node --test "build/test/*.test.js" > ai-tmp/port/tests.log 2>&1; then
  failures=$((failures + 1))
fi
grep -E "^# (tests|pass|fail)" ai-tmp/port/tests.log | tr '\n' ' '
echo

# And the Python's own suite. Everything above compares the two languages
# against each other, so a change made identically in both passes every line of
# it while breaking what one of them promised: `_mark_rewrites` consuming the
# branch an `if` promotes was green here for a whole commit and red in
# `tests/test_reduction.py` the entire time [2026-09-06].
if ! "$PY" -m pytest tests/ -q > ai-tmp/port/pytests.log 2>&1; then
  failures=$((failures + 1))
fi
printf 'the Python suite                   %s\n' \
  "$(tail -1 ai-tmp/port/pytests.log | sed 's/^ *//')"

if [ "$failures" -ne 0 ]; then
  echo "$failures of the checks above did not pass" >&2
  exit 1
fi
