/**
 * Purpose: turn one completed native evaluation into paths and drawing frames.
 * Assumes: record-run supplies compiler positions and trailed predecessor IDs
 * [source 2026-09-29T08:04:09+10:00: src/record-run.ts:RecordedCall, RecordedExit].
 * Guarantees: each native answer occurrence owns a path; neither answers nor
 * walks are deduplicated. Analysis accepts no engine or evaluation callback.
 * [source 2026-09-28T23:50:12+10:00: src/record-run.ts:RecordedEvent;
 * src/reduce-walk.ts:combinePaths]
 * A collection's caller remains beside its alternatives until the final join;
 * an empty bag contributes no item heads to its waiting frame.
 * [tested 2026-09-29T22:20:48+10:00: test/inserted-beside.test.ts,
 * record-analysis, bags, continuity, carries and step playback; 285 passing
 * checks in ai-battery-0/ai-tmp/ai-regressions-208-focused.log]
 */
import { Expression, Sym, exprOf, sym, type Atom } from "tsmetta";
import { matchedSites, sites } from "./analysis.js";
import { Closures } from "./closures.js";
import { text } from "./engine.js";
import { isLambda } from "./lambda.js";
import { clash, ties } from "./match-witness.js";
import { frame, pathState, type AtomPath, type CandidateVerdict, type PathState, type ReductionFrame, type StoredRef } from "./reduce-model.js";
import { binderPlaces, boundValues, combinePaths, headName, readable, replaceAt, rewriteStates, successor } from "./reduce-walk.js";
import { withinBudget } from "./reduce-budget.js";
import type { RecordedCall, RecordedCandidates, RecordedEnd, RecordedEvent, RecordedExit, RecordedGathered, RecordedObservation, RecordedSelection } from "./record-run.js";
import type { Binding } from "./substitution.js";

interface Detail {
  readonly id: number;
  readonly frames: readonly ReductionFrame[];
  readonly replaces?: boolean;
}

export interface RecordAnalysisOptions {
  readonly maxSteps: number;
  readonly showPruned: boolean;
  /**
   * The heads whose calls are drawn in one step: the equation each fires still
   * matches and shows what it bound, and its answer replaces the call in that
   * same step, with nothing of the body between.
   */
  readonly stepOver: readonly string[];
  readonly closures: Closures;
}

/** Pure event analysis. All native objects have already crossed the wire. */
export function analyseRecord(
  query: Atom,
  answers: readonly Atom[],
  events: readonly RecordedEvent[],
  options: RecordAnalysisOptions,
): { readonly paths: readonly (readonly PathState[])[]; readonly frames: readonly ReductionFrame[]; readonly moments: readonly number[]; readonly missing: readonly string[] } {
  return new Recording(events, options).analyse(query, answers);
}

/** A compiler path, never a search for an equal-looking subterm. */
function at(atom: Atom, path: AtomPath): Atom | undefined {
  let current: Atom | undefined = atom;
  for (const index of path) current = current instanceof Expression ? current.items[index] : undefined;
  return current;
}

function prefixed(binding: Binding, prefix: AtomPath): Binding {
  return { ...binding, path: [...prefix, ...binding.path],
    ...(binding.at === undefined ? {} : { at: [...prefix, ...binding.at] }) };
}

/** Lift the metadata together with the exact term position it describes. */
function embedded(state: PathState, whole: Atom, prefix: AtomPath): PathState {
  const place = (path: AtomPath): AtomPath => [...prefix, ...path];
  return {
    ...state,
    atom: replaceAt(whole, prefix, state.atom),
    bindings: state.bindings.map(one => prefixed(one, prefix)),
    carried: state.carried.map(one => prefixed(one, prefix)),
    holes: state.match === null ? state.holes.map(one => prefixed(one, prefix)) : state.holes,
    moves: state.moves.map(([from, to]) => [place(from), place(to)]),
    redex: state.redex === null ? null : place(state.redex),
    promoted: state.promoted === null ? null : place(state.promoted),
    lit: state.lit.map(place),
    tried: state.tried.map(([value, pattern]) => [place(value), place(pattern)]),
    fetched: state.fetched.map(one => ({ ...one, pattern: place(one.pattern) })),
    verdicts: state.verdicts.map(one => ({ ...one, pattern: place(one.pattern) })),
    writes: state.writes.map(([value, state]) => [place(value), state]),
  };
}

/**
 * Name internal calls beside their actual caller, retaining all frame metadata.
 * Time: Θ(H + F·(H + 1) + D), F detail frames, H held heads, D detail frontier
 * and metadata entries. Space: H held references plus the output.
 */
