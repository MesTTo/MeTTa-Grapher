/**
 * Purpose: a deterministic acyclic graph of named nodes, and the import that
 *   turns MeTTa atoms into one.
 * Assumes: a node that retains an atom displays that atom's own text [source
 *   2026-09-27T17:29:20+10:00: src/model.ts `build`, which names each node by
 *   `text` of the atom it keeps].
 * Guarantees: node identities are stable and explicit; every edge keeps the
 *   order it was added in; no walk here recurses, so a term is as deep as the
 *   program makes it [source 2026-09-27T17:29:20+10:00: `Graph.connect`
 *   appends to each end's list in order, and `build` walks on an explicit
 *   stack]. A variable heads nothing, so a hole always has a node of its own,
 *   and `drawnAt` finds the node drawing any path, a head folded into its
 *   expression's node included [tested 2026-09-27T17:29:10+10:00:
 *   test/substitution.test.ts "a value binds its variable first, then fills
 *   every other hole of it at once", whose lambda and swap-head programs route
 *   values into and out of head positions, and which fails on 5f3a19c].
 * Fails when: an edge would close a cycle or name a node that is not there,
 *   which is refused rather than drawn [source 2026-09-27T17:29:20+10:00:
 *   `Graph.connect`, which answers false for either, and `build`, which throws
 *   on a false answer].
 */

import { Expression, Grounded, Var, type Atom } from "tsmetta";
import { quoted, text } from "./engine.js";

/** What a node stands for: an atom, a bare list, or a pair's dot. */
export type NodeKind = "symbol" | "list" | "dot";

const KINDS: ReadonlySet<string> = new Set<NodeKind>(["symbol", "list", "dot"]);

/** Within this, two nodes are at the same x and y breaks the tie. */
const X_EPSILON = 0.01;

/** One named and positioned node, with an optional semantic leaf. */
export interface GraphNode {
  readonly id: string;
  name: string;
  kind: NodeKind;
  x: number;
  y: number;
  atom: Atom | null;
  /**
   * Whether source wrote this top-level form with a `!` query marker. It lives
   * on the node rather than beside the graph because a program's heads are its
   * parentless nodes, and MeTTa's meaning turns on it: a program that marks
   * anything runs only what it marked and loads the rest. Dormant while the
   * node has a parent, and it speaks again if editing makes the node a head.
   */
  bang: boolean;
  /**
   * Where this node's atom sits inside its top-level form, as the chain of
   * child indices. STATED by the importer rather than read off the drawn path,
   * because the drawing elides a headed expression's head into the
   * expression's own node: `(pick 5)` draws as one node `pick` with one child
   * `5`, so the child at atom index 1 is drawn at position 0 and the two
   * numberings differ by a shift that changes level by level. This is what a
   * binding's recorded position is compared against.
   */
  at: readonly number[];
}

/** Two finite graph coordinates; a refusal names the one that is not and what it was. */
function coordinates(x: number, y: number): [number, number] {
  for (const [axis, value] of [["x", x], ["y", y]] as const) {
    if (!Number.isFinite(value)) {
      throw new TypeError(`node ${axis} must be a finite number, got ${quoted(value)}`);
    }
  }
  return [x, y];
}

/** How a node is made. Everything but the name has a default. */
export interface AddOptions {
  kind?: NodeKind;
  x?: number;
  y?: number;
  id?: string;
  atom?: Atom | null;
  bang?: boolean;
}

/** A deterministic, cycle-guarded directed acyclic graph. */
export class Graph {
  readonly nodes = new Map<string, GraphNode>();
  readonly #children = new Map<string, string[]>();
  readonly #parents = new Map<string, string[]>();
  #next = 0;

  /** Add one node, keeping an explicit identity when one is supplied. */
  add(name: string, options: AddOptions = {}): GraphNode {
    const kind = options.kind ?? "symbol";
    if (!KINDS.has(kind)) {
      throw new RangeError(
        `node kind must be symbol, list, or dot, got ${quoted(kind)}`,
      );
    }
    const atom = options.atom ?? null;
    if (atom !== null) {
      if (kind !== "symbol") {
        throw new RangeError("only symbol graph nodes can retain a MeTTa atom");
      }
      if (text(atom) !== name) {
        throw new RangeError(
          `node name ${quoted(name)} does not display retained atom ${text(atom)}`,
        );
      }
    }
    const id = options.id ?? this.#fresh();
    if (id === "") throw new RangeError("node id must be a non-empty string");
    if (this.nodes.has(id)) {
      throw new RangeError(`node id ${quoted(id)} already exists`);
    }
    const [x, y] = coordinates(options.x ?? 0, options.y ?? 0);
    const node: GraphNode = {
      id,
      name,
      kind,
      x,
      y,
      atom,
      bang: options.bang ?? false,
      at: [],
    };
    this.nodes.set(id, node);
    return node;
  }

