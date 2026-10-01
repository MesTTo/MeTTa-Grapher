/** Purpose: carry workspace record graphs and interned atoms across a worker boundary.
 * Assumes: packets come from pack; $atom and $curve are reserved wire fields.
 * [source 2026-09-29T13:09:28+10:00: src/workspace/worker-client.ts:workerBench]
 * Guarantees: shared records, cycles and shared curve instances retain their
 *   identities. Atoms use TSMeTTa's flat codec for numeric kinds and deep terms.
 *   A Map or a Set is carried as one, its keys and members copied as any value
 *   is, so a Map keyed by records keeps its keys the records found elsewhere
 *   in the graph [assumed 2026-10-06T14:23:09+11:00, not run on this commit:
 *   test/workspace-worker.test.ts].
 * [tested 2026-09-29T12:43:49+10:00: test/workspace-worker.test.ts graph and
 * atom round trips, ai-battery-1/ai-tmp/ai-codec-162-test.log]
 * Owns resources: each traversal's memory map is released with that traversal.
 * [source 2026-09-29T13:09:28+10:00: src/workspace/codec.ts:records]
 * Fails when: an atom holds a nonportable host object; the upstream codec names it.
 * [source 2026-09-29T13:09:28+10:00: tsmetta@0.0.1-alpha.2
 * node_modules/tsmetta/dist/wire.js:encodeEngine]
 */
import { Atom } from "tsmetta";
import { encodeEngine, decodeEngine } from "tsmetta/wire";
import { ProgressCurve, SettleCurve } from "../motion.js";

export interface Packet { readonly atoms: readonly unknown[][]; readonly data: unknown }

interface RecordCopy { readonly value: object; readonly fields?: object }

/** Remember each destination before visiting its fields, including replacements.
 * A Map's entries and a Set's members are its contents, as the structured
 * clone serializes [[MapData]] and [[SetData]]; read as records they were
 * copied as empty objects, which a block plan's places, margins and active
 * sets would have been.
 * [source 2026-09-29T12:42:35+10:00: HTML StructuredSerializeInternal memory map;
 * https://html.spec.whatwg.org/multipage/structured-data.html#structuredserializeinternal]
 * Time and space: O(R + A + C), R entries in distinct records, A tokens in
 * distinct atom roots, C samples validated across distinct curve instances.
 * Record depth is schema-bounded; atom depth lives in flat token arrays.
 */
function records(root: unknown, replace: (value: object) => RecordCopy | undefined): unknown {
  const memory = new Map<object, object>();
  function visit(value: unknown): unknown {
    if (value === null || typeof value !== "object") return value;
    const old = memory.get(value);
    if (old !== undefined) return old;
    if (value instanceof Map) {
      const copy = new Map<unknown, unknown>();
      memory.set(value, copy);
      for (const [key, one] of value) copy.set(visit(key), visit(one));
      return copy;
    }
    if (value instanceof Set) {
      const copy = new Set<unknown>();
      memory.set(value, copy);
      for (const one of value) copy.add(visit(one));
      return copy;
    }
    const replacement = replace(value);
    const copy = replacement?.value ?? (Array.isArray(value) ? new Array(value.length) : {});
    memory.set(value, copy);
    const fields = replacement === undefined ? value : replacement.fields;
    if (fields !== undefined) for (const [key, one] of Object.entries(fields)) {
      // Define rather than assign: __proto__ is an ordinary own record key.
      Object.defineProperty(copy, key, { value: visit(one), enumerable: true, writable: true, configurable: true });
    }
    return copy;
  }
  return visit(root);
}

export function pack(value: unknown): Packet {
  const atoms: unknown[][] = [];
  const data = records(value, (one) => {
    if (one instanceof ProgressCurve || one instanceof SettleCurve) {
      return { value: { $curve: one instanceof ProgressCurve ? "progress" : "settle" }, fields: { samples: one.samples } };
    }
    if (!(one instanceof Atom)) return undefined;
    const id = atoms.length;
    atoms.push(encodeEngine(one));
    return { value: { $atom: id } };
  });
  return { atoms, data };
}

export function unpack(packet: Packet): unknown {
  const atoms = packet.atoms.map((tokens) => decodeEngine(tokens, {}));
  return records(packet.data, (one) => {
    if ("$curve" in one && "samples" in one) {
      const samples = one.samples as number[];
      const curve = one.$curve === "progress" ? new ProgressCurve(samples) :
        one.$curve === "settle" ? new SettleCurve(samples) : null;
      if (curve === null) throw new RangeError("invalid worker motion curve");
      // pack's curve samples are already normalized. Reuse their graph copy
      // when a record also refers to the same array outside the curve.
      return { value: curve, fields: { samples } };
    }
    if (!("$atom" in one)) return undefined;
    const atom = atoms[Number(one.$atom)];
    if (atom === undefined) throw new RangeError("invalid worker atom reference");
    return { value: atom };
  });
}