function beside(held: ReductionFrame, detail: Detail, owner?: number): ReductionFrame[] {
  const heads = held.frontier.length - held.matches.length;
  const kept = held.frontier.slice(0, heads);
  const names = held.names?.slice(0, heads) ?? kept.map((_one, index) => index === 0 ? "" : String(index));
  return detail.frames.map((one, index) => {
    // The collector still owns its caller while the native alternatives run.
    // Its final join replaces that cell; nested joins keep their own names.
    // #collection appends its own wait and join after every nested detail.
    // An inner empty wait must not remove the surrounding collector's caller.
    const replaces = owner !== undefined && (
      index === detail.frames.length - 1 && one.kind === "join-pass" ||
      index === detail.frames.length - 2 && one.kind === "join-wait" && one.frontier.length === 0);
    const count = replaces ? owner : heads;
    const suffix = replaces ? owner + 1 : heads;
    const calls = one.frontier.length - one.matches.length;
    const own = one.names ?? Array.from({ length: calls }, (_one, index) => index === 0 ? "" : String(index));
    return {
      ...one,
      frontier: [...kept.slice(0, count), ...one.frontier.slice(0, calls), ...kept.slice(suffix), ...one.frontier.slice(calls)],
      names: [...names.slice(0, count), ...own.map(name => replaces
        ? names[owner]! : `r${detail.id}:${name}`), ...names.slice(suffix)],
      matches: one.matches.map(match => ({ ...match, call: match.call + count })),
      locals: one.locals.map(local => ({ ...local, call: local.call + count })),
      moves: one.moves.map(([head, from, to]) => [head + count, from, to] as const),
      redexes: one.redexes.map(([head, path, promoted]) => [head + count, path, promoted] as const),
      held: one.held.map(([head, path]) => [head + count, path] as const),
      lit: one.lit.map(([head, path]) => [head + count, path] as const),
      tried: one.tried.map(([head, value, pattern]) => [head + count, value, pattern] as const),
      fetched: one.fetched.map(([head, ref, path, lands]) => [head + count, ref, path, lands + count] as const),
      verdicts: one.verdicts.map(verdict => ({ ...verdict, head: verdict.head + count })),
      born: one.born.map(born => ({ ...born, head: born.head + count, from: born.from + count })),
      writes: one.writes.map(([head, value, state]) => [head + count, value, state] as const),
    };
  });
}

class Recording {
  readonly #byId: ReadonlyMap<number, RecordedEvent>;
  readonly #calls = new Map<number, RecordedCall>();
  readonly #exits = new Map<number, RecordedExit[]>();
  readonly #ends = new Map<number, RecordedEnd>();
  readonly #used = new Set<number>();
  readonly #effectful = new Set<number>();
  readonly #candidates = new Map<number, RecordedCandidates>();
  readonly #taken = new Map<number, RecordedObservation[]>();
  readonly #paths = new Map<number, readonly PathState[]>();
  readonly #children = new Map<number, RecordedCall[]>();
  readonly #stepOver: ReadonlySet<string>;
  readonly #details = new WeakMap<PathState, readonly Detail[]>();
  readonly #moments = new WeakMap<PathState, number>();
  readonly #frameMoments = new WeakMap<ReductionFrame, number>();
  readonly #choices = new Map<number, number>();
  readonly #epochs = new Map<number, number>();
  readonly #options: RecordAnalysisOptions;
  readonly #events: readonly RecordedEvent[];