  /** Remove one node and every edge touching it. */
  remove(id: string): boolean {
    if (!this.nodes.has(id)) return false;
    for (const parent of this.parentsOf(id)) this.disconnect(parent, id);
    for (const child of this.childrenOf(id)) this.disconnect(id, child);
    this.nodes.delete(id);
    this.#children.delete(id);
    this.#parents.delete(id);
    return true;
  }

  /** Move one known node to finite graph coordinates. */
  move(id: string, x: number, y: number): void {
    const node = this.nodes.get(id);
    if (node === undefined) throw new RangeError(`graph has no node ${quoted(id)}`);
    [node.x, node.y] = coordinates(x, y);
  }

  #fresh(): string {
    while (this.nodes.has(`n${this.#next}`)) this.#next += 1;
    const id = `n${this.#next}`;
    this.#next += 1;
    return id;
  }

  /** Child identities, in the order the edges were added. */
  childrenOf(id: string): string[] {
    return [...(this.#children.get(id) ?? [])];
  }

  /** Parent identities, in the order the edges were added. */
  parentsOf(id: string): string[] {
    return [...(this.#parents.get(id) ?? [])];
  }

  /** Whether an edge would name known nodes and leave the graph acyclic. */
  canConnect(parent: string, child: string): boolean {
    if (parent === child) return false;
    if (!this.nodes.has(parent) || !this.nodes.has(child)) return false;
    if ((this.#children.get(parent) ?? []).includes(child)) return false;
    return !this.#reaches(child, parent);
  }

  /** Add a legal edge and say whether it was added. */
  connect(parent: string, child: string): boolean {
    if (!this.canConnect(parent, child)) return false;
    const children = this.#children.get(parent);
    if (children === undefined) this.#children.set(parent, [child]);
    else children.push(child);
    const parents = this.#parents.get(child);
    if (parents === undefined) this.#parents.set(child, [parent]);
    else parents.push(parent);
    return true;
  }

  /** Remove one edge from both ends and say whether it was there. */
  disconnect(parent: string, child: string): boolean {
    const children = this.#children.get(parent);
    if (children === undefined || !children.includes(child)) return false;
    this.#children.set(
      parent,
      children.filter((each) => each !== child),
    );
    this.#parents.set(
      child,
      (this.#parents.get(child) ?? []).filter((each) => each !== parent),
    );
    return true;
  }

  /** Children in screen order, using y to break an x tie. */
  sortedChildren(id: string): GraphNode[] {
    const children: GraphNode[] = [];
    for (const child of this.#children.get(id) ?? []) {
      const node = this.nodes.get(child);
      if (node !== undefined) children.push(node);
    }
    return children.sort((left, right) =>
      Math.abs(left.x - right.x) < X_EPSILON ? left.y - right.y : left.x - right.x,
    );
  }

  /** Every parentless node, in insertion order. */
  heads(): GraphNode[] {
    return [...this.nodes.values()].filter(
      (node) => (this.#parents.get(node.id) ?? []).length === 0,
    );
  }

  /**
   * Every parentless node above this one, shared roots counted once.
   *
   * Depth as DATA. A term is as deep as a program makes it, and a peano
   * example builds 2,500 nested `S`.
   */
  findHeads(id: string): GraphNode[] {
    const heads = new Map<string, GraphNode>();
    const seen = new Set<string>();
    const pending = [id];
    while (pending.length > 0) {
      const current = pending.pop() as string;
      if (seen.has(current)) continue;
      seen.add(current);
      const parents = this.#parents.get(current) ?? [];
      if (parents.length === 0) {
        const node = this.nodes.get(current);
        if (node !== undefined) heads.set(current, node);
        continue;
      }
      for (let at = parents.length - 1; at >= 0; at -= 1) {
        pending.push(parents[at] as string);
      }
    }
    return [...heads.values()];
  }

  /**
   * The exact MeTTa subterm rooted at one node.
   *
   * Post-order over an explicit stack, so the depth of the term is data.
   */
  composedText(id: string): string {
    if (!this.nodes.has(id)) throw new RangeError(`graph has no node ${quoted(id)}`);
    const rendered = new Map<string, string>();
    // The node, and whether its children are already on the stack.
    const stack: [string, boolean][] = [[id, false]];
    while (stack.length > 0) {
      const [current, expanded] = stack.pop() as [string, boolean];
      const node = this.nodes.get(current);
      if (node === undefined) {
        throw new RangeError(`graph has no node ${quoted(current)}`);
      }
      const children = this.sortedChildren(current);
      if (!expanded && children.length > 0) {
        stack.push([current, true]);
        for (let at = children.length - 1; at >= 0; at -= 1) {
          stack.push([(children[at] as GraphNode).id, false]);
        }
        continue;
      }
      const parts = children.map((child) => rendered.get(child.id) as string);
      if (node.kind === "list") {
        rendered.set(current, `(${parts.join(" ")})`);
      } else if (node.kind === "dot") {
        rendered.set(
          current,
          parts.length === 0
            ? "()"
            : parts.length === 1
              ? (parts[0] as string)
              : `(${parts.join(" ")})`,
        );
      } else {
        rendered.set(
          current,
          parts.length === 0 ? node.name : `(${node.name} ${parts.join(" ")})`,
        );
      }
    }
    return rendered.get(id) as string;
  }

  /**
   * Each node's stable path within the ordered head trees.
   *
   * `slots` names each head instead of numbering it by position. A head
   * numbered by position is the index-as-key mistake: drop one head and every
   * head after it renames, so a reconciler pairs one call's nodes with the
   * next call's and morphs one into the other. A caller that knows which
   * program slot each head came from says so here.
   */
  pathKeys(slots?: readonly string[]): Map<string, string> {
    const keys = new Map<string, string>();
    const heads = this.heads();
    if (slots !== undefined && slots.length !== heads.length) {
      throw new RangeError(
        `pathKeys got ${slots.length} slots for ${heads.length} heads`,
      );
    }
    heads.forEach((head, index) => {
      // Depth as DATA: a term is as deep as a program makes it.
      const pending: [string, string][] = [
        [head.id, slots === undefined ? `h${index}` : (slots[index] as string)],
      ];
      while (pending.length > 0) {
        const [current, at] = pending.pop() as [string, string];
        keys.set(current, at);
        const children = this.sortedChildren(current);
        for (let position = children.length - 1; position >= 0; position -= 1) {
          pending.push([(children[position] as GraphNode).id, `${at}.${position}`]);
        }
      }
    });
    return keys;
  }

  /** Node identities, coordinates and ordered edges, copied. */
  clone(): Graph {
    const copied = new Graph();
    for (const node of this.nodes.values()) {
      const made = copied.add(node.name, {
        kind: node.kind,
        x: node.x,
        y: node.y,
        id: node.id,
        atom: node.atom !== null && text(node.atom) === node.name ? node.atom : null,
        bang: node.bang,
      });
      // Where the node's atom sits travels with it. A copy that lost it would
      // still draw, and every binding origin in that copy would then fail to
      // find the argument it came from.
      made.at = node.at;
    }
    for (const [parent, children] of this.#children) {
      for (const child of children) {
        if (!copied.connect(parent, child)) {
          throw new Error(
            `failed to clone graph edge ${quoted(parent)} -> ${quoted(child)}`,
          );
        }
      }
    }
    copied.#next = this.#next;
    return copied;
  }

  #reaches(start: string, target: string): boolean {
    const seen = new Set<string>();
    const stack = [start];
    while (stack.length > 0) {
      const current = stack.pop() as string;
      if (current === target) return true;
      if (seen.has(current)) continue;
      seen.add(current);
      stack.push(...(this.#children.get(current) ?? []));
    }
    return false;
  }
}

/**
 * Whether this atom can HEAD an expression, so the expression is a call.
 *
 * `(len (1 2 3))` is a call whose argument is a list of three values. It was
 * drawn as `1` applied to `2` and `3`, because any non-expression head was
 * taken as a function position, and a `collapse` of that list then read as two
 * numbers folding into a third [reported 2026-09-02]. A number, a string and a
 * boolean are values: nothing applies them, so an expression that starts with
 * one is data and is drawn as a list.
 *
 * A SYMBOL that happens to spell a number still heads: `42` written as a symbol
 * is a name, which is what `color.atomRole` says of it too.
 *
 * A space handle never heads. A space, a stream and a state cell are runtime
 * objects a program passes around, not functions it applies.
 *
 * A variable never heads. It is a hole a binding fills, and what fills it
 * decides whether the expression is a call: `($f 3)` is one once `$f` holds a
 * function and data once it holds a number. Drawn as a function position, the
 * expression changed shape when its variable was bound: `($k (upto ...))` was a
 * node `$k` over `(upto ...)` and became a list over `1` and `(upto ...)`, so
 * everything under it was drawn anew, and a value bound to a head had no node
 * of its own to travel into (docs/journal/2026-09-27-bindings-fill-at-once.md,
 * "a variable heads nothing").
 *
 * Both lanes and the browser ask this one question, so they cannot answer it
 * differently.
 */
export function heads(atom: Atom): boolean {
  if (atom.kind === "expression") return false;
  if (atom.kind === "space") return false;
  if (atom instanceof Var) return false;
  if (atom instanceof Grounded) {
    const value = atom.value;
    return !(
      typeof value === "boolean" ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "bigint"
    );
  }
  return true;
}

/**
 * The node drawing the atom at `path`, from one cell's nodes keyed by the path
 * each draws (`at.join(",")`): its own, or, for an expression's head that
 * `build` folds into the expression's node, that node, whose label the head
 * is. `(swap-head (double 5))` draws `double` as the node at `[1]`, so the
 * `double` a binding took from `[1,0]` is drawn there. A lane that draws every
 * item finds its own node and never reaches the second answer.
 * Time: O(|path|) for the two keys.
 */
export function drawnAt<T>(places: ReadonlyMap<string, T> | undefined, path: readonly number[]): T | undefined {
  const own = places?.get(path.join(","));
  if (own !== undefined || path.length === 0 || path[path.length - 1] !== 0) return own;
  return places?.get(path.slice(0, -1).join(","));
}

/**
 * Add one atom and everything under it, depth as DATA rather than stack.
 *
 * A term is as deep as a program makes it, and 2,500 nested `S` is what a peano
 * example builds. The work is done in two passes over one explicit stack: every
 * node is added on the way down, and each is connected to its parent on the way
 * back up, because `connect` needs both ends.
 */
function build(graph: Graph, atom: Atom, at: readonly number[] = []): string {
  let root: string | null = null;
  // The atom, its position, its parent's node id, and the index it sits at.
  const pending: [Atom, readonly number[], string | null, number][] = [
    [atom, at, null, 0],
  ];
  while (pending.length > 0) {
    const [current, position, parent, index] = pending.pop() as [
      Atom,
      readonly number[],
      string | null,
      number,
    ];
    let node: GraphNode;
    if (current instanceof Expression) {
      const items = current.items;
      const head = items[0];
      let children: [number, Atom][];
      if (items.length >= 2 && head !== undefined && heads(head)) {
        // The head becomes the expression's own node, so it is at the
        // expression's position and the arguments keep their own.
        node = graph.add(text(head), { atom: head });
        children = items.slice(1).map((child, offset) => [offset + 1, child]);
      } else {
        node = graph.add("", { kind: "list" });
        children = items.map((child, offset) => [offset, child]);
      }
      node.at = position;
      for (let each = children.length - 1; each >= 0; each -= 1) {
        const [childIndex, child] = children[each] as [number, Atom];
        pending.push([child, [...position, childIndex], node.id, childIndex]);
      }
    } else {
      node = graph.add(text(current), { atom: current });
      node.at = position;
    }
    if (parent === null) root = node.id;
    else if (!graph.connect(parent, node.id)) {
      throw new Error(`failed to import child ${index} of ${text(atom)}`);
    }
  }
  if (root === null) throw new Error(`building ${text(atom)} added no node`);
  return root;
}

/** How an import measures a node that is drawn smaller than full size. */
export type ScaleOf = (node: GraphNode) => number;

/**
 * Import atoms as graph nodes, edges, and the tidy layout.
 *
 * `bangs` marks which of `atoms` source wrote with a `!` query marker,
 * positionally. A shorter list leaves the remaining heads unmarked, which is
 * what a program with no markers at all means.
 */
export function atomToGraph(
  atoms: Iterable<Atom>,
  options: { bangs?: readonly boolean[]; scaleOf?: ScaleOf } = {},
): Graph {
  const graph = new Graph();
  const marks = options.bangs ?? [];
  let index = 0;
  for (const atom of atoms) {
    const id = build(graph, atom);
    if (marks[index] === true) (graph.nodes.get(id) as GraphNode).bang = true;
    index += 1;
  }
  layout(graph, options.scaleOf === undefined ? {} : { scaleOf: options.scaleOf });
  return graph;
}

// Imported last, and only for its value: `layout` needs this module's types,
// and a type-only import there is erased, so the cycle exists at build time and
// not at run time.
import { layout } from "./layout.js";