  constructor(events: readonly RecordedEvent[], options: RecordAnalysisOptions) {
    this.#events = events;
    this.#options = options;
    this.#stepOver = new Set(options.stepOver);
    options.closures.observe(events);
    this.#byId = new Map(events.map(event => [event.id, event]));
    let epoch = 0;
    for (const event of events) {
      const changes = ["added", "removed", "written", "alias", "created"].includes(event.kind);
      if (changes) epoch++;
      this.#epochs.set(event.id, epoch);
      if (changes) epoch++;
      if (event.kind === "selected" && !this.#choices.has(event.parent)) this.#choices.set(event.parent, event.id);
      if (event.kind === "call") {
        this.#calls.set(event.id, event);
        if (event.parent >= 0) {
          const siblings = this.#children.get(event.parent) ?? [];
          siblings.push(event);
          this.#children.set(event.parent, siblings);
        }
      }
      else if (event.kind === "failed" || event.kind === "exhausted") this.#ends.set(event.call, event);
      else if (event.kind === "exit") {
        const exits = this.#exits.get(event.call) ?? [];
        exits.push(event);
        this.#exits.set(event.call, exits);
      } else if (event.kind === "candidates") this.#candidates.set(event.match, event);
      else if (event.kind === "taken" && event.match !== null) {
        const taken = this.#taken.get(event.match) ?? [];
        taken.push(event);
        this.#taken.set(event.match, taken);
      }
    }
    // A call with an observable effect stays visible even when its result is
    // discarded. Each ancestor is marked once across all effects: O(C + E).
    for (const event of events) {
      if (!["added", "removed", "written", "alias"].includes(event.kind) || !("parent" in event)) continue;
      let parent = event.parent;
      while (parent >= 0 && !this.#effectful.has(parent)) {
        this.#effectful.add(parent);
        parent = this.#calls.get(parent)!.parent;
      }
    }
  }

  #draw(atom: Atom): Atom { return readable(this.#options.closures.drawn(atom)); }

  /** Every explanatory state belongs to the native event it expands. */
  #stamp(states: readonly PathState[], from: number, event: number): void {
    for (let index = from; index < states.length; index++) {
      if (!this.#moments.has(states[index]!)) this.#moments.set(states[index]!, event);
    }
  }

  analyse(query: Atom, answers: readonly Atom[]) {
    const execution = this.#events.find(event => event.kind === "executing");
    const roots = [...this.#calls.values()].filter(call => call.parent < 0 && (execution === undefined || call.id > execution.id));
    const ends = roots.flatMap(call => this.#exits.get(call.id) ?? []);
    const paths = ends.map(end => this.#path(end, query));
    if (paths.length === 0) {
      for (const call of roots) {
        const end = this.#events.find((event): event is RecordedEnd => event.kind === "failed" && event.call === call.id);
        if (end !== undefined) paths.push(this.#path(end, query));
      }
    }
    const missing: string[] = [];
    const main = this.#combine(query, answers, paths);
    const unused: Detail[] = [];
    // Native calls precede their descendants. Constructing an omitted parent's
    // paths covers its successful children before this census reaches them.
    for (const call of this.#calls.values()) {
      if (this.#used.has(call.id) || (call.parent >= 0 && !this.#used.has(call.parent))) continue;
      const exits = this.#exits.get(call.id) ?? [];
      const end = this.#ends.get(call.id);
      if (!(call.term instanceof Expression) && exits.every(exit => text(exit.value) === text(call.term)) && !this.#effectful.has(call.id)) {
        this.#used.add(call.id);
        continue;
      }
      if (exits.length === 0 && (!this.#options.showPruned && !this.#effectful.has(call.id))) {
        this.#used.add(call.id);
        continue;
      }
      const ends = exits.length > 0 ? exits : end === undefined ? [] : [end];
      if (ends.length === 0) throw new Error(`recorded invocation ${call.id} has no terminal event`);
      unused.push({ id: call.id, frames: this.#combine(this.#draw(call.term), exits.map(one => one.value), ends.map(one => this.#path(one))) });
    }
    const complete: ReductionFrame[] = [];
    let next = 0;
    for (const [index, made] of main.entries()) {
      const at = index === main.length - 1 ? this.#events.at(-1)?.id ?? -1 : this.#frameMoments.get(made) ?? -1;
      while (next < unused.length && unused[next]!.id <= at) {
        const detail = unused[next++]!;
        const inserted = beside(complete.at(-1) ?? made, detail);
        inserted.forEach((one, index) => this.#frameMoments.set(one, this.#frameMoments.get(detail.frames[index]!) ?? detail.id));
        complete.push(...inserted);
      }
      complete.push(made);
    }
    const frames = withinBudget(complete, this.#options.maxSteps, missing);
    let moment = -1;
    const moments = frames.map((made, index) => {
      const at = index === frames.length - 1 ? this.#events.at(-1)?.id ?? -1 : this.#frameMoments.get(made) ?? -1;
      moment = Math.max(moment, at);
      return moment;
    });
    return { paths, frames, moments, missing };
  }

  // An exit costs O(H) predecessor visits, H the length of its surviving
  // history. Failure costs O(E) over the event record. Completed subpaths are
  // memoized by exit identity; the visible copies remain separate paths.
  #history(end: RecordedExit | RecordedEnd, call: RecordedCall): RecordedEvent[] {
    const direct = (event: RecordedEvent): boolean => event.kind === "exit"
      ? this.#calls.get(event.call)?.parent === call.id
      : "parent" in event && event.parent === call.id;
    if (end.kind !== "exit") return this.#events.filter(event => event.id > call.id && event.id < end.id && direct(event));
    const history: RecordedEvent[] = [];
    let previous = end.previous;
    while (previous >= call.id) {
      const event = this.#byId.get(previous);
      if (event === undefined) throw new Error(`recorded predecessor ${previous} is absent`);
      if (direct(event)) history.push(event);
      previous = "previous" in event ? event.previous : -1;
    }
    return history.reverse();
  }

  #combine(query: Atom, answers: readonly Atom[], paths: readonly (readonly PathState[])[]): ReductionFrame[] {
    const extras = new Map<ReductionFrame, { detail: Detail; owner?: number }[]>();
    const owners = new WeakMap<PathState, Set<number>>();
    paths.forEach((path, index) => path.forEach(state => {
      const indexes = owners.get(state) ?? new Set<number>();
      indexes.add(index);
      owners.set(state, indexes);
    }));
    const seen = new Set<number>();
    const advance = (groups: readonly (readonly number[])[], positions: readonly number[]): ReadonlySet<number> => {
      const candidates = groups.map(group => {
        const active = group.filter(index => positions[index]! < paths[index]!.length - 1);
        const moments = active.map(index => {
          const next = paths[index]![positions[index]! + 1]!;
          const moment = this.#moments.get(next);
          if (moment === undefined) throw new Error(`a path state has no recorded event: ${next.label}`);
          return this.#epochs.get(moment)!;
        });
        return { active, moment: moments.reduce((first, one) => Math.min(first, one), Infinity) };
      });
      const first = candidates.reduce((first, one) => Math.min(first, one.moment), Infinity);
      // Sibling paths advance together while observing the same native world.
      // Every recorded mutation has its own epoch between the reads before and
      // after it, so no parallel drawing can combine or reorder two writes.
      return new Set(candidates.filter(one => one.moment === first).flatMap(one => one.active));
    };
    const base = combinePaths(query, answers, paths, Number.MAX_SAFE_INTEGER, null, this.#options.closures, (made, states) => {
      this.#frameMoments.set(made, states.reduce((first, one) => Math.min(first, this.#moments.get(one)!), Infinity));
      const found: { detail: Detail; owner?: number }[] = [];
      for (const state of states) for (const detail of this.#details.get(state) ?? []) {
        if (seen.has(detail.id)) continue;
        seen.add(detail.id);
        if (detail.replaces) {
          const owner = made.names!.findIndex(name => owners.get(state)!.has(Number(name)));
          if (owner < 0) throw new Error(`collection ${detail.id} has no visible caller`);
          found.push({ detail, owner });
        } else found.push({ detail });
      }
      if (found.length > 0) extras.set(made, found.sort((a, b) => a.detail.id - b.detail.id));
    }, advance);
    // combinePaths creates its query and may relabel its final frame after
    // observing the transitions. Those boundaries belong to the same paths.
    for (const [index, made] of base.entries()) if (!this.#frameMoments.has(made)) {
      const moments = paths.map(path => this.#moments.get(index === 0 ? path[0]! : path.at(-1)!)!);
      this.#frameMoments.set(made, moments.reduce((value, next) => index === 0 ? Math.min(value, next) : Math.max(value, next), index === 0 ? Infinity : -1));
    }
    const result: ReductionFrame[] = [];
    for (const made of base) {
      const before = result.at(-1) ?? made;
      for (const { detail, owner } of extras.get(made) ?? []) {
        const alongside = beside(before, detail, owner);
        alongside.forEach((one, index) => this.#frameMoments.set(one, this.#frameMoments.get(detail.frames[index]!) ?? detail.id));
        result.push(...alongside);
      }
      result.push(made);
    }
    return result;
  }

  #detail(states: PathState[], detail: Detail): void {
    const { id, frames } = detail;
    const current = detail.replaces ? frames.at(-1)!.frontier[0]! : states.at(-1)!.atom;
    const marker = pathState(current, "reduce", "follow the recorded inner call", { lit: [[]] });
    this.#details.set(marker, [detail]);
    this.#moments.set(marker, id);
    states.push(marker);
  }

  #collection(event: RecordedGathered): Detail {
    const entry = this.#byId.get(event.collection);
    if (entry?.kind !== "gathering") throw new Error(`collection ${event.collection} has no entry`);
    const paths: (readonly PathState[])[] = [];
    const values: Atom[] = [];
    let query: Atom = this.#draw(entry.template);
    for (const id of event.yields) {
      const yielded = this.#byId.get(id);
      if (yielded?.kind !== "yielded") throw new Error(`collection ${event.collection} lost yield ${id}`);
      let previous = yielded.previous;
      let answer: RecordedExit | undefined;
      while (previous >= event.collection) {
        const one = this.#byId.get(previous)!;
        if (one.kind === "exit" && this.#calls.get(one.call)?.parent === event.parent) { answer = one; break; }
        previous = "previous" in one ? one.previous : -1;
      }
      const value = this.#draw(yielded.term);
      values.push(value);
      const path = answer === undefined
        ? [pathState(query, "query", "the native collection template")]
        : [...this.#path(answer)];
      if (answer === undefined) this.#moments.set(path[0]!, event.collection);
      else if (paths.length === 0) query = this.#draw(this.#calls.get(answer.call)!.term);
      // A foreign collection may yield without a MeTTa child exit. Its native
      // yield still splits equal alternatives before their values land.
      const fork = pathState(path.at(-1)!.atom, "reduce", "fork at the recorded collection yield", { fork: `yield:${yielded.id}` });
      this.#moments.set(fork, yielded.id);
      path.push(fork);
      // The template and its event ID crossed findall's copy boundary together.
      // It may construct a tuple around a goal's answer, so the yielded term,
      // rather than that goal's last exit value, is the bag's actual item.
      if (text(path.at(-1)!.atom) !== text(value)) {
        const made = pathState(value, "reduce", "form the recorded collection item", { redex: [] });
        this.#moments.set(made, yielded.id);
        path.push(made);
      }
      const terminal = pathState(value, "answer", "the recorded collection item", { fork: `yield:${yielded.id}` });
      this.#moments.set(terminal, yielded.id);
      path.push(terminal);
      paths.push(path);
    }
    const shown = paths.length === 0 ? [] : this.#combine(query, values, paths).map(one => {
      // combinePaths names a head for its path's representative index. These
      // paths were constructed from the native yield IDs above, including
      // equal items; this is an identity projection of the same collection.
      const named = { ...one, names: one.names?.map(name => /^\d*$/.test(name)
        ? `c${event.yields[Number(name)]}` : name) ?? [ `c${event.yields[0]}` ] };
      this.#frameMoments.set(named, this.#frameMoments.get(one) ?? event.collection);
      return named;
    });
    const gathered = [
      frame(values, "join-wait", `${values.length} alternatives, each still its own term`, { names: event.yields.map(id => `c${id}`) }),
      frame([exprOf(values)], "join-pass", `collected into one term of ${values.length}`, { redexes: [[0, [], null]] }),
    ];
    gathered.forEach(made => this.#frameMoments.set(made, event.id));
    const caller = this.#calls.get(event.parent)!.term;
    const replaces = caller instanceof Expression && text(caller.items[0]) === "collapse";
    return { id: event.collection, frames: [...shown, ...gathered], replaces };
  }

  #path(end: RecordedExit | RecordedEnd, written?: Atom): readonly PathState[] {
    this.#used.add(end.call);
    const cached = this.#paths.get(end.id);
    if (cached !== undefined && written === undefined) return cached;
    const call = this.#calls.get(end.call);
    if (call === undefined) throw new Error(`recorded end ${end.id} lost call ${end.call}`);
    // What the reader asked to step over, answered once for the whole path: a
    // call that ends on an answer, whose head is one of theirs and which wrote
    // nothing on the way.
    const answer = end.kind === "exit" && this.#stepsOver(call) ? this.#draw(end.value) : null;
    const states: PathState[] = [pathState(this.#draw(written ?? call.term), "query", `evaluate ${text(call.term)}`)];
    this.#moments.set(states[0]!, call.id);
    if (written !== undefined && text(states[0]!.atom) !== text(this.#draw(call.term))) {
      states.push(pathState(this.#draw(call.term), "reduce", "use the native source form", { redex: [] }));
      this.#moments.set(states[1]!, call.id);
    }
    let promoted: AtomPath | null = null;
    let body = false;
    let chosen: RecordedSelection | null = null;
    let taken: RecordedObservation | null = null;
    let matched: RecordedObservation | null = null;
    const history = this.#history(end, call);
    const returned = new Set(history.flatMap(event => event.kind === "returned" && event.call >= 0 ? [event.call] : []));
    for (const event of history) {
      const from = states.length;
      try {
      const current = states.at(-1)!.atom;
      if (event.kind === "decided") {
        const decided = replaceAt(current, [1], sym(event.passed ? "True" : "False"));
        states.push(pathState(decided, "reduce", "the native callback decides membership", { redex: [1] }));
        const branch = at(decided, [event.branch]);
        if (branch === undefined) throw new Error(`collection decision ${event.id} lost its branch`);
        states.push(pathState(branch, "reduce", "select the recorded membership branch", { redex: [], promoted: [event.branch] }));
        promoted = [event.branch];
        continue;
      }
      if (event.kind === "selected") {
        chosen = event;
        states.push(pathState(current, "reduce", "fork at the recorded choice", { fork: `selection:${event.id}` }));
        continue;
      }
      if (event.kind === "added" || event.kind === "removed") {
        states.push(pathState(current, "reduce", `${event.kind === "added" ? "store" : "remove"} the recorded occurrence`, { lit: [[]] }));
        continue;
      }
      if (event.kind === "returned") {
        if (event.call >= 0) continue; // The child's own event supplies its handover.
        const value = at(current, event.origin);
        if (value === undefined) throw new Error(`native return ${event.id} names absent operand [${event.origin}]`);
        states.push(pathState(value, "reduce", "return the selected operand", { redex: [], promoted: event.origin }));
        continue;
      }
      if (event.kind === "taken") { taken = event; continue; }
      if (event.kind === "matched") { matched = event; continue; }
      if (event.kind === "gathered") {
        const detail = this.#collection(event);
        this.#detail(states, detail);
        continue;
      }
      if (event.kind === "rule" || event.kind === "expansion") {
        this.#rule(states, event, answer ?? undefined);
        if (answer !== null) {
          // The equation fired and its answer stands in the call's place. The
          // body ran, and everything the run did inside it belongs to the one
          // step the reader asked for, so none of the rest of this history is
          // drawn and no call inside it is drawn beside this one later.
          this.#drawnNowhere(call);
          break;
        }
        body = event.kind === "rule";
        continue;
      }
      if (event.kind === "written" && event.term instanceof Expression) {
        const [state] = event.term.items;
        if (state !== undefined && event.origin !== null && at(current, event.origin) !== undefined) {
          const terminal = end.kind === "exit" && history.at(-1) === event;
          states.push(pathState(terminal ? this.#draw(end.value) : current, "reduce", `write ${text(state)}`, {
            redex: terminal ? [] : event.origin, writes: [[event.origin, state]],
          }));
        }
        continue;
      }
      if (event.kind === "alias" && event.term instanceof Expression) {
        const [token, value] = event.term.items;
        if (token !== undefined && value !== undefined) states.push(pathState(current, "reduce", `name ${text(value)} as ${text(token)}`, { aliases: [[token, value]] }));
        continue;
      }
      if (event.kind === "read" && event.term instanceof Expression) {
        const [state, value] = event.term.items;
        if (state !== undefined && value !== undefined) rewriteStates(states, current, successor(this.#draw(value), {
          label: `read ${text(state)}`,
          fetch: { verdicts: [], taken: { atom: { space: text(state), text: text(this.#draw(value)), after: 0 }, bound: this.#draw(value) }, onto: [], template: null },
        }));
        continue;
      }
      if (event.kind !== "exit") continue;
      const child = this.#calls.get(event.call)!;
      const source = child.source?.parent === call.site ? child.source.path : null;
      let place: AtomPath | null = source;
      const selected = chosen?.site === child.site;
      // translate_special_dl(match, ...) emits match/4 immediately before
      // its template's compiled goals. The predecessor names that exact
      // handover even when a variable template has no compound source node.
      // tsmetta@0.0.1-alpha.2 translator/special_forms.pl:1119-1134.
      if (matched !== null && child.previous === matched.id &&
          current instanceof Expression && current.items[0] instanceof Sym && current.items[0].name === "match") {
        if (taken !== null) this.#fetch(states, child, taken, matched);
        else {
          // A provider need not expose a stored occurrence or enumeration.
          // The successful native match still owns a distinct branch, even
          // when its filled template equals another result. Its record gives
          // the binding; asking the provider again would be another execution.
          const first = states.length;
          states.push(pathState(current, "reduce", "fork at the recorded match", { fork: `match:${matched.match}:${matched.id}` }));
          this.#moments.set(states[first]!, matched.match!);
          this.#handover(states, child, [3]);
        }
        promoted = [3];
        place = [];
        taken = null;
        matched = null;
      } else if (body && source === null) { place = []; body = false; }
      else if ((child.tail || selected || returned.has(child.id)) && (source !== null || child.tail)) {
        if (taken !== null && matched !== null && source?.join() === "3") this.#fetch(states, child, taken, matched);
        else {
          const before = states.length;
          this.#handover(states, child, source);
          this.#stamp(states, before, selected ? this.#choices.get(chosen!.parent)! : child.id);
        }
        promoted = source;
        place = [];
        chosen = null;
        taken = null;
        matched = null;
      } else if (promoted !== null && source !== null) {
        place = promoted.every((index, depth) => source[depth] === index) ? source.slice(promoted.length) : null;
      }
      const after = states.at(-1)!.atom;
      const nested = this.#path(event);
      if (place !== null && at(after, place) !== undefined) {
        for (const step of nested.slice(1)) {
          // A child's terminal marker names its answer occurrence. It does not
          // evaluate or fill another place. Keeping it for a deterministic
          // pattern filled its variables before the binder could show them.
          if (step.kind === "answer" && (this.#exits.get(child.id)?.length ?? 0) === 1) continue;
          const lifted = embedded(step, after, place);
          this.#moments.set(lifted, this.#moments.get(step)!);
          const details = this.#details.get(step);
          if (details !== undefined) this.#details.set(lifted, place.length === 0 ? details : details.map(detail => ({ ...detail, replaces: false })));
          states.push(lifted);
        }
      } else if (child.term instanceof Expression && nested.length > 1) {
        this.#detail(states, { id: child.id, frames: this.#combine(this.#draw(child.term), [event.value], [nested]) });
      }
      } finally {
        this.#stamp(states, from, event.kind === "selected" ? this.#choices.get(event.parent)! : event.id);
      }
    }
    const current = states.at(-1)!.atom;
    if (end.kind === "exit") {
      const value = this.#draw(end.value);
      // A result occurrence is an identity even when no native child selected
      // a source branch. Dynamic superpose is member/2 in alpha.2 operators.pl:
      // its exit is the first event naming that alternative. Split before the
      // value lands, so equal values never share a head for an extra frame.
      // [source 2026-09-29T07:09:04+10:00: tsmetta@0.0.1-alpha.2
      // engine/metta/operators.pl:superpose/2; ai-tmp/ai-stream-events.mjs]
      if ((this.#exits.get(call.id)?.length ?? 0) > 1) {
        states.push(pathState(current, "reduce", "fork at the recorded result", { fork: `exit:${end.id}` }));
      }
      if (text(current) !== text(value)) states.push(pathState(value, "reduce", `evaluate ${text(call.term)}`, { redex: [] }));
      states.push(pathState(value, "answer", `answer ${text(value)}`, { fork: `exit:${end.id}` }));
    } else {
      const inventory = this.#events.find((event): event is RecordedCandidates => event.kind === "candidates" && event.parent === call.id);
      if (inventory !== undefined && current instanceof Expression && current.items.length === 4) {
        rewriteStates(states, current, successor(current, { fetch: { verdicts: this.#verdicts(inventory.match, current.items[2]!), taken: null, onto: [2], template: [3] } }));
      }
      if (this.#options.showPruned) states.push(pathState(exprOf([sym("pruned"), current]), "prune", `pruned branch ${text(current)} produced no answer`, { moves: [[[], [1]]] }));
    }
    this.#stamp(states, 0, end.id);
    this.#paths.set(end.id, states);
    return states;
  }

  /**
   * Whether this call is the one the reader asked for in one step: a head they
   * named, whose subtree wrote nothing into a space, a state or a token. A call
   * that did write is drawn in full, so no effect leaves the picture.
   */
  #stepsOver(call: RecordedCall): boolean {
    return this.#stepOver.size > 0 && !this.#effectful.has(call.id) &&
      this.#stepOver.has(headName(this.#draw(call.term)) ?? "");
  }

  /**
   * Mark every call inside this one as drawn: the step that replaced it with
   * its answer stands for all of them, so the census finds none of them left
   * over to draw beside it.
   */
  #drawnNowhere(call: RecordedCall): void {
    for (const child of this.#children.get(call.id) ?? []) {
      this.#used.add(child.id);
      this.#drawnNowhere(child);
    }
  }

  /**
   * The equation this call fired, drawn as it bound its variables, and what it
   * hands over: its body, or `over` -- the answer the run reached -- for a call
   * the reader steps over, which draws none of that body.
   */
  #rule(states: PathState[], event: RecordedObservation, over?: Atom): void {
    if (!(event.template instanceof Expression) || !(event.term instanceof Expression)) return;
    // Bindings and their holes share this one displayed variable namespace.
    // Normalizing only the equation leaves _recorded18 unable to reach _0.
    const instance = this.#draw(event.template) as Expression;
    const bound = this.#draw(event.term) as Expression;
    const [head, lhs, rhs] = instance.items;
    const [, filledHead, filledBody] = bound.items;
    if (!(head instanceof Sym) || head.name !== "=" || lhs === undefined || rhs === undefined || filledHead === undefined || filledBody === undefined) return;
    const current = states.at(-1)!.atom;
    const places = over === undefined && current instanceof Expression ? binderPlaces(current) : null;
    if (current instanceof Expression && places !== null && isLambda(current.items[0]!) && filledHead instanceof Expression) {
      const row = places.rows[0]!;
      let bound: Atom = current;
      const captured = filledHead.items.length - current.items.length;
      for (const [pattern, value] of row.pairs) bound = replaceAt(bound, pattern, this.#draw(filledHead.items[captured + value]!));
      bound = replaceAt(bound, row.body, this.#draw(filledBody));
      this.#binder(states, current, bound, row.body);
      return;
    }
    const start = states.length;
    rewriteStates(states, current, successor(over ?? this.#draw(filledBody), {
      instance, bound,
      bindings: boundValues(matchedSites(lhs, filledHead), true),
      // A body nobody draws has nowhere for a value to stand in it: what the
      // reader sees is the call itself answering, not the body receiving.
      carried: over === undefined ? boundValues(matchedSites(rhs, filledBody), false) : [],
      label: over === undefined ? "reduce the bound equation to its body" : "reduce the bound equation to its answer",
    }));
    if (states[start] !== undefined) states[start] = { ...states[start]!, fork: `rule:${event.id}` };
  }

  #binder(states: PathState[], current: Expression, bound: Atom, body: AtomPath): boolean {
    const places = binderPlaces(current);
    const row = places?.rows.find(one => one.body.join() === body.join());
    if (places === null || row === undefined) return false;
    const pattern = at(bound, row.region);
    const next = at(bound, body);
    if (pattern === undefined || next === undefined) return false;
    const bindings = row.pairs.flatMap(([patternAt, valueAt]) =>
      boundValues(sites(at(current, patternAt)!, at(bound, patternAt)!), true)
        .map(binding => prefixed(binding, [valueAt])));
    const outside = row.pairs.some(([, value]) => value !== body[0]);
    const selected = places.rows.indexOf(row);
    const empty = (index: number) => {
      const pattern = at(current, places.rows[index]!.region);
      return pattern instanceof Sym && pattern.name === "Empty";
    };
    rewriteStates(states, current, successor(next, {
      bindings, bound: pattern, local: [row.region, body], label: places.label, subject: "pattern",
      swallow: outside && !empty(selected) && (places.list !== null || isLambda(current.items[0]!)) ? {
        pairs: row.pairs, list: places.list, label: places.taking,
        refused: places.list === null ? [] : Array.from({ length: selected }, (_one, index) => index).filter(index => !empty(index)),
      } : null,
    }));
    return true;
  }

  #handover(states: PathState[], child: RecordedCall, source: AtomPath | null): void {
    const current = states.at(-1)!.atom;
    if (current instanceof Expression && source !== null && child.boundParent !== null) {
      let filled: Atom = current;
      for (const [, value, path] of sites(current, child.boundParent)) {
        if (at(filled, path) !== undefined) filled = replaceAt(filled, path, this.#draw(value));
      }
      filled = replaceAt(filled, source, this.#draw(child.term));
      if (this.#binder(states, current, filled, source)) return;
      if (text(filled) !== text(current)) states.push(pathState(filled, "bind", "apply the recorded bindings"));
    }
    states.push(pathState(this.#draw(child.term), "reduce", "select the active branch", { redex: [], promoted: source }));
  }

  #refs(match: number): Map<string, StoredRef> {
    const inventory = this.#candidates.get(match);
    if (inventory === undefined) return new Map();
    const counts = new Map<string, number>();
    const refs = new Map<string, StoredRef>();
    for (let index = inventory.candidates.length - 1; index >= 0; index--) {
      const candidate = inventory.candidates[index]!;
      const space = text(candidate.space);
      const spelled = text(readable(this.#draw(candidate.atom)));
      const occurrence = JSON.stringify([space, text(candidate.token)]);
      const kind = JSON.stringify([space, spelled]);
      const after = counts.get(kind) ?? 0;
      refs.set(occurrence, { space, text: spelled, after });
      counts.set(kind, after + 1);
    }
    return refs;
  }

  #verdicts(match: number, pattern: Atom): CandidateVerdict[] {
    const inventory = this.#candidates.get(match);
    const taken = new Set((this.#taken.get(match) ?? []).map(event => {
      const parts = (event.term as Expression).items;
      return JSON.stringify([text(parts[0]), text(parts[2])]);
    }));
    const refs = this.#refs(match);
    return (inventory?.candidates ?? []).map(candidate => {
      const key = JSON.stringify([text(candidate.space), text(candidate.token)]);
      const kind = taken.has(key) ? "taken" : candidate.near ? "near" : "refused";
      return { atom: refs.get(key)!, pattern: [2], kind,
        witnesses: kind === "taken" ? [] : kind === "near" ? ties([pattern, candidate.atom]) : clash(pattern, candidate.atom) };
    });
  }

  #fetch(states: PathState[], child: RecordedCall, taken: RecordedObservation, matched: RecordedObservation): void {
    const current = states.at(-1)!.atom;
    if (!(current instanceof Expression) || !(taken.term instanceof Expression) || !(matched.term instanceof Expression)) throw new Error("a recorded match has no form");
    const ref = this.#refs(taken.match!).get(JSON.stringify([text(taken.term.items[0]), text(taken.term.items[2])]));
    if (ref === undefined) throw new Error(`recorded occurrence ${text(taken.term.items[2])} is absent from lookup ${taken.match}`);
    const start = states.length;
    rewriteStates(states, current, successor(this.#draw(child.term), {
      label: "hand over the filled template",
      fetch: { verdicts: this.#verdicts(taken.match!, current.items[2]!),
        taken: { atom: ref, bound: this.#draw(matched.term.items[1]!) }, onto: [2], template: [3] },
    }));
    for (let index = start; index < states.length; index++) {
      if (states[index]!.fork !== null) states[index] = { ...states[index]!, fork: `match:${taken.match}:${taken.id}` };
    }
    this.#stamp(states, start, taken.match!);
  }
}
