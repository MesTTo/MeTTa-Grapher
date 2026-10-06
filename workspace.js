var __browserProcess = { env: {}, argv: [], platform: "browser", version: "v22.0.0", versions: {}, cwd: function () { return "/"; }, exit: function () {}, on: function () {}, stdout: { write: function () {} }, stderr: { write: function () {} } };
"use strict";
var workspace = (() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key2 of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key2) && key2 !== except)
          __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // node_modules/tsmetta/browser/shared-XO35XOXI.js
  function measure(fields, name) {
    const text2 = fields[name];
    return text2 === void 0 ? void 0 : Number(text2);
  }
  var MettaError, EngineError, MettaSyntaxError, WireError, NameError, CapabilityError, PlatformCapabilityError, UnsupportedError, CastError, ResourceLimitError, InferenceLimitError, TimeLimitError, StackLimitError, RestraintError, InterruptedError, OperationError, AssertionError, SourceNotFoundError, RegistrationError, KINDS, REFUSAL_KINDS;
  var init_shared_XO35XOXI = __esm({
    "node_modules/tsmetta/browser/shared-XO35XOXI.js"() {
      MettaError = class _MettaError extends Error {
        /** The stable code. Match on this, never on the prose. */
        code;
        /**
         * The authority this refusal stands on, where one is declared.
         *
         * Read off the engine's own `(refusal ...)` catalog row at the crossing,
         * beside the kind, so both seats say the same thing about the same refusal
         * [source: engine/spaces/catalog.pl, metta_refusal_declaration/4].
         */
        ground;
        /** The repair, with the row's `<field>` holes filled from this refusal. */
        remedy;
        constructor(message, options = {}) {
          super(message, "cause" in options ? { cause: options.cause } : void 0);
          this.name = new.target.name;
          this.code = options.code ?? new.target.defaultCode;
          this.ground = options.ground;
          this.remedy = options.remedy;
        }
        /** The code instances of this class carry unless told otherwise. */
        static defaultCode = "ERR_METTA_ENGINE";
        /**
         * Whether a caught value is one of this family, optionally with one code.
         *
         * The type guard door, so a `catch (error: unknown)` narrows in one call
         * rather than in an `instanceof` plus a property test.
         */
        static is(value, code) {
          return value instanceof _MettaError && (code === void 0 || value.code === code);
        }
        /** The wire shape, so a refusal survives a structured log. */
        toJSON() {
          const carried = { name: this.name, code: this.code, message: this.message };
          return {
            ...carried,
            ...this.ground === void 0 ? {} : { ground: this.ground },
            ...this.remedy === void 0 ? {} : { remedy: this.remedy }
          };
        }
      };
      EngineError = class extends MettaError {
        static defaultCode = "ERR_METTA_ENGINE";
      };
      MettaSyntaxError = class extends MettaError {
        static defaultCode = "ERR_METTA_SYNTAX";
        /**
         * The 1-based line the reader stopped at, where it named one.
         *
         * A file reader records the line in the refusal itself; a single form read
         * out of a string has no line to record, and this is then undefined rather
         * than a guessed 1.
         */
        line;
        constructor(message, options = {}) {
          super(message, options);
          this.line = options.line;
        }
      };
      WireError = class extends MettaError {
        static defaultCode = "ERR_METTA_WIRE";
      };
      NameError = class extends MettaError {
        static defaultCode = "ERR_METTA_NAME";
      };
      CapabilityError = class extends MettaError {
        static defaultCode = "ERR_METTA_CAPABILITY";
        /** The restricted space, when a space is what refused. */
        space;
        /** The operation that was refused. */
        operation;
        /** The capability that would have allowed it. */
        capability;
        constructor(message, options = {}) {
          super(message, options);
          this.space = options.space;
          this.operation = options.operation;
          this.capability = options.capability;
        }
      };
      PlatformCapabilityError = class extends CapabilityError {
        /** What this deployment would have to be built with, as the engine spells it. */
        requires;
        /** What stays unavailable until it is. */
        costs;
        constructor(message, options = {}) {
          super(message, options);
          this.requires = options.requires;
          this.costs = options.costs;
        }
      };
      UnsupportedError = class extends MettaError {
        static defaultCode = "ERR_METTA_UNSUPPORTED";
      };
      CastError = class extends MettaError {
        static defaultCode = "ERR_METTA_CAST";
      };
      ResourceLimitError = class extends MettaError {
        static defaultCode = "ERR_METTA_INFERENCES";
        /**
         * The bound that was exceeded, in the unit the scope declared it in.
         *
         * Undefined where the engine could not name it: a budget that expires
         * inside a NESTED query raises SWI's own resource ball, which says which
         * resource ran out and not what the number was, because the number lives in
         * the frame that installed it and that frame has already unwound. It used
         * to arrive here as 0, which reads as a bound of zero.
         */
        limit;
        constructor(message, options = {}) {
          super(message, options);
          this.limit = options.limit;
        }
      };
      InferenceLimitError = class extends ResourceLimitError {
        static defaultCode = "ERR_METTA_INFERENCES";
      };
      TimeLimitError = class extends ResourceLimitError {
        static defaultCode = "ERR_METTA_TIME";
      };
      StackLimitError = class extends ResourceLimitError {
        static defaultCode = "ERR_METTA_STACK";
      };
      RestraintError = class extends ResourceLimitError {
        static defaultCode = "ERR_METTA_RESTRAINT";
        /** `max-answers`, `subgoal-abstract` or `answer-abstract`. */
        restraint;
        /** The tabled call the engine was evaluating, as the MeTTa the program wrote. */
        call;
        constructor(message, options = {}) {
          super(message, { ...options, limit: options.bound });
          this.restraint = options.restraint;
          this.call = options.call;
        }
      };
      InterruptedError = class extends MettaError {
        static defaultCode = "ERR_METTA_INTERRUPTED";
      };
      OperationError = class extends MettaError {
        static defaultCode = "ERR_METTA_OPERATION";
        /** The MeTTa operation as the source wrote it. */
        operation;
        /** The formal's own word. */
        kind;
        /** The type it wanted. */
        expected;
        /** The value it got. */
        culprit;
        constructor(message, options = {}) {
          super(message, options);
          this.operation = options.operation;
          this.kind = options.kind;
          this.expected = options.expected;
          this.culprit = options.culprit;
        }
      };
      AssertionError = class extends MettaError {
        static defaultCode = "ERR_METTA_ASSERTION";
        /**
         * The assertion form that failed, `assert` or `test`.
         *
         * The form, not the head: `assertEqual`, `assertIncludes` and a program's
         * own assertion over answer bags all report through `assert`, and the
         * message names the head the program actually wrote.
         */
        operation;
        /** What the claim produced: a `test`'s actual value, an `assert`'s goal. */
        actual;
        /** What the source asked for, where the form carries a value to compare. */
        expected;
        /**
         * The answers expected and not produced, where the form compared answer
         * bags; undefined where it compared none, which is a different answer from
         * the empty bag, since two empty bags say the answers agree and differ only
         * in order.
         */
        missing;
        /** The answers produced and not expected, under the same convention. */
        excess;
        constructor(message, options = {}) {
          super(message, options);
          this.operation = options.operation;
          this.actual = options.actual;
          this.expected = options.expected;
          this.missing = options.missing;
          this.excess = options.excess;
        }
      };
      SourceNotFoundError = class extends MettaError {
        static defaultCode = "ERR_METTA_SOURCE";
        /** The path the engine could not open, as the program named it. */
        source;
        constructor(message, options = {}) {
          super(message, options);
          this.source = options.source;
        }
      };
      RegistrationError = class extends MettaError {
        static defaultCode = "ERR_METTA_REGISTRATION";
        /** The names to register, a declaration in the source, or a file origin for a rename. */
        requires;
        constructor(message, options = {}) {
          super(message, options);
          this.requires = options.requires;
        }
      };
      KINDS = {
        syntax: (text2, fields, carried) => new MettaSyntaxError(text2, { ...carried, line: measure(fields, "line") }),
        time_limit: (text2, fields, carried) => new TimeLimitError(text2, { ...carried, limit: measure(fields, "limit") }),
        inference_limit: (text2, fields, carried) => new InferenceLimitError(text2, { ...carried, limit: measure(fields, "limit") }),
        restraint: (text2, fields, carried) => new RestraintError(text2, {
          ...carried,
          restraint: fields["restraint"],
          bound: measure(fields, "bound"),
          call: fields["call"]
        }),
        interrupted: (text2, _fields, carried) => new InterruptedError(text2, carried),
        value: (text2, _fields, carried) => new WireError(text2, carried),
        type: (text2, _fields, carried) => new CastError(text2, carried),
        assertion: (text2, fields, carried, parts) => new AssertionError(text2, { ...carried, ...parts, operation: fields["operation"] }),
        capability: (text2, fields, carried) => new CapabilityError(text2, {
          ...carried,
          space: fields["space"],
          operation: fields["operation"],
          capability: fields["capability"]
        }),
        platform: (text2, fields, carried) => new PlatformCapabilityError(text2, {
          ...carried,
          operation: fields["operation"],
          capability: fields["capability"],
          requires: fields["requires"],
          costs: fields["costs"]
        }),
        operation: (text2, fields, carried) => new OperationError(text2, {
          ...carried,
          operation: fields["operation"],
          kind: fields["kind"],
          expected: fields["expected"],
          culprit: fields["culprit"]
        }),
        // The one refusal that says more than the engine did: the ceiling is a
        // startup setting here, so the remedy is not in the engine's own message.
        stack: (text2, fields, carried) => new StackLimitError(
          `${text2}
the term was deeper or larger than the engine's own stack; raise METTA_STACK_LIMIT (or config.configure({ stackLimit }) before the first boot), which a 32-bit WebAssembly build must still fit in its address space`,
          { ...carried, limit: measure(fields, "limit") }
        ),
        source: (text2, fields, carried) => new SourceNotFoundError(text2, { ...carried, source: fields["source"] }),
        registration: (text2, fields, carried) => new RegistrationError(text2, { ...carried, requires: fields["requires"] }),
        engine: (text2, _fields, carried) => new EngineError(text2, carried)
      };
      REFUSAL_KINDS = Object.keys(KINDS);
    }
  });

  // node_modules/tsmetta/browser/shared-FBJDR6C4.js
  function showsAs(prototype, render) {
    Object.defineProperty(prototype, /* @__PURE__ */ Symbol.for("nodejs.util.inspect.custom"), {
      value: function present() {
        return render(this);
      },
      enumerable: false,
      writable: false,
      configurable: false
    });
  }
  var init_shared_FBJDR6C4 = __esm({
    "node_modules/tsmetta/browser/shared-FBJDR6C4.js"() {
    }
  });

  // node_modules/tsmetta/browser/shared-D3ARTSHK.js
  function gather(built, arity) {
    const children = new Array(arity);
    for (let at = arity - 1; at >= 0; at -= 1) children[at] = built.pop();
    return children;
  }
  function interned(key2, make) {
    const hit = table.get(key2)?.deref();
    if (hit !== void 0) return hit;
    const made = make();
    const ref = new WeakRef(made);
    table.set(key2, ref);
    reaper.register(made, { key: key2, ref });
    return made;
  }
  function gcd(a, b) {
    let left = a < 0n ? -a : a;
    let right = b < 0n ? -b : b;
    while (right !== 0n) [left, right] = [right, left % right];
    return left === 0n ? 1n : left;
  }
  function rationalText(value) {
    return value.denominator === 1n ? String(value.numerator) : `${String(value.numerator)}r${String(value.denominator)}`;
  }
  function sym(name) {
    return interned(`s ${name}`, () => new Sym(name));
  }
  function variable(name) {
    return interned(`v ${name}`, () => new Var(name));
  }
  function space(name) {
    return interned(`p ${name}`, () => new SpaceHandle(name));
  }
  function primitiveKey(value) {
    switch (typeof value) {
      case "number":
        return Object.is(value, -0) ? "g n -0" : `g n ${String(value)}`;
      case "bigint":
        return `g i ${value.toString()}`;
      case "string":
        return `g t ${value}`;
      case "boolean":
        return `g b ${String(value)}`;
      case "symbol": {
        const registered = Symbol.keyFor(value);
        return registered === void 0 ? void 0 : `g y ${registered}`;
      }
      default:
        return void 0;
    }
  }
  function rationalAtom(value) {
    return interned(`g r ${rationalText(value)}`, () => new RationalAtom(value));
  }
  function float(value) {
    if (!Number.isSafeInteger(value) || Object.is(value, -0)) return G(value);
    return interned(`g f ${String(value)}`, () => new FloatAtom(value));
  }
  function G(value) {
    const key2 = primitiveKey(value);
    if (key2 !== void 0) return interned(key2, () => new Grounded(value));
    if (value === null || value === void 0) {
      return interned(`g z ${String(value)}`, () => new Grounded(value));
    }
    if (value instanceof Rational) return rationalAtom(value);
    const held = byReference.get(value);
    if (held !== void 0) return held;
    const made = new Grounded(value);
    byReference.set(value, made);
    return made;
  }
  function expressionHash(items) {
    let hash = Math.imul(2166136261 ^ items.length, 16777619);
    for (const item of items) {
      hash = Math.imul(hash ^ item.id >>> 0, 16777619);
      hash = Math.imul(hash ^ Math.floor(item.id / 4294967296) >>> 0, 16777619);
    }
    return hash >>> 0;
  }
  function sameItems(left, right) {
    if (left.length !== right.length) return false;
    for (let at = 0; at < left.length; at += 1) {
      if (left[at] !== right[at]) return false;
    }
    return true;
  }
  function internExpression(items) {
    const hash = expressionHash(items);
    const bucket = expressionBuckets.get(hash);
    if (bucket !== void 0) {
      for (const ref2 of bucket) {
        const held = ref2.deref();
        if (held !== void 0 && sameItems(held.items, items)) return held;
      }
    }
    const made = new Expression(items);
    const ref = new WeakRef(made);
    if (bucket === void 0) expressionBuckets.set(hash, [ref]);
    else bucket.push(ref);
    expressionCount += 1;
    expressionReaper.register(made, { hash, ref });
    return made;
  }
  function exprOf(items) {
    return internExpression(items);
  }
  function expr(...items) {
    return exprOf(items);
  }
  function toAtom(value) {
    if (!Array.isArray(value)) return lift(value);
    const built = [];
    const work = [value];
    const arities = [];
    while (work.length > 0) {
      const step = work.pop();
      if (step === CLOSE) {
        const arity = arities.pop();
        built.push(exprOf(gather(built, arity)));
        continue;
      }
      if (Array.isArray(step)) {
        const children = step;
        arities.push(children.length);
        work.push(CLOSE);
        for (let at = children.length - 1; at >= 0; at -= 1) work.push(children[at]);
        continue;
      }
      built.push(lift(step));
    }
    return built[0];
  }
  function lift(value) {
    if (value instanceof Atom) return value;
    if (value !== null && (typeof value === "object" || typeof value === "function")) {
      const carried = value[ATOM_OF];
      if (carried instanceof Atom) return carried;
      if (typeof value.then === "function") throw pending(value);
    }
    return G(value);
  }
  function pending(value) {
    const asked3 = value.description;
    const what = typeof asked3 === "string" ? `the ask ${asked3}` : "a promise";
    return new NameError(
      `${what} is still pending, so it is no term: f(x) asks and S.f(x) builds, so await it for its answers, or build the call with S to mention it`
    );
  }
  function registeredText(value) {
    const own = value.constructor;
    const render = own === void 0 ? void 0 : renderings.get(own);
    return render === void 0 ? void 0 : render(value);
  }
  function groundedText(value) {
    switch (typeof value) {
      case "string":
        return JSON.stringify(value);
      case "boolean":
        return value ? "true" : "false";
      case "bigint":
        return value.toString();
      case "number":
        return Number.isSafeInteger(value) && !Object.is(value, -0) ? String(value) : floatText(value);
      default:
        break;
    }
    if (value === null) return "(js null)";
    if (value === void 0) return "(js undefined)";
    const registered = registeredText(value);
    if (registered !== void 0) return registered;
    const named2 = value;
    return `(js ${named2.constructor?.name ?? "Object"})`;
  }
  function floatText(value) {
    if (Number.isNaN(value)) return "NaN";
    if (value === Infinity) return "inf";
    if (value === -Infinity) return "-inf";
    const text2 = Object.is(value, -0) ? "-0" : String(value);
    const sign = text2.startsWith("-") ? "-" : "";
    const body = sign === "" ? text2 : text2.slice(1);
    const exponentAt = body.indexOf("e");
    const mantissa = exponentAt < 0 ? body : body.slice(0, exponentAt);
    const written = exponentAt < 0 ? 0 : Number(body.slice(exponentAt + 1));
    const pointAt = mantissa.indexOf(".");
    const fraction = pointAt < 0 ? "" : mantissa.slice(pointAt + 1);
    const whole = pointAt < 0 ? mantissa : mantissa.slice(0, pointAt);
    const digits = `${whole}${fraction}`.replace(/^0+/, "");
    if (digits === "") return `${sign}0.0`;
    const kk = digits.length + written - fraction.length;
    const kept = digits.replace(/0+$/, "");
    if (kk - kept.length >= 0 && kk <= 16) {
      return `${sign}${kept}${"0".repeat(kk - kept.length)}.0`;
    }
    if (kk > 0 && kk <= 16) return `${sign}${kept.slice(0, kk)}.${kept.slice(kk)}`;
    if (kk > -5 && kk <= 0) return `${sign}0.${"0".repeat(-kk)}${kept}`;
    return kept.length === 1 ? `${sign}${kept}e${String(kk - 1)}` : `${sign}${kept.slice(0, 1)}.${kept.slice(1)}e${String(kk - 1)}`;
  }
  function byCodePoint(left, right) {
    let leftAt = 0;
    let rightAt = 0;
    while (leftAt < left.length && rightAt < right.length) {
      const leftPoint = left.codePointAt(leftAt);
      const rightPoint = right.codePointAt(rightAt);
      if (leftPoint !== rightPoint) return leftPoint < rightPoint ? -1 : 1;
      leftAt += leftPoint > 65535 ? 2 : 1;
      rightAt += rightPoint > 65535 ? 2 : 1;
    }
    return leftAt < left.length ? 1 : rightAt < right.length ? -1 : 0;
  }
  function termVars(atom) {
    const seen = /* @__PURE__ */ new Map();
    const work = [atom];
    while (work.length > 0) {
      const node = work.pop();
      if (node instanceof Var) {
        if (node.name !== "_" && !seen.has(node.name)) seen.set(node.name, node);
        continue;
      }
      if (node instanceof Expression) {
        for (let at = node.items.length - 1; at >= 0; at -= 1) work.push(node.items[at]);
      }
    }
    return [...seen.values()];
  }
  function mapTerm(atom, transform) {
    const built = [];
    const work = [atom];
    const arities = [];
    while (work.length > 0) {
      const step = work.pop();
      if (step === CLOSE) {
        const arity = arities.pop();
        built.push(exprOf(gather(built, arity)));
        continue;
      }
      if (step instanceof Expression) {
        arities.push(step.items.length);
        work.push(CLOSE);
        for (let at = step.items.length - 1; at >= 0; at -= 1) work.push(step.items[at]);
        continue;
      }
      built.push(transform(step));
    }
    return built[0];
  }
  var table, reaper, expressionCount, nextId, CLOSE, REFUSE_COERCION, Atom, Sym, Var, Grounded, FloatAtom, Rational, RationalAtom, NativeHandle, Expression, expressionBuckets, expressionReaper, SpaceHandle, byReference, ATOM_OF, renderings;
  var init_shared_D3ARTSHK = __esm({
    "node_modules/tsmetta/browser/shared-D3ARTSHK.js"() {
      init_shared_FBJDR6C4();
      init_shared_XO35XOXI();
      table = /* @__PURE__ */ new Map();
      reaper = new FinalizationRegistry(({ key: key2, ref }) => {
        if (table.get(key2) === ref) table.delete(key2);
      });
      expressionCount = 0;
      nextId = 1;
      CLOSE = /* @__PURE__ */ Symbol("metta.atom.close");
      REFUSE_COERCION = "an atom does not coerce; render it with String(atom) or ask the engine with m.text(atom)";
      Atom = class {
        /** A process-unique number. Keys the intern table for expressions; never semantic. */
        id;
        constructor() {
          this.id = nextId;
          nextId += 1;
        }
        toString() {
          return this.text;
        }
        toJSON() {
          return this.text;
        }
        get [Symbol.toStringTag]() {
          return `Atom(${this.text})`;
        }
        /**
         * Rendering is allowed; coercion is not.
         *
         * `String(a)` and a template literal ask for text and get it. `a + 1`,
         * `Number(a)` and `a == "f"` ask JavaScript to decide what an atom means as
         * a number or a primitive, and there is no answer to that which is not a
         * wrong one.
         */
        [Symbol.toPrimitive](hint) {
          if (hint === "string") return this.text;
          throw new UnsupportedError(REFUSE_COERCION);
        }
      };
      showsAs(Atom.prototype, (atom) => atom.text);
      Sym = class extends Atom {
        kind = "symbol";
        name;
        /** @internal Use {@link sym}, which interns. */
        constructor(name) {
          super();
          this.name = name;
          Object.freeze(this);
        }
        get text() {
          return this.name;
        }
      };
      Var = class extends Atom {
        kind = "variable";
        name;
        /** @internal Use {@link variable} or {@link fresh}. */
        constructor(name) {
          super();
          this.name = name;
          Object.freeze(this);
        }
        get text() {
          return `$${this.name}`;
        }
      };
      Grounded = class _Grounded extends Atom {
        kind = "grounded";
        value;
        /** @internal Use {@link G}. */
        constructor(value) {
          super();
          this.value = value;
          if (new.target === _Grounded) Object.freeze(this);
        }
        get text() {
          return groundedText(this.value);
        }
      };
      FloatAtom = class extends Grounded {
        /** @internal Use {@link float}. */
        constructor(value) {
          super(value);
          Object.freeze(this);
        }
        get text() {
          return floatText(this.value);
        }
      };
      Rational = class _Rational {
        /** The numerator, sign included. */
        numerator;
        /** The denominator, always positive. */
        denominator;
        constructor(numerator, denominator = 1n) {
          let top = BigInt(numerator);
          let bottom = BigInt(denominator);
          if (bottom === 0n) throw new MettaError("a rational cannot have a zero denominator");
          if (bottom < 0n) {
            top = -top;
            bottom = -bottom;
          }
          const divisor = gcd(top, bottom);
          this.numerator = top / divisor;
          this.denominator = bottom / divisor;
          Object.freeze(this);
        }
        /** The sum, exactly. */
        plus(other) {
          return new _Rational(
            this.numerator * other.denominator + other.numerator * this.denominator,
            this.denominator * other.denominator
          );
        }
        /** The product, exactly. */
        times(other) {
          return new _Rational(this.numerator * other.numerator, this.denominator * other.denominator);
        }
        /** The additive inverse. */
        negated() {
          return new _Rational(-this.numerator, this.denominator);
        }
        /** Whether two rationals are the same number. */
        equals(other) {
          return this.numerator === other.numerator && this.denominator === other.denominator;
        }
        /** The nearest `number`, for a caller that wants an inexact reading. */
        valueOf() {
          return Number(this.numerator) / Number(this.denominator);
        }
        toString() {
          return this.denominator === 1n ? String(this.numerator) : `${String(this.numerator)}/${String(this.denominator)}`;
        }
      };
      showsAs(Rational.prototype, (value) => value.toString());
      RationalAtom = class extends Grounded {
        /** @internal Use {@link G}. */
        constructor(value) {
          super(value);
          Object.freeze(this);
        }
        get text() {
          return rationalText(this.value);
        }
      };
      NativeHandle = class extends Grounded {
        /** The registry id the engine keeps the value under. */
        ident;
        /** The names this crossing gave the term's variables, first occurrence first. */
        names;
        /** The engine table that issued it. */
        owner;
        #written;
        /** @internal A handle only ever comes from an engine's decode. */
        constructor(owner, ident, names, written) {
          super(void 0);
          Object.defineProperty(this, "value", { value: this, enumerable: true });
          this.owner = owner;
          this.ident = ident;
          this.names = Object.freeze([...names]);
          this.#written = written;
          Object.freeze(this);
        }
        get text() {
          return this.#written;
        }
        /** Let the engine drop the value, with the owner's next crossing. */
        release() {
          this.owner.release(this.ident);
        }
        [Symbol.dispose]() {
          this.release();
        }
      };
      Expression = class _Expression extends Atom {
        kind = "expression";
        items;
        /** @internal Use {@link expr}. */
        constructor(items) {
          super();
          this.items = Object.freeze([...items]);
          Object.freeze(this);
        }
        get text() {
          const out = [];
          const work = [this];
          while (work.length > 0) {
            const step = work.pop();
            if (typeof step === "string") {
              out.push(step);
              continue;
            }
            if (step instanceof _Expression) {
              out.push("(");
              work.push(")");
              for (let at = step.items.length - 1; at >= 0; at -= 1) {
                work.push(step.items[at]);
                if (at > 0) work.push(" ");
              }
              continue;
            }
            out.push(step.text);
          }
          return out.join("");
        }
        /** The head, or undefined for `()`. */
        get head() {
          return this.items[0];
        }
        /** Everything after the head. */
        get args() {
          return this.items.slice(1);
        }
      };
      expressionBuckets = /* @__PURE__ */ new Map();
      expressionReaper = new FinalizationRegistry(({ hash, ref }) => {
        const bucket = expressionBuckets.get(hash);
        if (bucket === void 0) return;
        const at = bucket.indexOf(ref);
        if (at < 0) return;
        bucket.splice(at, 1);
        expressionCount -= 1;
        if (bucket.length === 0) expressionBuckets.delete(hash);
      });
      SpaceHandle = class extends Atom {
        kind = "space";
        name;
        /** @internal Use {@link space}; the constructor stays public for the wire tests. */
        constructor(name) {
          super();
          if (typeof name !== "string") {
            throw new WireError(`the p tag carries text, not ${JSON.stringify(name)}`);
          }
          this.name = name;
          Object.freeze(this);
        }
        get text() {
          return this.name;
        }
      };
      byReference = /* @__PURE__ */ new WeakMap();
      ATOM_OF = /* @__PURE__ */ Symbol("metta.atom");
      renderings = /* @__PURE__ */ new Map();
    }
  });

  // node_modules/tsmetta/browser/shared-T6ZAR3KA.js
  function wireError(message) {
    return new WireError(message);
  }
  function hostText(value) {
    if (typeof value === "string") return value;
    if (typeof value === "object" && value !== null) {
      const tagged = value;
      if (tagged.$t === "s" && typeof tagged.v === "string") return tagged.v;
    }
    throw wireError(`expected text from the engine, got ${JSON.stringify(value)}`);
  }
  function numberFromText(text2) {
    if (INTEGER_TEXT.test(text2)) return BigInt(text2);
    if (FLOAT_TEXT.test(text2)) return Number(text2);
    const infinite = INFINITY_TEXT.exec(text2);
    if (infinite !== null) return infinite.groups?.["sign"] === "-" ? -Infinity : Infinity;
    if (NAN_TEXT.test(text2)) return NaN;
    const rational = RATIONAL_TEXT.exec(text2)?.groups;
    if (rational !== void 0) {
      const exact = new Rational(BigInt(rational["numerator"]), BigInt(rational["denominator"]));
      return exact.denominator === 1n ? exact.numerator : exact;
    }
    throw wireError(`the number ${text2} is not a spelling the engine's writer produces`);
  }
  function numberToText(value) {
    if (value instanceof Rational) return rationalText(value);
    if (typeof value === "bigint") return value.toString();
    if (Number.isNaN(value)) return NAN_SPELLING;
    if (value === Infinity) return "1.0Inf";
    if (value === -Infinity) return "-1.0Inf";
    const text2 = Object.is(value, -0) ? "-0" : String(value);
    if (text2.includes(".")) return text2;
    const exponent = text2.indexOf("e");
    if (exponent >= 0) return `${text2.slice(0, exponent)}.0${text2.slice(exponent)}`;
    return `${text2}.0`;
  }
  function engineNumber(tag, payload) {
    return tag === "n" ? numberToText(payload) : payload;
  }
  function handleOfPayload(payload, context) {
    if (context.handles === void 0) {
      throw wireError(
        `the h tag carries a native engine value by reference, which only this host's own engine transport can name`
      );
    }
    const parts = hostText(payload).split("|");
    const ident = Number(parts[0]);
    const count = Number(parts[1]);
    if (!Number.isSafeInteger(ident) || !Number.isSafeInteger(count) || count < 0 || parts.length < count + 3) {
      throw wireError(`the h tag carries Id|N|Names|Text, not ${JSON.stringify(payload)}`);
    }
    const names = parts.slice(2, 2 + count);
    const written = parts.slice(2 + count).join("|");
    return context.handles.atom(ident, names, written);
  }
  function hostReference(payload, context) {
    if (context.hostValues === void 0) {
      throw wireError(
        `the o tag carries a live host value by reference, which only this host's own engine transport can name`
      );
    }
    const id = Number(hostText(payload));
    if (!Number.isInteger(id)) {
      throw wireError(`the o tag carries a host reference id, not ${JSON.stringify(payload)}`);
    }
    return context.hostValues.valueOf(id);
  }
  function atomOfToken(tag, payload, context) {
    switch (tag) {
      case "s": {
        const text2 = hostText(payload);
        if (context.knownSpaces?.has(text2) === true) return space(text2);
        return sym(text2);
      }
      case "v":
        return variable(hostText(payload));
      case "g":
        return G(hostText(payload));
      case "n":
        return numberAtom(numberFromText(hostText(payload)));
      case "b": {
        const written = hostText(payload);
        if (written !== "true" && written !== "false") {
          throw wireError(`the b tag carries true or false, not ${JSON.stringify(payload)}`);
        }
        return G(written === "true");
      }
      case "p":
        return space(hostText(payload));
      case "o":
        return G(hostReference(payload, context));
      case "h":
        return handleOfPayload(payload, context);
      default:
        throw wireError(`unknown wire tag ${JSON.stringify(tag)}`);
    }
  }
  function encodeRational(payload, context) {
    if (!(payload instanceof Rational)) {
      throw wireError(`the n tag carries a number, not ${JSON.stringify(payload)}`);
    }
    if (context.hostValues === void 0) {
      throw wireError(
        `the portable wire has no spelling for the rational ${rationalText(payload)}; only this host's own engine transport carries one`
      );
    }
    return ["n", payload];
  }
  function encodeLeaf(tag, payload, context) {
    switch (tag) {
      case "s":
      case "v":
      case "g":
        if (typeof payload !== "string") {
          throw wireError(`the ${tag} tag carries text, not ${JSON.stringify(payload)}`);
        }
        return [tag, payload];
      case "n":
        if (typeof payload === "number" || typeof payload === "bigint") return ["n", payload];
        return encodeRational(payload, context);
      case "b":
        if (typeof payload !== "boolean") {
          throw wireError(`the b tag carries a boolean, not ${JSON.stringify(payload)}`);
        }
        return ["b", payload ? "true" : "false"];
      case "p":
        if (!(payload instanceof SpaceHandle)) {
          throw wireError(`the p tag carries a SpaceHandle, not ${JSON.stringify(payload)}`);
        }
        return ["p", payload.name];
      case "o": {
        if (context.hostValues === void 0) {
          throw wireError(
            `the o tag carries a live host value by reference, which only this host's own engine transport can name`
          );
        }
        return ["o", String(context.hostValues.idFor(payload))];
      }
      case "h": {
        if (context.handles === void 0 || !(payload instanceof NativeHandle)) {
          throw wireError(
            `the h tag carries a native engine value by reference, which only this host's own engine transport can name`
          );
        }
        return ["h", context.handles.payload(payload)];
      }
      default:
        throw wireError(`unknown wire tag ${JSON.stringify(tag)}`);
    }
  }
  function countAt(tokens, at) {
    const written = tokens[at];
    const count = typeof written === "number" ? written : Number(hostText(written));
    if (!Number.isInteger(count) || count < 0) {
      throw wireError(`the e tag carries a child count, not ${JSON.stringify(written)}`);
    }
    return count;
  }
  function decodeEngine(tokens, context, provenance) {
    if (!Array.isArray(tokens)) throw wireError(`not a transport term: ${JSON.stringify(tokens)}`);
    const stream = tokens;
    if (stream.length === 2 && stream[0] !== "e") {
      const only2 = atomOfToken(stream[0], stream[1], context);
      return provenance?.length === 2 && provenance[0] === "p" && stream[0] === "s" && only2 instanceof Sym ? space(only2.name) : only2;
    }
    let aligned = provenance !== void 0 && provenance.length === stream.length;
    const root2 = [];
    const gathered = [root2];
    const waiting = [1];
    let at = 0;
    while (gathered.length > 0) {
      if (at >= stream.length) {
        throw wireError(`the transport ended inside a term: ${JSON.stringify(stream.slice(-4))}`);
      }
      const tagAt = at;
      const tag = stream[at];
      at += 1;
      let value;
      if (tag === "e") {
        const arity = countAt(stream, at);
        if (aligned) {
          try {
            aligned = provenance?.[tagAt] === "e" && countAt(provenance, tagAt + 1) === arity;
          } catch {
            aligned = false;
          }
        }
        at += 1;
        if (arity > 0) {
          gathered.push([]);
          waiting.push(arity);
          continue;
        }
        value = exprOf([]);
      } else {
        if (aligned && provenance?.[tagAt] === "e") {
          aligned = false;
        }
        value = atomOfToken(tag, stream[at], context);
        at += 1;
        if (aligned && value instanceof Sym && provenance?.[tagAt] === "p") value = space(value.name);
      }
      for (; ; ) {
        const top = gathered.length - 1;
        gathered[top].push(value);
        waiting[top] = waiting[top] - 1;
        if (waiting[top] > 0) break;
        const closed = gathered.pop();
        waiting.pop();
        if (gathered.length === 0) break;
        value = exprOf(closed);
      }
    }
    if (at !== stream.length) {
      throw wireError(`the transport carried ${String(stream.length - at)} tokens past the term`);
    }
    return root2[0];
  }
  function encodeEngine(atom, context = {}) {
    if (!(atom instanceof Expression)) {
      const leaf = wireOfLeaf(atom);
      const [tag, payload] = encodeLeaf(leaf[0], leaf[1], context);
      return [tag, engineNumber(tag, payload)];
    }
    const out = [];
    const work = [atom];
    while (work.length > 0) {
      const step = work.pop();
      if (step instanceof Expression) {
        out.push("e", step.items.length);
        for (let at = step.items.length - 1; at >= 0; at -= 1) work.push(step.items[at]);
        continue;
      }
      const leaf = wireOfLeaf(step);
      const [tag, payload] = encodeLeaf(leaf[0], leaf[1], context);
      out.push(tag, engineNumber(tag, payload));
    }
    return out;
  }
  function numberAtom(value) {
    if (typeof value === "number") return float(value);
    if (typeof value === "bigint") {
      const exact = BigInt(Number.MAX_SAFE_INTEGER);
      return value >= -exact && value <= exact ? G(Number(value)) : G(value);
    }
    return G(value);
  }
  function wireOfLeaf(atom) {
    if (atom instanceof Sym) return ["s", atom.name];
    if (atom instanceof Var) return ["v", atom.name];
    if (atom instanceof SpaceHandle) return ["p", atom];
    if (atom instanceof FloatAtom) return ["n", atom.value];
    if (atom instanceof Grounded) {
      const value = atom.value;
      switch (typeof value) {
        case "number":
          return ["n", Number.isSafeInteger(value) && !Object.is(value, -0) ? BigInt(value) : value];
        case "bigint":
          return ["n", value];
        case "string":
          return ["g", value];
        case "boolean":
          return ["b", value];
        default:
          if (value instanceof Rational) return ["n", value];
          if (atom instanceof NativeHandle) return ["h", atom];
          return ["o", value];
      }
    }
    throw wireError(`no wire tag for ${String(atom)}`);
  }
  var INTEGER_TEXT, FLOAT_TEXT, INFINITY_TEXT, RATIONAL_TEXT, NAN_TEXT, NAN_SPELLING;
  var init_shared_T6ZAR3KA = __esm({
    "node_modules/tsmetta/browser/shared-T6ZAR3KA.js"() {
      init_shared_D3ARTSHK();
      init_shared_XO35XOXI();
      INTEGER_TEXT = /^-?\d+$/;
      FLOAT_TEXT = /^-?(?:\d+\.\d+(?:[eE][-+]?\d+)?|\d+[eE][-+]?\d+)$/;
      INFINITY_TEXT = /^(?<sign>-?)1\.0Inf$/;
      RATIONAL_TEXT = /^(?<numerator>-?\d+)r(?<denominator>\d+)$/;
      NAN_TEXT = /^-?\d+\.\d+NaN$/;
      NAN_SPELLING = "1.5NaN";
    }
  });

  // node_modules/tsmetta/browser/shared-ZN4T5WZZ.js
  function renameVariables(atom, rename) {
    const seen = /* @__PURE__ */ new Map();
    return mapTerm(toAtom(atom), (leaf) => {
      if (!(leaf instanceof Var) || leaf.name === ANONYMOUS) return leaf;
      let renamed = seen.get(leaf.name);
      if (renamed === void 0) {
        renamed = variable(rename(leaf.name));
        seen.set(leaf.name, renamed);
      }
      return renamed;
    });
  }
  function alphaCanonical(atom) {
    let next = 0;
    const index = /* @__PURE__ */ new Map();
    return renameVariables(atom, (name) => {
      let spelling = index.get(name);
      if (spelling === void 0) {
        spelling = `_alpha${String(next)}`;
        next += 1;
        index.set(name, spelling);
      }
      return spelling;
    });
  }
  function alphaKey(atom) {
    return alphaCanonical(atom).text;
  }
  var ANONYMOUS;
  var init_shared_ZN4T5WZZ = __esm({
    "node_modules/tsmetta/browser/shared-ZN4T5WZZ.js"() {
      init_shared_D3ARTSHK();
      ANONYMOUS = "_";
    }
  });

  // node_modules/tsmetta/browser/index.js
  var init_browser = __esm({
    "node_modules/tsmetta/browser/index.js"() {
      init_shared_D3ARTSHK();
    }
  });

  // build/src/sources.js
  var EXAMPLES;
  var init_sources = __esm({
    "build/src/sources.js"() {
      "use strict";
      EXAMPLES = [{ "id": "tour", "opening": true, "title": "A tour of every animation", "topic": "Tour", "shows": "Every kind of step and mark in one program: a space write and a removal, a second space, &other, and a write into it, a fork whose matches judge every stored edge at once, a pruned branch and a collapse, recursion over a rest pattern, a closure, a case that tries its rows, and a state.", "source": "; Purpose: Every kind of step and mark in one program: a space write and a removal, a second space, &other, and a write into it, a fork whose matches judge every stored edge at once, a pruned branch and a collapse, recursion over a rest pattern, a closure, a case that tries its rows, and a state.\n\n; Coloured edges. A loop is an edge from a node to itself.\n(edge a a red)\n(edge b c red)\n(edge d d blue)\n\n; A list is a palindrome when its ends are equal and what lies between them is one.\n(= (pal ()) True)\n(= (pal ($x)) True)\n(= (pal ($x (:seg $middle) $x)) (pal $middle))\n\n; Draw the branches a search prunes, which a drawing otherwise leaves out.\n!(add-atom &mettagrapher (= (setting evaluation show-pruned) True))\n\n; The new edge travels from the call into the space.\n!(add-atom &self (edge e e blue))\n\n; One branch per colour, each matching that colour's loops. Every stored edge\n; is judged at once, numbered by the pattern judging it: taken, refused, or a\n; near miss, where only $x being both b and c fails. Each taken copy lands in\n; an alternative of its own, green's branch finds nothing and is pruned, and\n; collapse gathers what is left.\n!(collapse (let $c (superpose (red blue green)) (match &self (edge $x $x $c) $x)))\n\n; The edge leaves the space.\n!(remove-atom &self (edge b c red))\n\n; A second space gets a box of its own, named &other by the token bound to\n; it, and the edge &self let go is carried into it.\n!(bind! &other (new-space))\n!(add-atom &other (edge b c red))\n\n; Each firing carries the run between the ends as one value, and the rule's\n; box counts its firings.\n!(pal (l e v e l))\n\n; let fills $k inside the lambda, which captures it; the lambda then takes 5\n; into its parameter and opens onto its body.\n!(let $k 10 ((|-> ($x) (+ $x $k)) 5))\n\n; case tries its key against each row: (none 0) refuses it, (some $x) takes it.\n!(case (some 7) ((none 0) ((some $x) (+ $x 1))))\n\n; A state gets a box of its own and its first value, is named by its token,\n; then a new value replaces the old one, and a read copies it out.\n!(bind! &counter (new-state 0))\n!(change-state! &counter 5)\n!(get-state &counter)\n", "boxes": { "graph": { "width": 1452, "height": 726 }, "blocks": { "width": 1249, "height": 755 } } }, { "id": "tour-search", "title": "Judge every branch's matches at once, and prune the empty one", "topic": "Tour", "shows": "One branch per colour, each matching that colour's loops: every stored edge is judged at once, numbered by the pattern judging it, taken, refused or a near miss, where only $x being both b and c fails; green's branch finds nothing and is pruned, and collapse gathers what is left.", "source": "; Purpose: One branch per colour, each matching that colour's loops: every stored edge is judged at once, numbered by the pattern judging it, taken, refused or a near miss, where only $x being both b and c fails; green's branch finds nothing and is pruned, and collapse gathers what is left.\n\n; Coloured edges. A loop is an edge from a node to itself.\n(edge a a red)\n(edge b c red)\n(edge d d blue)\n(edge e e blue)\n\n; Draw the branches a search prunes, which a drawing otherwise leaves out.\n!(add-atom &mettagrapher (= (setting evaluation show-pruned) True))\n\n!(collapse (let $c (superpose (red blue green)) (match &self (edge $x $x $c) $x)))\n", "boxes": { "graph": { "width": 866, "height": 433 }, "blocks": { "width": 776, "height": 488 } } }, { "id": "tour-palindrome", "title": "A rest pattern carries the run between the ends", "topic": "Tour", "shows": "A list is a palindrome when its ends are equal and what lies between them is one. Each firing carries the run between the ends as one value, the end written after the gap lands where the filled instance holds it, and the rule's box counts its firings.", "source": "; Purpose: A list is a palindrome when its ends are equal and what lies between them is one. Each firing carries the run between the ends as one value, the end written after the gap lands where the filled instance holds it, and the rule's box counts its firings.\n(= (pal ()) True)\n(= (pal ($x)) True)\n(= (pal ($x (:seg $middle) $x)) (pal $middle))\n\n!(pal (l e v e l))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "tour-state", "title": "Name a state, write it and read it", "topic": "Tour", "shows": "A state gets a box of its own and its first value, and takes the name of the token bound to it; a new value then replaces the old one, and a read copies it out.", "source": "; Purpose: A state gets a box of its own and its first value, and takes the name of the token bound to it; a new value then replaces the old one, and a read copies it out.\n!(bind! &counter (new-state 0))\n!(change-state! &counter 5)\n!(get-state &counter)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "tour-other-space", "title": "Move an atom into a second space, &other", "topic": "Tour", "shows": "An edge leaves &self, a second space gets a box of its own, named &other by the token bound to it, and the edge is carried into it.", "source": "; Purpose: An edge leaves &self, a second space gets a box of its own, named &other by the token bound to it, and the edge is carried into it.\n(edge b c red)\n(edge d d blue)\n\n!(remove-atom &self (edge b c red))\n!(bind! &other (new-space))\n!(add-atom &other (edge b c red))\n!(match &other (edge $x $y red) ($x $y))\n", "boxes": { "graph": { "width": 893, "height": 447 }, "blocks": { "width": 743, "height": 470 } } }, { "id": "factorial", "opening": true, "title": "Factorial: recursive substitution", "topic": "Equations", "shows": "Recursive rules, copied bindings and parent-before-child replacement.", "source": "; Purpose: Recursive rules, copied bindings and parent-before-child replacement.\n(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)\n", "boxes": { "graph": { "width": 897, "height": 449 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "pattern-equation", "opening": true, "title": "Deconstruct and rebuild a pattern", "topic": "Equations", "shows": "Whole expressions bind to nested patterns and move to different argument positions.", "source": "; Purpose: Whole expressions bind to nested patterns and move to different argument positions.\n(= (swap (pair $a $b)) (pair $b $a))\n!(swap (pair left right))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "join", "opening": true, "title": "Join two relations", "topic": "Matching", "shows": "Each match copies the stored fact it takes onto its pattern and fills its template from what the pattern binds, so the inner match asks about bob.", "source": "; Purpose: Each match copies the stored fact it takes onto its pattern and fills its template from what the pattern binds, so the inner match asks about bob.\n(parent tom bob)\n(parent bob ann)\n!(match &self (parent tom $x) (match &self (parent $x $y) $y))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "let-star", "opening": true, "title": "Sequential and pattern bindings", "topic": "Bindings and control", "shows": "Let* fires its definition as a rule, a let for its first pair around a let* of the rest; case tries its key against each row in turn and takes it into the pattern of the first that matches.", "source": "; Purpose: Compare sequential bindings with bindings from a selected pattern:\n; let* fires its definition as a rule, a let per pair; case tries its key\n; against each row in turn, and the first row refuses it.\n!(let* (($x 3) ($y (* $x 4))) (+ $x $y))\n!(case (some 7) ((none 0) ((some $x) (+ $x 1))))\n", "boxes": { "graph": { "width": 1059, "height": 530 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "collapse", "opening": true, "title": "Generate, prune and collect answers", "topic": "Many answers", "shows": "Alternatives split, an empty branch disappears, and collapse collects the stream.", "source": "; Purpose: Alternatives split, an empty branch disappears, and collapse collects the stream.\n(= (upto $k $n)\n   (if (< $k $n)\n       (superpose ($k (upto (+ $k 1) $n)))\n       (empty)))\n\n!(upto 1 4)\n!(collapse (upto 1 4))\n", "boxes": { "graph": { "width": 1064, "height": 532 }, "blocks": { "width": 906, "height": 562 } } }, { "id": "two-spaces", "opening": true, "title": "Write, query and evaluate in another space", "topic": "Spaces", "shows": "Space creation, writes, removals and evaluation in a different context.", "source": "; Purpose: Space creation, writes, removals and evaluation in a different context.\n(item home)\n!(bind! &store (new-space))\n!(add-atom &store (item away))\n!(match &store (item $x) $x)\n!(add-atom &store (= (double $x) (* 2 $x)))\n!(evalc (double 7) &store)\n!(remove-atom &store (item away))\n!(match &self (item $x) $x)\n", "boxes": { "graph": { "width": 1054, "height": 527 }, "blocks": { "width": 880, "height": 547 } } }, { "id": "fold", "opening": true, "title": "Map a closure, then fold its values", "topic": "Lists and functions", "shows": "A closure captures a value and, applied, takes its argument into its parameter and opens onto its body; map-atom and foldl-atom fire their definitions as rules, one item at a time.", "source": "; Purpose: A closure captures a value and, applied, takes its argument into its\n; parameter and opens onto its body; map-atom and foldl-atom fire their\n; definitions as rules, one item at a time.\n!(let $offset 10\n   (let $f (|-> ($x) (+ $x $offset))\n     (+ ($f 0)\n        (foldl-atom (map-atom (1 2 3) $f)\n          0 $sum $x (+ $sum $x)))))\n", "boxes": { "graph": { "width": 1425, "height": 713 }, "blocks": { "width": 1234, "height": 741 } } }, { "id": "runtime", "opening": true, "title": "Types, state and handled errors", "topic": "Runtime values", "shows": "Grounded calls return type information, state values and a caught refusal.", "source": "; Purpose: Grounded calls return type information, state values and a caught refusal.\n(: apple Fruit)\n!(get-type apple)\n!(get-metatype (pair 1 2))\n!(let $cell (new-state 1)\n   (let $_ (change-state! $cell 2) (get-state $cell)))\n!(let $result (catch (car-atom $unbound))\n   (if-error $result refused answered))\n", "boxes": { "graph": { "width": 1563, "height": 782 }, "blocks": { "width": 1171, "height": 709 } } }, { "id": "subset-sum", "title": "Search every selection for a target sum", "topic": "Many answers", "shows": "gen-bin-list offers every selection of the numbers at once, and test-solution keeps the one whose numbers sum to the target and prunes every other with empty.", "source": '; Purpose: gen-bin-list offers every selection of the numbers at once, and test-solution keeps the one whose numbers sum to the target and prunes every other with empty.\n; Adapted from the metta-lang.dev tutorial "Free variables and nondeterminism again, recursively",\n; https://metta-lang.dev/docs/learn/tutorials/eval_intro/recursion_vars.html\n; The task has three numbers rather than four, so eight selections are searched rather than sixteen; 3 + 17 = 20 is still the only one.\n\n; random bit\n(= (bin) 0)\n(= (bin) 1)\n; binary list with the same number of elements\n(= (gen-bin-list ()) ())\n(= (gen-bin-list (:: $x $xs))\n   (:: (bin) (gen-bin-list $xs))\n)\n; sum of products of elements of two lists\n(= (scalar-product () ()) 0)\n(= (scalar-product (:: $x $xs) (:: $y $ys))\n   (+ (* $x $y) (scalar-product $xs $ys))\n)\n; check the candidate solution\n(= (test-solution $numbers $solution $target-sum)\n   (if (== (scalar-product $numbers $solution)\n           $target-sum)\n       $solution\n       (empty)\n   )\n)\n; task\n(= (task) (:: 3 (:: 10 (:: 17 ()))))\n! (test-solution (task) (gen-bin-list (task)) 20)\n', "boxes": { "graph": { "width": 1734, "height": 867 }, "blocks": { "width": 1509, "height": 902 } } }, { "id": "stdlib-reading-forms", "title": "Complete or still being typed", "topic": "Atoms and reading", "shows": "Read complete and incomplete forms, including parentheses inside strings.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch03-atoms-and-expressions/06-reading_forms.metta", "forms": [0, 1, 4, 8], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": '; Purpose: Read complete and incomplete forms, including parentheses inside strings.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch03-atoms-and-expressions/06-reading_forms.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(parse-command "(f a)")\n!(parse-command "(f a")\n!(parse-command "")\n!(parse-command "(f \\"a)b\\")")\n', "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-reading-forms-native", "title": "Read text into an atom", "topic": "Atoms and reading", "shows": "Parse a number, symbol or expression and inspect its written form.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch03-atoms-and-expressions/06-reading_forms.metta", "forms": [13, 14, 15, 16], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values. The lib_he compatibility import is omitted to use the engine prelude." }, "source": '; Purpose: Parse a number, symbol or expression and inspect its written form.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch03-atoms-and-expressions/06-reading_forms.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values. The lib_he compatibility import is omitted to use the engine prelude.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(repr (sread "(f a)"))\n!(repr (sread "hello"))\n!(repr (sread "42"))\n!(repr (sread "(f \\"a)b\\")"))\n', "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-reader-tokens", "title": "Teach the reader a token", "topic": "Atoms and reading", "shows": "Register pixel and percentage tokens, replace a constructor and remove the token classes.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-07-tokens-and-the-reader/01-reader-tokens.metta", "forms": [0, 1, 2, 3, 7, 8, 9, 10, 11, 12, 15, 16, 17], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": '; Purpose: Register pixel and percentage tokens, replace a constructor and remove the token classes.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-07-tokens-and-the-reader/01-reader-tokens.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(repr (parse "12px"))\n!(register-token! "[0-9]+px" Pixels)\n!(repr (parse "12px"))\n!(repr (parse "(width 12px)"))\n!(register-token! "[0-9]+%" Percent)\n!(repr (parse "(size 50% 12px)"))\n!(register-token! "[0-9]+px" Device)\n!(repr (parse "12px"))\n!(unregister-token! "[0-9]+px")\n!(repr (parse "12px"))\n!(unregister-token! "[0-9]+%")\n!(repr (parse "50%"))\n!(repr (catch (register-token! 12 Pixels)))\n', "boxes": { "graph": { "width": 811, "height": 406 }, "blocks": { "width": 820, "height": 511 } } }, { "id": "stdlib-callquoteevalreduce", "title": "Call, quote, evaluate and reduce", "topic": "Binding and evaluation", "shows": "Create a recursive function at runtime and compare the evaluator doors that call it.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-02-metta-written-in-metta/01-callquoteevalreduce.metta", "forms": [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 12], "adaptation": "The runtime definition and evaluator comparisons are retained; calls to fib use two instead of five so each comparison fits the same visual sequence. Test wrappers are removed to show the returned values." }, "source": "; Purpose: Create a recursive function at runtime and compare the evaluator doors that call it.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-02-metta-written-in-metta/01-callquoteevalreduce.metta\n; The runtime definition and evaluator comparisons are retained; calls to fib use two instead of five so each comparison fits the same visual sequence. Test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (before-call)\n   (call-before (call (fib 2))))\n(= (before-quote)\n   (quote-before (quote (fib 2))))\n(= (before-eval)\n   (eval-before (eval (fib 2))))\n(= (before-reduce)\n   (reduce-before (reduce (fib 2))))\n(= (compilefib)\n   (let $temp (add-atom &self (= (fib $N)\n                                 (if (< $N 2)\n                                     $N\n                                     (+ (fib (- $N 1)) ;remark: these inside are\n                                        (fib (- $N 2)))))) ;mapped to direct calls once add-atom happens\n    ((within (fib 2)) ;but these are not since when compilefib is compiled, it was not yet executed to compile fib\n     (call-within (call (fib 2)))\n     (quote-within (quote (fib 2)))\n     (eval-within (eval (fib 2)))\n     (reduce-within (reduce (fib 2))))))\n!(compilefib)\n(= (after-call)\n   (call-after (call (fib 2))))\n(= (after-quote)\n   (quote-after (quote (fib 2))))\n(= (after-eval)\n   (eval-after (eval (fib 2))))\n(= (after-reduce)\n   (reduce-after (reduce (fib 2))))\n!((after-call) (after-quote) (after-eval) (after-reduce))\n", "boxes": { "graph": { "width": 1835, "height": 918 }, "blocks": { "width": 1731, "height": 1037 } } }, { "id": "stdlib-minimal-metta", "title": "Carry values with their bindings", "topic": "Binding and evaluation", "shows": "Collect alternative matches together with each branch's variable bindings, then restore them.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-02-metta-written-in-metta/04-minimal_metta.metta", "forms": [0, 2, 18, 19, 21], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Collect alternative matches together with each branch's variable bindings, then restore them.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-02-metta-written-in-metta/04-minimal_metta.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(import! &self (library minimal_metta_lib))\n!(function (chain (+ 1 2) $x (return $x)))\n!(add-atom &self (edge a b))\n!(add-atom &self (edge a c))\n!(collapse (chain (collapse-bind (match &self (edge a $y) (found $y))) $rows (superpose-bind $rows)))\n", "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1672 } } }, { "id": "stdlib-nop", "title": "Do nothing", "topic": "Binding and evaluation", "shows": "Observe the unit answer from nop.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-03-let-and-sequencing/11-nop.metta", "forms": [0], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Observe the unit answer from nop.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-03-let-and-sequencing/11-nop.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(nop)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-interpret-and-metta-thread", "title": "Evaluate to a fixed point", "topic": "Binding and evaluation", "shows": "Run a typed doubling function through metta-thread.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-02-metta-written-in-metta/12-interpret_and_metta_thread.metta", "forms": [0, 1, 4], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Run a typed doubling function through metta-thread.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-02-metta-written-in-metta/12-interpret_and_metta_thread.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(: twice (-> Number Number))\n(= (twice $x) (* 2 $x))\n!(metta-thread (twice 5) %Undefined% &self)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-he-quoting-native", "title": "Hold syntax, then evaluate it", "topic": "Binding and evaluation", "shows": "Compare quoting, unquoting and equality of unevaluated expressions.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-02-metta-written-in-metta/07-he_quoting.metta", "forms": [1, 2, 3, 4, 5, 6], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values. The lib_he compatibility import is omitted to use the engine prelude." }, "source": "; Purpose: Compare quoting, unquoting and equality of unevaluated expressions.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-02-metta-written-in-metta/07-he_quoting.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values. The lib_he compatibility import is omitted to use the engine prelude.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(quote (+ 1 2))\n!(eval (+ 1 2))\n!(unquote (quote (+ 1 2)))\n!(repr (unquote 42))\n!(noreduce-eq (+ 1 2) (+ 1 2))\n!(noreduce-eq (+ 1 2) 3)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-walrus", "title": "Name a guarded intermediate value", "topic": "Binding and evaluation", "shows": "Compute an integer half once and choose a result from its range.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-03-let-and-sequencing/09-walrus.metta", "forms": [2, 3], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Compute an integer half once and choose a result from its range.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-03-let-and-sequencing/09-walrus.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (guarded-half $n)\n   (let* (($half (floor-div $n 2)))\n     (if (< $half 10) $half nope)))\n!(guarded-half 8)\n", "boxes": { "graph": { "width": 1145, "height": 573 }, "blocks": { "width": 828, "height": 517 } } }, { "id": "stdlib-he-atomspace-native", "title": "Read a type in its own space", "topic": "Binding and evaluation", "shows": "Resolve a declared atom's type against the space that holds its declaration.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-02-metta-written-in-metta/08-he_atomspace.metta", "forms": [6, 7], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values. The lib_he compatibility import is omitted to use the engine prelude." }, "source": "; Purpose: Resolve a declared atom's type against the space that holds its declaration.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-02-metta-written-in-metta/08-he_atomspace.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values. The lib_he compatibility import is omitted to use the engine prelude.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(: a A)\n!(get-type-space &self a)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-metta4-prog", "title": "Return the first, run the rest", "topic": "Binding and evaluation", "shows": "Sequence three values while retaining the first answer.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-03-let-and-sequencing/05-metta4_prog.metta", "forms": [1], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Sequence three values while retaining the first answer.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-03-let-and-sequencing/05-metta4_prog.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(prog1 1 2 3)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-sealed", "title": "Seal the visible variables", "topic": "Binding and evaluation", "shows": "Evaluate a value with an explicit empty set of escaping variables.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-03-let-and-sequencing/08-sealed.metta", "forms": [3], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Evaluate a value with an explicit empty set of escaping variables.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-03-let-and-sequencing/08-sealed.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(sealed () 42)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-he-types-native", "title": "Types as data", "topic": "Binding and evaluation", "shows": "Recognise arrow types, cast declared atoms and compare type descriptions.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-02-metta-written-in-metta/09-he_types.metta", "forms": [1, 2, 3, 4, 5, 6, 10], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values. The lib_he compatibility import is omitted to use the engine prelude." }, "source": `; Purpose: Recognise arrow types, cast declared atoms and compare type descriptions.
; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-02-metta-written-in-metta/09-he_types.metta
; Selected corpus questions and their definitions; test wrappers are removed to show the returned values. The lib_he compatibility import is omitted to use the engine prelude.
; Generated by npm run examples:select; edit examples/corpus.json.

!(is-function (-> Atom Atom))
!(is-function Atom)
(: type1 Type)
(: A type1)
!(type-cast A type1 &self)
!(type-cast 1 type1 &self)
!(match-types Atom Atom "Matched!" "Didn't match")
`, "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-he-evaluation-native", "title": "Visit each expression element", "topic": "Binding and evaluation", "shows": "Apply println! to each item and collect the effect answers.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-02-metta-written-in-metta/06-he_evaluation.metta", "forms": [5], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values. The lib_he compatibility import is omitted to use the engine prelude." }, "source": "; Purpose: Apply println! to each item and collect the effect answers.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-02-metta-written-in-metta/06-he_evaluation.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values. The lib_he compatibility import is omitted to use the engine prelude.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(for-each-in-atom (1 3 5 62 2 5) println!)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-boolean-domain", "title": "Boolean domains", "topic": "Booleans", "shows": "Observe how non-Boolean inputs constrain or and xor.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-01-if-and-booleans/11-boolean_domain.metta", "forms": [3, 5], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Observe how non-Boolean inputs constrain or and xor.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-01-if-and-booleans/11-boolean_domain.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(collapse (or a b))\n!(collapse (xor a b))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 456 } } }, { "id": "stdlib-implication-and-unifiability", "title": "Implication and term identity", "topic": "Booleans", "shows": "Evaluate implication and branch on identical terms containing a shared variable.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-01-if-and-booleans/12-implication_and_unifiability.metta", "forms": [2, 17], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Evaluate implication and branch on identical terms containing a shared variable.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-01-if-and-booleans/12-implication_and_unifiability.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(implies True True)\n!(if-equal2 (f $x) (f $x) same different)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-and-then-or-else", "title": "Short-circuit with variables", "topic": "Booleans", "shows": "Carry logical choices through and-then and or-else.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-01-if-and-booleans/10-and_then_or_else.metta", "forms": [6, 13, 18], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Carry logical choices through and-then and or-else.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-01-if-and-booleans/10-and_then_or_else.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(bind! &ran (new-space))\n!(bind! &ran2 (new-space))\n!(collapse (if (and-then (or-else $p True) $q) ($p $q)))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-casecomputed", "title": "Compute a branch table", "topic": "Branches", "shows": "Construct a case table and select the matching branch.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-02-case/05-casecomputed.metta", "forms": [0, 3, 4], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Construct a case table and select the matching branch.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-02-case/05-casecomputed.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (switch $value $cases) (case $value $cases))\n(= (numbered-cases) (cons-atom (1 one) ((2 two))))\n!(switch 1 (numbered-cases))\n", "boxes": { "graph": { "width": 854, "height": 427 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-lambda", "title": "Apply a lambda across a list", "topic": "Collections", "shows": "Pass an explicit lambda to maplist and draw every returned value.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-01-atoms-lists-and-folds/05-lambda.metta", "forms": [0, 1, 6], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Pass an explicit lambda to maplist and draw every returned value.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-01-atoms-lists-and-folds/05-lambda.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(: apply (-> Atom %Undefined% %Undefined%))\n(= (apply (lambda $var $body) $arg)\n   (eval (let $var $arg $body)))\n!(maplist (|-> ($a) (+ 1 $a)) (1 2 3))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 456 } } }, { "id": "stdlib-swi-term-doors", "title": "Atoms through the host term interface", "topic": "Collections", "shows": "Split and join atom names, copy shared variables, test grounding and inspect a term hash.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-01-atoms-lists-and-folds/17-swi_term_doors.metta", "forms": [4, 10, 15, 17, 20], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Split and join atom names, copy shared variables, test grounding and inspect a term hash.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-01-atoms-lists-and-folds/17-swi_term_doors.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(atom_concat (car-atom (atom_chars abc)) bc)\n!(let ($p $q) (copy_term ($x $x)) (=? $p $q))\n!(is-ground (foo 1))\n!(let $h (term_hash (foo $x)) (is-var $h))\n!(pretty-atom 1)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-queue-fold", "title": "Build a queue with a fold", "topic": "Collections", "shows": "Fold three items into the queue used by the tile-puzzle search.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch22-a-reasoner-you-can-serve/22-03-search/02-tilepuzzle.metta", "forms": [24], "adaptation": "The search's foldl/enqueue/empty-queue composition is applied to three visible items instead of enumerating all 181440 puzzle boards." }, "source": "; Purpose: Fold three items into the queue used by the tile-puzzle search.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch22-a-reasoner-you-can-serve/22-03-search/02-tilepuzzle.metta\n; The search's foldl/enqueue/empty-queue composition is applied to three visible items instead of enumerating all 181440 puzzle boards.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(import! &self (library lib_datastructures))\n!(foldl enqueue (a b c) (empty-queue))\n", "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1677 } } }, { "id": "stdlib-iteration", "title": "Carry a sum through iteration", "topic": "Collections", "shows": "Follow the iteration state and take its last component as the answer.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-01-atoms-lists-and-folds/13-patrick_iterate_quad.metta", "forms": [0, 1, 2, 3], "adaptation": "The definitions are unchanged; the quadratic workload's size is reduced from 1000 to four for a drawable sequence." }, "source": "; Purpose: Follow the iteration state and take its last component as the answer.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-01-atoms-lists-and-folds/13-patrick_iterate_quad.metta\n; The definitions are unchanged; the quadratic workload's size is reduced from 1000 to four for a drawable sequence.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(import! &self (library lib_patrick))\n(= (quad-step $dummy ($t $i $sum))\n   (if (== $i $t)\n       ( (+ $t 1) 1 (+ $sum (* $t $i)) )\n       ( $t (+ $i 1) (+ $sum (* $t $i)) )))\n(= (quad-sum $n)\n   (last (iterate 0 (/ (* $n (+ $n 1)) 2) (1 1 0) quad-step)))\n!(quad-sum 4)\n", "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1623 } } }, { "id": "stdlib-decons-and-substitution", "title": "Deconstruct and substitute", "topic": "Collections", "shows": "Compare two expression destructors and substitute through an atom.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-01-atoms-lists-and-folds/19-decons_and_substitution.metta", "forms": [4, 11], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Compare two expression destructors and substitute through an atom.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-01-atoms-lists-and-folds/19-decons_and_substitution.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(== (decons (a b c)) (decons-atom (a b c)))\n!(atom-subst 1 $x (foo bar))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-if-decons-expr", "title": "Destructure a written expression", "topic": "Collections", "shows": "Read the head and tail of syntax without first evaluating that syntax.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-01-atoms-lists-and-folds/16-if_decons_expr.metta", "forms": [3], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Read the head and tail of syntax without first evaluating that syntax.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-01-atoms-lists-and-folds/16-if_decons_expr.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(if-decons-expr (+ 1 2) $h $t $t fallback)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-atomops", "title": "Expression access and wrong kinds", "topic": "Collections", "shows": "Read expression elements, then observe empty answers when list operations receive a number.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-01-atoms-lists-and-folds/07-atomops.metta", "forms": [0, 1, 2, 3, 4, 5, 7, 8, 11, 12, 13, 14, 15, 16, 17], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Read expression elements, then observe empty answers when list operations receive a number.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-01-atoms-lists-and-folds/07-atomops.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(cons-atom 0 (1 2 3))\n!(car-atom (1 2 3))\n!(cdr-atom (1 2 3))\n!(index-atom (1 2 3) 1)\n!(id 5)\n!(=alpha (Father $X) (Father $Y))\n!(first-from-pair (A B))\n!(second-from-pair (A B))\n!(size-atom 5)\n!(sort-atom 5)\n!(unique-atom 5)\n!(alpha-unique-atom 5)\n!(min-atom 5)\n!(max-atom 5)\n!(intersection-atom 5 (a))\n", "boxes": { "graph": { "width": 805, "height": 403 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-alpha-member", "title": "Membership up to variable names", "topic": "Collections", "shows": "Test membership while treating a consistent variable renaming as equivalent.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-01-atoms-lists-and-folds/08-alpha_member.metta", "forms": [22], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Test membership while treating a consistent variable renaming as equivalent.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-01-atoms-lists-and-folds/08-alpha_member.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(let*\n    (\n        ($pat (hi name boss))\n        ($dummy1 (println! (pattern:- $pat)))\n        ($bool (is-alpha-member $new $pat))\n        ($dummy2 (println! (is member:- $bool in pattern:- $pat)))\n    )\n    ()\n)\n", "boxes": { "graph": { "width": 1947, "height": 974 }, "blocks": { "width": 1668, "height": 987 } } }, { "id": "stdlib-multiset-operations", "title": "Multisets retain multiplicity", "topic": "Collections", "shows": "Union two bags and subtract individual occurrences.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-01-atoms-lists-and-folds/10-multiset_operations.metta", "forms": [1, 6], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Union two bags and subtract individual occurrences.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-01-atoms-lists-and-folds/10-multiset_operations.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(union-atom (a b b c) (b c c d))\n!(subtraction-atom (a a a) (a))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-patrick", "title": "Name a whole pattern and its parts", "topic": "Collections", "shows": "Reverse the whole matched list while retaining the tail bound by the same pattern.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-01-atoms-lists-and-folds/11-patrick.metta", "forms": [0, 1, 2], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Reverse the whole matched list while retaining the tail bound by the same pattern.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-01-atoms-lists-and-folds/11-patrick.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(import! &self (library lib_patrick))\n(= (mirror $A)\n   (let $A (@ $L (cons $head $tail))\n        (append (reverse $L) $tail)))\n!(mirror (h a n n e s))\n", "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1624 } } }, { "id": "stdlib-sorting-and-deduplication", "title": "Sort and keep distinct answers", "topic": "Collections", "shows": "Compare sorting, stable deduplication, exclusion and unique answer streams.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-01-atoms-lists-and-folds/18-sorting_and_deduplication.metta", "forms": [3, 7, 10, 13, 14], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Compare sorting, stable deduplication, exclusion and unique answer streams.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-01-atoms-lists-and-folds/18-sorting_and_deduplication.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(sort ())\n!(list_to_set ())\n!(exclude-item 1 (1 1 1))\n!(collapse (alpha-unique (superpose (1 2 1 3))))\n!(collapse (unique (superpose (1 2 1 3))))\n", "boxes": { "graph": { "width": 926, "height": 463 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-holfunctions", "title": "Templates for folds and filters", "topic": "Collections", "shows": "Bind a fresh accumulator and item at every fold step, then filter a sequence.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-01-atoms-lists-and-folds/02-holfunctions.metta", "forms": [0, 2, 9, 11], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Bind a fresh accumulator and item at every fold step, then filter a sequence.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-01-atoms-lists-and-folds/02-holfunctions.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (f1a)\n   (foldl-atom (1 2 3 4) 0 $acc $x (+ $acc $x)))\n(= (f3a)\n   (filter-atom (1 2 3 4 5) $x (> $x 3)))\n!(f1a)\n!(f3a)\n", "boxes": { "graph": { "width": 1415, "height": 708 }, "blocks": { "width": 785, "height": 493 } } }, { "id": "stdlib-lib-roman-pair-helpers", "title": "Transform one half of a pair", "topic": "Collections", "shows": "Apply a function to the first element while carrying the second through unchanged.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-01-atoms-lists-and-folds/14-lib_roman_pair_helpers.metta", "forms": [0, 1, 2], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Apply a function to the first element while carrying the second through unchanged.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-01-atoms-lists-and-folds/14-lib_roman_pair_helpers.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(import! &self (library lib_roman))\n(= (inc $x) (+ $x 1))\n!(first inc (1 9))\n", "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1686 } } }, { "id": "stdlib-thin-forms", "title": "Control a stream of answers", "topic": "Control flow", "shows": "Observe no answers, atomic branches, elapsed values, locks and an inline Prolog goal.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch17-concurrency-and-the-loop/04-thin_forms.metta", "forms": [0, 9, 10, 11, 15, 20, 24, 29], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Observe no answers, atomic branches, elapsed values, locks and an inline Prolog goal.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch17-concurrency-and-the-loop/04-thin_forms.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(test-no-answer (superpose ()))\n(= (tx-three) 1)\n(= (tx-three) 2)\n(= (tx-three) 3)\n!(collapse (atomically (tx-three)))\n!(let ($v $s) (elapsed (+ 1 2)) $v)\n!(with_mutex thin-lock-a (+ 1 2))\n!(progn (translatePredicate (msort (3 1 2) $s)) $s)\n" }, { "id": "stdlib-super", "title": "Delegate to an inherited definition", "topic": "Custom spaces", "shows": "Override a function in another space and use super to reach its inherited body.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch19-spaces-backed-by-anything/19-01-spaces-of-your-own/04-super.metta", "forms": [0, 1, 2, 3, 4, 5], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Override a function in another space and use super to reach its inherited body.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch19-spaces-backed-by-anything/19-01-spaces-of-your-own/04-super.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (store $atom) (stored $atom))\n!(bind! &guarded (new-space))\n!(add-atom &guarded (= (store $atom)\n                       (if (== $atom bad) refused (super (store $atom)))))\n!(evalc (store good) &guarded)\n!(evalc (store bad) &guarded)\n!(store bad)\n", "boxes": { "graph": { "width": 1201, "height": 601 }, "blocks": { "width": 1044, "height": 629 } } }, { "id": "stdlib-restricted-spaces", "title": "Grant access to bundled files", "topic": "Custom spaces", "shows": "Evaluate in restricted spaces and grant file access to the browser's virtual runtime tree.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch19-spaces-backed-by-anything/19-01-spaces-of-your-own/02-restricted_spaces.metta", "forms": [0, 1, 2, 4, 5], "adaptation": "The restricted-space comparison uses an installed virtual runtime file instead of a corpus checkout path." }, "source": `; Purpose: Evaluate in restricted spaces and grant file access to the browser's virtual runtime tree.
; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch19-spaces-backed-by-anything/19-01-spaces-of-your-own/02-restricted_spaces.metta
; The restricted-space comparison uses an installed virtual runtime file instead of a corpus checkout path.
; Generated by npm run examples:select; edit examples/corpus.json.

!(new-space &locked (restricted))
!(add-atom &locked (= (double $x) (* $x 2)))
!(evalc (double 21) &locked)
!(new-space &reader (restricted (grants file)))
!(evalc (exists_file "/metta/lib/lib_he/lib.metta") &reader)
`, "boxes": { "graph": { "width": 851, "height": 426 }, "blocks": { "width": 929, "height": 575 } } }, { "id": "stdlib-evalc", "title": "Observe the current evaluation space", "topic": "Custom spaces", "shows": "Define different meanings in separate spaces and inspect the active context.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch19-spaces-backed-by-anything/19-01-spaces-of-your-own/05-evalc.metta", "forms": [0, 1, 2, 8], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Define different meanings in separate spaces and inspect the active context.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch19-spaces-backed-by-anything/19-01-spaces-of-your-own/05-evalc.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(bind! &metric (new-space))\n!(add-atom &metric (= (distance $x) (* $x 1000)))\n(= (distance $x) (* $x 5280))\n!(context-space)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-testing-lib", "title": "Assertions over generated values", "topic": "Data and libraries", "shows": "Check generated terms while preserving their variables and unevaluated structure.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-03-the-shipped-libraries/43-testing_lib.metta", "forms": [0, 1, 29, 35], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Check generated terms while preserving their variables and unevaluated structure.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-03-the-shipped-libraries/43-testing_lib.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(import! &self (library lib_combinatorics))\n!(import! &self (library lib_testing))\n!(forall (index-atom ((row $x $x)) 0)\n   (|-> ($value) (test (=alpha $value (row $y $y)) True)))\n!(size-atom (once (index-atom (quote ((+ 1 2))) 0)))\n", "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1697 } } }, { "id": "stdlib-documentation-as-data", "title": "Documentation is queryable data", "topic": "Data and libraries", "shows": "Inspect documented and undocumented names and retrieve a declaration's documentation.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-03-the-shipped-libraries/10-documentation_as_data.metta", "forms": [0, 1, 2, 4, 5, 6, 7, 8, 11, 18], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": `; Purpose: Inspect documented and undocumented names and retrieve a declaration's documentation.
; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-03-the-shipped-libraries/10-documentation_as_data.metta
; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.
; Generated by npm run examples:select; edit examples/corpus.json.

(@doc twice
      (@desc "Doubles a number")
      (@params ((@param "the number")))
      (@return "twice it"))
(: twice (-> Number Number))
(= (twice $x) (* 2 $x))
!(let $names (collapse (defined-name)) (repr (sort-atom $names)))
!(let $names (collapse (documented)) (repr $names))
!(let $names (collapse (undocumented-space &self)) (repr $names))
!(let $names (collapse (documented-space &self)) (repr $names))
!(add-atom &empty (= (f $x) $x))
!(get-doc-space &self twice)
!(help! twice)
`, "boxes": { "graph": { "width": 1086, "height": 543 }, "blocks": { "width": 1037, "height": 633 } } }, { "id": "stdlib-text-lib", "title": "Format and sort text", "topic": "Data and libraries", "shows": "Substitute values into text and order a collection of strings.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-03-the-shipped-libraries/03-text_lib.metta", "forms": [0, 23, 24, 25], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": '; Purpose: Substitute values into text and order a collection of strings.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-03-the-shipped-libraries/03-text_lib.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(import! &self (library lib_string))\n!(format-args "Probability of {} is {}%" (head 50))\n!(format-args "{} and {}" ("only"))\n!(sort-strings ("pear" "apple" "fig"))\n', "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1672 } } }, { "id": "stdlib-doc-lib", "title": "Read native documentation", "topic": "Data and libraries", "shows": "Query one function's documentation and enumerate names without documentation.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-03-the-shipped-libraries/08-doc_lib.metta", "forms": [1, 2, 3, 4, 5, 9], "adaptation": "Native get-doc and undocumented are already available; the optional lib_doc import is omitted." }, "source": `; Purpose: Query one function's documentation and enumerate names without documentation.
; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-03-the-shipped-libraries/08-doc_lib.metta
; Native get-doc and undocumented are already available; the optional lib_doc import is omitted.
; Generated by npm run examples:select; edit examples/corpus.json.

(@doc greet (@desc "Greets somebody by name"))
(= (greet $who) $who)
(@doc add-two
      (@desc "Adds two numbers")
      (@params ((@param "the first") (@param "the second")))
      (@return "their sum"))
(= (add-two $a $b) (+ $a $b))
!(get-doc greet)
!(collapse (undocumented))
`, "boxes": { "graph": { "width": 756, "height": 378 }, "blocks": { "width": 1123, "height": 680 } } }, { "id": "stdlib-reflect-lib", "title": "Read the operation catalog", "topic": "Data and libraries", "shows": "Check that a known language form occurs in the engine's reflected builtin vocabulary.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch08-data/08-03-the-shipped-libraries/14-reflect_lib.metta", "forms": [0, 18], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Check that a known language form occurs in the engine's reflected builtin vocabulary.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch08-data/08-03-the-shipped-libraries/14-reflect_lib.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(import! &self (library lib_reflect))\n!(is-member let (collapse (builtins)))\n", "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1665 } } }, { "id": "stdlib-single-answer", "title": "An empty expression is one answer", "topic": "Equations and rewriting", "shows": "Request one reduction of an explicitly held empty expression.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-01-an-equation-is-a-rewrite/11-single_answer.metta", "forms": [5], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Request one reduction of an explicitly held empty expression.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-01-an-equation-is-a-rewrite/11-single_answer.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(eval-one (noeval ()))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-unwind-cleanup", "title": "Cleanup on every exit", "topic": "Equations and rewriting", "shows": "Record the outcome of a computation through an unwind handler.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-01-an-equation-is-a-rewrite/10-unwind_cleanup.metta", "forms": [0, 1], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Record the outcome of a computation through an unwind handler.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-01-an-equation-is-a-rewrite/10-unwind_cleanup.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (unwind-note $home $outcome) (add-atom $home (unwound $outcome)))\n!(on-unwind 7 (unwind-note &self))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-specialize", "title": "Fold a nested expression", "topic": "Equations and rewriting", "shows": "Walk nested expression data and combine its leaves.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-02-changing-the-equations/04-specialize.metta", "forms": [6, 7, 8, 11, 12, 13, 22, 23, 24], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Walk nested expression data and combine its leaves.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-02-changing-the-equations/04-specialize.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(: map-flat3 (-> Atom %Undefined%))\n(= (map-flat3 ($f ())) ())\n(= (map-flat3 ($f (cons $x $xs)))\n   (let $head ($f $x)\n     (let $rest (map-flat3 ($f $xs)) (cons $head $rest))))\n(: map-flat4 (-> Atom %Undefined%))\n(= (map-flat4 ($v ($f ()))) ())\n(= (map-flat4 ($v ($f (cons $x $xs))))\n   (let $head ($f $x)\n     (let $rest (map-flat4 ($v ($f $xs))) (cons $head $rest))))\n(= (fold-nested $f $init ()) $init)\n(= (fold-nested $f $init (cons $x $xs))\n      (if (is-expr $x)\n        (fold-nested $f (fold-nested $f $init $x) $xs)\n        (fold-nested $f ($f $init $x) $xs)))\n!(fold-nested + 0 (1 (2 3)))\n", "boxes": { "graph": { "width": 1442, "height": 721 }, "blocks": { "width": 1126, "height": 675 } } }, { "id": "stdlib-specializefunctiontypes", "title": "Print a higher-order application", "topic": "Equations and rewriting", "shows": "Carry a callable and a typed argument into the atom representation printer.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-02-changing-the-equations/07-specializefunctiontypes.metta", "forms": [0, 1, 2, 3, 4], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Carry a callable and a typed argument into the atom representation printer.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-02-changing-the-equations/07-specializefunctiontypes.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (g $x) $x)\n(: f (-> Atom Number Atom))\n(: f (-> Atom String Atom))\n(= (f $g $x)\n   (repra ($g $x)))\n!(f g 42)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-throwing-and-tracing", "title": "Throw, recover and trace", "topic": "Errors", "shows": "Keep an ordinary answer through error recovery, then trace a conditional calculation.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch10-errors-and-refusals/02-throwing_and_tracing.metta", "forms": [5, 8, 14], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Keep an ordinary answer through error recovery, then trace a conditional calculation.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch10-errors-and-refusals/02-throwing_and_tracing.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(return-on-error 42 carried-on)\n(= (half $n) (if (== (% $n 2) 0) (/ $n 2) (throw (odd $n))))\n!(trace! (half 10) (half 10))\n", "boxes": { "graph": { "width": 858, "height": 429 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-foreign-rules", "title": "Evaluate rules in another space", "topic": "Foreign predicates", "shows": "Run a nondeterministic function where its defining equations live.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-03-prolog-underneath/03-foreign_rules.metta", "forms": [0, 2, 4, 5, 6], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Run a nondeterministic function where its defining equations live.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-03-prolog-underneath/03-foreign_rules.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(import! &self (library lib_import))\n!(add-atom &rule_demo (= (fdouble $x) (* 2 $x)))\n!(add-atom &rule_demo (= (fpick) one))\n!(add-atom &rule_demo (= (fpick) two))\n!(sort-atom (collapse (metta (fpick) %Undefined% &rule_demo)))\n", "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1679 } } }, { "id": "stdlib-prologimport", "title": "Expose a Prolog predicate", "topic": "Foreign predicates", "shows": "Assert a fact, call it with a binding and register the same predicate as a MeTTa operation.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-03-prolog-underneath/02-prologimport.metta", "forms": [9, 10, 11, 12, 13], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Assert a fact, call it with a binding and register the same predicate as a MeTTa operation.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-03-prolog-underneath/02-prologimport.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(: Predicate (-> Atom %Undefined%))\n!(assertaPredicate (Predicate (hello world)))\n!(let $temp (callPredicate (Predicate (hello $what))) $what)\n!(import_prolog_function hello)\n!(hello)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-package-rows", "title": "Prepare packaged runtime code", "topic": "Foreign predicates", "shows": "Load a packaged Prolog source and prepare an installed package inside the virtual filesystem.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-03-prolog-underneath/06-package_rows.metta", "forms": [1], "adaptation": "The package-loading example points at shipped Prolog and package sources in TSMeTTa's virtual filesystem instead of an external fixture or temporary host directory." }, "source": `; Purpose: Load a packaged Prolog source and prepare an installed package inside the virtual filesystem.
; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-03-prolog-underneath/06-package_rows.metta
; The package-loading example points at shipped Prolog and package sources in TSMeTTa's virtual filesystem instead of an external fixture or temporary host directory.
; Generated by npm run examples:select; edit examples/corpus.json.

!(package-prolog "/metta/lib/lib_math/lib_math.pl" ())
!(setup! (library lib_import))
`, "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1681 } } }, { "id": "stdlib-registering-prolog-predicates", "title": "Register functions and predicates", "topic": "Foreign predicates", "shows": "Check names, change predicate order, read bindings and register a virtual library path.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-03-prolog-underneath/04-registering_prolog_predicates.metta", "forms": [0, 1, 2, 5, 10, 11, 12, 13, 14, 16, 17, 18], "adaptation": "Selected registration and predicate-database questions; the library-path alias points at TSMeTTa's bundled virtual filesystem." }, "source": `; Purpose: Check names, change predicate order, read bindings and register a virtual library path.
; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-03-prolog-underneath/04-registering_prolog_predicates.metta
; Selected registration and predicate-database questions; the library-path alias points at TSMeTTa's bundled virtual filesystem.
; Generated by npm run examples:select; edit examples/corpus.json.

!(import! &self (library lib_import))
(: Predicate (-> Expression %Undefined%))
!(check_prolog_function_names (noeval (rung_fresh_one rung_fresh_two)) "example.pl")
!(let $reported (catch (import_prolog_functions (noeval (rung_absent_predicate)))) (unify $reported (Error $ball $context) (repr $ball) no-error))
!(assertzPredicate (Predicate (rung_fact a)))
!(assertzPredicate (Predicate (rung_fact b)))
!(collapse (let $t (callPredicate (Predicate (rung_fact $x))) $x))
!(retractPredicate (Predicate (rung_fact a)))
!(collapse (let $t (callPredicate (Predicate (rung_fact $x))) $x))
!(assertaPredicate (Predicate (rung_fact earliest)))
!(collapse (let $t (callPredicate (Predicate (rung_fact $x))) $x))
!(register_metta_library_path corpus-bundled "/metta/lib")
`, "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1697 } } }, { "id": "stdlib-backward-arithmetic", "title": "Arithmetic can run backwards", "topic": "Logic and constraints", "shows": "Solve an unknown integer, then compare and bound integer expressions.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-04-arithmetic-that-runs-backwards/01-backward_arithmetic.metta", "forms": [12, 15, 16, 17, 19, 20, 21, 22, 24], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Solve an unknown integer, then compare and bound integer expressions.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-04-arithmetic-that-runs-backwards/01-backward_arithmetic.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(let 20 (#* (#+ $a 1) 4) $a)\n!(#min 3 7)\n!(#max 3 7)\n!(#< 1 2)\n!(#> 2 1)\n!(#= 3 3)\n!(#\\= 3 4)\n!(#=< 1 2)\n!(#>= 2 1)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-relational-integer-division", "title": "Integer division and remainder", "topic": "Logic and constraints", "shows": "Compare division with the quotient and remainder of a negative number.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-04-arithmetic-that-runs-backwards/04-relational_integer_division.metta", "forms": [1, 7], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Compare division with the quotient and remainder of a negative number.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-04-arithmetic-that-runs-backwards/04-relational_integer_division.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(#div 7 2)\n!(+ (* (#// -7 2) 2) (#mod -7 2))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-constructive-negation", "title": "Negation and disequality", "topic": "Logic and constraints", "shows": "Distinguish Boolean negation, absence of proof and a constraint on a future value.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch22-a-reasoner-you-can-serve/22-01-logic-programs/03-constructive_negation.metta", "forms": [0, 1, 9, 10, 11, 12, 13, 14, 15, 16, 45, 46, 47], "adaptation": "Selected complete bird/penguin and disequality examples; test wrappers are removed." }, "source": "; Purpose: Distinguish Boolean negation, absence of proof and a constraint on a future value.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch22-a-reasoner-you-can-serve/22-01-logic-programs/03-constructive_negation.metta\n; Selected complete bird/penguin and disequality examples; test wrappers are removed.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(add-atom &metta (dispatch-policy penguin NoMatchEnum NoMatchFail))\n!(add-atom &metta (dispatch-policy bird NoMatchEnum NoMatchFail))\n(= (bird tweety) True)\n(= (bird polly) True)\n(= (penguin polly) True)\n!(collapse (not (penguin tweety)))\n!(not-provable (penguin tweety))\n!(not-provable (penguin polly))\n(= (flies $x) (and (bird $x) (not-provable (penguin $x))))\n!(collapse (let True (flies $x) $x))\n!(dif 1 2)\n!(collapse (let True (dif $q 5) (let $q 6 $q)))\n!(collapse (let True (dif $q 5) (let $q 5 $q)))\n", "boxes": { "graph": { "width": 1235, "height": 618 }, "blocks": { "width": 956, "height": 589 } } }, { "id": "stdlib-constraint-domains", "title": "Read remaining constraints", "topic": "Logic and constraints", "shows": "Constrain a rational variable and inspect the goals still attached to it.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-04-arithmetic-that-runs-backwards/03-constraint_domains.metta", "forms": [0, 7], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Constrain a rational variable and inspect the goals still attached to it.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-04-arithmetic-that-runs-backwards/03-constraint_domains.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(import! &self (library lib_constraints))\n!(let True (clpq (>= $f 0)) (let True (clpq (=< $f 3)) (repr (residual-goals $f))))\n", "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1688 } } }, { "id": "stdlib-annotated-answers", "title": "Scored answers and their query plan", "topic": "Logic and constraints", "shows": "Filter scored facts with a guard, inspect an annotation and plan, and bound a query.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch22-a-reasoner-you-can-serve/22-01-logic-programs/08-guarded_rules.metta", "forms": [0, 1, 2, 3, 4], "adaptation": "The scored facts, guard and match-under question are unchanged. Added annotation, explain and top queries exercise TSMeTTa forms absent from this corpus revision; top's unannotated alternatives tie and retain their emission order." }, "source": "; Purpose: Filter scored facts with a guard, inspect an annotation and plan, and bound a query.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch22-a-reasoner-you-can-serve/22-01-logic-programs/08-guarded_rules.metta\n; The scored facts, guard and match-under question are unchanged. Added annotation, explain and top queries exercise TSMeTTa forms absent from this corpus revision; top's unannotated alternatives tie and retain their emission order.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(fact 0.6 (score a))\n(fact 0.3 (score b))\n(= (above-half $s) (> $s 0.5))\n(rule 1 (trusted $x) (premises (score $x)) (where above-half))\n!(match-under &self prob (trusted $x))\n!(annotation)\n!(explain (match &self (fact $weight $value) $value))\n!(top 1 (superpose (a b)))\n", "boxes": { "graph": { "width": 1346, "height": 673 }, "blocks": { "width": 2404, "height": 1404 } } }, { "id": "stdlib-membership", "title": "Solve a list from its members", "topic": "Logic and constraints", "shows": "Generate a two-element list containing both a and b.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch22-a-reasoner-you-can-serve/22-01-logic-programs/02-logicprogset.metta", "forms": [0, 1], "adaptation": "The complete program with its test wrapper removed." }, "source": "; Purpose: Generate a two-element list containing both a and b.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch22-a-reasoner-you-can-serve/22-01-logic-programs/02-logicprogset.metta\n; The complete program with its test wrapper removed.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (myf $M)\n   (and (and (member a $M)\n             (member b $M))\n        (== (size-atom $M) 2)))\n!(if (once (myf $M)) $M)\n", "boxes": { "graph": { "width": 726, "height": 363 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-relational-arithmetic", "title": "Subtract with an integer relation", "topic": "Logic and constraints", "shows": "Evaluate relational subtraction through the constraint arithmetic family.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-04-arithmetic-that-runs-backwards/02-relational_arithmetic.metta", "forms": [2], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Evaluate relational subtraction through the constraint arithmetic family.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-04-arithmetic-that-runs-backwards/02-relational_arithmetic.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(#- 10 4)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-casenew", "title": "An empty alternative leaves no answer", "topic": "Many answers", "shows": "superpose offers two calls; the one that answers empty contributes nothing, so only the other's answer remains.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch06-many-answers/02-casenew.metta", "forms": [0, 1, 2, 3], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: superpose offers two calls; the one that answers empty contributes nothing, so only the other's answer remains.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch06-many-answers/02-casenew.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (wu1)\n   (empty))\n(= (wu2)\n   (full))\n(= (wu)\n   (superpose ((wu1)\n               (wu2))))\n!(wu)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 454 } } }, { "id": "stdlib-let-superpose-if-case", "title": "Bind each alternative, then branch", "topic": "Many answers", "shows": "let binds every value superpose offers, and if and case then answer differently for each one.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-02-case/07-let_superpose_if_case.metta", "forms": [0, 1, 2], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: let binds every value superpose offers, and if and case then answer differently for each one.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-02-case/07-let_superpose_if_case.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (f $x) 42)\n(= (progme)\n   (let $y (superpose (2 3 4 5))\n                  (if (> $y 2)\n                      (case (1 $y) (((1 3) (f 0))\n                                    ((1 4) (42 42))\n                                    ($else (42 42 42))))\n                      answertoeverything)))\n!(collapse (progme))\n", "boxes": { "graph": { "width": 2090, "height": 1045 }, "blocks": { "width": 1455, "height": 871 } } }, { "id": "stdlib-if-case-nondet", "title": "Branch on every alternative", "topic": "Many answers", "shows": "if and case run once for each superposed condition, so three conditions give three answers.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-02-case/06-ifcasenondet.metta", "forms": [0, 1, 2, 3], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: if and case run once for each superposed condition, so three conditions give three answers.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-02-case/06-ifcasenondet.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (if-nondet $y)\n  (if (superpose $y) a b))\n(= (case-nondet $y)\n   (case (superpose $y)\n         ((True a)\n          (False b))))\n!(collapse (if-nondet (True False True)))\n!(collapse (case-nondet (True False True)))\n", "boxes": { "graph": { "width": 1087, "height": 544 }, "blocks": { "width": 871, "height": 542 } } }, { "id": "stdlib-supercollapse", "title": "Build a list from collapsed alternatives", "topic": "Many answers", "shows": "A recursive range joins two collapsed streams at each step, which turns alternatives back into one list.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch06-many-answers/04-supercollapse.metta", "forms": [0, 1, 2], "adaptation": "Selected corpus questions and their definitions; the range question asks for (range 1 4) rather than (range 1 10), the same recursion in a third of the steps, and the test wrapper is removed to show the returned value." }, "source": "; Purpose: A recursive range joins two collapsed streams at each step, which turns alternatives back into one list.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch06-many-answers/04-supercollapse.metta\n; Selected corpus questions and their definitions; the range question asks for (range 1 4) rather than (range 1 10), the same recursion in a third of the steps, and the test wrapper is removed to show the returned value.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (TupleConcat $Ev1 $Ev2) (collapse (superpose ((superpose $Ev1) (superpose $Ev2)))))\n(= (range $K $N)\n   (if (< $K $N)\n       (TupleConcat ($K) (range (+ $K 1) $N))\n       ()))\n!(range 1 4)\n", "boxes": { "graph": { "width": 1164, "height": 582 }, "blocks": { "width": 871, "height": 540 } } }, { "id": "stdlib-once", "title": "Commit to the first match", "topic": "Many answers", "shows": "once keeps only the first answer of a nondeterministic match, so a single atom is written.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch06-many-answers/06-once.metta", "forms": [0, 1, 2, 3, 4], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: once keeps only the first answer of a nondeterministic match, so a single atom is written.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch06-many-answers/06-once.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(foo 1)\n(foo 2)\n(= (match-single $space $pat $ret)\n   (once (match $space $pat $ret)))\n!(let $x (match-single &self (foo $1) $1) (add-atom &self (bar $x)))\n!(collapse (match &self (bar $1) (bar $1)))\n", "boxes": { "graph": { "width": 917, "height": 459 }, "blocks": { "width": 771, "height": 485 } } }, { "id": "stdlib-metta4-streams", "title": "Generate a range, then walk it or commit", "topic": "Many answers", "shows": "A range made of superpose and empty is walked by forall into one space and cut to its first answer by once into another.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-04-bounded-and-committed-searches/02-metta4_streams.metta", "forms": [0, 1, 2, 3, 4], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: A range made of superpose and empty is walked by forall into one space and cut to its first answer by once into another.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-04-bounded-and-committed-searches/02-metta4_streams.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (range $K $N)\n   (if (< $K $N)\n       (superpose ($K (range (+ $K 1) $N)))\n       (empty)))\n!(forall (range 1 5)\n         (|-> ($x)\n              (add-atom &s1 (num $x))))\n!(let $x (once (range 1 5))\n         (add-atom &s2 (num $x)))\n!(collapse (get-atoms &s1))\n!(collapse (get-atoms &s2))\n", "boxes": { "graph": { "width": 1815, "height": 908 }, "blocks": { "width": 1391, "height": 839 } } }, { "id": "stdlib-superpose-nested", "title": "Nested alternatives flatten into one stream", "topic": "Many answers", "shows": "A superpose of superposes is one stream of alternatives, so collapse gathers every inner alternative in order.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch06-many-answers/01-superpose_nested.metta", "forms": [0, 1], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: A superpose of superposes is one stream of alternatives, so collapse gathers every inner alternative in order.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch06-many-answers/01-superpose_nested.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (progme)\n   ((collapse (superpose ((superpose (a b c)) (superpose (x y z)))))\n    (collapse (superpose (a b c)))\n    (collapse (superpose ((superpose (a b c)))))\n    (collapse (superpose ((superpose (a b c)) x y z )))))\n!(progme)\n", "boxes": { "graph": { "width": 1444, "height": 722 }, "blocks": { "width": 1073, "height": 653 } } }, { "id": "stdlib-several-equations", "title": "Several equations answer one call", "topic": "Many answers", "shows": "Three equations for (gen) make three alternatives, and foldall sums them into one value.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-04-bounded-and-committed-searches/02-metta4_streams.metta", "forms": [5, 6, 7, 8], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Three equations for (gen) make three alternatives, and foldall sums them into one value.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-04-bounded-and-committed-searches/02-metta4_streams.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (gen) 1)\n(= (gen) 2)\n(= (gen) 3)\n!(foldall (|-> ($x $y) (+ $x $y)) (gen) 0)\n", "boxes": { "graph": { "width": 773, "height": 387 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-mettaset", "title": "Store one atom per alternative", "topic": "Many answers", "shows": "add-atom runs once for every alternative of a superposed row, and match reads each stored atom back.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch06-many-answers/10-mettaset.metta", "forms": [0, 1], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: add-atom runs once for every alternative of a superposed row, and match reads each stored atom back.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch06-many-answers/10-mettaset.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(let $row (superpose ((1 (superpose (a b c)))\n                       (2 (superpose (d e f)))\n                       (3 (superpose (a b)))))\n      (let $x (cons set $row) (add-atom &self $x)))\n!(collapse (match &self (set $x $y) (set $x $y)))\n", "boxes": { "graph": { "width": 1548, "height": 774 }, "blocks": { "width": 1202, "height": 732 } } }, { "id": "stdlib-streamops", "title": "Union, intersection and subtraction of streams", "topic": "Many answers", "shows": "Combine nondeterministic answers while retaining the documented multiplicities.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch06-many-answers/09-streamops.metta", "forms": [1, 2, 3], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Combine nondeterministic answers while retaining the documented multiplicities.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch06-many-answers/09-streamops.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(collapse (union (superpose (a b b c)) (superpose (b c c d))))\n!(collapse (intersection (superpose (a b c c)) (superpose (b c c c d))))\n!(collapse (subtraction (superpose (a b b c)) (superpose (b c c d))))\n", "boxes": { "graph": { "width": 1270, "height": 635 }, "blocks": { "width": 946, "height": 585 } } }, { "id": "stdlib-bit-operations", "title": "Bit operations", "topic": "Mathematics", "shows": "Combine, invert and shift integer bit patterns.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-03-the-number-library/04-bit_operations.metta", "forms": [0, 1, 2, 3, 6, 7], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Combine, invert and shift integer bit patterns.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-03-the-number-library/04-bit_operations.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(bit-and 12 10)\n!(bit-or 12 10)\n!(bit-xor 12 10)\n!(bit-not 0)\n!(bit-shift-left 1 4)\n!(bit-shift-right 16 2)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 455 } } }, { "id": "stdlib-inclusive-bounds", "title": "Check inclusive integer bounds", "topic": "Mathematics", "shows": "Use two inclusive comparisons to check random integers, including a range with equal endpoints.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-03-the-number-library/02-math_exp_random.metta", "forms": [4, 5, 7], "adaptation": "The in-range definition and its two integer questions are unchanged; test wrappers are removed to show their truth values." }, "source": "; Purpose: Use two inclusive comparisons to check random integers, including a range with equal endpoints.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-03-the-number-library/02-math_exp_random.metta\n; The in-range definition and its two integer questions are unchanged; test wrappers are removed to show their truth values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (in-range $lo $hi $x) (and (<= $lo $x) (<= $x $hi)))\n!(in-range 1 6 (random-int 1 6))\n!(in-range 5 5 (random-int 5 5))\n", "boxes": { "graph": { "width": 773, "height": 387 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-clamp", "title": "Clamp a probability", "topic": "Mathematics", "shows": "Compose min and max to keep a probability between zero and one.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch22-a-reasoner-you-can-serve/22-02-weighted-answers/04-plntestdirect.metta", "forms": [0], "adaptation": "The corpus clamp definition is unchanged; three added calls show values below, inside and above its probability range." }, "source": "; Purpose: Compose min and max to keep a probability between zero and one.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch22-a-reasoner-you-can-serve/22-02-weighted-answers/04-plntestdirect.metta\n; The corpus clamp definition is unchanged; three added calls show values below, inside and above its probability range.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (clamp $v $min $max)\n   (min $max (max $v $min)))\n!(clamp -0.2 0 1)\n!(clamp 0.6 0 1)\n!(clamp 1.2 0 1)\n", "boxes": { "graph": { "width": 780, "height": 390 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-math-exp-random", "title": "Exponential and logarithm", "topic": "Mathematics", "shows": "Check a logarithm against the exponential that produced its operand.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-03-the-number-library/02-math_exp_random.metta", "forms": [3], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Check a logarithm against the exponential that produced its operand.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-03-the-number-library/02-math_exp_random.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(< (abs-math (- (log-math 2.718281828459045 (exp-math 3.0)) 3.0)) 1e-12)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 753, "height": 475 } } }, { "id": "stdlib-math", "title": "Real numbers and exceptional values", "topic": "Mathematics", "shows": "Draw rounding, trigonometry, NaN and infinity through the engine's math operations.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-03-the-number-library/01-math.metta", "forms": [1, 10, 12, 18, 19, 20, 21, 23, 24, 25, 26, 27, 28], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Draw rounding, trigonometry, NaN and infinity through the engine's math operations.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-03-the-number-library/01-math.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(!= 1.0 1)\n!(isnan-math (sqrt-math -1))\n!(isinf-math (pow-math 0.0 -1.0))\n!(trunc-math 5.6)\n!(ceil-math 5.2)\n!(floor-math 5.8)\n!(round-math 5.4)\n!(sin-math 0)\n!(asin-math 0)\n!(cos-math 0)\n!(acos-math 1)\n!(tan-math 0)\n!(atan-math 0)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-exp-and-seeded-randomness", "title": "Reproduce random draws", "topic": "Mathematics", "shows": "Use a fixed seed to make integer and floating-point draws repeat.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch05-equations-and-evaluation/05-03-the-number-library/03-exp_and_seeded_randomness.metta", "forms": [0, 3, 6], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Use a fixed seed to make integer and floating-point draws repeat.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch05-equations-and-evaluation/05-03-the-number-library/03-exp_and_seeded_randomness.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(exp 0)\n!(== (with-seed 42 (random-int 0 100)) (with-seed 42 (random-int 0 100)))\n!(== (with-seed 5 (random-float 0.0 1.0)) (with-seed 5 (random-float 0.0 1.0)))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 744, "height": 470 } } }, { "id": "stdlib-reference-loading", "title": "Choose a module loading policy", "topic": "Modules", "shows": "Set the module loader to lazy compilation.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-04-modules-and-the-catalog/13-reference_loading.metta", "forms": [0], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Set the module loader to lazy compilation.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-04-modules-and-the-catalog/13-reference_loading.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(pragma! load lazy)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-include", "title": "Include a packaged module", "topic": "Modules", "shows": "Load the forms of a packaged module into the current space.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-04-modules-and-the-catalog/10-include.metta", "forms": [0], "adaptation": "The include query names a library already mounted by TSMeTTa instead of the corpus-relative fixture." }, "source": '; Purpose: Load the forms of a packaged module into the current space.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-04-modules-and-the-catalog/10-include.metta\n; The include query names a library already mounted by TSMeTTa instead of the corpus-relative fixture.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(include "/metta/lib/lib_import/lib.metta")\n', "boxes": { "graph": { "width": 2825, "height": 1413 }, "blocks": { "width": 2721, "height": 1577 } } }, { "id": "stdlib-reference-rows", "title": "References keep their defining home", "topic": "Modules", "shows": "Import a space's public equations while preserving the private helper they call.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-04-modules-and-the-catalog/11-reference_rows.metta", "forms": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 16], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": `; Purpose: Import a space's public equations while preserving the private helper they call.
; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-04-modules-and-the-catalog/11-reference_rows.metta
; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.
; Generated by npm run examples:select; edit examples/corpus.json.

!(add-atom &reference-home (internal module-helper))
!(add-atom &reference-home (: module-helper (-> Number Number)))
!(add-atom &reference-home (= (module-helper $x) (+ $x 1)))
!(add-atom &reference-home (: module-answer (-> Number Number)))
!(add-atom &reference-home (= (module-answer $x) (module-helper $x)))
!(add-atom &reference-home (@doc module-answer (@desc "Add one at home")))
!(add-atom &reference-home (home-data kept))
(internal module-helper)
(: module-helper (-> Number Number))
(= (module-helper $x) (+ $x 100))
(from &reference-home)
!(case (get-property module-answer) (((visibility $v) $v)))
`, "boxes": { "graph": { "width": 1729, "height": 865 }, "blocks": { "width": 1211, "height": 731 } } }, { "id": "stdlib-name-maps", "title": "Select, rename and qualify names", "topic": "Modules", "shows": "Apply the corpus module-name maps directly and see each resulting name.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-04-modules-and-the-catalog/12-reference_maps.metta", "forms": [17], "adaptation": "The map functions and their arguments come from the from directives; applied directly, they need no external fixture." }, "source": "; Purpose: Apply the corpus module-name maps directly and see each resulting name.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-04-modules-and-the-catalog/12-reference_maps.metta\n; The map functions and their arguments come from the from directives; applied directly, they need no external fixture.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!((prefix text.) word)\n!(only (map-value) map-value)\n!(except (map-value) map-label)\n!(rename ((map-value renamed)) map-value)\n!((qualified module) map-value)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-peano", "title": "Generate and count Peano numbers", "topic": "Recursion", "shows": "Expand a small successor relation and count the answers it produces.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-05-recursion/06-peano.metta", "forms": [0, 1, 2, 3, 4], "adaptation": "The original recursive program is retained; its benchmark query is reduced from 300 expansions to three so each new Peano atom can be followed." }, "source": "; Purpose: Expand a small successor relation and count the answers it produces.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-05-recursion/06-peano.metta\n; The original recursive program is retained; its benchmark query is reduced from 300 expansions to three so each new Peano atom can be followed.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (add-atom-no-duplicate $Space $Atom)\n   (if (== () (collapse (once (match $Space $Atom $Atom))))\n       (add-atom $Space $Atom)\n       (empty)))\n(= (expand-once)\n   (case (match &self (num $t) $t)\n         (($x (add-atom-no-duplicate &self (num (S $x)))))))\n(= (expandK $n)\n   (if (== $n 0)\n       done\n       (let $temp1 (expand-once)\n            (expandK (- $n 1)))))\n(= (demo-peano $K)\n   (let* (($s (add-atom &self (num Z)))\n          ($g (expandK $K)))\n         (match &self (num $1) $1)))\n!(length (collapse (demo-peano 3)))\n", "boxes": { "graph": { "width": 2032, "height": 1016 }, "blocks": { "width": 1783, "height": 1065 } } }, { "id": "stdlib-time-and-pragmas", "title": "Bound a computation locally", "topic": "Reflection and time", "shows": "Sleep briefly, set an inference budget and scope a pragma to one expression.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch14-seeing-your-program/01-time_and_pragmas.metta", "forms": [5, 9, 11, 21, 22], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Sleep briefly, set an inference budget and scope a pragma to one expression.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch14-seeing-your-program/01-time_and_pragmas.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(sleep 0.01)\n!(pragma! max-inferences 100000000)\n!(pragma! max-inferences none)\n!(collapse (inferences 100000 (superpose (1 2 3))))\n!(with-pragma! ((max-inferences 100000)) (+ 20 22))\n", "boxes": { "graph": { "width": 805, "height": 403 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-the-clock-and-the-command-line", "title": "The clock and command-line boundary", "topic": "Reflection and time", "shows": "Check the clock, format fixed text and ask for an absent argument slot.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch14-seeing-your-program/03-the_clock_and_the_command_line.metta", "forms": [0, 1, 3, 12], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": '; Purpose: Check the clock, format fixed text and ask for an absent argument slot.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch14-seeing-your-program/03-the_clock_and_the_command_line.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(import! &self (library lib_string))\n!(> (current-time) 1700000000.0)\n!(format-time "abc")\n!(collapse (argv -1))\n', "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1673 } } }, { "id": "stdlib-take", "title": "Bound an answer stream", "topic": "Search and streams", "shows": "Take at most nine answers from a stream containing only two.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-04-bounded-and-committed-searches/03-take.metta", "forms": [1], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Take at most nine answers from a stream containing only two.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-04-bounded-and-committed-searches/03-take.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(collapse (take 9 (superpose (a b))))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-cut", "title": "Commit to the first match", "topic": "Search and streams", "shows": "Cut a relational query after its first answer and store that selected value.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-04-bounded-and-committed-searches/04-cut.metta", "forms": [0, 1, 2, 3], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Cut a relational query after its first answer and store that selected value.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-04-bounded-and-committed-searches/04-cut.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(foo 1)\n(foo 2)\n(= (match-single $space $pat $ret)\n   (let* (($x (match $space $pat $ret))\n          ($temp (cut)))\n         $x))\n!(let $x (match-single &self (foo $1) $1) (add-atom &self (bar $x)))\n", "boxes": { "graph": { "width": 1288, "height": 644 }, "blocks": { "width": 913, "height": 566 } } }, { "id": "stdlib-foldallmatch", "title": "Fold a relational query", "topic": "Search and streams", "shows": "Add the values produced by matching two stored facts.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch07-control-flow/07-04-bounded-and-committed-searches/06-foldallmatch.metta", "forms": [0, 1, 2], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Add the values produced by matching two stored facts.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch07-control-flow/07-04-bounded-and-committed-searches/06-foldallmatch.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(kb 1)\n(kb 2)\n!(foldall + (match &self (kb $n) (+ $n 1)) 0)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-migrating-and-counting", "title": "Count atoms in a space", "topic": "Spaces and matching", "shows": "Compare a library match count with the engine's space count.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch04-spaces-and-matching/04-01-a-space-is-where-a-program-lives/13-migrating_and_counting.metta", "forms": [0, 1, 2, 3, 7], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Compare a library match count with the engine's space count.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch04-spaces-and-matching/04-01-a-space-is-where-a-program-lives/13-migrating_and_counting.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(import! &self (library lib_spaces))\n!(add-atom &ledger (n 1))\n!(add-atom &ledger (n 2))\n!(add-atom &ledger (m 9))\n!(assertEqual (match-count &ledger ($head $tail)) (space-atom-count &ledger))\n", "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2880, "height": 1662 } } }, { "id": "stdlib-add-atom-fun-space", "title": "Spaces are values", "topic": "Spaces and matching", "shows": "Compute a space name, store an atom there and recognise a space handle.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch04-spaces-and-matching/04-01-a-space-is-where-a-program-lives/07-add_atom_fun_space.metta", "forms": [0, 1, 4], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Compute a space name, store an atom there and recognise a space handle.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch04-spaces-and-matching/04-01-a-space-is-where-a-program-lives/07-add_atom_fun_space.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (space) my_space_name)\n!(add-atom (space) (my test atom))\n!(is-space &self)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-add-reducts-and-containment", "title": "Store expressions or their values", "topic": "Spaces and matching", "shows": "Compare add-atoms with add-reducts and query what each space actually holds.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch04-spaces-and-matching/04-01-a-space-is-where-a-program-lives/12-add_reducts_and_containment.metta", "forms": [0, 2, 4, 5, 12], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Compare add-atoms with add-reducts and query what each space actually holds.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch04-spaces-and-matching/04-01-a-space-is-where-a-program-lives/12-add_reducts_and_containment.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(add-atoms &written ((+ 1 1) (* 2 3)))\n!(add-reducts &reduced ((+ 1 1) (* 2 3)))\n!(add-reduct &single (+ 1 1))\n!(repr (collapse (get-atoms &single)))\n!(space-contains &written 2)\n", "boxes": { "graph": { "width": 771, "height": 386 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-post-add-hooks", "title": "Admission hooks before and after writes", "topic": "State and transactions", "shows": "Accept, transform or drop incoming atoms, then remove both hooks.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch15-writing-transactions-and-worlds/05-post_add_hooks.metta", "forms": [0, 1, 2, 3, 4, 5, 7, 10, 18, 19, 20, 21, 22, 24, 26, 27], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": '; Purpose: Accept, transform or drop incoming atoms, then remove both hooks.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch15-writing-transactions-and-worlds/05-post_add_hooks.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(= (audit (raw $x)) (Accept (cooked $x)))\n(= (audit (secret $x)) (Refuse "no secrets survive the audit"))\n(= (audit (dup $x)) (Drop))\n(= (audit (plain $x)) (Accept))\n!(declare-post-add! &pool audit)\n!(add-atom &pool (plain 1))\n!(add-atom &pool (raw 7))\n!(add-atom &pool (dup 3))\n(= (gate (raw $x)) (Accept))\n(= (gate (banned $x)) (Drop))\n(= (gate (plain $x)) (Accept))\n!(declare-pre-add! &pool gate)\n!(add-atom &pool (raw 8))\n!(add-atom &pool (banned 1))\n!(undeclare-post-add! &pool)\n!(undeclare-pre-add! &pool)\n', "boxes": { "graph": { "width": 1459, "height": 730 }, "blocks": { "width": 1139, "height": 696 } } }, { "id": "stdlib-admission-pools", "title": "Admission rules for a bounded space", "topic": "State and transactions", "shows": "Combine type requirements and capacity limits when deciding whether an atom can enter a space.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch15-writing-transactions-and-worlds/04-admission_pools.metta", "forms": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 19, 21], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Combine type requirements and capacity limits when deciding whether an atom can enter a space.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch15-writing-transactions-and-worlds/04-admission_pools.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(: metta-admission-verdict (-> %Undefined% Atom %Undefined%))\n(= (metta-admission-verdict $pool $atom)\n   (metta-admission-typed $pool $atom\n      (collapse (match &metta (admits $pool $type) $type))))\n(: metta-admission-typed (-> %Undefined% Atom %Undefined% %Undefined%))\n(= (metta-admission-typed $pool $atom $types)\n   (if (== $types ())\n       (metta-admission-bounded $pool)\n       (if (has-declared-type $atom (car-atom $types))\n           (metta-admission-typed $pool $atom (cdr-atom $types))\n           (Refuse (does-not-carry (car-atom $types))))))\n(= (metta-admission-bounded $pool)\n   (metta-admission-within $pool\n      (collapse (match &metta (capacity $pool $limit) $limit))))\n(= (metta-admission-within $pool $limits)\n   (if (== $limits ())\n       (Accept)\n       (if (>= (space-atom-count $pool) (car-atom $limits))\n           (Refuse (pool-at-capacity (car-atom $limits)))\n           (metta-admission-within $pool (cdr-atom $limits)))))\n!(add-atom &metta (admits &metta-pool Ticket))\n!(add-atom &metta (capacity &metta-pool 2))\n(: (ticket a) Ticket)\n(: (ticket b) Ticket)\n(= (metta-pool-guard $incoming) (metta-admission-verdict &metta-pool $incoming))\n!(declare-pre-add! &metta-pool metta-pool-guard)\n!(add-atom &metta-pool (ticket a))\n!(add-atom &metta-pool (ticket b))\n!(remove-atom &metta (capacity &metta-pool 2))\n!(space-admission-verdict &metta-pool (ticket a))\n", "boxes": { "graph": { "width": 2880, "height": 1440 }, "blocks": { "width": 2124, "height": 1229 } } }, { "id": "stdlib-owned-records", "title": "Owned records through a transaction", "topic": "State and transactions", "shows": "Read an empty record, store its unevaluated value and replace it atomically.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch15-writing-transactions-and-worlds/07-owned_records.metta", "forms": [0, 1, 2, 3, 4, 5, 6, 7], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Read an empty record, store its unevaluated value and replace it atomically.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch15-writing-transactions-and-worlds/07-owned_records.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(bind! &ledger (new-space))\n!(add-atom &metta (@owned-record &ledger $account &ledger (balance $account)))\n!(add-atom &ledger (owned-by (Account 1)))\n!(owned-record-read (@owned-record &ledger (Account 1) &ledger (balance (Account 1))))\n!(add-atom &ledger (balance (Account 1) (+ 5 5)))\n!(owned-record-read (@owned-record &ledger (Account 1) &ledger (balance (Account 1))))\n!(transaction (progn\n    (remove-atom &ledger (balance (Account 1) (+ 5 5)))\n    (add-atom &ledger (balance (Account 1) 12))))\n!(owned-record-read (@owned-record &ledger (Account 1) &ledger (balance (Account 1))))\n", "boxes": { "graph": { "width": 1477, "height": 739 }, "blocks": { "width": 1114, "height": 682 } } }, { "id": "stdlib-single-occurrence-subtraction", "title": "Subtract one occurrence", "topic": "State and transactions", "shows": "Attempt a single-occurrence removal inside a transaction.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch15-writing-transactions-and-worlds/06-single_occurrence_subtraction.metta", "forms": [2], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Attempt a single-occurrence removal inside a transaction.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch15-writing-transactions-and-worlds/06-single_occurrence_subtraction.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(transaction (subtract-atom &self (missing 4)))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-he-assert-native", "title": "Assert answer bags and alpha equivalence", "topic": "Testing", "shows": "Compare results, renamed variables, subsets and assertions carrying failure messages.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch12-testing/01-he_assert.metta", "forms": [2, 4, 6, 7, 8, 10, 11, 12, 13], "adaptation": "Selected assertions use the native prelude instead of importing lib_he; ToResult expectations are bags, so scalar expectations are wrapped once." }, "source": '; Purpose: Compare results, renamed variables, subsets and assertions carrying failure messages.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch12-testing/01-he_assert.metta\n; Selected assertions use the native prelude instead of importing lib_he; ToResult expectations are bags, so scalar expectations are wrapped once.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(assertAlphaEqual (h $x $y) (h $a $b))\n!(assertEqualToResult (+ 1 2) (3))\n(= (adder) ($x))\n!(assertAlphaEqualToResult (adder) (($y)))\n!(assertIncludes (superpose (1 2 3)) (2))\n!(assertEqualMsg (+ 1 2) (- 6 3) "sums differ")\n!(assertAlphaEqualMsg (h $x $y) (h $a $b) "not alpha equal")\n!(assertEqualToResultMsg (+ 1 2) (3) "not the expected result")\n!(assertAlphaEqualToResultMsg (adder) (($y)) "not alpha equal")\n', "boxes": { "graph": { "width": 991, "height": 496 }, "blocks": { "width": 903, "height": 561 } } }, { "id": "stdlib-he-equalreduct-native", "title": "Branch on equal values", "topic": "Testing", "shows": "Choose between two text values with if-equal.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch12-testing/02-he_equalreduct.metta", "forms": [5], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values. The lib_he compatibility import is omitted to use the engine prelude." }, "source": '; Purpose: Choose between two text values with if-equal.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch12-testing/02-he_equalreduct.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values. The lib_he compatibility import is omitted to use the engine prelude.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(if-equal 1 1 "Equal" "Not Equal")\n', "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-assert-answers", "title": "Check answer agreement directly", "topic": "Testing", "shows": "Supply successful equality and inclusion verdicts to the assertion-reporting operations.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch12-testing/04-assert_answers.metta", "forms": [0, 4], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Supply successful equality and inclusion verdicts to the assertion-reporting operations.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch12-testing/04-assert_answers.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(assert-answers True (my-check 1) (1 2) (1 2))\n!(assert-includes-answers True (my-check 2) (1 2 3) (1 2))\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-assertion-difference", "title": "Inspect a failed assertion", "topic": "Testing", "shows": "Catch a failed equality assertion and read the error it carries.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch12-testing/03-assertion_difference.metta", "forms": [6], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Catch a failed equality assertion and read the error it carries.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch12-testing/03-assertion_difference.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n!(let $reported (catch (assert (== 1 2))) (unify $reported (Error $ball $context) (repr $ball) no-error))\n", "boxes": { "graph": { "width": 1502, "height": 751 }, "blocks": { "width": 905, "height": 559 } } }, { "id": "stdlib-translatorrule-direction", "title": "Translator rules in both directions", "topic": "Translator rules", "shows": "Register forward and bidirectional translation rules, then remove one.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch20-extending-the-engine/20-01-translator-rules/02-translatorrule_direction.metta", "forms": [0, 1, 2, 4, 5, 6, 13], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Register forward and bidirectional translation rules, then remove one.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch20-extending-the-engine/20-01-translator-rules/02-translatorrule_direction.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(: celsius (-> Atom %Undefined%))\n(= (celsius (degrees $c)) (noeval (kelvin (+ $c 273))))\n!(add-translator-rule! celsius ((direction forward)))\n(: unpack (-> Atom %Undefined%))\n(= (unpack (wrap (box $x))) (noeval (twin $x $x)))\n!(add-translator-rule! unpack ((direction bidirectional)))\n!(remove-translator-rule! unpack)\n!(unpack (wrap (box 9)))\n", "boxes": { "graph": { "width": 789, "height": 395 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-type-casts-that-hold", "title": "Cast while holding the argument", "topic": "Types", "shows": "Contrast a value's type with the syntax supplied to the held cast operation.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch09-types/20-type_casts_that_hold.metta", "forms": [0, 1, 2, 3, 6, 7, 8], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": `; Purpose: Contrast a value's type with the syntax supplied to the held cast operation.
; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch09-types/20-type_casts_that_hold.metta
; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.
; Generated by npm run examples:select; edit examples/corpus.json.

(: five Number)
(: greeting String)
(: twice (-> Number Number))
(= (twice $x) (* 2 $x))
!(type-cast-holds greeting String &self)
!(type-cast-holds 1 Number &self)
!(type-cast-holds "text" String &self)
`, "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 720, "height": 457 } } }, { "id": "stdlib-typing-rules", "title": "Install a typing rule", "topic": "Types", "shows": "Register and remove a rule that refuses an unknown payload type.", "origin": { "repository": "https://github.com/MesTTo/MeTTa-Examples", "commit": "1e42d9bba48d6585368f23ede7d4808a56fe1cce", "path": "ch09-types/16-typing_rules.metta", "forms": [0, 1, 3, 5], "adaptation": "Selected corpus questions and their definitions; test wrappers are removed to show the returned values." }, "source": "; Purpose: Register and remove a rule that refuses an unknown payload type.\n; Adapted from https://github.com/MesTTo/MeTTa-Examples/blob/1e42d9bba48d6585368f23ede7d4808a56fe1cce/ch09-types/16-typing_rules.metta\n; Selected corpus questions and their definitions; test wrappers are removed to show the returned values.\n; Generated by npm run examples:select; edit examples/corpus.json.\n\n(: typing-rule-demo (-> DemoPayload Atom))\n(= (typing-rule-demo $value) (seen $value))\n!(add-typing-rule! deny-unknown-demo ordinary %Undefined% DemoPayload\n                   (Refuse unknown-demo-is-not-a-payload))\n!(remove-typing-rule! deny-unknown-demo)\n", "boxes": { "graph": { "width": 720, "height": 360 }, "blocks": { "width": 1047, "height": 637 } } }];
    }
  });

  // tools/browser/absent.cjs
  var require_absent = __commonJS({
    "tools/browser/absent.cjs"(exports, module) {
      module.exports = {};
    }
  });

  // node_modules/gifenc/dist/gifenc.js
  var require_gifenc = __commonJS({
    "node_modules/gifenc/dist/gifenc.js"(exports) {
      var __defProp2 = Object.defineProperty;
      var __markAsModule = (target) => __defProp2(target, "__esModule", { value: true });
      var __export = (target, all) => {
        for (var name in all)
          __defProp2(target, name, { get: all[name], enumerable: true });
      };
      __markAsModule(exports);
      __export(exports, {
        GIFEncoder: () => GIFEncoder,
        applyPalette: () => applyPalette,
        default: () => src_default,
        nearestColor: () => nearestColor,
        nearestColorIndex: () => nearestColorIndex,
        nearestColorIndexWithDistance: () => nearestColorIndexWithDistance,
        prequantize: () => prequantize,
        quantize: () => quantize,
        snapColorsToPalette: () => snapColorsToPalette
      });
      var constants_default = {
        signature: "GIF",
        version: "89a",
        trailer: 59,
        extensionIntroducer: 33,
        applicationExtensionLabel: 255,
        graphicControlExtensionLabel: 249,
        imageSeparator: 44,
        signatureSize: 3,
        versionSize: 3,
        globalColorTableFlagMask: 128,
        colorResolutionMask: 112,
        sortFlagMask: 8,
        globalColorTableSizeMask: 7,
        applicationIdentifierSize: 8,
        applicationAuthCodeSize: 3,
        disposalMethodMask: 28,
        userInputFlagMask: 2,
        transparentColorFlagMask: 1,
        localColorTableFlagMask: 128,
        interlaceFlagMask: 64,
        idSortFlagMask: 32,
        localColorTableSizeMask: 7
      };
      function createStream(initialCapacity = 256) {
        let cursor = 0;
        let contents = new Uint8Array(initialCapacity);
        return {
          get buffer() {
            return contents.buffer;
          },
          reset() {
            cursor = 0;
          },
          bytesView() {
            return contents.subarray(0, cursor);
          },
          bytes() {
            return contents.slice(0, cursor);
          },
          writeByte(byte) {
            expand(cursor + 1);
            contents[cursor] = byte;
            cursor++;
          },
          writeBytes(data, offset = 0, byteLength = data.length) {
            expand(cursor + byteLength);
            for (let i = 0; i < byteLength; i++) {
              contents[cursor++] = data[i + offset];
            }
          },
          writeBytesView(data, offset = 0, byteLength = data.byteLength) {
            expand(cursor + byteLength);
            contents.set(data.subarray(offset, offset + byteLength), cursor);
            cursor += byteLength;
          }
        };
        function expand(newCapacity) {
          var prevCapacity = contents.length;
          if (prevCapacity >= newCapacity)
            return;
          var CAPACITY_DOUBLING_MAX = 1024 * 1024;
          newCapacity = Math.max(newCapacity, prevCapacity * (prevCapacity < CAPACITY_DOUBLING_MAX ? 2 : 1.125) >>> 0);
          if (prevCapacity != 0)
            newCapacity = Math.max(newCapacity, 256);
          const oldContents = contents;
          contents = new Uint8Array(newCapacity);
          if (cursor > 0)
            contents.set(oldContents.subarray(0, cursor), 0);
        }
      }
      var BITS = 12;
      var DEFAULT_HSIZE = 5003;
      var MASKS = [
        0,
        1,
        3,
        7,
        15,
        31,
        63,
        127,
        255,
        511,
        1023,
        2047,
        4095,
        8191,
        16383,
        32767,
        65535
      ];
      function lzwEncode(width, height, pixels, colorDepth, outStream = createStream(512), accum = new Uint8Array(256), htab = new Int32Array(DEFAULT_HSIZE), codetab = new Int32Array(DEFAULT_HSIZE)) {
        const hsize = htab.length;
        const initCodeSize = Math.max(2, colorDepth);
        accum.fill(0);
        codetab.fill(0);
        htab.fill(-1);
        let cur_accum = 0;
        let cur_bits = 0;
        const init_bits = initCodeSize + 1;
        const g_init_bits = init_bits;
        let clear_flg = false;
        let n_bits = g_init_bits;
        let maxcode = (1 << n_bits) - 1;
        const ClearCode = 1 << init_bits - 1;
        const EOFCode = ClearCode + 1;
        let free_ent = ClearCode + 2;
        let a_count = 0;
        let ent = pixels[0];
        let hshift = 0;
        for (let fcode = hsize; fcode < 65536; fcode *= 2) {
          ++hshift;
        }
        hshift = 8 - hshift;
        outStream.writeByte(initCodeSize);
        output(ClearCode);
        const length = pixels.length;
        for (let idx = 1; idx < length; idx++) {
          next_block: {
            const c = pixels[idx];
            const fcode = (c << BITS) + ent;
            let i = c << hshift ^ ent;
            if (htab[i] === fcode) {
              ent = codetab[i];
              break next_block;
            }
            const disp = i === 0 ? 1 : hsize - i;
            while (htab[i] >= 0) {
              i -= disp;
              if (i < 0)
                i += hsize;
              if (htab[i] === fcode) {
                ent = codetab[i];
                break next_block;
              }
            }
            output(ent);
            ent = c;
            if (free_ent < 1 << BITS) {
              codetab[i] = free_ent++;
              htab[i] = fcode;
            } else {
              htab.fill(-1);
              free_ent = ClearCode + 2;
              clear_flg = true;
              output(ClearCode);
            }
          }
        }
        output(ent);
        output(EOFCode);
        outStream.writeByte(0);
        return outStream.bytesView();
        function output(code) {
          cur_accum &= MASKS[cur_bits];
          if (cur_bits > 0)
            cur_accum |= code << cur_bits;
          else
            cur_accum = code;
          cur_bits += n_bits;
          while (cur_bits >= 8) {
            accum[a_count++] = cur_accum & 255;
            if (a_count >= 254) {
              outStream.writeByte(a_count);
              outStream.writeBytesView(accum, 0, a_count);
              a_count = 0;
            }
            cur_accum >>= 8;
            cur_bits -= 8;
          }
          if (free_ent > maxcode || clear_flg) {
            if (clear_flg) {
              n_bits = g_init_bits;
              maxcode = (1 << n_bits) - 1;
              clear_flg = false;
            } else {
              ++n_bits;
              maxcode = n_bits === BITS ? 1 << n_bits : (1 << n_bits) - 1;
            }
          }
          if (code == EOFCode) {
            while (cur_bits > 0) {
              accum[a_count++] = cur_accum & 255;
              if (a_count >= 254) {
                outStream.writeByte(a_count);
                outStream.writeBytesView(accum, 0, a_count);
                a_count = 0;
              }
              cur_accum >>= 8;
              cur_bits -= 8;
            }
            if (a_count > 0) {
              outStream.writeByte(a_count);
              outStream.writeBytesView(accum, 0, a_count);
              a_count = 0;
            }
          }
        }
      }
      var lzwEncode_default = lzwEncode;
      function rgb888_to_rgb565(r, g, b) {
        return r << 8 & 63488 | g << 2 & 992 | b >> 3;
      }
      function rgba8888_to_rgba4444(r, g, b, a) {
        return r >> 4 | g & 240 | (b & 240) << 4 | (a & 240) << 8;
      }
      function rgb888_to_rgb444(r, g, b) {
        return r >> 4 << 8 | g & 240 | b >> 4;
      }
      function clamp(value, min, max) {
        return value < min ? min : value > max ? max : value;
      }
      function sqr(value) {
        return value * value;
      }
      function find_nn(bins, idx, hasAlpha) {
        var nn = 0;
        var err = 1e100;
        const bin1 = bins[idx];
        const n1 = bin1.cnt;
        const wa = bin1.ac;
        const wr = bin1.rc;
        const wg = bin1.gc;
        const wb = bin1.bc;
        for (var i = bin1.fw; i != 0; i = bins[i].fw) {
          const bin = bins[i];
          const n2 = bin.cnt;
          const nerr2 = n1 * n2 / (n1 + n2);
          if (nerr2 >= err)
            continue;
          var nerr = 0;
          if (hasAlpha) {
            nerr += nerr2 * sqr(bin.ac - wa);
            if (nerr >= err)
              continue;
          }
          nerr += nerr2 * sqr(bin.rc - wr);
          if (nerr >= err)
            continue;
          nerr += nerr2 * sqr(bin.gc - wg);
          if (nerr >= err)
            continue;
          nerr += nerr2 * sqr(bin.bc - wb);
          if (nerr >= err)
            continue;
          err = nerr;
          nn = i;
        }
        bin1.err = err;
        bin1.nn = nn;
      }
      function create_bin() {
        return {
          ac: 0,
          rc: 0,
          gc: 0,
          bc: 0,
          cnt: 0,
          nn: 0,
          fw: 0,
          bk: 0,
          tm: 0,
          mtm: 0,
          err: 0
        };
      }
      function create_bin_list(data, format) {
        const bincount = format === "rgb444" ? 4096 : 65536;
        const bins = new Array(bincount);
        const size = data.length;
        if (format === "rgba4444") {
          for (let i = 0; i < size; ++i) {
            const color = data[i];
            const a = color >> 24 & 255;
            const b = color >> 16 & 255;
            const g = color >> 8 & 255;
            const r = color & 255;
            const index = rgba8888_to_rgba4444(r, g, b, a);
            let bin = index in bins ? bins[index] : bins[index] = create_bin();
            bin.rc += r;
            bin.gc += g;
            bin.bc += b;
            bin.ac += a;
            bin.cnt++;
          }
        } else if (format === "rgb444") {
          for (let i = 0; i < size; ++i) {
            const color = data[i];
            const b = color >> 16 & 255;
            const g = color >> 8 & 255;
            const r = color & 255;
            const index = rgb888_to_rgb444(r, g, b);
            let bin = index in bins ? bins[index] : bins[index] = create_bin();
            bin.rc += r;
            bin.gc += g;
            bin.bc += b;
            bin.cnt++;
          }
        } else {
          for (let i = 0; i < size; ++i) {
            const color = data[i];
            const b = color >> 16 & 255;
            const g = color >> 8 & 255;
            const r = color & 255;
            const index = rgb888_to_rgb565(r, g, b);
            let bin = index in bins ? bins[index] : bins[index] = create_bin();
            bin.rc += r;
            bin.gc += g;
            bin.bc += b;
            bin.cnt++;
          }
        }
        return bins;
      }
      function quantize(rgba, maxColors, opts = {}) {
        const {
          format = "rgb565",
          clearAlpha = true,
          clearAlphaColor = 0,
          clearAlphaThreshold = 0,
          oneBitAlpha = false
        } = opts;
        if (!rgba || !rgba.buffer) {
          throw new Error("quantize() expected RGBA Uint8Array data");
        }
        if (!(rgba instanceof Uint8Array) && !(rgba instanceof Uint8ClampedArray)) {
          throw new Error("quantize() expected RGBA Uint8Array data");
        }
        const data = new Uint32Array(rgba.buffer);
        let useSqrt = opts.useSqrt !== false;
        const hasAlpha = format === "rgba4444";
        const bins = create_bin_list(data, format);
        const bincount = bins.length;
        const bincountMinusOne = bincount - 1;
        const heap = new Uint32Array(bincount + 1);
        var maxbins = 0;
        for (var i = 0; i < bincount; ++i) {
          const bin = bins[i];
          if (bin != null) {
            var d = 1 / bin.cnt;
            if (hasAlpha)
              bin.ac *= d;
            bin.rc *= d;
            bin.gc *= d;
            bin.bc *= d;
            bins[maxbins++] = bin;
          }
        }
        if (sqr(maxColors) / maxbins < 0.022) {
          useSqrt = false;
        }
        var i = 0;
        for (; i < maxbins - 1; ++i) {
          bins[i].fw = i + 1;
          bins[i + 1].bk = i;
          if (useSqrt)
            bins[i].cnt = Math.sqrt(bins[i].cnt);
        }
        if (useSqrt)
          bins[i].cnt = Math.sqrt(bins[i].cnt);
        var h, l, l2;
        for (i = 0; i < maxbins; ++i) {
          find_nn(bins, i, false);
          var err = bins[i].err;
          for (l = ++heap[0]; l > 1; l = l2) {
            l2 = l >> 1;
            if (bins[h = heap[l2]].err <= err)
              break;
            heap[l] = h;
          }
          heap[l] = i;
        }
        var extbins = maxbins - maxColors;
        for (i = 0; i < extbins; ) {
          var tb;
          for (; ; ) {
            var b1 = heap[1];
            tb = bins[b1];
            if (tb.tm >= tb.mtm && bins[tb.nn].mtm <= tb.tm)
              break;
            if (tb.mtm == bincountMinusOne)
              b1 = heap[1] = heap[heap[0]--];
            else {
              find_nn(bins, b1, false);
              tb.tm = i;
            }
            var err = bins[b1].err;
            for (l = 1; (l2 = l + l) <= heap[0]; l = l2) {
              if (l2 < heap[0] && bins[heap[l2]].err > bins[heap[l2 + 1]].err)
                l2++;
              if (err <= bins[h = heap[l2]].err)
                break;
              heap[l] = h;
            }
            heap[l] = b1;
          }
          var nb = bins[tb.nn];
          var n1 = tb.cnt;
          var n2 = nb.cnt;
          var d = 1 / (n1 + n2);
          if (hasAlpha)
            tb.ac = d * (n1 * tb.ac + n2 * nb.ac);
          tb.rc = d * (n1 * tb.rc + n2 * nb.rc);
          tb.gc = d * (n1 * tb.gc + n2 * nb.gc);
          tb.bc = d * (n1 * tb.bc + n2 * nb.bc);
          tb.cnt += nb.cnt;
          tb.mtm = ++i;
          bins[nb.bk].fw = nb.fw;
          bins[nb.fw].bk = nb.bk;
          nb.mtm = bincountMinusOne;
        }
        let palette = [];
        var k = 0;
        for (i = 0; ; ++k) {
          let r = clamp(Math.round(bins[i].rc), 0, 255);
          let g = clamp(Math.round(bins[i].gc), 0, 255);
          let b = clamp(Math.round(bins[i].bc), 0, 255);
          let a = 255;
          if (hasAlpha) {
            a = clamp(Math.round(bins[i].ac), 0, 255);
            if (oneBitAlpha) {
              const threshold = typeof oneBitAlpha === "number" ? oneBitAlpha : 127;
              a = a <= threshold ? 0 : 255;
            }
            if (clearAlpha && a <= clearAlphaThreshold) {
              r = g = b = clearAlphaColor;
              a = 0;
            }
          }
          const color = hasAlpha ? [r, g, b, a] : [r, g, b];
          const exists = existsInPalette(palette, color);
          if (!exists)
            palette.push(color);
          if ((i = bins[i].fw) == 0)
            break;
        }
        return palette;
      }
      function existsInPalette(palette, color) {
        for (let i = 0; i < palette.length; i++) {
          const p = palette[i];
          let matchesRGB = p[0] === color[0] && p[1] === color[1] && p[2] === color[2];
          let matchesAlpha = p.length >= 4 && color.length >= 4 ? p[3] === color[3] : true;
          if (matchesRGB && matchesAlpha)
            return true;
        }
        return false;
      }
      function euclideanDistanceSquared(a, b) {
        var sum = 0;
        var n;
        for (n = 0; n < a.length; n++) {
          const dx = a[n] - b[n];
          sum += dx * dx;
        }
        return sum;
      }
      function roundStep(byte, step) {
        return step > 1 ? Math.round(byte / step) * step : byte;
      }
      function prequantize(rgba, { roundRGB = 5, roundAlpha = 10, oneBitAlpha = null } = {}) {
        const data = new Uint32Array(rgba.buffer);
        for (let i = 0; i < data.length; i++) {
          const color = data[i];
          let a = color >> 24 & 255;
          let b = color >> 16 & 255;
          let g = color >> 8 & 255;
          let r = color & 255;
          a = roundStep(a, roundAlpha);
          if (oneBitAlpha) {
            const threshold = typeof oneBitAlpha === "number" ? oneBitAlpha : 127;
            a = a <= threshold ? 0 : 255;
          }
          r = roundStep(r, roundRGB);
          g = roundStep(g, roundRGB);
          b = roundStep(b, roundRGB);
          data[i] = a << 24 | b << 16 | g << 8 | r << 0;
        }
      }
      function applyPalette(rgba, palette, format = "rgb565") {
        if (!rgba || !rgba.buffer) {
          throw new Error("quantize() expected RGBA Uint8Array data");
        }
        if (!(rgba instanceof Uint8Array) && !(rgba instanceof Uint8ClampedArray)) {
          throw new Error("quantize() expected RGBA Uint8Array data");
        }
        if (palette.length > 256) {
          throw new Error("applyPalette() only works with 256 colors or less");
        }
        const data = new Uint32Array(rgba.buffer);
        const length = data.length;
        const bincount = format === "rgb444" ? 4096 : 65536;
        const index = new Uint8Array(length);
        const cache = new Array(bincount);
        const hasAlpha = format === "rgba4444";
        if (format === "rgba4444") {
          for (let i = 0; i < length; i++) {
            const color = data[i];
            const a = color >> 24 & 255;
            const b = color >> 16 & 255;
            const g = color >> 8 & 255;
            const r = color & 255;
            const key2 = rgba8888_to_rgba4444(r, g, b, a);
            const idx = key2 in cache ? cache[key2] : cache[key2] = nearestColorIndexRGBA(r, g, b, a, palette);
            index[i] = idx;
          }
        } else {
          const rgb888_to_key = format === "rgb444" ? rgb888_to_rgb444 : rgb888_to_rgb565;
          for (let i = 0; i < length; i++) {
            const color = data[i];
            const b = color >> 16 & 255;
            const g = color >> 8 & 255;
            const r = color & 255;
            const key2 = rgb888_to_key(r, g, b);
            const idx = key2 in cache ? cache[key2] : cache[key2] = nearestColorIndexRGB(r, g, b, palette);
            index[i] = idx;
          }
        }
        return index;
      }
      function nearestColorIndexRGBA(r, g, b, a, palette) {
        let k = 0;
        let mindist = 1e100;
        for (let i = 0; i < palette.length; i++) {
          const px2 = palette[i];
          const a2 = px2[3];
          let curdist = sqr2(a2 - a);
          if (curdist > mindist)
            continue;
          const r2 = px2[0];
          curdist += sqr2(r2 - r);
          if (curdist > mindist)
            continue;
          const g2 = px2[1];
          curdist += sqr2(g2 - g);
          if (curdist > mindist)
            continue;
          const b2 = px2[2];
          curdist += sqr2(b2 - b);
          if (curdist > mindist)
            continue;
          mindist = curdist;
          k = i;
        }
        return k;
      }
      function nearestColorIndexRGB(r, g, b, palette) {
        let k = 0;
        let mindist = 1e100;
        for (let i = 0; i < palette.length; i++) {
          const px2 = palette[i];
          const r2 = px2[0];
          let curdist = sqr2(r2 - r);
          if (curdist > mindist)
            continue;
          const g2 = px2[1];
          curdist += sqr2(g2 - g);
          if (curdist > mindist)
            continue;
          const b2 = px2[2];
          curdist += sqr2(b2 - b);
          if (curdist > mindist)
            continue;
          mindist = curdist;
          k = i;
        }
        return k;
      }
      function snapColorsToPalette(palette, knownColors, threshold = 5) {
        if (!palette.length || !knownColors.length)
          return;
        const paletteRGB = palette.map((p) => p.slice(0, 3));
        const thresholdSq = threshold * threshold;
        const dim = palette[0].length;
        for (let i = 0; i < knownColors.length; i++) {
          let color = knownColors[i];
          if (color.length < dim) {
            color = [color[0], color[1], color[2], 255];
          } else if (color.length > dim) {
            color = color.slice(0, 3);
          } else {
            color = color.slice();
          }
          const r = nearestColorIndexWithDistance(paletteRGB, color.slice(0, 3), euclideanDistanceSquared);
          const idx = r[0];
          const distanceSq = r[1];
          if (distanceSq > 0 && distanceSq <= thresholdSq) {
            palette[idx] = color;
          }
        }
      }
      function sqr2(a) {
        return a * a;
      }
      function nearestColorIndex(colors, pixel, distanceFn = euclideanDistanceSquared) {
        let minDist = Infinity;
        let minDistIndex = -1;
        for (let j = 0; j < colors.length; j++) {
          const paletteColor = colors[j];
          const dist = distanceFn(pixel, paletteColor);
          if (dist < minDist) {
            minDist = dist;
            minDistIndex = j;
          }
        }
        return minDistIndex;
      }
      function nearestColorIndexWithDistance(colors, pixel, distanceFn = euclideanDistanceSquared) {
        let minDist = Infinity;
        let minDistIndex = -1;
        for (let j = 0; j < colors.length; j++) {
          const paletteColor = colors[j];
          const dist = distanceFn(pixel, paletteColor);
          if (dist < minDist) {
            minDist = dist;
            minDistIndex = j;
          }
        }
        return [minDistIndex, minDist];
      }
      function nearestColor(colors, pixel, distanceFn = euclideanDistanceSquared) {
        return colors[nearestColorIndex(colors, pixel, distanceFn)];
      }
      function GIFEncoder(opt = {}) {
        const { initialCapacity = 4096, auto = true } = opt;
        const stream = createStream(initialCapacity);
        const HSIZE = 5003;
        const accum = new Uint8Array(256);
        const htab = new Int32Array(HSIZE);
        const codetab = new Int32Array(HSIZE);
        let hasInit = false;
        return {
          reset() {
            stream.reset();
            hasInit = false;
          },
          finish() {
            stream.writeByte(constants_default.trailer);
          },
          bytes() {
            return stream.bytes();
          },
          bytesView() {
            return stream.bytesView();
          },
          get buffer() {
            return stream.buffer;
          },
          get stream() {
            return stream;
          },
          writeHeader,
          writeFrame(index, width, height, opts = {}) {
            const {
              transparent = false,
              transparentIndex = 0,
              delay = 0,
              palette = null,
              repeat = 0,
              colorDepth = 8,
              dispose = -1
            } = opts;
            let first = false;
            if (auto) {
              if (!hasInit) {
                first = true;
                writeHeader();
                hasInit = true;
              }
            } else {
              first = Boolean(opts.first);
            }
            width = Math.max(0, Math.floor(width));
            height = Math.max(0, Math.floor(height));
            if (first) {
              if (!palette) {
                throw new Error("First frame must include a { palette } option");
              }
              encodeLogicalScreenDescriptor(stream, width, height, palette, colorDepth);
              encodeColorTable(stream, palette);
              if (repeat >= 0) {
                encodeNetscapeExt(stream, repeat);
              }
            }
            const delayTime = Math.round(delay / 10);
            encodeGraphicControlExt(stream, dispose, delayTime, transparent, transparentIndex);
            const useLocalColorTable = Boolean(palette) && !first;
            encodeImageDescriptor(stream, width, height, useLocalColorTable ? palette : null);
            if (useLocalColorTable)
              encodeColorTable(stream, palette);
            encodePixels(stream, index, width, height, colorDepth, accum, htab, codetab);
          }
        };
        function writeHeader() {
          writeUTFBytes(stream, "GIF89a");
        }
      }
      function encodeGraphicControlExt(stream, dispose, delay, transparent, transparentIndex) {
        stream.writeByte(33);
        stream.writeByte(249);
        stream.writeByte(4);
        if (transparentIndex < 0) {
          transparentIndex = 0;
          transparent = false;
        }
        var transp, disp;
        if (!transparent) {
          transp = 0;
          disp = 0;
        } else {
          transp = 1;
          disp = 2;
        }
        if (dispose >= 0) {
          disp = dispose & 7;
        }
        disp <<= 2;
        const userInput = 0;
        stream.writeByte(0 | disp | userInput | transp);
        writeUInt16(stream, delay);
        stream.writeByte(transparentIndex || 0);
        stream.writeByte(0);
      }
      function encodeLogicalScreenDescriptor(stream, width, height, palette, colorDepth = 8) {
        const globalColorTableFlag = 1;
        const sortFlag = 0;
        const globalColorTableSize = colorTableSize(palette.length) - 1;
        const fields = globalColorTableFlag << 7 | colorDepth - 1 << 4 | sortFlag << 3 | globalColorTableSize;
        const backgroundColorIndex = 0;
        const pixelAspectRatio = 0;
        writeUInt16(stream, width);
        writeUInt16(stream, height);
        stream.writeBytes([fields, backgroundColorIndex, pixelAspectRatio]);
      }
      function encodeNetscapeExt(stream, repeat) {
        stream.writeByte(33);
        stream.writeByte(255);
        stream.writeByte(11);
        writeUTFBytes(stream, "NETSCAPE2.0");
        stream.writeByte(3);
        stream.writeByte(1);
        writeUInt16(stream, repeat);
        stream.writeByte(0);
      }
      function encodeColorTable(stream, palette) {
        const colorTableLength = 1 << colorTableSize(palette.length);
        for (let i = 0; i < colorTableLength; i++) {
          let color = [0, 0, 0];
          if (i < palette.length) {
            color = palette[i];
          }
          stream.writeByte(color[0]);
          stream.writeByte(color[1]);
          stream.writeByte(color[2]);
        }
      }
      function encodeImageDescriptor(stream, width, height, localPalette) {
        stream.writeByte(44);
        writeUInt16(stream, 0);
        writeUInt16(stream, 0);
        writeUInt16(stream, width);
        writeUInt16(stream, height);
        if (localPalette) {
          const interlace = 0;
          const sorted = 0;
          const palSize = colorTableSize(localPalette.length) - 1;
          stream.writeByte(128 | interlace | sorted | 0 | palSize);
        } else {
          stream.writeByte(0);
        }
      }
      function encodePixels(stream, index, width, height, colorDepth = 8, accum, htab, codetab) {
        lzwEncode_default(width, height, index, colorDepth, stream, accum, htab, codetab);
      }
      function writeUInt16(stream, short) {
        stream.writeByte(short & 255);
        stream.writeByte(short >> 8 & 255);
      }
      function writeUTFBytes(stream, text2) {
        for (var i = 0; i < text2.length; i++) {
          stream.writeByte(text2.charCodeAt(i));
        }
      }
      function colorTableSize(length) {
        return Math.max(Math.ceil(Math.log2(length)), 1);
      }
      var src_default = GIFEncoder;
    }
  });

  // build/src/workspace/codec.js
  init_browser();

  // node_modules/tsmetta/browser/wire.js
  init_shared_T6ZAR3KA();

  // build/src/motion.js
  init_browser();

  // build/src/engine.js
  init_browser();
  function text(atom) {
    return spelledText(atom, (_leaf, spelled) => spelled);
  }
  function spelledText(atom, spell) {
    if (typeof atom === "boolean")
      return atom ? "True" : "False";
    if (!(atom instanceof Expression)) {
      return atom instanceof Atom ? spell(atom, leafText(atom)) : String(atom);
    }
    const out = [];
    const work = [atom];
    while (work.length > 0) {
      const step = work.pop();
      if (typeof step === "string") {
        out.push(step);
        continue;
      }
      if (step instanceof Expression) {
        out.push("(");
        work.push(")");
        for (let at = step.items.length - 1; at >= 0; at -= 1) {
          work.push(step.items[at]);
          if (at > 0)
            work.push(" ");
        }
        continue;
      }
      out.push(spell(step, leafText(step)));
    }
    return out.join("");
  }
  function leafText(atom) {
    return atom instanceof Grounded && typeof atom.value === "boolean" ? atom.value ? "True" : "False" : String(atom);
  }
  function quoted(value) {
    return text(toAtom(value));
  }
  function numberOf(atom) {
    if (!(atom instanceof Grounded))
      return null;
    const value = atom.value;
    if (typeof value === "number")
      return value;
    if (typeof value === "bigint")
      return Number(value);
    if (value instanceof Rational)
      return value.valueOf();
    return null;
  }

  // build/src/motion.js
  var CURVE_SAMPLE_COUNT = 65;
  var ENDPOINT_TOLERANCE = 1e-9;
  var SETTLE_OVERSHOOT = 0.35;
  function validated(samples, name, low, high) {
    if (samples.length < 2) {
      throw new TypeError("samples must hold at least two numbers");
    }
    const normalized = samples.map((value, index) => {
      if (!Number.isFinite(value)) {
        throw new TypeError(`${name} sample ${index} must be a finite number, got ${quoted(value)}`);
      }
      if (value < low - ENDPOINT_TOLERANCE || value > high + ENDPOINT_TOLERANCE) {
        throw new RangeError(`${name} sample ${index} must be from ${low} to ${high}, got ${quoted(float(value))}`);
      }
      return Math.min(high, Math.max(low, value));
    });
    const first = normalized[0];
    const last = normalized[normalized.length - 1];
    if (Math.abs(first) > ENDPOINT_TOLERANCE) {
      throw new RangeError(`the first ${name} sample must be 0, got ${quoted(float(first))}`);
    }
    if (Math.abs(last - 1) > ENDPOINT_TOLERANCE) {
      throw new RangeError(`the last ${name} sample must be 1, got ${quoted(float(last))}`);
    }
    normalized[0] = 0;
    normalized[normalized.length - 1] = 1;
    return normalized;
  }
  var SampledCurve = class {
    samples;
    constructor(samples) {
      this.samples = samples;
    }
    /** The law's value at one bounded clock reading. */
    at(amount) {
      if (!Number.isFinite(amount)) {
        throw new TypeError(`amount must be a finite number, got ${quoted(amount)}`);
      }
      const bounded = Math.min(1, Math.max(0, amount));
      const position = bounded * (this.samples.length - 1);
      const left = Math.min(this.samples.length - 2, Math.floor(position));
      const fraction = position - left;
      const before = this.samples[left];
      const after = this.samples[left + 1];
      return before + (after - before) * fraction;
    }
    /** The compact form a renderer is handed. */
    toJSON() {
      return [...this.samples];
    }
  };
  var ProgressCurve = class extends SampledCurve {
    constructor(samples) {
      const normalized = validated(samples, "progress", 0, 1);
      for (let index = 1; index < normalized.length; index += 1) {
        const previous = normalized[index - 1];
        const current = normalized[index];
        if (current + ENDPOINT_TOLERANCE < previous) {
          throw new RangeError(`progress samples must not move backwards; sample ${index - 1} is ${quoted(float(previous))} and sample ${index} is ${quoted(float(current))}`);
        }
      }
      super(normalized);
    }
  };
  var SettleCurve = class extends SampledCurve {
    constructor(samples) {
      super(validated(samples, "settle", -SETTLE_OVERSHOOT, 1 + SETTLE_OVERSHOOT));
    }
  };
  var smootherstep = (amount) => amount * amount * amount * (amount * (amount * 6 - 15) + 10);
  var DEFAULT_PROGRESS_CURVE = new ProgressCurve(Array.from({ length: CURVE_SAMPLE_COUNT }, (_unused, index) => smootherstep(index / (CURVE_SAMPLE_COUNT - 1))));
  var SETTLE_SAMPLES = [
    0,
    0.004124262386402407,
    0.015844713954868986,
    0.03419286441484003,
    0.05825655605159471,
    0.08718104112176751,
    0.12016946100393869,
    0.15648279178624086,
    0.1954393179623642,
    0.23641369273236315,
    0.2788356401103728,
    0.3221883506686897,
    0.3660066193334866,
    0.40987477022474783,
    0.45342441013108536,
    0.49633204885465415,
    0.5383166213748657,
    0.5791369435812398,
    0.6185891302318696,
    0.6565040008181943,
    0.6927444961701273,
    0.7272031259267956,
    0.7597994644337772,
    0.7904777102124152,
    0.8192043218834054,
    0.8459657413166664,
    0.8707662128223872,
    0.8936257053927256,
    0.9145779433473998,
    0.9336685492259862,
    0.9509533014008258,
    0.9664965076521642,
    0.9803694948459911,
    0.9926492138790759,
    1.0034169581986199,
    1.0127571934592021,
    1.0207564952405506,
    1.0275025912093083,
    1.0330835036594874,
    1.03758678800291,
    1.0410988624958433,
    1.043704424274624,
    1.045485946624887,
    1.0465232523197778,
    1.0468931578262528,
    1.0466691831894284,
    1.0459213224574821,
    1.0447158695985796,
    1.0431152949818119,
    1.0411781676415397,
    1.0389591187145786,
    1.0365088416282806,
    1.0338741248211294,
    1.0310979129925235,
    1.028219393101914,
    1.0252741015665505,
    1.022294049339259,
    1.0193078617806233,
    1.0163409304716882,
    1.0134155743420394,
    1.0105512077123173,
    1.007764513068541,
    1.005069616596944,
    1.0024782647113772,
    1
  ];
  var DEFAULT_SETTLE_CURVE = new SettleCurve(SETTLE_SAMPLES);

  // build/src/workspace/codec.js
  function records(root2, replace) {
    const memory = /* @__PURE__ */ new Map();
    function visit(value) {
      if (value === null || typeof value !== "object")
        return value;
      const old = memory.get(value);
      if (old !== void 0)
        return old;
      if (value instanceof Map) {
        const copy2 = /* @__PURE__ */ new Map();
        memory.set(value, copy2);
        for (const [key2, one2] of value)
          copy2.set(visit(key2), visit(one2));
        return copy2;
      }
      if (value instanceof Set) {
        const copy2 = /* @__PURE__ */ new Set();
        memory.set(value, copy2);
        for (const one2 of value)
          copy2.add(visit(one2));
        return copy2;
      }
      const replacement = replace(value);
      const copy = replacement?.value ?? (Array.isArray(value) ? new Array(value.length) : {});
      memory.set(value, copy);
      const fields = replacement === void 0 ? value : replacement.fields;
      if (fields !== void 0)
        for (const [key2, one2] of Object.entries(fields)) {
          Object.defineProperty(copy, key2, { value: visit(one2), enumerable: true, writable: true, configurable: true });
        }
      return copy;
    }
    return visit(root2);
  }
  function pack(value) {
    const atoms = [];
    const data = records(value, (one2) => {
      if (one2 instanceof ProgressCurve || one2 instanceof SettleCurve) {
        return { value: { $curve: one2 instanceof ProgressCurve ? "progress" : "settle" }, fields: { samples: one2.samples } };
      }
      if (!(one2 instanceof Atom))
        return void 0;
      const id = atoms.length;
      atoms.push(encodeEngine(one2));
      return { value: { $atom: id } };
    });
    return { atoms, data };
  }
  function unpack(packet) {
    const atoms = packet.atoms.map((tokens) => decodeEngine(tokens, {}));
    return records(packet.data, (one2) => {
      if ("$curve" in one2 && "samples" in one2) {
        const samples = one2.samples;
        const curve = one2.$curve === "progress" ? new ProgressCurve(samples) : one2.$curve === "settle" ? new SettleCurve(samples) : null;
        if (curve === null)
          throw new RangeError("invalid worker motion curve");
        return { value: curve, fields: { samples } };
      }
      if (!("$atom" in one2))
        return void 0;
      const atom = atoms[Number(one2.$atom)];
      if (atom === void 0)
        throw new RangeError("invalid worker atom reference");
      return { value: atom };
    });
  }

  // build/src/workspace/worker-client.js
  function workerBench(worker, next = counter()) {
    let failed = null;
    const pending2 = /* @__PURE__ */ new Map();
    const stop = (error) => {
      failed = error;
      worker.terminate();
      for (const waiter of pending2.values())
        waiter.reject(error);
      pending2.clear();
    };
    worker.addEventListener("error", (event) => {
      event.preventDefault();
      stop(new Error(event.message || "The evaluation worker failed."));
    });
    worker.addEventListener("messageerror", () => stop(new Error("The evaluation worker returned an unreadable message.")));
    worker.addEventListener("message", (event) => {
      const waiter = pending2.get(event.data.id);
      if (!waiter)
        return;
      pending2.delete(event.data.id);
      if (event.data.error !== void 0)
        waiter.reject(new Error(event.data.error));
      else {
        try {
          waiter.resolve(unpack(event.data.packet));
        } catch (error) {
          waiter.reject(error instanceof Error ? error : new Error(String(error)));
        }
      }
    });
    return {
      call(method, ...args) {
        if (failed)
          return Promise.reject(failed);
        return new Promise((resolve, reject) => {
          const id = next();
          pending2.set(id, { resolve: (value) => resolve(value), reject });
          try {
            worker.postMessage({ id, method, packet: pack(args) });
          } catch (error) {
            pending2.delete(id);
            reject(error);
          }
        });
      },
      dispose: () => stop(new Error("The workspace was closed.")),
      get failure() {
        return failed;
      }
    };
  }
  function counter() {
    let sequence = 0;
    return () => ++sequence;
  }
  var STATELESS = /* @__PURE__ */ new Set(["reduce", "layout"]);
  function poolLimit(cores, memoryGiB) {
    const byCores = Math.min(4, Math.ceil((cores || 1) / 2));
    const byMemory = memoryGiB === void 0 || !Number.isFinite(memoryGiB) ? byCores : memoryGiB <= 2 ? 1 : memoryGiB <= 4 ? 2 : byCores;
    return Math.max(1, Math.min(byCores, byMemory));
  }
  function workerPool(spawn, limit) {
    if (!Number.isInteger(limit) || limit < 1)
      throw new RangeError(`a worker pool needs at least one worker, got ${limit}`);
    const members = [];
    const next = counter();
    const join = () => {
      const member = { bench: workerBench(spawn(), next), inFlight: 0 };
      members.push(member);
      return member;
    };
    join();
    let closed = null;
    const retire = (member) => {
      setTimeout(() => {
        const at = members.indexOf(member);
        if (at <= 0 || member.inFlight > 0)
          return;
        members.splice(at, 1);
        member.bench.dispose();
      }, 0);
    };
    const send = (member, method, args) => {
      member.inFlight += 1;
      return member.bench.call(method, ...args).finally(() => {
        member.inFlight -= 1;
        if (member.inFlight === 0 && member !== members[0])
          retire(member);
      });
    };
    return {
      capacity: limit,
      call(method, ...args) {
        if (closed)
          return Promise.reject(closed);
        if (!STATELESS.has(method))
          return send(members[0], method, args);
        const live = members.filter((member) => member.bench.failure === null);
        const idle = live.find((member) => member.inFlight === 0);
        if (idle !== void 0)
          return send(idle, method, args);
        if (members.length < limit)
          return send(join(), method, args);
        const least = live.reduce((best, member) => best === void 0 || member.inFlight < best.inFlight ? member : best, void 0);
        return send(least ?? members[0], method, args);
      },
      dispose: () => {
        closed = new Error("The workspace was closed.");
        for (const member of members.splice(0))
          member.bench.dispose();
      }
    };
  }

  // build/src/settings.js
  init_browser();

  // build/src/activation.js
  function activationGlow(expansion = 2.5, blur = 0.85, opacity = 0.52) {
    for (const [name, value] of [
      ["expansion", expansion],
      ["blur", blur],
      ["opacity", opacity]
    ]) {
      if (!Number.isFinite(value)) {
        throw new RangeError(`${name} must be a finite number`);
      }
    }
    if (expansion <= 0)
      throw new RangeError("expansion must be greater than 0");
    if (blur < 0)
      throw new RangeError("blur must be non-negative");
    if (opacity < 0 || opacity > 1) {
      throw new RangeError("opacity must be from 0 through 1");
    }
    return { expansion, blur, opacity };
  }
  var DEFAULT_ACTIVATION_GLOW = activationGlow();

  // build/src/field.js
  var FORM_GAP = 26;
  var REGION_PAD = 18;
  var REGION_LABEL = 22;
  function boxRound(edges) {
    return [
      edges[0] - REGION_PAD,
      edges[1] - REGION_PAD - REGION_LABEL,
      edges[2] + REGION_PAD,
      edges[3] + REGION_PAD
    ];
  }
  var REGION_MIN = 90;
  var MIN_SCALE = 1;
  var MAX_STAGE_GROWTH = 4;
  var STAGE_WIDTH = 800;
  var STAGE_HEIGHT = 440;
  var MAX_ZOOM = 2;
  function* walkRegionTree(roots) {
    const stack = [...roots].reverse();
    const seen = /* @__PURE__ */ new Set();
    while (stack.length > 0) {
      const region = stack.pop();
      if (seen.has(region)) {
        throw new TypeError(`region ${region.key} is repeated; regions must form a tree`);
      }
      seen.add(region);
      yield region;
      for (let index = region.children.length - 1; index >= 0; index -= 1) {
        stack.push(region.children[index]);
      }
    }
  }
  var Region = class {
    key;
    label;
    style;
    split;
    children;
    constructor(key2, label, style2 = "space", split2 = false, children = []) {
      this.key = key2;
      this.label = label;
      this.style = style2;
      this.split = split2;
      this.children = children;
    }
    /** This region and its descendants, outermost first, without recursion. */
    *walk() {
      yield* walkRegionTree([this]);
    }
  };
  function isStore(style2) {
    return style2 === "space" || style2 === "state";
  }
  function magnified(zooms, minScale = MIN_SCALE, maxGrowth = MAX_STAGE_GROWTH) {
    let smallest = minScale;
    if (zooms.size > 0)
      smallest = Math.min(...zooms.values());
    if (minScale <= 0 || smallest <= 0 || smallest >= minScale)
      return 1;
    return Math.max(1, Math.min(maxGrowth, minScale / smallest));
  }
  function box(key2, rect, label, style2) {
    return {
      key: key2,
      x: rect[0] + REGION_PAD / 2,
      y: rect[1] + REGION_PAD / 2,
      width: Math.max(REGION_MIN, rect[2] - rect[0] - REGION_PAD),
      height: Math.max(REGION_MIN, rect[3] - rect[1] - REGION_PAD),
      label,
      style: style2
    };
  }

  // build/src/rounding.js
  function roundHalfEven(value) {
    if (!Number.isFinite(value)) {
      throw new RangeError(`a rounded value must be finite, got ${value}`);
    }
    const below = Math.floor(value);
    const fraction = value - below;
    if (fraction < 0.5)
      return below === 0 ? 0 : below;
    if (fraction > 0.5)
      return below + 1;
    return below % 2 === 0 ? below : below + 1;
  }
  function fixedHalfEven(value, places) {
    if (!Number.isFinite(value)) {
      throw new RangeError(`a rounded value must be finite, got ${value}`);
    }
    if (!Number.isInteger(places) || places < 0 || places > 100) {
      throw new RangeError(`decimal places must be a whole number from 0 to 100, got ${places}`);
    }
    const doubled = value * 2 ** (places + 1);
    let written;
    if (Number.isInteger(doubled) && Math.abs(doubled % 2) === 1) {
      const halves = BigInt(doubled) * 5n ** BigInt(places);
      const below = (halves - 1n) / 2n;
      const nearest = below % 2n === 0n ? below : below + 1n;
      const magnitude = (nearest < 0n ? -nearest : nearest).toString().padStart(places + 1, "0");
      const whole = magnitude.slice(0, magnitude.length - places);
      const fraction = magnitude.slice(magnitude.length - places);
      written = `${nearest < 0n || nearest === 0n && value < 0 ? "-" : ""}${whole}${places > 0 ? `.${fraction}` : ""}`;
    } else {
      written = value.toFixed(places);
    }
    if (written.includes(".")) {
      let end = written.length;
      while (written.charCodeAt(end - 1) === 48)
        end -= 1;
      if (written.charCodeAt(end - 1) === 46)
        end -= 1;
      written = written.slice(0, end);
    }
    return written === "-0" ? "0" : written;
  }

  // build/src/gif.js
  var DEFAULT_MORPH_MS = 550;
  var DEFAULT_STEP_MS = 20;
  var DEFAULT_HOLD_MS = 120;
  var DEFAULT_MAX_FRAMES = 360;
  function stepPaces(demands, options = {}) {
    const morphMs = options.morphMs ?? DEFAULT_MORPH_MS;
    const stepMs = options.stepMs ?? DEFAULT_STEP_MS;
    const maxFrames = options.maxFrames ?? DEFAULT_MAX_FRAMES;
    const explicit = options.explicit;
    if (!Number.isFinite(morphMs) || morphMs < 0) {
      throw new RangeError("morphMs must be a non-negative finite number");
    }
    if (!Number.isFinite(stepMs) || stepMs <= 0) {
      throw new RangeError("stepMs must be a positive finite number");
    }
    if (maxFrames !== Number.POSITIVE_INFINITY && (!Number.isInteger(maxFrames) || maxFrames < 1)) {
      throw new RangeError("maxFrames must be a positive integer, or unbounded");
    }
    if (explicit !== void 0 && (!Number.isInteger(explicit) || explicit < 1)) {
      throw new RangeError("explicit frames per step must be a positive integer");
    }
    for (const demand of demands) {
      if (!Number.isFinite(demand) || demand < 1)
        throw new RangeError(`a step's demand must be a finite number of at least 1, got ${demand}`);
    }
    const transitions = demands.length;
    if (transitions + 1 > maxFrames) {
      throw new RangeError(`maxFrames=${maxFrames} cannot retain ${transitions + 1} semantic states`);
    }
    const perMorph = explicit ?? morphMs / stepMs;
    const wanted = demands.map((demand) => Math.max(1, Math.floor(perMorph * demand + 0.5)));
    const budget = maxFrames - 1;
    const asked3 = wanted.reduce((sum, count) => sum + count, 0);
    let drawings = wanted;
    if (asked3 > budget) {
      const beyond = wanted.map((count) => count - 1);
      const pool = budget - transitions;
      const total = asked3 - transitions;
      const quotas = beyond.map((extra) => pool * extra / total);
      drawings = quotas.map((quota) => 1 + Math.floor(quota));
      let left = budget - drawings.reduce((sum, count) => sum + count, 0);
      const order = quotas.map((quota, index) => [quota - Math.floor(quota), index]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
      for (const [, index] of order) {
        if (left <= 0)
          break;
        drawings[index] += 1;
        left -= 1;
      }
    }
    return demands.map((demand, index) => ({ drawings: drawings[index], morphMs: morphMs * demand }));
  }
  function* transitionSamples(paces, holdMs) {
    for (const [at, pace] of paces.entries()) {
      const transitionMs = pace.morphMs / Math.max(1, pace.drawings - 1);
      for (let step = 1; step <= pace.drawings; step += 1) {
        yield {
          index: at + 1,
          amount: step / pace.drawings,
          duration: roundHalfEven(step === pace.drawings ? holdMs : transitionMs)
        };
      }
    }
  }

  // build/src/reduce-model.js
  var DEFAULT_MAX_EVENTS = 1e4;
  var DEFAULT_MAX_STEPS = 1e3;

  // build/src/model.js
  init_browser();

  // node_modules/ansi-regex/index.js
  function ansiRegex({ onlyFirst = false } = {}) {
    const ST = "(?:\\u0007|\\u001B\\u005C|\\u009C)";
    const osc = `(?:\\u001B\\][^\\u0007\\u001B\\u009C]*${ST})`;
    const csi = "[\\u001B\\u009B][[\\]()#;?]*(?:\\d{1,4}(?:[;:]\\d{0,4})*)?[\\dA-PR-TZcf-nq-uy=><~]";
    const pattern = `${osc}|${csi}`;
    return new RegExp(pattern, onlyFirst ? void 0 : "g");
  }

  // node_modules/strip-ansi/index.js
  var regex = ansiRegex();
  function stripAnsi(string) {
    if (typeof string !== "string") {
      throw new TypeError(`Expected a \`string\`, got \`${typeof string}\``);
    }
    if (!string.includes("\x1B") && !string.includes("\x9B")) {
      return string;
    }
    return string.replace(regex, "");
  }

  // node_modules/get-east-asian-width/lookup-data.js
  var ambiguousMinimalCodePoint = 161;
  var ambiguousMaximumCodePoint = 1114109;
  var ambiguousRanges = [161, 161, 164, 164, 167, 168, 170, 170, 173, 174, 176, 180, 182, 186, 188, 191, 198, 198, 208, 208, 215, 216, 222, 225, 230, 230, 232, 234, 236, 237, 240, 240, 242, 243, 247, 250, 252, 252, 254, 254, 257, 257, 273, 273, 275, 275, 283, 283, 294, 295, 299, 299, 305, 307, 312, 312, 319, 322, 324, 324, 328, 331, 333, 333, 338, 339, 358, 359, 363, 363, 462, 462, 464, 464, 466, 466, 468, 468, 470, 470, 472, 472, 474, 474, 476, 476, 593, 593, 609, 609, 708, 708, 711, 711, 713, 715, 717, 717, 720, 720, 728, 731, 733, 733, 735, 735, 768, 879, 913, 929, 931, 937, 945, 961, 963, 969, 1025, 1025, 1040, 1103, 1105, 1105, 8208, 8208, 8211, 8214, 8216, 8217, 8220, 8221, 8224, 8226, 8228, 8231, 8240, 8240, 8242, 8243, 8245, 8245, 8251, 8251, 8254, 8254, 8308, 8308, 8319, 8319, 8321, 8324, 8364, 8364, 8451, 8451, 8453, 8453, 8457, 8457, 8467, 8467, 8470, 8470, 8481, 8482, 8486, 8486, 8491, 8491, 8531, 8532, 8539, 8542, 8544, 8555, 8560, 8569, 8585, 8585, 8592, 8601, 8632, 8633, 8658, 8658, 8660, 8660, 8679, 8679, 8704, 8704, 8706, 8707, 8711, 8712, 8715, 8715, 8719, 8719, 8721, 8721, 8725, 8725, 8730, 8730, 8733, 8736, 8739, 8739, 8741, 8741, 8743, 8748, 8750, 8750, 8756, 8759, 8764, 8765, 8776, 8776, 8780, 8780, 8786, 8786, 8800, 8801, 8804, 8807, 8810, 8811, 8814, 8815, 8834, 8835, 8838, 8839, 8853, 8853, 8857, 8857, 8869, 8869, 8895, 8895, 8978, 8978, 9312, 9449, 9451, 9547, 9552, 9587, 9600, 9615, 9618, 9621, 9632, 9633, 9635, 9641, 9650, 9651, 9654, 9655, 9660, 9661, 9664, 9665, 9670, 9672, 9675, 9675, 9678, 9681, 9698, 9701, 9711, 9711, 9733, 9734, 9737, 9737, 9742, 9743, 9756, 9756, 9758, 9758, 9792, 9792, 9794, 9794, 9824, 9825, 9827, 9829, 9831, 9834, 9836, 9837, 9839, 9839, 9886, 9887, 9919, 9919, 9926, 9933, 9935, 9939, 9941, 9953, 9955, 9955, 9960, 9961, 9963, 9969, 9972, 9972, 9974, 9977, 9979, 9980, 9982, 9983, 10045, 10045, 10102, 10111, 11094, 11097, 12872, 12879, 57344, 63743, 65024, 65039, 65533, 65533, 127232, 127242, 127248, 127277, 127280, 127337, 127344, 127373, 127375, 127376, 127387, 127404, 917760, 917999, 983040, 1048573, 1048576, 1114109];
  var fullwidthMinimalCodePoint = 12288;
  var fullwidthMaximumCodePoint = 65510;
  var fullwidthRanges = [12288, 12288, 65281, 65376, 65504, 65510];
  var wideMinimalCodePoint = 4352;
  var wideMaximumCodePoint = 262141;
  var wideRanges = [4352, 4447, 8986, 8987, 9001, 9002, 9193, 9196, 9200, 9200, 9203, 9203, 9725, 9726, 9748, 9749, 9776, 9783, 9800, 9811, 9855, 9855, 9866, 9871, 9875, 9875, 9889, 9889, 9898, 9899, 9917, 9918, 9924, 9925, 9934, 9934, 9940, 9940, 9962, 9962, 9970, 9971, 9973, 9973, 9978, 9978, 9981, 9981, 9989, 9989, 9994, 9995, 10024, 10024, 10060, 10060, 10062, 10062, 10067, 10069, 10071, 10071, 10133, 10135, 10160, 10160, 10175, 10175, 11035, 11036, 11088, 11088, 11093, 11093, 11904, 11929, 11931, 12019, 12032, 12245, 12272, 12287, 12289, 12350, 12353, 12438, 12441, 12543, 12549, 12591, 12593, 12686, 12688, 12773, 12783, 12830, 12832, 12871, 12880, 42124, 42128, 42182, 43360, 43388, 44032, 55203, 63744, 64255, 65040, 65049, 65072, 65106, 65108, 65126, 65128, 65131, 94176, 94180, 94192, 94198, 94208, 101594, 101631, 101664, 101760, 101874, 101888, 102801, 102816, 102866, 110576, 110579, 110581, 110587, 110589, 110590, 110592, 110888, 110898, 110898, 110928, 110930, 110933, 110933, 110948, 110952, 110960, 111355, 119552, 119638, 119648, 119670, 126980, 126980, 127183, 127183, 127374, 127374, 127377, 127386, 127406, 127406, 127488, 127490, 127504, 127547, 127552, 127560, 127568, 127569, 127584, 127589, 127744, 127776, 127789, 127797, 127799, 127868, 127870, 127891, 127904, 127946, 127951, 127955, 127968, 127984, 127988, 127988, 127992, 128062, 128064, 128064, 128066, 128252, 128255, 128317, 128331, 128334, 128336, 128359, 128378, 128378, 128405, 128406, 128420, 128420, 128507, 128591, 128640, 128709, 128716, 128716, 128720, 128722, 128725, 128729, 128732, 128735, 128747, 128748, 128756, 128764, 128986, 128986, 128992, 129003, 129008, 129008, 129292, 129338, 129340, 129349, 129351, 129535, 129648, 129660, 129664, 129734, 129736, 129736, 129740, 129757, 129759, 129771, 129775, 129786, 131072, 196605, 196608, 262141];

  // node_modules/get-east-asian-width/utilities.js
  var isInRange = (ranges, codePoint) => {
    let low = 0;
    let high = Math.floor(ranges.length / 2) - 1;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const i = mid * 2;
      if (codePoint < ranges[i]) {
        high = mid - 1;
      } else if (codePoint > ranges[i + 1]) {
        low = mid + 1;
      } else {
        return true;
      }
    }
    return false;
  };

  // node_modules/get-east-asian-width/lookup.js
  var commonCjkCodePoint = 19968;
  var [wideFastPathStart, wideFastPathEnd] = /* @__PURE__ */ findWideFastPathRange(wideRanges);
  function findWideFastPathRange(ranges) {
    let fastPathStart = ranges[0];
    let fastPathEnd = ranges[1];
    for (let index = 0; index < ranges.length; index += 2) {
      const start2 = ranges[index];
      const end = ranges[index + 1];
      if (commonCjkCodePoint >= start2 && commonCjkCodePoint <= end) {
        return [start2, end];
      }
      if (end - start2 > fastPathEnd - fastPathStart) {
        fastPathStart = start2;
        fastPathEnd = end;
      }
    }
    return [fastPathStart, fastPathEnd];
  }
  var isAmbiguous = (codePoint) => {
    if (codePoint < ambiguousMinimalCodePoint || codePoint > ambiguousMaximumCodePoint) {
      return false;
    }
    return isInRange(ambiguousRanges, codePoint);
  };
  var isFullwidth = (codePoint) => {
    if (codePoint < fullwidthMinimalCodePoint || codePoint > fullwidthMaximumCodePoint) {
      return false;
    }
    return isInRange(fullwidthRanges, codePoint);
  };
  var isWide = (codePoint) => {
    if (codePoint >= wideFastPathStart && codePoint <= wideFastPathEnd) {
      return true;
    }
    if (codePoint < wideMinimalCodePoint || codePoint > wideMaximumCodePoint) {
      return false;
    }
    return isInRange(wideRanges, codePoint);
  };

  // node_modules/get-east-asian-width/index.js
  function validate(codePoint) {
    if (!Number.isSafeInteger(codePoint)) {
      throw new TypeError(`Expected a code point, got \`${typeof codePoint}\`.`);
    }
  }
  function eastAsianWidth(codePoint, { ambiguousAsWide = false } = {}) {
    validate(codePoint);
    if (isFullwidth(codePoint) || isWide(codePoint) || ambiguousAsWide && isAmbiguous(codePoint)) {
      return 2;
    }
    return 1;
  }

  // node_modules/string-width/index.js
  var segmenter = new Intl.Segmenter();
  var visibleCharacterRegex = new RegExp("[^\\p{Default_Ignorable_Code_Point}\\p{Control}\\p{Format}\\p{Nonspacing_Mark}\\p{Enclosing_Mark}\\p{Surrogate}]", "v");
  var spacingMarkRegex = new RegExp("\\p{Spacing_Mark}", "v");
  var rgiEmojiRegex = new RegExp("^\\p{RGI_Emoji}$", "v");
  var unqualifiedKeycapRegex = /^[\d#*]\u20E3$/;
  var extendedPictographicRegex = /\p{Extended_Pictographic}/gu;
  function isDoubleWidthNonRgiEmojiSequence(segment) {
    if (segment.length > 50) {
      return false;
    }
    if (unqualifiedKeycapRegex.test(segment)) {
      return true;
    }
    if (segment.includes("\u200D")) {
      const pictographics = segment.match(extendedPictographicRegex);
      return pictographics !== null && pictographics.length >= 2;
    }
    return false;
  }
  function baseVisible(segment) {
    const index = segment.search(visibleCharacterRegex);
    return index === -1 ? void 0 : segment.slice(index);
  }
  function isHangulLeadingJamo(codePoint) {
    return codePoint >= 4352 && codePoint <= 4447 || codePoint >= 43360 && codePoint <= 43388;
  }
  function isHangulVowelJamo(codePoint) {
    return codePoint >= 4448 && codePoint <= 4519 || codePoint >= 55216 && codePoint <= 55238;
  }
  function isHangulTrailingJamo(codePoint) {
    return codePoint >= 4520 && codePoint <= 4607 || codePoint >= 55243 && codePoint <= 55291;
  }
  function isHangulJamo(codePoint) {
    return isHangulLeadingJamo(codePoint) || isHangulVowelJamo(codePoint) || isHangulTrailingJamo(codePoint);
  }
  function hangulClusterWidth(visibleSegment, eastAsianWidthOptions) {
    const codePoints = [];
    for (const character of visibleSegment) {
      if (!visibleCharacterRegex.test(character)) {
        continue;
      }
      codePoints.push(character.codePointAt(0));
    }
    if (codePoints.length === 0) {
      return void 0;
    }
    let width = 0;
    for (let index = 0; index < codePoints.length; index++) {
      const codePoint = codePoints[index];
      if (!isHangulJamo(codePoint)) {
        if (width === 0) {
          return void 0;
        }
        for (let remaining = index; remaining < codePoints.length; remaining++) {
          width += eastAsianWidth(codePoints[remaining], eastAsianWidthOptions);
        }
        return width;
      }
      if (isHangulLeadingJamo(codePoint) && isHangulVowelJamo(codePoints[index + 1])) {
        width += 2;
        index += isHangulTrailingJamo(codePoints[index + 2]) ? 2 : 1;
        continue;
      }
      width += eastAsianWidth(codePoint, eastAsianWidthOptions);
    }
    return width;
  }
  function trailingWidth(visibleSegment, eastAsianWidthOptions) {
    let extra = 0;
    let first = true;
    for (const character of visibleSegment) {
      if (first) {
        first = false;
        continue;
      }
      if (spacingMarkRegex.test(character) || character >= "\uFF00" && character <= "\uFFEF") {
        extra += eastAsianWidth(character.codePointAt(0), eastAsianWidthOptions);
      }
    }
    return extra;
  }
  function stringWidth(input, options = {}) {
    if (typeof input !== "string" || input.length === 0) {
      return 0;
    }
    const {
      ambiguousIsNarrow = true,
      countAnsiEscapeCodes = false
    } = options;
    let string = input;
    if (!countAnsiEscapeCodes && (string.includes("\x1B") || string.includes("\x9B"))) {
      string = stripAnsi(string);
    }
    if (string.length === 0) {
      return 0;
    }
    if (/^[\u0020-\u007E]*$/.test(string)) {
      return string.length;
    }
    let width = 0;
    const eastAsianWidthOptions = { ambiguousAsWide: !ambiguousIsNarrow };
    for (const { segment } of segmenter.segment(string)) {
      const visibleSegment = baseVisible(segment);
      if (visibleSegment === void 0) {
        continue;
      }
      if (rgiEmojiRegex.test(segment) || isDoubleWidthNonRgiEmojiSequence(segment)) {
        width += 2;
        continue;
      }
      const hangulWidth = hangulClusterWidth(visibleSegment, eastAsianWidthOptions);
      if (hangulWidth !== void 0) {
        width += hangulWidth;
        continue;
      }
      const codePoint = visibleSegment.codePointAt(0);
      width += eastAsianWidth(codePoint, eastAsianWidthOptions);
      width += trailingWidth(visibleSegment, eastAsianWidthOptions);
    }
    return width;
  }

  // build/src/layout.js
  init_browser();

  // build/src/color.js
  init_browser();

  // build/src/typefaces.js
  var CUTS = /* @__PURE__ */ new Map();
  function face(family, bold, italic) {
    const cut = bold ? italic ? "BoldItalic" : "Bold" : italic ? "Italic" : "Regular";
    const file = `Monaspace${family}-${cut}.otf`;
    const known = CUTS.get(file);
    if (known !== void 0)
      return known;
    const made = {
      family: `Monaspace ${family}`,
      weight: bold ? 700 : 400,
      style: italic ? "italic" : "normal",
      file
    };
    CUTS.set(file, made);
    return made;
  }
  var ADVANCE = 1240 / 2e3;
  var FALLBACK = "ui-monospace, monospace";
  function servedFace(chosen) {
    return `fonts/${chosen.file}`;
  }
  function fontStack(chosen) {
    return `'${chosen.family}', ${FALLBACK}`;
  }
  function faceProperties(chosen) {
    return {
      "font-family": fontStack(chosen),
      "font-weight": String(chosen.weight),
      "font-style": chosen.style
    };
  }
  function faceAttributes(chosen) {
    return Object.entries(faceProperties(chosen)).map(([name, value]) => `${name}="${value}"`).join(" ");
  }
  function faceDeclarations(chosen) {
    return Object.entries(faceProperties(chosen)).map(([name, value]) => `${name}: ${value};`).join(" ");
  }
  function facesIn(svg2, faces) {
    return faces.filter((each) => svg2.includes(faceAttributes(each)) || svg2.includes(faceDeclarations(each)));
  }
  function fontFaceRules(faces, source) {
    return faces.map((each) => `@font-face{font-family:"${each.family}";font-weight:${each.weight};font-style:${each.style};src:url(${source(each)}) format("opentype")}`).join("");
  }
  function faceDataUrl(bytes2) {
    let binary = "";
    for (let at = 0; at < bytes2.length; at += 32768) {
      binary += String.fromCharCode(...bytes2.subarray(at, at + 32768));
    }
    return `data:font/otf;base64,${btoa(binary)}`;
  }
  function embedFaces(svg2, faces, dataUrl) {
    const used = facesIn(svg2, faces);
    if (used.length === 0)
      return svg2;
    const opened2 = svg2.indexOf("<svg");
    if (opened2 < 0)
      throw new RangeError("embedFaces needs an SVG document");
    const end = svg2.indexOf(">", opened2) + 1;
    return `${svg2.slice(0, end)}<style>${fontFaceRules(used, dataUrl)}</style>${svg2.slice(end)}`;
  }

  // build/src/color.js
  var DARK = "#0d1117";
  var CANVAS_BG = "#1b1d23";
  var ANSWER_COLOR = "#f85149";
  var TRAY_BORDER = "#3d444d";
  var GLYPHS = /* @__PURE__ */ new Map([
    ["*", "\xD7"],
    ["-", "\u2212"],
    ["/", "\xF7"],
    ["%", "mod"],
    [">=", "\u2265"],
    ["<=", "\u2264"],
    ["!=", "\u2260"],
    ["->", "\u2192"],
    ["=", "\u2261"],
    ["and", "\u2227"],
    ["or", "\u2228"],
    ["not", "\xAC"],
    ["xor", "\u2295"],
    ["superpose", "\u222A"],
    ["hyperpose", "\u2225"],
    ["|->", "\u03BB"],
    ["implies", "\u21D2"],
    ["forall", "\u2200"],
    ["empty", "\u2205"],
    ["sqrt-math", "\u221A"]
  ]);
  var OPERATORS = /* @__PURE__ */ new Set([
    "=",
    ":",
    "->",
    "==",
    "!=",
    "!",
    "+",
    "-",
    "*",
    "/",
    "%",
    "<",
    ">",
    ">=",
    "<=",
    "and",
    "or",
    "not",
    "xor"
  ]);
  var CONTROL = /* @__PURE__ */ new Set([
    "if",
    "case",
    "cond",
    "match",
    "switch",
    "unify",
    "empty",
    "quote",
    "sealed",
    "once",
    "cut",
    "prog1",
    "progn",
    "transaction",
    "atomically",
    "with-lock",
    "with_mutex",
    "timeout"
  ]);
  var PARALLEL = /* @__PURE__ */ new Set([
    "hyperpose",
    "par-map",
    "par-filter",
    "par-forall",
    "par-any",
    "race"
  ]);
  var BINDERS = /* @__PURE__ */ new Set(["let", "let*", "chain", "|->"]);
  var JOIN = /* @__PURE__ */ new Set(["collapse"]);
  var ASYNC = /* @__PURE__ */ new Set([
    "spawn",
    "after",
    "await",
    "cancel",
    "settled?",
    "channel",
    "send",
    "recv",
    "pool",
    "submit"
  ]);
  var BOOLEANS = /* @__PURE__ */ new Set(["True", "False"]);
  var engineTokens = [];
  var TOKEN_ROLES = /* @__PURE__ */ new Map([
    ["number", "number"],
    ["string", "string"]
  ]);
  var engineRoles = /* @__PURE__ */ new Map();
  var INLINE_FLAGS = /^\(\?([a-z]+)\)/;
  var TRANSLATABLE = /* @__PURE__ */ new Set(["s", "i", "m", "u"]);
  function readerPattern(pattern) {
    let body = pattern;
    let flags = "u";
    const inline = INLINE_FLAGS.exec(body);
    if (inline !== null) {
      const asked3 = [...inline[1]];
      if (!asked3.every((flag) => TRANSLATABLE.has(flag)))
        return null;
      for (const flag of asked3)
        if (!flags.includes(flag))
          flags += flag;
      body = body.slice(inline[0].length);
    }
    try {
      return new RegExp(`^(?:${body})$`, flags);
    } catch {
      return null;
    }
  }
  function learnTokens(classes) {
    const learned = [];
    for (const [pattern, constructor, origin] of classes) {
      learned.push({
        pattern: readerPattern(pattern),
        role: origin === "shipped" ? TOKEN_ROLES.get(constructor.name) ?? null : null
      });
    }
    engineTokens = learned;
  }
  function literalRole(name) {
    for (const { pattern, role } of engineTokens) {
      if (pattern === null)
        return null;
      if (pattern.test(name))
        return role;
    }
    return null;
  }
  function learnHeads(heads2) {
    engineRoles.clear();
    for (const [name, role] of heads2) {
      if (Object.hasOwn(ROLE_STYLES, role))
        engineRoles.set(name, role);
    }
  }
  function style(fill, text2, border, borderOpacity, shape) {
    return { fill, text: text2, border, borderOpacity, shape };
  }
  var FAMILY = {
    operator: "Krypton",
    control: "Krypton",
    parallel: "Krypton",
    join: "Krypton",
    async: "Krypton",
    variable: "Radon",
    binder: "Radon",
    number: "Xenon",
    string: "Xenon",
    boolean: "Xenon",
    function: "Argon",
    symbol: "Neon",
    spaceref: "Neon",
    at: "Neon",
    paren: "Neon"
  };
  var RESERVED = /* @__PURE__ */ new Set([
    "control",
    "binder",
    "parallel",
    "join",
    "async"
  ]);
  function roleFace(role) {
    return face(FAMILY[role], RESERVED.has(role), role === "variable");
  }
  function faced(rows) {
    return Object.fromEntries(Object.entries(rows).map(([role, row]) => [role, { ...row, face: roleFace(role) }]));
  }
  var ROLE_STYLES = faced({
    variable: style("#ffa657", "#ffa657", "#ffa657", 1, "oval"),
    spaceref: style("#ffa657", DARK, "#ffa657", 0.3, "bowed"),
    at: style("#d2a8ff", DARK, "#d2a8ff", 0.3, "rounded"),
    number: style("#79c0ff", DARK, "#79c0ff", 0.3, "pill"),
    string: style("#a5d6ff", DARK, "#a5d6ff", 0.3, "pill"),
    boolean: style("#39c5cf", DARK, "#39c5cf", 0.3, "rounded-tight"),
    operator: style("#ff7b72", DARK, "#ff7b72", 0.3, "chamfered"),
    control: style("#f2cc60", DARK, "#f2cc60", 0.3, "pointed"),
    binder: style("#f2cc60", DARK, "#f2cc60", 0.3, "notched"),
    parallel: style("#39c5cf", DARK, "#39c5cf", 0.3, "slanted"),
    // `collapse` gathers what `hyperpose` fans out, so the two are drawn as the
    // pair they are. A `bar` used to be its shape, which is a shape with no room
    // for a label: `collapse` was drawn 8 units tall with its name at font-size 9
    // spilling out of both ends.
    join: style("#39c5cf", DARK, "#39c5cf", 0.3, "slanted"),
    async: style("#d2a8ff", DARK, "#d2a8ff", 0.3, "pill"),
    paren: style("#7ee787", DARK, "#7ee787", 0.3, "square"),
    // A name the program writes equations for. It is a symbol in every other way
    // and keeps a symbol's shape, so only the colour says that this one is a
    // thing the program can DO rather than a thing it holds. Purple because the
    // two purples already here, `at` and `async`, are both about reaching
    // something rather than storing it.
    function: style("#a371f7", DARK, "#a371f7", 0.3, "rounded"),
    symbol: style("#454c5a", "#e6edf3", "#454c5a", 0.3, "rounded")
  });
  var PLAIN_FACE = ROLE_STYLES.symbol.face;
  var FACES = [...new Set(Object.values(ROLE_STYLES).map((each) => each.face))];
  function faceOf(role) {
    return Object.hasOwn(ROLE_STYLES, role) ? ROLE_STYLES[role].face : PLAIN_FACE;
  }
  var PALETTE = Object.fromEntries(Object.entries(ROLE_STYLES).map(([role, each]) => [
    role,
    { fill: each.fill, text: each.text }
  ]));
  function semanticGlyphColor(role) {
    const each = ROLE_STYLES[role];
    return role === "symbol" ? each.text : each.fill;
  }
  function semanticTokenTextColor(role, surface2) {
    if (surface2 === "graph")
      return ROLE_STYLES[role].text;
    if (surface2 === "blocks")
      return semanticGlyphColor(role);
    throw new RangeError(`unknown token surface ${quoted(surface2)}`);
  }
  var REGION_STYLES = {
    // An atomspace. Everything inside it is stored in, or addressed to, that one
    // space, and a program that binds a second space gets a second box.
    space: { stroke: "#6e7681", dash: "6 5", opacity: 0.55, label: "#8b949e", labelOpacity: 0.85, radius: 12 },
    // A state, `new-state`'s, holding the one value it was last written. SOLID,
    // where a space's box is dashed: a space's edge is a membership of the atoms
    // stored in it, and a state's is the edge of the one value it holds, which a
    // write replaces in place. In the orange its name is drawn in, as a space's
    // name is (`spaceref`), since the name is what the program reads and writes
    // it by.
    state: { stroke: "#ffa657", dash: "", opacity: 0.6, label: "#ffa657", labelOpacity: 0.9, radius: 10 },
    // One hyperpose call's branches, which run at the same time and are drawn as
    // one line across the box for exactly that reason.
    parallel: { stroke: "#39c5cf", dash: "4 4", opacity: 0.6, label: "#39c5cf", labelOpacity: 0.9, radius: 12 },
    // The equation being applied to the call beside it. SOLID, where the other
    // two are dashed: a space and a fan are memberships, and this is the one
    // thing on screen that is not part of the program's own data, it is the rule
    // firing. A rule drawn in its own frame beside the graph it rewrites is how
    // graph-rewriting tools draw one.
    // [source: Ehrig, Ermel, Golas and Hermann, "Graph and Model
    //  Transformation", Springer 2015, chapter 2: a rule is drawn as its own
    //  framed diagram beside the host graph it is matched into]
    rule: { stroke: "#7ee787", dash: "", opacity: 0.7, label: "#7ee787", labelOpacity: 0.9, radius: 10 }
  };
  function displayGlyph(name) {
    return GLYPHS.get(name) ?? name;
  }
  function roleOf(name) {
    if (name.startsWith("$"))
      return "variable";
    if (name.startsWith("&"))
      return "spaceref";
    if (name.startsWith("@"))
      return "at";
    const literal = literalRole(name);
    if (literal !== null)
      return literal;
    if (BOOLEANS.has(name))
      return "boolean";
    if (OPERATORS.has(name))
      return "operator";
    if (CONTROL.has(name))
      return "control";
    if (BINDERS.has(name))
      return "binder";
    if (PARALLEL.has(name))
      return "parallel";
    if (JOIN.has(name))
      return "join";
    if (ASYNC.has(name))
      return "async";
    return engineRoles.get(name) ?? "symbol";
  }
  function atomRole(atom) {
    if (atom instanceof Var)
      return "variable";
    if (atom instanceof Expression)
      return "paren";
    if (atom.kind === "space")
      return roleOf(text(atom));
    if (atom instanceof Grounded) {
      const value = atom.value;
      if (typeof value === "boolean")
        return "boolean";
      if (typeof value === "string")
        return "string";
      if (typeof value === "number" || typeof value === "bigint")
        return "number";
      return "symbol";
    }
    if (atom.kind === "symbol") {
      const textual = roleOf(text(atom));
      return textual === "number" || textual === "string" || textual === "boolean" ? "symbol" : textual;
    }
    return "symbol";
  }
  function nodeRole(node) {
    if (node.kind !== "symbol")
      return node.kind;
    const atom = node.atom !== null && text(node.atom) === node.name ? node.atom : null;
    return atom !== null ? atomRole(atom) : roleOf(node.name);
  }
  function colorFor(node) {
    if (node.kind === "list")
      return PALETTE.paren;
    if (node.kind === "dot")
      return { fill: "#6e7681", text: "#e6edf3" };
    return PALETTE[nodeRole(node)];
  }
  function srgbToLinear(channel) {
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }
  function linearToSrgb(channel) {
    return channel <= 31308e-7 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055;
  }
  function cubeRoot(value) {
    return Math.sign(value) * Math.abs(value) ** (1 / 3);
  }
  var HEX = /^#([0-9a-fA-F]{6})$/;
  function hexToOklab(value) {
    const match = HEX.exec(value);
    if (match === null)
      return null;
    const packed = Number.parseInt(match[1], 16);
    const red = srgbToLinear((packed >> 16 & 255) / 255);
    const green = srgbToLinear((packed >> 8 & 255) / 255);
    const blue = srgbToLinear((packed & 255) / 255);
    const light = cubeRoot(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
    const medium = cubeRoot(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
    const short = cubeRoot(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
    return [
      0.2104542553 * light + 0.793617785 * medium - 0.0040720468 * short,
      1.9779984951 * light - 2.428592205 * medium + 0.4505937099 * short,
      0.0259040371 * light + 0.7827717662 * medium - 0.808675766 * short
    ];
  }
  function oklabToHex(color) {
    const [lightness, aAxis, bAxis] = color;
    const light = (lightness + 0.3963377774 * aAxis + 0.2158037573 * bAxis) ** 3;
    const medium = (lightness - 0.1055613458 * aAxis - 0.0638541728 * bAxis) ** 3;
    const short = (lightness - 0.0894841775 * aAxis - 1.291485548 * bAxis) ** 3;
    const channels = [
      linearToSrgb(4.0767416621 * light - 3.3077115913 * medium + 0.2309699292 * short),
      linearToSrgb(-1.2684380046 * light + 2.6097574011 * medium - 0.3413193965 * short),
      linearToSrgb(-0.0041960863 * light - 0.7034186147 * medium + 1.707614701 * short)
    ];
    return `#${channels.map((value) => Math.max(0, Math.min(255, Math.floor(value * 255 + 0.5))).toString(16).padStart(2, "0")).join("")}`;
  }
  function lerpColor(first, second, amount) {
    if (!Number.isFinite(amount)) {
      throw new RangeError("lerpColor amount must be a finite number");
    }
    const left = hexToOklab(first);
    const right = hexToOklab(second);
    if (left === null || right === null) {
      throw new RangeError("lerpColor colours must use #rrggbb syntax");
    }
    return oklabToHex([
      left[0] + (right[0] - left[0]) * amount,
      left[1] + (right[1] - left[1]) * amount,
      left[2] + (right[2] - left[2]) * amount
    ]);
  }

  // build/src/layout.js
  var NODE_H = 22;
  var NODE_FONT = 12;
  var HELD_PERIOD = 4.5;
  var HELD_DOT = 1.4;
  var CHAR_W = NODE_FONT * ADVANCE;
  var PAD_X = 12;
  var MIN_W = 24;
  var MAX_TEXT = 48;
  var ROW = NODE_H + 26;
  var GAP = 14;
  var HEAD_GAP = 3 * NODE_H;
  function displayText(node) {
    if (node.kind === "list")
      return "( )";
    if (node.kind === "dot")
      return "\u2022";
    if (node.name === "")
      return "?";
    return shorten(displayGlyph(node.name));
  }
  function drawnText(atom) {
    return shorten(spelledText(atom, (leaf, spelled) => leaf instanceof Sym ? displayGlyph(spelled) : spelled));
  }
  function textUnits(text2) {
    return stringWidth(text2, { countAnsiEscapeCodes: true });
  }
  var segmenter2 = new Intl.Segmenter(void 0, { granularity: "grapheme" });
  function graphemes(text2) {
    return Array.from(segmenter2.segment(text2), ({ segment }) => segment);
  }
  function fitting(clusters, budget) {
    const kept = [];
    let used = 0;
    for (const cluster of clusters) {
      const cost = textUnits(cluster);
      if (used + cost > budget)
        break;
      kept.push(cluster);
      used += cost;
    }
    return kept;
  }
  function shorten(text2, limit = MAX_TEXT) {
    if (textUnits(text2) <= limit)
      return text2;
    const head = Math.floor((limit - 1) * 2 / 3);
    const budgets = [head, limit - 1 - head];
    const clusters = graphemes(text2);
    const ends = [clusters, [...clusters].reverse()].map((side, at) => fitting(side, budgets[at]));
    const tail = ends[1].slice().reverse().join("");
    return `${ends[0].join("")}\u2026${tail}`;
  }
  function nodeWidth(node) {
    return Math.max(MIN_W, textUnits(displayText(node)) * CHAR_W + PAD_X);
  }
  function layout(graph, options = {}) {
    const originX = options.originX ?? 0;
    const originY = options.originY ?? 0;
    if (!Number.isFinite(originX) || !Number.isFinite(originY)) {
      throw new TypeError("layout origins must be finite numbers");
    }
    const scaleOf = options.scaleOf ?? (() => 1);
    const visited = /* @__PURE__ */ new Set();
    const placed = [];
    let cursor = originX;
    const measure2 = (node) => {
      const scale = scaleOf(node);
      if (!Number.isFinite(scale) || scale <= 0) {
        throw new RangeError(`scale for node ${node.id} must be a positive number`);
      }
      return nodeWidth(node) * scale;
    };
    const place3 = (headId) => {
      const roots = [];
      const stack = [
        { id: headId, depth: 0, expanded: false, opening: 0, before: 0, positions: [], report: roots }
      ];
      while (stack.length > 0) {
        const frame2 = stack[stack.length - 1];
        const node = graph.nodes.get(frame2.id);
        if (node === void 0) {
          frame2.report.push(cursor);
          stack.pop();
          continue;
        }
        if (!frame2.expanded) {
          if (visited.has(frame2.id)) {
            frame2.report.push(node.x);
            stack.pop();
            continue;
          }
          visited.add(frame2.id);
          placed.push(frame2.id);
          node.y = originY + frame2.depth * ROW;
          const children = graph.childrenOf(frame2.id);
          if (children.length === 0) {
            const width2 = measure2(node);
            node.x = cursor + width2 / 2;
            cursor += width2 + GAP;
            frame2.report.push(node.x);
            stack.pop();
            continue;
          }
          frame2.expanded = true;
          frame2.opening = cursor;
          frame2.before = placed.length;
          for (let at = children.length - 1; at >= 0; at -= 1) {
            stack.push({
              id: children[at],
              depth: frame2.depth + 1,
              expanded: false,
              opening: 0,
              before: 0,
              positions: [],
              report: frame2.positions
            });
          }
          continue;
        }
        node.x = (Math.min(...frame2.positions) + Math.max(...frame2.positions)) / 2;
        const width = measure2(node);
        const overhang = frame2.opening - (node.x - width / 2);
        if (overhang > 0) {
          for (const moved2 of placed.slice(frame2.before)) {
            graph.nodes.get(moved2).x += overhang;
          }
          node.x += overhang;
          cursor += overhang;
        }
        cursor = Math.max(cursor, node.x + width / 2 + GAP);
        frame2.report.push(node.x);
        stack.pop();
      }
    };
    for (const head of graph.heads()) {
      place3(head.id);
      cursor += HEAD_GAP;
    }
  }

  // build/src/model.js
  var KINDS2 = /* @__PURE__ */ new Set(["symbol", "list", "dot"]);
  var X_EPSILON = 0.01;
  function coordinates(x, y) {
    for (const [axis, value] of [["x", x], ["y", y]]) {
      if (!Number.isFinite(value)) {
        throw new TypeError(`node ${axis} must be a finite number, got ${quoted(value)}`);
      }
    }
    return [x, y];
  }
  var Graph = class _Graph {
    nodes = /* @__PURE__ */ new Map();
    #children = /* @__PURE__ */ new Map();
    #parents = /* @__PURE__ */ new Map();
    #next = 0;
    /** Add one node, keeping an explicit identity when one is supplied. */
    add(name, options = {}) {
      const kind = options.kind ?? "symbol";
      if (!KINDS2.has(kind)) {
        throw new RangeError(`node kind must be symbol, list, or dot, got ${quoted(kind)}`);
      }
      const atom = options.atom ?? null;
      if (atom !== null) {
        if (kind !== "symbol") {
          throw new RangeError("only symbol graph nodes can retain a MeTTa atom");
        }
        if (text(atom) !== name) {
          throw new RangeError(`node name ${quoted(name)} does not display retained atom ${text(atom)}`);
        }
      }
      const id = options.id ?? this.#fresh();
      if (id === "")
        throw new RangeError("node id must be a non-empty string");
      if (this.nodes.has(id)) {
        throw new RangeError(`node id ${quoted(id)} already exists`);
      }
      const [x, y] = coordinates(options.x ?? 0, options.y ?? 0);
      const node = {
        id,
        name,
        kind,
        x,
        y,
        atom,
        bang: options.bang ?? false,
        at: []
      };
      this.nodes.set(id, node);
      return node;
    }
    /** Remove one node and every edge touching it. */
    remove(id) {
      if (!this.nodes.has(id))
        return false;
      for (const parent of this.parentsOf(id))
        this.disconnect(parent, id);
      for (const child of this.childrenOf(id))
        this.disconnect(id, child);
      this.nodes.delete(id);
      this.#children.delete(id);
      this.#parents.delete(id);
      return true;
    }
    /** Move one known node to finite graph coordinates. */
    move(id, x, y) {
      const node = this.nodes.get(id);
      if (node === void 0)
        throw new RangeError(`graph has no node ${quoted(id)}`);
      [node.x, node.y] = coordinates(x, y);
    }
    #fresh() {
      while (this.nodes.has(`n${this.#next}`))
        this.#next += 1;
      const id = `n${this.#next}`;
      this.#next += 1;
      return id;
    }
    /** Child identities, in the order the edges were added. */
    childrenOf(id) {
      return [...this.#children.get(id) ?? []];
    }
    /** Parent identities, in the order the edges were added. */
    parentsOf(id) {
      return [...this.#parents.get(id) ?? []];
    }
    /** Whether an edge would name known nodes and leave the graph acyclic. */
    canConnect(parent, child) {
      if (parent === child)
        return false;
      if (!this.nodes.has(parent) || !this.nodes.has(child))
        return false;
      if ((this.#children.get(parent) ?? []).includes(child))
        return false;
      return !this.#reaches(child, parent);
    }
    /** Add a legal edge and say whether it was added. */
    connect(parent, child) {
      if (!this.canConnect(parent, child))
        return false;
      const children = this.#children.get(parent);
      if (children === void 0)
        this.#children.set(parent, [child]);
      else
        children.push(child);
      const parents = this.#parents.get(child);
      if (parents === void 0)
        this.#parents.set(child, [parent]);
      else
        parents.push(parent);
      return true;
    }
    /** Remove one edge from both ends and say whether it was there. */
    disconnect(parent, child) {
      const children = this.#children.get(parent);
      if (children === void 0 || !children.includes(child))
        return false;
      this.#children.set(parent, children.filter((each) => each !== child));
      this.#parents.set(child, (this.#parents.get(child) ?? []).filter((each) => each !== parent));
      return true;
    }
    /** Children in screen order, using y to break an x tie. */
    sortedChildren(id) {
      const children = [];
      for (const child of this.#children.get(id) ?? []) {
        const node = this.nodes.get(child);
        if (node !== void 0)
          children.push(node);
      }
      return children.sort((left, right) => Math.abs(left.x - right.x) < X_EPSILON ? left.y - right.y : left.x - right.x);
    }
    /** Every parentless node, in insertion order. */
    heads() {
      return [...this.nodes.values()].filter((node) => (this.#parents.get(node.id) ?? []).length === 0);
    }
    /**
     * Every parentless node above this one, shared roots counted once.
     *
     * Depth as DATA. A term is as deep as a program makes it, and a peano
     * example builds 2,500 nested `S`.
     */
    findHeads(id) {
      const heads2 = /* @__PURE__ */ new Map();
      const seen = /* @__PURE__ */ new Set();
      const pending2 = [id];
      while (pending2.length > 0) {
        const current = pending2.pop();
        if (seen.has(current))
          continue;
        seen.add(current);
        const parents = this.#parents.get(current) ?? [];
        if (parents.length === 0) {
          const node = this.nodes.get(current);
          if (node !== void 0)
            heads2.set(current, node);
          continue;
        }
        for (let at = parents.length - 1; at >= 0; at -= 1) {
          pending2.push(parents[at]);
        }
      }
      return [...heads2.values()];
    }
    /**
     * The exact MeTTa subterm rooted at one node.
     *
     * Post-order over an explicit stack, so the depth of the term is data.
     */
    composedText(id) {
      if (!this.nodes.has(id))
        throw new RangeError(`graph has no node ${quoted(id)}`);
      const rendered = /* @__PURE__ */ new Map();
      const stack = [[id, false]];
      while (stack.length > 0) {
        const [current, expanded] = stack.pop();
        const node = this.nodes.get(current);
        if (node === void 0) {
          throw new RangeError(`graph has no node ${quoted(current)}`);
        }
        const children = this.sortedChildren(current);
        if (!expanded && children.length > 0) {
          stack.push([current, true]);
          for (let at = children.length - 1; at >= 0; at -= 1) {
            stack.push([children[at].id, false]);
          }
          continue;
        }
        const parts = children.map((child) => rendered.get(child.id));
        if (node.kind === "list") {
          rendered.set(current, `(${parts.join(" ")})`);
        } else if (node.kind === "dot") {
          rendered.set(current, parts.length === 0 ? "()" : parts.length === 1 ? parts[0] : `(${parts.join(" ")})`);
        } else {
          rendered.set(current, parts.length === 0 ? node.name : `(${node.name} ${parts.join(" ")})`);
        }
      }
      return rendered.get(id);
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
    pathKeys(slots) {
      const keys = /* @__PURE__ */ new Map();
      const heads2 = this.heads();
      if (slots !== void 0 && slots.length !== heads2.length) {
        throw new RangeError(`pathKeys got ${slots.length} slots for ${heads2.length} heads`);
      }
      heads2.forEach((head, index) => {
        const pending2 = [
          [head.id, slots === void 0 ? `h${index}` : slots[index]]
        ];
        while (pending2.length > 0) {
          const [current, at] = pending2.pop();
          keys.set(current, at);
          const children = this.sortedChildren(current);
          for (let position = children.length - 1; position >= 0; position -= 1) {
            pending2.push([children[position].id, `${at}.${position}`]);
          }
        }
      });
      return keys;
    }
    /** Node identities, coordinates and ordered edges, copied. */
    clone() {
      const copied = new _Graph();
      for (const node of this.nodes.values()) {
        const made = copied.add(node.name, {
          kind: node.kind,
          x: node.x,
          y: node.y,
          id: node.id,
          atom: node.atom !== null && text(node.atom) === node.name ? node.atom : null,
          bang: node.bang
        });
        made.at = node.at;
      }
      for (const [parent, children] of this.#children) {
        for (const child of children) {
          if (!copied.connect(parent, child)) {
            throw new Error(`failed to clone graph edge ${quoted(parent)} -> ${quoted(child)}`);
          }
        }
      }
      copied.#next = this.#next;
      return copied;
    }
    #reaches(start2, target) {
      const seen = /* @__PURE__ */ new Set();
      const stack = [start2];
      while (stack.length > 0) {
        const current = stack.pop();
        if (current === target)
          return true;
        if (seen.has(current))
          continue;
        seen.add(current);
        stack.push(...this.#children.get(current) ?? []);
      }
      return false;
    }
  };
  function heads(atom) {
    if (atom.kind === "expression")
      return false;
    if (atom.kind === "space")
      return false;
    if (atom instanceof Var)
      return false;
    if (atom instanceof Grounded) {
      const value = atom.value;
      return !(typeof value === "boolean" || typeof value === "string" || typeof value === "number" || typeof value === "bigint");
    }
    return true;
  }
  function drawnAt(places, path2) {
    const own = places?.get(path2.join(","));
    if (own !== void 0 || path2.length === 0 || path2[path2.length - 1] !== 0)
      return own;
    return places?.get(path2.slice(0, -1).join(","));
  }
  function build(graph, atom, at = []) {
    let root2 = null;
    const pending2 = [
      [atom, at, null, 0]
    ];
    while (pending2.length > 0) {
      const [current, position, parent, index] = pending2.pop();
      let node;
      if (current instanceof Expression) {
        const items = current.items;
        const head = items[0];
        let children;
        if (items.length >= 2 && head !== void 0 && heads(head)) {
          node = graph.add(text(head), { atom: head });
          children = items.slice(1).map((child, offset) => [offset + 1, child]);
        } else {
          node = graph.add("", { kind: "list" });
          children = items.map((child, offset) => [offset, child]);
        }
        node.at = position;
        for (let each = children.length - 1; each >= 0; each -= 1) {
          const [childIndex, child] = children[each];
          pending2.push([child, [...position, childIndex], node.id, childIndex]);
        }
      } else {
        node = graph.add(text(current), { atom: current });
        node.at = position;
      }
      if (parent === null)
        root2 = node.id;
      else if (!graph.connect(parent, node.id)) {
        throw new Error(`failed to import child ${index} of ${text(atom)}`);
      }
    }
    if (root2 === null)
      throw new Error(`building ${text(atom)} added no node`);
    return root2;
  }
  function atomToGraph(atoms, options = {}) {
    const graph = new Graph();
    const marks = options.bangs ?? [];
    let index = 0;
    for (const atom of atoms) {
      const id = build(graph, atom);
      if (marks[index] === true)
        graph.nodes.get(id).bang = true;
      index += 1;
    }
    layout(graph, options.scaleOf === void 0 ? {} : { scaleOf: options.scaleOf });
    return graph;
  }

  // build/src/substitution.js
  init_browser();

  // build/src/canonical.js
  init_browser();

  // node_modules/tsmetta/browser/matching.js
  init_shared_ZN4T5WZZ();

  // build/src/canonical.js
  var ENGINE_VARIABLE = /^_(?:recorded)?\d+$/;
  function canonicalAtom(atom) {
    if (!termVars(atom).some((one2) => ENGINE_VARIABLE.test(one2.name)))
      return atom;
    const names = /* @__PURE__ */ new Map();
    return renameVariables(atom, (name) => {
      if (!ENGINE_VARIABLE.test(name))
        return name;
      let renamed = names.get(name);
      if (renamed === void 0) {
        renamed = `_${names.size}`;
        names.set(name, renamed);
      }
      return renamed;
    });
  }
  function atomKey(atom) {
    return text(canonicalAtom(atom));
  }

  // build/src/shapes.js
  var SHAPE_POINTS = 40;
  var CORNER_SEG = 6;
  function both(end) {
    return { right: end, left: end };
  }
  var OUTLINES = {
    oval: both({ kind: "oval", reach: 16 }),
    pill: both({ kind: "corner", radius: NODE_H / 2 }),
    rounded: both({ kind: "corner", radius: 5 }),
    "rounded-tight": both({ kind: "corner", radius: 3 }),
    square: both({ kind: "corner", radius: 0 }),
    pointed: both({ kind: "point", depth: 9 }),
    chamfered: both({ kind: "chamfer", cut: 6 }),
    notched: both({ kind: "notch", depth: 5 }),
    slanted: both({ kind: "slant", lean: 6 }),
    // Bent in on the right and bowed out on the left, both sides curving the
    // same way, as ISO 5807 draws stored data [source: ISO 5807:1985 9.1.1.2,
    // "This symbol represents stored data in a form suitable for processing,
    // the medium being unspecified"]. 4 deep is 0.36 of the half height, where
    // Mermaid's stored-data shape bends 0.34 [source: mermaid-js/mermaid
    // e9d4c110ff80095c13b985f1a005a14954c9b991
    // packages/mermaid/src/rendering-util/rendering-elements/shapes/bowTieRect.ts,
    // rx = ry / (2.5 + h / 50) for a node 22 tall].
    bowed: { right: { kind: "arc", depth: -4 }, left: { kind: "arc", depth: 4 } }
  };
  function rightEnd(end, halfWidth, halfHeight, scale) {
    if (end.kind === "corner") {
      const radius = Math.min(end.radius * scale, halfWidth, halfHeight);
      if (radius === 0)
        return [[halfWidth, -halfHeight], [halfWidth, halfHeight]];
      const points = [];
      for (const [centreY, start2] of [[-halfHeight + radius, -Math.PI / 2], [halfHeight - radius, 0]]) {
        for (let index = 0; index <= CORNER_SEG; index += 1) {
          const angle = start2 + index / CORNER_SEG * (Math.PI / 2);
          points.push([halfWidth - radius + radius * Math.cos(angle), centreY + radius * Math.sin(angle)]);
        }
      }
      return points;
    }
    if (end.kind === "oval") {
      const reach2 = Math.min(end.reach * scale, halfWidth);
      return Array.from({ length: 2 * CORNER_SEG + 1 }, (_unused, index) => {
        const angle = -Math.PI / 2 + index / (2 * CORNER_SEG) * Math.PI;
        return [halfWidth - reach2 + reach2 * Math.cos(angle), halfHeight * Math.sin(angle)];
      });
    }
    if (end.kind === "chamfer") {
      const cut = Math.min(end.cut * scale, halfWidth, halfHeight);
      return [[halfWidth - cut, -halfHeight], [halfWidth, -halfHeight + cut], [halfWidth, halfHeight - cut], [halfWidth - cut, halfHeight]];
    }
    if (end.kind === "point") {
      const depth = Math.min(end.depth * scale, halfWidth);
      return [[halfWidth - depth, -halfHeight], [halfWidth, 0], [halfWidth - depth, halfHeight]];
    }
    if (end.kind === "notch") {
      const depth = Math.min(end.depth * scale, halfWidth / 2);
      return [[halfWidth, -halfHeight], [halfWidth - depth, 0], [halfWidth, halfHeight]];
    }
    if (end.kind === "arc") {
      const sagitta = Math.min(Math.abs(end.depth) * scale, ARC_LIMIT * Math.min(halfWidth, halfHeight));
      if (sagitta === 0)
        return [[halfWidth, -halfHeight], [halfWidth, halfHeight]];
      const radius = (halfHeight * halfHeight + sagitta * sagitta) / (2 * sagitta);
      const bow = Math.sign(end.depth);
      const middle = bow > 0 ? halfWidth : halfWidth - sagitta;
      const span = Math.asin(halfHeight / radius);
      return Array.from({ length: 2 * CORNER_SEG + 1 }, (_unused, index) => {
        const angle = -span + index / (2 * CORNER_SEG) * 2 * span;
        return [middle + bow * radius * (Math.cos(angle) - 1), radius * Math.sin(angle)];
      });
    }
    const lean = Math.min(end.lean * scale, halfWidth);
    return [[halfWidth, -halfHeight], [halfWidth - lean, halfHeight]];
  }
  var ARC_LIMIT = Math.SQRT2 - 1;
  function reach(end, scale) {
    if (end.kind === "corner")
      return end.radius * scale;
    if (end.kind === "oval")
      return end.reach * scale;
    if (end.kind === "chamfer")
      return end.cut * scale;
    if (end.kind === "slant")
      return end.lean * scale;
    return Math.abs(end.depth) * scale;
  }
  function nodeSilhouette(role, width, scale = 1) {
    const style2 = ROLE_STYLES[role] ?? ROLE_STYLES.symbol;
    const ends = OUTLINES[style2.shape];
    if (ends === void 0)
      throw new RangeError(`no outline is called ${style2.shape}`);
    return { ...ends, ...outlineHalves(width, scale), scale, x: 0, y: 0 };
  }
  function boxSilhouette(width, height, radius, x = 0, y = 0) {
    return { ...both({ kind: "corner", radius }), halfWidth: width / 2, halfHeight: height / 2, scale: 1, x, y };
  }
  function silhouettePolygon(silhouette) {
    const { halfWidth, halfHeight, scale, x, y } = silhouette;
    const right = rightEnd(silhouette.right, halfWidth, halfHeight, scale);
    const left = rightEnd(silhouette.left, halfWidth, halfHeight, scale).map(([px, py]) => [-px, -py]);
    return [...right, ...left].map(([px, py]) => [px + x, py + y]);
  }
  function silhouettePoints(silhouette) {
    return sampleSilhouette(silhouette, SHAPE_POINTS);
  }
  function outlineHalves(width, scale = 1) {
    return { halfWidth: width / 2, halfHeight: scale * NODE_H / 2 };
  }
  function raycast(polygon, fromX, fromY, towardX, towardY) {
    const length = Math.hypot(towardX, towardY);
    if (length === 0)
      return [fromX, fromY];
    const directionX = towardX / length;
    const directionY = towardY / length;
    let best = Infinity;
    let hit = [fromX, fromY];
    for (let index = 0; index < polygon.length; index += 1) {
      const first = polygon[index];
      const second = polygon[(index + 1) % polygon.length];
      const firstX = first[0] - fromX;
      const firstY = first[1] - fromY;
      const edgeX = second[0] - first[0];
      const edgeY = second[1] - first[1];
      const determinant = edgeX * directionY - directionX * edgeY;
      if (Math.abs(determinant) < 1e-9)
        continue;
      const distance = (edgeX * firstY - edgeY * firstX) / determinant;
      const position = (directionX * firstY - directionY * firstX) / determinant;
      if (distance > 0 && position >= -1e-6 && position <= 1 + 1e-6 && distance < best) {
        best = distance;
        hit = [fromX + distance * directionX, fromY + distance * directionY];
      }
    }
    return hit;
  }
  function notAfter(x, y, towardX, towardY) {
    const late = y < 0 || y === 0 && x < 0;
    const towardLate = towardY < 0 || towardY === 0 && towardX < 0;
    if (late !== towardLate)
      return towardLate;
    return x * towardY - y * towardX >= 0;
  }
  function rim(points, towardX, towardY) {
    const count = points.length;
    const length = Math.hypot(towardX, towardY);
    if (count === 0 || length === 0)
      return [0, 0];
    let index = 0;
    let past = count;
    while (past - index > 1) {
      const middle = index + past >> 1;
      const [middleX, middleY] = points[middle];
      if (notAfter(middleX, middleY, towardX, towardY))
        index = middle;
      else
        past = middle;
    }
    const [firstX, firstY] = points[index];
    const [secondX, secondY] = points[(index + 1) % count];
    const directionX = towardX / length;
    const directionY = towardY / length;
    const edgeX = secondX - firstX;
    const edgeY = secondY - firstY;
    const determinant = edgeX * directionY - directionX * edgeY;
    if (Math.abs(determinant) < 1e-12) {
      return Math.hypot(firstX, firstY) >= Math.hypot(secondX, secondY) ? [firstX, firstY] : [secondX, secondY];
    }
    const distance = (edgeX * firstY - edgeY * firstX) / determinant;
    return [distance * directionX, distance * directionY];
  }
  function within(points, x, y) {
    const [edgeX, edgeY] = rim(points, x, y);
    return x * x + y * y <= edgeX * edgeX + edgeY * edgeY + 1e-9;
  }
  function labelX(points) {
    return (rim(points, 1, 0)[0] + rim(points, -1, 0)[0]) / 2;
  }
  function clipLine(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (dx === 0 && dy === 0)
      return null;
    const [leaveX, leaveY] = rim(from.points, dx, dy);
    const [reachX, reachY] = rim(to.points, -dx, -dy);
    const x1 = from.x + leaveX;
    const y1 = from.y + leaveY;
    const x2 = to.x + reachX;
    const y2 = to.y + reachY;
    if ((x2 - x1) * dx + (y2 - y1) * dy <= 0)
      return null;
    return [x1, y1, x2, y2];
  }
  function clipCoveredLine(from, to, covers) {
    const ends = clipLine(from, to);
    if (ends === null)
      return null;
    const [x1, y1] = ends;
    let [, , x2, y2] = ends;
    let cover;
    for (let index = 0; index < covers.length; index++) {
      const one2 = covers[index];
      const fromX = x1 - one2.x, fromY = y1 - one2.y;
      if (within(one2.points, fromX, fromY))
        return null;
      const [x, y] = raycast(one2.points, fromX, fromY, x2 - x1, y2 - y1);
      const distance = Math.hypot(x - fromX, y - fromY);
      if (distance > 0 && distance < Math.hypot(x2 - x1, y2 - y1)) {
        x2 = x + one2.x;
        y2 = y + one2.y;
        cover = index;
      }
    }
    return { ends: [x1, y1, x2, y2], ...cover === void 0 ? {} : { cover } };
  }
  var CUT_TOLERANCE = 0.05;
  var SCAN_STEP = 2;
  function clipQuadratic(from, control, to) {
    const [controlX, controlY] = control;
    const at = (t) => {
      const rest = 1 - t;
      return [
        rest * rest * from.x + 2 * rest * t * controlX + t * t * to.x,
        rest * rest * from.y + 2 * rest * t * controlY + t * t * to.y
      ];
    };
    const inside2 = (outlined, [x, y]) => within(outlined.points, x - outlined.x, y - outlined.y);
    const cut = (outlined, inner, outer) => {
      for (let step = 0; step < 64; step += 1) {
        const [innerX, innerY] = at(inner);
        const [outerX, outerY] = at(outer);
        if (Math.hypot(outerX - innerX, outerY - innerY) <= CUT_TOLERANCE)
          break;
        const middle = (inner + outer) / 2;
        if (inside2(outlined, at(middle)))
          inner = middle;
        else
          outer = middle;
      }
      return outer;
    };
    const reach2 = Math.hypot(controlX - from.x, controlY - from.y) + Math.hypot(to.x - controlX, to.y - controlY);
    const samples = Math.max(8, Math.ceil(reach2 / SCAN_STEP));
    let leaving2 = 0;
    let entering = samples;
    for (let sample2 = 0; sample2 <= samples; sample2 += 1) {
      const point = at(sample2 / samples);
      if (sample2 < entering && inside2(to, point))
        entering = sample2;
      if (inside2(from, point))
        leaving2 = sample2;
    }
    if (leaving2 >= entering)
      return null;
    const first = cut(from, leaving2 / samples, (leaving2 + 1) / samples);
    const last = cut(to, entering / samples, (entering - 1) / samples);
    if (last <= first)
      return null;
    const blossom = (u, v) => {
      const both2 = (1 - u) * (1 - v);
      const one2 = (1 - u) * v + u * (1 - v);
      const neither = u * v;
      return [
        both2 * from.x + one2 * controlX + neither * to.x,
        both2 * from.y + one2 * controlY + neither * to.y
      ];
    };
    return { start: at(first), control: blossom(first, last), end: at(last) };
  }
  function sampleSilhouette(silhouette, count) {
    if (!Number.isInteger(count) || count <= 0) {
      throw new RangeError("shape point count must be a positive integer");
    }
    const polygon = silhouettePolygon(silhouette);
    const { halfWidth, halfHeight, scale, x, y } = silhouette;
    const square = (end) => Math.min(halfWidth, Math.max(halfHeight, reach(end, scale)));
    const right = square(silhouette.right);
    const left = square(silhouette.left);
    return Array.from({ length: count }, (_unused, index) => {
      const angle = 2 * Math.PI * index / count;
      const onRight = 4 * index < count || 4 * index >= 3 * count;
      const side = onRight ? right : left;
      const fromX = onRight ? x + halfWidth - side : x - halfWidth + side;
      const sine = Math.sin(angle);
      return raycast(polygon, fromX, 0, side * Math.cos(angle), (sine < 0 ? halfHeight - y : halfHeight + y) * sine);
    });
  }
  function sampleShape(role, width, count, scale = 1) {
    return sampleSilhouette(nodeSilhouette(role, width, scale), count);
  }
  function pointsAttr(points) {
    return points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  }

  // build/src/svg.js
  function xmlVisible(value) {
    let out = "";
    for (const character of value) {
      const point = character.codePointAt(0);
      const valid = character === "	" || character === "\n" || character === "\r" || point >= 32 && point <= 55295 || point >= 57344 && point <= 65533 || point >= 65536 && point <= 1114111;
      out += valid ? character : `\\u${point.toString(16).padStart(4, "0")}`;
    }
    return out;
  }
  function escapeText(value) {
    return xmlVisible(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  }
  function escapeAttr(value) {
    return escapeText(value).replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
  }
  function inkKey(...parts) {
    return `data-ink="${escapeAttr(JSON.stringify(parts))}"`;
  }

  // build/src/blocks.js
  init_browser();

  // build/src/align.js
  function descendants(tree, key2) {
    const collected = [key2];
    for (let index = 0; index < collected.length; index += 1) {
      collected.push(...tree.children.get(collected[index]) ?? []);
    }
    return collected;
  }
  function numbering(...trees) {
    const table2 = /* @__PURE__ */ new Map();
    const numbers = [];
    for (const tree of trees) {
      const into = /* @__PURE__ */ new Map();
      for (const root2 of tree.roots) {
        const stack = [[root2, false]];
        while (stack.length > 0) {
          const [key2, expanded] = stack.pop();
          if (!expanded) {
            if (into.has(key2))
              continue;
            const kids2 = tree.children.get(key2) ?? [];
            if (kids2.length > 0) {
              stack.push([key2, true]);
              for (let at = kids2.length - 1; at >= 0; at -= 1) {
                stack.push([kids2[at], false]);
              }
              continue;
            }
          }
          const mark = tree.marks.get(key2);
          const kids = tree.children.get(key2) ?? [];
          const signature = `${JSON.stringify(mark)}\0${kids.map((child) => into.get(child)).join(",")}`;
          let number3 = table2.get(signature);
          if (number3 === void 0) {
            number3 = table2.size;
            table2.set(signature, number3);
          }
          into.set(key2, number3);
        }
      }
      numbers.push(into);
    }
    return numbers;
  }
  function transplant(before, after, beforeKey, afterKey, found) {
    const pending2 = [[beforeKey, afterKey]];
    while (pending2.length > 0) {
      const [beforeAt, afterAt] = pending2.pop();
      found.set(afterAt, beforeAt);
      const beforeKids = before.children.get(beforeAt) ?? [];
      const afterKids = after.children.get(afterAt) ?? [];
      const shared = Math.min(beforeKids.length, afterKids.length);
      for (let at = 0; at < shared; at += 1) {
        pending2.push([beforeKids[at], afterKids[at]]);
      }
    }
  }
  function rewritten(after, root2, origin, retainRoot, found, carried) {
    const nodes = descendants(after, root2);
    for (const key2 of nodes) {
      const source = carried.get(key2);
      if (source === void 0)
        found.delete(key2);
      else
        found.set(key2, source);
    }
    if (!found.has(root2) && retainRoot && ![...found.values()].includes(origin))
      found.set(root2, origin);
    return nodes.filter((key2) => !found.has(key2));
  }
  function pair(before, after, beforeKey, afterKey, found, emerged, numbers) {
    const counted = numbers ?? numbering(before, after);
    const was = counted[0];
    const now = counted[1];
    if (was.get(beforeKey) === now.get(afterKey)) {
      transplant(before, after, beforeKey, afterKey, found);
      return;
    }
    const kidsBefore = before.children.get(beforeKey) ?? [];
    const kidsAfter = after.children.get(afterKey) ?? [];
    if (kidsBefore.length === 0 && kidsAfter.length === 0) {
      found.set(afterKey, beforeKey);
      return;
    }
    const wanted = now.get(afterKey);
    const inside2 = descendants(before, beforeKey);
    const contracted = inside2.slice(1).find((candidate) => was.get(candidate) === wanted);
    if (contracted !== void 0) {
      transplant(before, after, contracted, afterKey, found);
      return;
    }
    const sameRole = before.marks.get(beforeKey)[1] === after.marks.get(afterKey)[1];
    if (kidsBefore.length > 0 && sameRole && kidsBefore.length === kidsAfter.length) {
      found.set(afterKey, beforeKey);
      for (let at = 0; at < kidsBefore.length; at += 1) {
        pair(before, after, kidsBefore[at], kidsAfter[at], found, emerged, counted);
      }
      return;
    }
    for (const key2 of descendants(after, afterKey))
      emerged.set(key2, beforeKey);
  }

  // build/src/rewrite-motion.js
  var DEPARTURE = 0.45;
  var ARRIVAL = 0.7;
  function leaving(amount) {
    return Math.max(0, 1 - amount / DEPARTURE);
  }
  function appearing(amount) {
    return Math.min(1, amount * 1.4);
  }
  function departed(travel) {
    return Math.max(0, Math.min(1, travel / DEPARTURE));
  }
  function arrived(travel) {
    return Math.max(0, Math.min(1, travel / ARRIVAL));
  }
  function shrinking(amount) {
    return Math.max(0.06, leaving(amount));
  }
  function growing(amount) {
    return Math.max(0.06, Math.min(1, amount / ARRIVAL));
  }

  // build/src/cells.js
  init_browser();
  function callCell(cell) {
    const at = cell.indexOf("~");
    const slot = at < 0 ? cell : cell.slice(0, at);
    if (!/^h[0-9]+$/.test(slot))
      return null;
    return [Number(slot.slice(1)), at < 0 ? "" : cell.slice(at + 1)];
  }
  function slotOf(cell) {
    const call = callCell(cell);
    return call === null || call[1] === "" ? cell : cell.slice(0, cell.indexOf("~"));
  }
  function compareMarks(left, right) {
    const runs = (mark) => mark.match(/[0-9]+|[^0-9]+/g) ?? [];
    const a = runs(left), b = runs(right);
    for (let at = 0; at < Math.min(a.length, b.length); at += 1) {
      const x = a[at], y = b[at];
      let order;
      if (/^[0-9]/.test(x) && /^[0-9]/.test(y)) {
        const p = x.replace(/^0+(?=.)/, ""), q = y.replace(/^0+(?=.)/, "");
        order = p.length - q.length || byCodePoint(p, q) || byCodePoint(x, y);
      } else {
        order = byCodePoint(x, y);
      }
      if (order !== 0)
        return order;
    }
    return a.length - b.length;
  }

  // build/src/placement.js
  var EPSILON = 1e-6;
  function metric(x, y, target, scale) {
    return Math.hypot((x - target[0]) / scale[0], (y - target[1]) / scale[1]);
  }
  function tieIn(scale) {
    return EPSILON / Math.max(scale[0], scale[1]);
  }
  function earlier(point, other) {
    return point[1] < other[1] || point[1] === other[1] && point[0] < other[0];
  }
  function inside(inner, outer) {
    return outer[0] <= inner[0] && outer[1] <= inner[1] && inner[2] <= outer[2] && inner[3] <= outer[3];
  }
  function extentRuns(extents, indices) {
    const ordered = [...extents].map(([frame2, extent]) => {
      let index = indices.get(frame2);
      if (index === void 0) {
        index = indices.size;
        indices.set(frame2, index);
      }
      return { index, extent };
    }).sort((left, right) => left.index - right.index);
    const runs = [];
    for (const { index, extent } of ordered) {
      const previous = runs.at(-1);
      if (previous !== void 0 && previous.last + 1 === index && extent.every((value, axis) => Object.is(value, previous.extent[axis]))) {
        previous.last = index;
      } else
        runs.push({ first: index, last: index, extent });
    }
    return runs;
  }
  function obstacles(runs, placed, gap) {
    const seen = /* @__PURE__ */ new Set();
    const found = [];
    for (const other of placed) {
      let ownIndex = 0, otherIndex = 0;
      while (ownIndex < runs.length && otherIndex < other.runs.length) {
        const ownRun = runs[ownIndex], otherRun = other.runs[otherIndex];
        if (ownRun.first <= otherRun.last && otherRun.first <= ownRun.last) {
          const own = ownRun.extent, theirs = otherRun.extent;
          const box3 = [
            other.anchor[0] + theirs[0] - own[2] - gap,
            other.anchor[1] + theirs[1] - own[3] - gap,
            other.anchor[0] + theirs[2] - own[0] + gap,
            other.anchor[1] + theirs[3] - own[1] + gap
          ];
          const name = box3.join(",");
          if (!seen.has(name)) {
            seen.add(name);
            found.push(box3);
          }
        }
        if (ownRun.last <= otherRun.last)
          ownIndex++;
        if (otherRun.last <= ownRun.last)
          otherIndex++;
      }
    }
    found.sort((left, right) => (right[2] - right[0]) * (right[3] - right[1]) - (left[2] - left[0]) * (left[3] - left[1]) || left[0] - right[0] || left[1] - right[1] || left[2] - right[2] || left[3] - right[3]);
    const kept = [];
    for (const box3 of found)
      if (!kept.some((larger) => inside(box3, larger)))
        kept.push(box3);
    return kept;
  }
  function blocks(box3, x, y) {
    return box3[0] + EPSILON < x && x < box3[2] - EPSILON && box3[1] + EPSILON < y && y < box3[3] - EPSILON;
  }
  function nearestOnLine(intervals, wanted, low, high) {
    const at = Math.min(Math.max(wanted, low), high);
    if (intervals.length === 0)
      return at;
    intervals.sort((left, right) => left[0] - right[0] || left[1] - right[1]);
    let start2 = intervals[0][0];
    let end = intervals[0][1];
    const runs = [];
    for (const [from, to] of intervals.slice(1)) {
      if (from < end - EPSILON) {
        end = Math.max(end, to);
      } else {
        runs.push([start2, end]);
        start2 = from;
        end = to;
      }
    }
    runs.push([start2, end]);
    for (const [from, to] of runs) {
      if (!(from + EPSILON < at && at < to - EPSILON))
        continue;
      const below = from >= low - EPSILON ? from : null;
      const above = to <= high + EPSILON ? to : null;
      if (below === null)
        return above;
      if (above === null)
        return below;
      return Math.abs(wanted - below) <= Math.abs(above - wanted) ? below : above;
    }
    return at;
  }
  function nearestFree(target, boxes, scale, clip = null) {
    const [tx, ty] = target;
    const [left, top, right, bottom] = clip ?? [-Infinity, -Infinity, Infinity, Infinity];
    const brought = [Math.min(Math.max(tx, left), right), Math.min(Math.max(ty, top), bottom)];
    if (!boxes.some((box3) => blocks(box3, brought[0], brought[1])))
      return brought;
    const tie = tieIn(scale);
    const lines = [];
    const seen = /* @__PURE__ */ new Set();
    const add = (vertical, at) => {
      if (!Number.isFinite(at) || (vertical ? at < left || at > right : at < top || at > bottom))
        return;
      const name = `${vertical ? "x" : "y"}${at}`;
      if (seen.has(name))
        return;
      seen.add(name);
      lines.push({ vertical, at, away: vertical ? Math.abs(at - tx) / scale[0] : Math.abs(at - ty) / scale[1] });
    };
    for (const box3 of boxes) {
      add(true, box3[0]);
      add(true, box3[2]);
      add(false, box3[1]);
      add(false, box3[3]);
    }
    add(true, left);
    add(true, right);
    add(false, top);
    add(false, bottom);
    lines.sort((left2, right2) => left2.away - right2.away || Number(right2.vertical) - Number(left2.vertical) || left2.at - right2.at);
    const found = [];
    let nearest = Infinity;
    for (const line2 of lines) {
      if (line2.away > nearest + tie)
        break;
      const crossing = [];
      for (const box3 of boxes) {
        if (line2.vertical ? box3[0] + EPSILON < line2.at && line2.at < box3[2] - EPSILON : box3[1] + EPSILON < line2.at && line2.at < box3[3] - EPSILON) {
          crossing.push(line2.vertical ? [box3[1], box3[3]] : [box3[0], box3[2]]);
        }
      }
      const along = line2.vertical ? nearestOnLine(crossing, ty, top, bottom) : nearestOnLine(crossing, tx, left, right);
      if (along === null)
        continue;
      const point = line2.vertical ? [line2.at, along] : [along, line2.at];
      const away = metric(point[0], point[1], target, scale);
      found.push({ point, away });
      nearest = Math.min(nearest, away);
    }
    let best = null;
    for (const { point, away } of found) {
      if (away <= nearest + tie && (best === null || earlier(point, best)))
        best = point;
    }
    return best;
  }
  function overflow(edges, room) {
    return Math.max((edges[2] - edges[0] + room.pad[0]) / room.size[0], (edges[3] - edges[1] + room.pad[1]) / room.size[1]);
  }
  function joined(left, right) {
    return [Math.min(left[0], right[0]), Math.min(left[1], right[1]), Math.max(left[2], right[2]), Math.max(left[3], right[3])];
  }
  function compactest(target, boxes, scale, within2, extents, contents, room) {
    const xs = /* @__PURE__ */ new Set([within2[0], within2[2], Math.min(Math.max(target[0], within2[0]), within2[2])]);
    const ys = /* @__PURE__ */ new Set([within2[1], within2[3], Math.min(Math.max(target[1], within2[1]), within2[3])]);
    const add = (set, value, low, high) => {
      if (value >= low && value <= high)
        set.add(value);
    };
    for (const box3 of boxes) {
      add(xs, box3[0], within2[0], within2[2]);
      add(xs, box3[2], within2[0], within2[2]);
      add(ys, box3[1], within2[1], within2[3]);
      add(ys, box3[3], within2[1], within2[3]);
    }
    for (const [frame2, own] of extents) {
      const content = contents.get(frame2);
      if (content === void 0)
        continue;
      add(xs, content[0] - own[0], within2[0], within2[2]);
      add(xs, content[2] - own[2], within2[0], within2[2]);
      add(ys, content[1] - own[1], within2[1], within2[3]);
      add(ys, content[3] - own[3], within2[1], within2[3]);
    }
    const across = [...xs].sort((a, b) => a - b), down = [...ys].sort((a, b) => a - b);
    const events = Array.from({ length: across.length + 1 }, () => []);
    for (const box3 of boxes) {
      const first = insertionIndex(across, box3[0] + EPSILON, true);
      const last = insertionIndex(across, box3[2] - EPSILON, false);
      const from = insertionIndex(down, box3[1] + EPSILON, true);
      const to = insertionIndex(down, box3[3] - EPSILON, false);
      if (first >= last || from >= to)
        continue;
      events[first].push({ from, to, change: 1 });
      events[last].push({ from, to, change: -1 });
    }
    const pairs = [...extents].map(([frame2, own]) => ({ own, content: contents.get(frame2) }));
    const costs2 = new Float64Array(across.length * down.length).fill(NaN);
    const differences = new Float64Array(down.length + 1);
    let cheapest = Infinity;
    for (let xi = 0; xi < across.length; xi++) {
      for (const { from, to, change } of events[xi]) {
        differences[from] += change;
        differences[to] -= change;
      }
      const x = across[xi];
      let covered2 = 0;
      for (let yi = 0; yi < down.length; yi++) {
        covered2 += differences[yi];
        if (covered2 > 0)
          continue;
        const y = down[yi];
        let cost = 0;
        for (const { own, content } of pairs) {
          let left = x + own[0], top = y + own[1], right = x + own[2], bottom = y + own[3];
          if (content !== void 0) {
            left = Math.min(content[0], left);
            top = Math.min(content[1], top);
            right = Math.max(content[2], right);
            bottom = Math.max(content[3], bottom);
          }
          cost += Math.max((right - left + room.pad[0]) / room.size[0], (bottom - top + room.pad[1]) / room.size[1]);
        }
        costs2[xi * down.length + yi] = cost;
        cheapest = Math.min(cheapest, cost);
      }
    }
    let nearest = Infinity;
    for (let xi = 0; xi < across.length; xi++)
      for (let yi = 0; yi < down.length; yi++) {
        const index = xi * down.length + yi;
        const away = costs2[index] <= cheapest + EPSILON ? metric(across[xi], down[yi], target, scale) : NaN;
        costs2[index] = away;
        nearest = Number.isNaN(away) ? nearest : Math.min(nearest, away);
      }
    const tie = tieIn(scale);
    for (let yi = 0; yi < down.length; yi++)
      for (let xi = 0; xi < across.length; xi++) {
        if (costs2[xi * down.length + yi] <= nearest + tie)
          return [across[xi], down[yi]];
      }
    return null;
  }
  function insertionIndex(values, value, afterEqual) {
    let low = 0, high = values.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2), at = values[middle];
      if (at < value || afterEqual && at === value)
        low = middle + 1;
      else
        high = middle;
    }
    return low;
  }
  function fitted(target, boxes, scale, room, union2, envelope, anywhere) {
    const within2 = (grown) => {
      const width = grown * room.size[0] - room.pad[0];
      const height = grown * room.size[1] - room.pad[1];
      return [union2[2] - envelope[0] - width, union2[3] - envelope[1] - height, union2[0] - envelope[2] + width, union2[1] - envelope[3] + height];
    };
    const chosen = (box3) => anywhere === null ? nearestFree(target, boxes, scale, box3) : compactest(target, boxes, scale, box3, anywhere.extents, anywhere.contents, room);
    let low = Math.max(overflow(union2, room), overflow(envelope, room));
    const kept = chosen(within2(low));
    if (kept !== null)
      return kept;
    let rightmost = target[0];
    for (const box3 of boxes)
      rightmost = Math.max(rightmost, box3[2]);
    const clear = [rightmost, target[1]];
    let high = overflow([
      Math.min(union2[0], clear[0] + envelope[0]),
      Math.min(union2[1], clear[1] + envelope[1]),
      Math.max(union2[2], clear[0] + envelope[2]),
      Math.max(union2[3], clear[1] + envelope[3])
    ], room);
    while (high - low > EPSILON * Math.max(1, high)) {
      const middle = (low + high) / 2;
      if (nearestFree(target, boxes, scale, within2(middle)) === null)
        low = middle;
      else
        high = middle;
    }
    return chosen(within2(high)) ?? clear;
  }
  function place(occupants, gap, scale, anchors = /* @__PURE__ */ new Map(), room = null) {
    if (anchors.size > 0)
      throw new RangeError("place fills the anchors it is handed, so they have to start empty");
    const placed = [];
    const indices = /* @__PURE__ */ new Map();
    let union2 = null;
    const contents = /* @__PURE__ */ new Map();
    for (const occupant of occupants) {
      if (anchors.has(occupant.key))
        throw new RangeError(`${occupant.key} is placed twice`);
      let envelope = null;
      for (const extent of occupant.extents.values()) {
        if (!extent.every(Number.isFinite))
          throw new RangeError(`${occupant.key} has an extent that is not finite`);
        envelope = envelope === null ? extent : [Math.min(envelope[0], extent[0]), Math.min(envelope[1], extent[1]), Math.max(envelope[2], extent[2]), Math.max(envelope[3], extent[3])];
      }
      if (envelope === null)
        throw new RangeError(`${occupant.key} is drawn at no frame`);
      const { of, at } = occupant.target;
      let target = at;
      if (of !== null) {
        const from = anchors.get(of);
        if (from === void 0)
          throw new RangeError(`${occupant.key} is wanted beside ${of}, which is not placed before it`);
        target = [from[0] + at[0], from[1] + at[1]];
      }
      const runs = extentRuns(occupant.extents, indices);
      const boxes = obstacles(runs, placed, gap);
      const anchor = room === null || union2 === null ? nearestFree(target, boxes, scale) : fitted(target, boxes, scale, room, union2, envelope, of === null ? { extents: occupant.extents, contents } : null);
      anchors.set(occupant.key, anchor);
      placed.push({ anchor, runs });
      for (const [frame2, extent] of occupant.extents) {
        const drawn3 = [anchor[0] + extent[0], anchor[1] + extent[1], anchor[0] + extent[2], anchor[1] + extent[3]];
        const content = contents.get(frame2);
        contents.set(frame2, content === void 0 ? drawn3 : joined(content, drawn3));
      }
      const drawn2 = [anchor[0] + envelope[0], anchor[1] + envelope[1], anchor[0] + envelope[2], anchor[1] + envelope[3]];
      union2 = union2 === null ? drawn2 : [Math.min(union2[0], drawn2[0]), Math.min(union2[1], drawn2[1]), Math.max(union2[2], drawn2[2]), Math.max(union2[3], drawn2[3])];
    }
    return anchors;
  }

  // build/src/morph-path.js
  var TOKEN = /[MLCZ]|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi;
  var mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  var line = (a, b) => [a, mix(a, b, 1 / 3), mix(a, b, 2 / 3), b];
  function curves(path2) {
    const tokens = path2.match(TOKEN) ?? [];
    if (path2.replace(TOKEN, "").trim() !== "" || tokens[0] !== "M" || tokens.at(-1) !== "Z") {
      throw new RangeError("block contour must be one closed absolute M/L/C/Z path");
    }
    let at = 1;
    const point = () => {
      const p = [Number(tokens[at++]), Number(tokens[at++])];
      if (!p.every(Number.isFinite))
        throw new RangeError("block contour has an incomplete coordinate pair");
      return p;
    };
    const first = point();
    let from = first;
    const result = [];
    while (at < tokens.length - 1) {
      const command = tokens[at++];
      let curve;
      if (command === "L")
        curve = line(from, point());
      else if (command === "C")
        curve = [from, point(), point(), point()];
      else
        throw new RangeError(`unsupported block contour command ${command}`);
      result.push(curve);
      from = curve[3];
    }
    if (from[0] !== first[0] || from[1] !== first[1])
      result.push(line(from, first));
    if (result.length === 0 || at !== tokens.length - 1)
      throw new RangeError("block contour has no complete segments");
    let start2 = 0;
    for (let i = 1; i < result.length; i++) {
      const a = result[i][0], b = result[start2][0];
      if (a[1] < b[1] || a[1] === b[1] && a[0] < b[0])
        start2 = i;
    }
    return [...result.slice(start2), ...result.slice(0, start2)];
  }
  function split(curve, t) {
    const [a, b, c, d] = curve;
    const ab = mix(a, b, t), bc = mix(b, c, t), cd = mix(c, d, t);
    const abc = mix(ab, bc, t), bcd = mix(bc, cd, t), middle = mix(abc, bcd, t);
    return [[a, ab, abc, middle], [middle, bcd, cd, d]];
  }
  function extended(source, count) {
    return source.flatMap((curve, i) => {
      const parts = Math.ceil((i + 1) * count / source.length) - Math.ceil(i * count / source.length);
      const output = [];
      let rest = curve;
      for (let left = parts; left > 1; left--) {
        const divided = split(rest, 1 / left);
        output.push(divided[0]);
        rest = divided[1];
      }
      output.push(rest);
      return output;
    });
  }
  function morphPath(before, after, amount) {
    if (amount === 0)
      return before;
    if (amount === 1)
      return after;
    const from = curves(before), to = curves(after), count = Math.max(from.length, to.length);
    const first = extended(from, count), second = extended(to, count);
    const start2 = mix(first[0][0], second[0][0], amount);
    return `M ${start2.join(" ")}` + first.map((curve, i) => " C " + curve.slice(1).map((point, j) => mix(point, second[i][j + 1], amount).join(" ")).join(" ")).join("") + " Z";
  }

  // build/src/markup.js
  function serialize(markup) {
    if (typeof markup === "string")
      return markup;
    return markup.open + serializeChildren(markup.children) + markup.close;
  }
  function serializeChildren(children) {
    let written = "";
    for (const [, child] of children)
      written += serialize(child);
    return written;
  }
  function keyed(entries) {
    const children = [];
    const given = /* @__PURE__ */ new Map();
    for (const [key2, markup] of entries) {
      if (markup === "")
        continue;
      const count = given.get(key2) ?? 0;
      given.set(key2, count + 1);
      children.push([count === 0 ? key2 : `${key2}\0${count}`, markup]);
    }
    return children;
  }

  // build/src/blocks.js
  var IF_LIKE = /* @__PURE__ */ new Set(["if", "and", "or"]);
  var LAMBDA_LIKE = /* @__PURE__ */ new Set([
    "=",
    "let",
    "let*",
    "match",
    "function",
    "lambda",
    "|->",
    "sealed",
    "chain"
  ]);
  var COND_LIKE = /* @__PURE__ */ new Set([
    "case",
    "cond",
    "superpose",
    "hyperpose",
    "collapse",
    "unify",
    "par-map",
    "par-filter",
    "par-forall",
    "par-any",
    "race"
  ]);
  var PATH_NUMBER = /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi;
  var PULL = 0.39;
  var BLOCK_FONT = 17;
  var SITE_SETTINGS = {
    fontSize: BLOCK_FONT,
    // 10.54, where it was 10 while the face was whichever monospace the reader
    // had, about 10.2 wide at this size, so a long glyph ran up to its block's
    // edge.
    unitWidth: BLOCK_FONT * ADVANCE,
    unitHeight: 26,
    radius: 12,
    radiusAdj: 9,
    cutoff: 14,
    canvas: "#1b1d23",
    bkgColor: "#21262d",
    backgroundBlockColor: "#2b313b",
    outlineBlockColor: "#3d444d",
    formColor: "#e6edf3",
    identifierColor: "#e6edf3",
    literalColor: "#79c0ff",
    stringColor: "#a5d6ff",
    operatorColor: "#ff7b72",
    spacerefColor: "#ffa657",
    atColor: "#d2a8ff",
    holeFill: "#ffa657",
    holeText: "#1b1d23",
    selectedColor: "#f2cc60",
    selectedAtomColor: "#1b1d23"
  };
  var TEAL_SETTINGS = {
    ...SITE_SETTINGS,
    canvas: "#002F36",
    bkgColor: "#002F36",
    backgroundBlockColor: "#003A42",
    outlineBlockColor: "#005A65",
    formColor: "#0082D6",
    identifierColor: "#30A1B6",
    literalColor: "#FFC732",
    stringColor: "#79E7B0",
    operatorColor: "#0082D6",
    spacerefColor: "#30A1B6",
    atColor: "#30A1B6",
    holeFill: "#FCE13E",
    holeText: "#002F36",
    selectedColor: "#E60000",
    selectedAtomColor: "#FFFFFF"
  };
  function makeBox(fields) {
    return {
      kind: fields.kind,
      path: fields.path,
      x: 0,
      y: 0,
      w: fields.w,
      h: fields.h,
      depth: fields.depth,
      text: fields.text ?? "",
      color: fields.color ?? "",
      orient: fields.orient ?? "h",
      fill: fields.fill ?? "",
      outline: fields.outline ?? "",
      headerException: fields.headerException ?? false,
      children: fields.children ?? [],
      rightProfile: fields.rightProfile ?? [],
      leftProfile: fields.leftProfile ?? [],
      role: fields.role ?? "",
      scale: 1,
      identity: "",
      container: fields.container ?? null
    };
  }
  function makePrimitive(fields) {
    return {
      opacity: 1,
      path: "",
      tx: 0,
      ty: 0,
      fill: "",
      stroke: "",
      strokeWidth: 1,
      x: 0,
      y: 0,
      text: "",
      size: 0,
      role: "",
      w: 0,
      h: 0,
      radius: 0,
      dataPath: null,
      dash: "",
      identity: "",
      ...fields,
      at: structuralPath(fields.key)
    };
  }
  function glyphColor(atom, isHead, s) {
    const role = atomRole(atom);
    if (role === "number")
      return s.literalColor;
    if (role === "string")
      return s.stringColor;
    if (role === "operator" || role === "control" || role === "binder")
      return s.operatorColor;
    if (role === "parallel")
      return "#39c5cf";
    if (role === "join")
      return "#39c5cf";
    if (role === "async")
      return s.atColor;
    if (role === "spaceref")
      return s.spacerefColor;
    if (role === "at")
      return s.atColor;
    return isHead ? s.formColor : s.identifierColor;
  }
  function blockColors(depth, s) {
    return [depth % 2 === 0 ? s.backgroundBlockColor : s.bkgColor, s.outlineBlockColor];
  }
  function classify(head, unit) {
    if (IF_LIKE.has(head))
      return [2, unit, false];
    if (LAMBDA_LIKE.has(head))
      return [2, unit, true];
    if (COND_LIKE.has(head))
      return [1, unit, false];
    return null;
  }
  function layoutRow(boxes, start2, unit) {
    let x = start2;
    let height = 0;
    let right = start2;
    for (const box3 of boxes) {
      box3.x = x;
      box3.y = 0;
      right = x + box3.w;
      height = Math.max(height, box3.h);
      x = right + unit;
    }
    return [right, height];
  }
  function alone(atom, depth, path2, isHead, s, container = null, functions = NO_FUNCTIONS) {
    const unit = s.unitWidth;
    if (atom instanceof Var) {
      const text2 = drawnText(atom);
      return makeBox({
        kind: "hole",
        path: path2,
        w: (textUnits(text2) + 1) * unit,
        h: s.unitHeight,
        depth,
        text: text2,
        role: "variable"
      });
    }
    if (!(atom instanceof Expression)) {
      const text2 = drawnText(atom);
      const role = atomRole(atom);
      const [fill2, outline3] = container !== null ? blockColors(depth, s) : ["", ""];
      return makeBox({
        kind: "atom",
        path: path2,
        w: (textUnits(text2) + (container !== null ? 1 : 0) + (role === "spaceref" ? 1 : 0)) * unit,
        h: s.unitHeight,
        depth,
        text: text2,
        color: glyphColor(atom, isHead, s),
        // A name the run writes equations for is a function, as the graph lane
        // has it, and only a plain symbol becomes one.
        role: role === "symbol" && functions.has(text(atom)) ? "function" : role,
        fill: fill2,
        outline: outline3,
        container
      });
    }
    if (atom.items.length > 0)
      return null;
    const [fill, outline2] = blockColors(depth, s);
    const width = 3 * unit;
    return makeBox({
      kind: "expr",
      path: path2,
      w: width,
      h: s.unitHeight,
      depth,
      fill,
      outline: outline2,
      role: "paren",
      rightProfile: [{ x: width, h: s.unitHeight }],
      leftProfile: [{ x: 0, h: s.unitHeight }]
    });
  }
  var NO_FUNCTIONS = /* @__PURE__ */ new Set();
  function assembled(atom, depth, path2, children, s) {
    const unit = s.unitWidth;
    const items = atom.items;
    const [fill, outline2] = blockColors(depth, s);
    const headed = items.length >= 2 && heads(items[0]);
    let totalWidth = 0;
    for (const child of children)
      totalWidth += child.w;
    const totalChars = Math.round(totalWidth / unit);
    const classification = headed && children.length >= 2 ? classify(text(items[0]), unit) : null;
    const stacks = classification !== null && totalChars >= s.cutoff && children.length > classification[0];
    if (!stacks) {
      const [right2, height2] = layoutRow(children, unit, unit);
      const last = children[children.length - 1];
      const width2 = right2 + (last.kind !== "expr" ? unit : 0);
      return makeBox({
        kind: "expr",
        path: path2,
        w: width2,
        h: height2,
        depth,
        fill,
        outline: outline2,
        children,
        rightProfile: [{ x: width2, h: height2 }],
        leftProfile: [{ x: 0, h: height2 }]
      });
    }
    const [headerItems, indent, headerException] = classification;
    const header = children.slice(0, headerItems);
    const body = children.slice(headerItems);
    const [right, height] = layoutRow(header, unit, unit);
    const lastHeader = header[header.length - 1];
    const rightProfile = [
      { x: right + (lastHeader.kind !== "expr" ? unit : 0), h: height }
    ];
    const leftProfile = [{ x: 0, h: height }];
    let cursor = height;
    for (const child of body) {
      child.x = indent;
      child.y = cursor;
      cursor += child.h;
      rightProfile.push({
        x: indent + child.w + (child.kind !== "expr" ? unit : 0),
        h: child.h
      });
      leftProfile.push({ x: 0, h: child.h });
    }
    let width = -Infinity;
    for (const row of rightProfile)
      width = Math.max(width, row.x);
    return makeBox({
      kind: "expr",
      path: path2,
      w: width,
      h: cursor,
      depth,
      orient: "v",
      fill,
      outline: outline2,
      headerException,
      children,
      rightProfile,
      leftProfile
    });
  }
  function markOf(atom) {
    if (atom instanceof Var)
      return [text(atom), "hole"];
    if (atom instanceof Expression)
      return ["", "expr"];
    return [text(atom), "atom"];
  }
  function termTree(turn) {
    const marks = /* @__PURE__ */ new Map();
    const children = /* @__PURE__ */ new Map();
    const roots = [];
    const paths = /* @__PURE__ */ new Map();
    for (const [cell, atom] of turn) {
      roots.push(pathKey([cell]));
      const stack = [[[cell], atom]];
      while (stack.length > 0) {
        const [path2, node] = stack.pop();
        const key2 = pathKey(path2);
        const items = node instanceof Expression ? node.items : [];
        marks.set(key2, markOf(node));
        paths.set(key2, path2);
        children.set(key2, items.map((_item, index) => pathKey([...path2, index])));
        for (let index = 0; index < items.length; index += 1) {
          stack.push([[...path2, index], items[index]]);
        }
      }
    }
    return [{ marks, children, roots }, paths];
  }
  function slotKey(parent, index) {
    return `${parent} ${index}`;
  }
  function identities(turns, rewrites = [], carries = []) {
    const walked = turns.map((turn) => termTree(turn));
    const trees = walked.map(([tree]) => tree);
    const assigned = [];
    const holding2 = [];
    let carried = /* @__PURE__ */ new Map();
    let minted = 0;
    for (let index = 0; index < trees.length; index += 1) {
      const tree = trees[index];
      const { marks, roots } = tree;
      let names;
      if (index === 0) {
        names = new Map([...marks.keys()].map((key2) => [key2, key2]));
      } else {
        const before = trees[index - 1];
        const numbers = numbering(before, tree);
        const found = /* @__PURE__ */ new Map();
        for (const root2 of roots) {
          const emerged = /* @__PURE__ */ new Map();
          if (!before.marks.has(root2))
            continue;
          pair(before, tree, root2, root2, found, emerged, numbers);
        }
        const moved2 = /* @__PURE__ */ new Map();
        const changed = [...rewrites[index] ?? [], ...carries[index] ?? []].flatMap((one2) => [one2.at, one2.from]);
        if (changed.length > 0)
          for (const [key2, mark] of marks) {
            const path2 = walked[index][1].get(key2);
            const old = before.marks.get(key2);
            if (old?.[0] === mark[0] && old[1] === mark[1] && !changed.some((at) => at.length <= path2.length && at.every((part, i) => part === path2[i]))) {
              moved2.set(key2, key2);
            }
          }
        const once = /* @__PURE__ */ new Set();
        for (const { at, from, whole } of carries[index] ?? []) {
          const target = pathKey(at);
          const origin = pathKey(from);
          const key2 = `${target}\0${origin}`;
          if (once.has(key2) || !marks.has(target) || !before.marks.has(origin))
            continue;
          once.add(key2);
          const claims = /* @__PURE__ */ new Map();
          if (whole || numbers[0].get(origin) === numbers[1].get(target))
            transplant(before, tree, origin, target, claims);
          else
            claims.set(target, origin);
          for (const [arriving, source] of claims)
            moved2.set(arriving, source);
        }
        const movedFrom = new Set(moved2.values());
        for (const [arriving, source] of [...found]) {
          if (movedFrom.has(source) && !moved2.has(arriving))
            found.delete(arriving);
        }
        for (const [arriving, source] of moved2)
          found.set(arriving, source);
        for (const rewrite of rewrites[index] ?? []) {
          const after = pathKey(rewrite.at);
          const from = pathKey(rewrite.from);
          if (!marks.has(after) || !before.marks.has(from))
            continue;
          rewritten(tree, after, from, marks.get(after)[1] === "expr" && before.marks.get(from)[1] === "expr", found, moved2);
        }
        names = /* @__PURE__ */ new Map();
        const spokenFor = /* @__PURE__ */ new Set();
        for (const key2 of marks.keys()) {
          const cameFrom = found.get(key2);
          const inherited = cameFrom === void 0 ? void 0 : carried.get(cameFrom);
          if (inherited !== void 0 && !spokenFor.has(inherited)) {
            spokenFor.add(inherited);
            names.set(key2, inherited);
          }
        }
        const had = new Set(carried.values());
        for (const key2 of marks.keys()) {
          if (names.has(key2))
            continue;
          const stood = before.marks.get(key2);
          const was = stood === void 0 ? void 0 : carried.get(key2);
          if (was !== void 0 && !changed.some((at) => at.length <= walked[index][1].get(key2).length && at.every((part, i) => part === walked[index][1].get(key2)[i])) && !spokenFor.has(was) && stood[1] === "expr" === (marks.get(key2)[1] === "expr")) {
            spokenFor.add(was);
            names.set(key2, was);
            continue;
          }
          let free = key2;
          while (spokenFor.has(free) || had.has(free)) {
            minted += 1;
            free = `b${minted}`;
          }
          spokenFor.add(free);
          names.set(key2, free);
        }
      }
      assigned.push(names);
      const previous = carried;
      carried = names;
      const taken = new Set(names.values());
      const mine = /* @__PURE__ */ new Map();
      for (const rewrite of rewrites[index] ?? []) {
        const at = rewrite.at;
        if (at.length === 0)
          continue;
        const own = names.get(pathKey(at)) ?? pathKey(at);
        const stood = previous.get(pathKey(at));
        mine.set(at.length === 1 ? String(at[0]) : slotKey(names.get(pathKey(at.slice(0, -1))) ?? pathKey(at.slice(0, -1)), at[at.length - 1]), stood !== void 0 && (stood === own || !taken.has(stood)) ? stood : own);
      }
      holding2.push(mine);
    }
    return [assigned, holding2];
  }
  function build2(atom, depth, path2, isHead, s, names = null, held = /* @__PURE__ */ new Map(), functions = NO_FUNCTIONS) {
    const built = /* @__PURE__ */ new Map();
    const named2 = (where) => {
      const key2 = pathKey(where);
      return names === null ? key2 : names.get(key2) ?? key2;
    };
    const slot = (where) => {
      if (where.length === 0)
        return "";
      if (where.length === 1)
        return String(where[0]);
      return slotKey(named2(where.slice(0, -1)), where[where.length - 1]);
    };
    const stack = [
      [atom, depth, path2, isHead, false]
    ];
    while (stack.length > 0) {
      const [current, at, where, heading, expanded] = stack.pop();
      if (!expanded) {
        const leaf = alone(current, at, where, heading, s, held.get(slot(where)) ?? null, functions);
        if (leaf !== null) {
          leaf.identity = named2(where);
          built.set(pathKey(where), leaf);
          continue;
        }
        const items2 = current.items;
        const headed = items2.length >= 2 && heads(items2[0]);
        stack.push([current, at, where, heading, true]);
        for (let index = items2.length - 1; index >= 0; index -= 1) {
          const childHeads = headed && index === 0;
          stack.push([
            items2[index],
            childHeads ? at : at + 1,
            [...where, index],
            childHeads,
            false
          ]);
        }
        continue;
      }
      const items = current.items;
      const made = assembled(current, at, where, items.map((_item, index) => built.get(pathKey([...where, index]))), s);
      made.identity = named2(where);
      built.set(pathKey(where), made);
    }
    return built.get(pathKey(path2));
  }
  function place2(box3, originX, originY) {
    const pending2 = [[box3, originX, originY]];
    while (pending2.length > 0) {
      const [current, atX, atY] = pending2.pop();
      current.x += atX;
      current.y += atY;
      if (current.kind === "expr") {
        for (const child of current.children)
          pending2.push([child, current.x, current.y]);
      }
    }
  }
  function placeProgram(atoms, s = SITE_SETTINGS, keys = null) {
    const boxes = [];
    let cursor = 0;
    if (keys !== null && keys.length !== atoms.length) {
      throw new RangeError(`placeProgram was given ${keys.length} keys for ${atoms.length} forms`);
    }
    for (let index = 0; index < atoms.length; index += 1) {
      const box3 = build2(atoms[index], 0, [keys === null ? index : keys[index]], false, s);
      place2(box3, 0, cursor);
      boxes.push(box3);
      cursor += box3.h + s.unitHeight;
    }
    return boxes;
  }
  function slotOrder(cell, firstSeen) {
    const call = callCell(cell);
    return call === null ? [0, firstSeen.get(cell) ?? 0, cell] : [1, call[0], call[1]];
  }
  function compareSlots(left, right) {
    if (left[0] !== right[0])
      return left[0] - right[0];
    if (left[1] !== right[1])
      return left[1] - right[1];
    return left[0] === 1 ? compareMarks(left[2], right[2]) : byCodePoint(left[2], right[2]);
  }
  function deepestFirst(roots) {
    const flat = [];
    for (const root2 of roots)
      for (const region of root2.walk())
        flat.push(region);
    flat.reverse();
    return flat;
  }
  function stageProgram(turns, places, regions, options = {}, rewrites = [], carries = []) {
    const width = options.width ?? STAGE_WIDTH;
    const height = options.height ?? STAGE_HEIGHT;
    const s = options.settings ?? SITE_SETTINGS;
    const functions = options.functions ?? NO_FUNCTIONS;
    if (turns.length !== places.length) {
      throw new RangeError(`stageProgram was given ${turns.length} turns and ${places.length} placements`);
    }
    for (let index = 0; index < turns.length; index += 1) {
      const mapping = places[index];
      const homeless = turns[index].filter(([cell]) => !mapping.has(cell)).map(([cell]) => `'${cell}'`);
      if (homeless.length > 0) {
        throw new RangeError(`turn ${index} shows [${homeless.join(", ")}] with no region to draw them in`);
      }
    }
    const [names, held] = identities(turns, rewrites, carries);
    const extents = /* @__PURE__ */ new Map();
    const firstSeen = /* @__PURE__ */ new Map();
    for (let index = 0; index < turns.length; index += 1) {
      for (const [cell, atom] of turns[index]) {
        if (!firstSeen.has(cell))
          firstSeen.set(cell, firstSeen.size);
        const box3 = build2(atom, 0, [cell], false, s, names[index], held[index], functions);
        const own = extents.get(cell) ?? /* @__PURE__ */ new Map();
        own.set(index, [0, 0, box3.w, box3.h]);
        extents.set(cell, own);
      }
    }
    const known = /* @__PURE__ */ new Map();
    for (const root2 of regions)
      for (const region of root2.walk())
        known.set(region.key, region);
    const members = /* @__PURE__ */ new Map();
    for (const key2 of known.keys())
      members.set(key2, []);
    for (let index = 0; index < turns.length; index += 1) {
      const mapping = places[index];
      for (const [cell] of turns[index]) {
        const region = mapping.get(cell);
        const cells = members.get(region);
        if (cells === void 0) {
          throw new RangeError(`cell '${cell}' names region '${region}', which is not declared`);
        }
        if (!cells.includes(cell))
          cells.push(cell);
      }
    }
    for (const cells of members.values()) {
      const keyed2 = new Map(cells.map((cell) => [cell, slotOrder(cell, firstSeen)]));
      cells.sort((left, right) => compareSlots(keyed2.get(left), keyed2.get(right)));
    }
    const packed = /* @__PURE__ */ new Map();
    const joined2 = (left, right) => left === void 0 ? right : [Math.min(left[0], right[0]), Math.min(left[1], right[1]), Math.max(left[2], right[2]), Math.max(left[3], right[3])];
    const shifted = (edges, [x, y]) => [edges[0] + x, edges[1] + y, edges[2] + x, edges[3] + y];
    const spansOf = (occupants, anchors) => {
      const spans = /* @__PURE__ */ new Map();
      for (const occupant of occupants)
        for (const [turn, edges] of occupant.extents) {
          spans.set(turn, joined2(spans.get(turn), shifted(edges, anchors.get(occupant.key))));
        }
      return spans;
    };
    const line2 = (occupants, axis) => {
      const anchors = /* @__PURE__ */ new Map();
      const far = /* @__PURE__ */ new Map();
      for (const occupant of occupants) {
        let near = Infinity;
        for (const edges of occupant.extents.values())
          near = Math.min(near, edges[axis]);
        let at = -near;
        for (const [turn, edges] of occupant.extents) {
          const before = far.get(turn);
          if (before !== void 0)
            at = Math.max(at, before + FORM_GAP - edges[axis]);
        }
        const anchor = [0, 0];
        anchor[axis] = at;
        anchors.set(occupant.key, anchor);
        for (const [turn, edges] of occupant.extents)
          far.set(turn, at + edges[axis + 2]);
      }
      return anchors;
    };
    const ordered = (occupants) => {
      let best = /* @__PURE__ */ new Map();
      let need = Infinity, area = Infinity;
      for (let perColumn = 1; perColumn <= occupants.length; perColumn++) {
        const columns = [];
        const inner = /* @__PURE__ */ new Map();
        for (let start2 = 0; start2 < occupants.length; start2 += perColumn) {
          const members2 = occupants.slice(start2, start2 + perColumn);
          const offsets = line2(members2, 1), key2 = String(start2);
          columns.push({ key: key2, extents: spansOf(members2, offsets), target: { of: null, at: [0, 0] } });
          inner.set(key2, offsets);
        }
        const across = line2(columns, 0);
        let envelope2;
        for (const edges of spansOf(columns, across).values())
          envelope2 = joined2(envelope2, edges);
        const w = envelope2[2] - envelope2[0], h = envelope2[3] - envelope2[1];
        const candidate = Math.max(w / width, h / height);
        if (candidate > need || candidate === need && w * h >= area)
          continue;
        need = candidate;
        area = w * h;
        best = /* @__PURE__ */ new Map();
        for (const column of columns) {
          const [x, y] = across.get(column.key);
          for (const [key2, [dx, dy]] of inner.get(column.key))
            best.set(key2, [x + dx, y + dy]);
        }
      }
      return best;
    };
    const pack2 = (slots, split2, outlined) => {
      const occupants = slots.map(([cell, child], index) => {
        const own = new Map(cell === null ? [] : extents.get(cell));
        if (child !== null)
          for (const [turn, edges] of packed.get(child.key).extents) {
            own.set(turn, joined2(own.get(turn), edges));
          }
        const before = slots[index - 1];
        const of = child !== null && !child.split && before?.[0] === child.key.slice(child.key.indexOf(":") + 1) ? String(index - 1) : null;
        return { key: String(index), extents: own, target: { of, at: [0, 0] } };
      }).filter((occupant) => occupant.extents.size > 0);
      const anchors = split2 ? ordered(occupants) : /* @__PURE__ */ new Map();
      if (!split2) {
        const family = /* @__PURE__ */ new Map();
        const groups = /* @__PURE__ */ new Map();
        for (const occupant of occupants) {
          const cell = slots[Number(occupant.key)][0];
          const call = (cell === null ? void 0 : callCell(cell)?.[0]) ?? (occupant.target.of === null ? void 0 : family.get(occupant.target.of));
          if (call === void 0)
            continue;
          family.set(occupant.key, call);
          const group = groups.get(call) ?? [];
          group.push(occupant);
          groups.set(call, group);
        }
        for (const [call, group] of groups) {
          if (group.filter((occupant) => slots[Number(occupant.key)][0] !== null).length < 2)
            groups.delete(call);
        }
        const outer = [];
        const inner = /* @__PURE__ */ new Map();
        for (const occupant of occupants) {
          const call = family.get(occupant.key);
          const group = call === void 0 ? void 0 : groups.get(call);
          if (group === void 0) {
            outer.push(occupant);
            continue;
          }
          if (group[0] !== occupant)
            continue;
          const offsets = ordered(group);
          outer.push({ ...occupant, extents: spansOf(group, offsets) });
          inner.set(occupant.key, offsets);
        }
        place(outer, FORM_GAP, [width, height], anchors, { size: [width, height], pad: outlined ? [2 * REGION_PAD, 2 * REGION_PAD + REGION_LABEL] : [0, 0] });
        for (const [key2, offsets] of inner) {
          const [x, y] = anchors.get(key2);
          for (const [member, [dx, dy]] of offsets)
            anchors.set(member, [x + dx, y + dy]);
        }
      }
      const occupied = spansOf(occupants, anchors);
      if (outlined)
        for (const [turn, edges] of occupied) {
          const room = boxRound(edges);
          room[2] = Math.max(room[2], room[0] + REGION_MIN + REGION_PAD);
          room[3] = Math.max(room[3], room[1] + REGION_MIN + REGION_PAD);
          occupied.set(turn, room);
        }
      return { slots, offsets: slots.map((_slot, index) => anchors.get(String(index)) ?? [0, 0]), extents: occupied };
    };
    for (const region of deepestFirst(regions)) {
      const byCall = /* @__PURE__ */ new Map();
      for (const child of region.children) {
        const at = child.key.indexOf(":");
        byCall.set(at < 0 ? "" : child.key.slice(at + 1), child);
      }
      const mine = members.get(region.key);
      const taken = /* @__PURE__ */ new Set();
      const slots = [];
      for (const cell of mine) {
        const child = byCall.get(cell);
        if (child !== void 0)
          taken.add(child.key);
        slots.push([cell, child?.split === true ? child : null]);
        if (child !== void 0 && !child.split)
          slots.push([null, child]);
      }
      for (const child of region.children) {
        if (!taken.has(child.key))
          slots.push([null, child]);
      }
      packed.set(region.key, pack2(slots, region.split, true));
    }
    const live = regions.filter((root2) => [...root2.walk()].some((region) => members.get(region.key).length > 0));
    if (live.length === 0) {
      return {
        frames: turns.map(() => ({ boxes: [], cells: [], regions: [] })),
        stage: [0, 0, width, height],
        scale: 1
      };
    }
    const spots = /* @__PURE__ */ new Map();
    const rects = /* @__PURE__ */ new Map();
    const roots = pack2(live.map((root2) => [null, root2]), false, false);
    let envelope;
    for (const edges of roots.extents.values())
      envelope = joined2(envelope, edges);
    const [stageLeft, stageTop, stageRight, stageBottom] = envelope;
    const stageWidth = stageRight - stageLeft, stageHeight = stageBottom - stageTop;
    const pending2 = live.map((root2, index) => [root2, roots.offsets[index][0], roots.offsets[index][1]]);
    while (pending2.length > 0) {
      const [region, x, y] = pending2.pop();
      const only2 = packed.get(region.key);
      rects.set(region.key, { anchor: [x, y], extents: only2.extents });
      only2.slots.forEach(([cell, child], index) => {
        const [dx, dy] = only2.offsets[index];
        if (cell !== null)
          spots.set(cell, [x + dx, y + dy]);
        if (child !== null)
          pending2.push([child, x + dx, y + dy]);
      });
    }
    const floor = options.minScale ?? MIN_SCALE;
    const fit = Math.min(width / stageWidth, height / stageHeight);
    const growth = magnified(/* @__PURE__ */ new Map([["blocks", fit]]), options.minScale, options.maxGrowth);
    const scale = Math.min(fit * growth, Math.max(MAX_ZOOM, floor));
    const stage2 = [0, 0, width * growth, height * growth];
    const originX = (stage2[2] - stageWidth * scale) / 2 - stageLeft * scale;
    const originY = (stage2[3] - stageHeight * scale) / 2 - stageTop * scale;
    const drawn2 = resized(s, scale);
    const staged = [];
    for (let index = 0; index < turns.length; index += 1) {
      const turn = turns[index];
      const keyed2 = new Map(turn.map(([cell]) => [cell, slotOrder(cell, firstSeen)]));
      const shown = [...turn].sort((left, right) => compareSlots(keyed2.get(left[0]), keyed2.get(right[0])));
      const boxes = [];
      for (const [cell, atom] of shown) {
        const box3 = build2(atom, 0, [cell], false, drawn2, names[index], held[index], functions);
        atScale(box3, scale);
        const [spotX, spotY] = spots.get(cell);
        place2(box3, originX + spotX * scale, originY + spotY * scale);
        boxes.push(box3);
      }
      const shows = [...rects.keys()].filter((key2) => rects.get(key2).extents.has(index)).sort(byCodePoint);
      staged.push({
        boxes,
        cells: shown.map(([cell]) => cell),
        regions: shows.map((key2) => {
          const region = known.get(key2);
          return scaledBox(box(key2, shifted(rects.get(key2).extents.get(index), rects.get(key2).anchor), region.label, region.style), scale, originX, originY);
        })
      });
    }
    return { frames: staged, stage: stage2, scale };
  }
  function scaledBox(record, scale, originX, originY) {
    return {
      ...record,
      x: originX + record.x * scale,
      y: originY + record.y * scale,
      width: record.width * scale,
      height: record.height * scale
    };
  }
  function resized(s, scale) {
    return {
      ...s,
      unitWidth: s.unitWidth * scale,
      unitHeight: s.unitHeight * scale,
      fontSize: s.fontSize * scale,
      radius: s.radius * scale,
      radiusAdj: s.radiusAdj * scale
    };
  }
  function atScale(box3, scale) {
    const pending2 = [box3];
    while (pending2.length > 0) {
      const current = pending2.pop();
      current.scale = scale;
      for (const child of current.children)
        pending2.push(child);
    }
  }
  function fmt(value) {
    if (!Number.isFinite(value)) {
      throw new RangeError(`a block coordinate must be finite, got ${value}`);
    }
    return fixedHalfEven(value, 2);
  }
  function rotate(x, y, degrees) {
    const angle = degrees * Math.PI / 180;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return [x * cosine - y * sine, x * sine + y * cosine];
  }
  function pathOf(points) {
    if (points.length === 0)
      return "";
    const first = points[0];
    let result = `M ${fmt(first[2])} ${fmt(first[3])}`;
    for (let index = 0; index < points.length; index += 1) {
      const previous = points[index];
      const current = points[(index + 1) % points.length];
      const vectorX = current[2] - previous[2];
      const vectorY = current[3] - previous[3];
      const [firstX, firstY] = rotate(vectorX, vectorY, previous[5]);
      const [secondX, secondY] = rotate(-vectorX, -vectorY, current[1]);
      result += ` C ${fmt(previous[2] + previous[4] * firstX)} ${fmt(previous[3] + previous[4] * firstY)} ${fmt(current[2] + current[0] * secondX)} ${fmt(current[3] + current[0] * secondY)} ${fmt(current[2])} ${fmt(current[3])}`;
    }
    return `${result} Z`;
  }
  function roundedRectPath(width, height, initialRadius) {
    const radius = width < 2 * initialRadius ? Math.floor(width / 2) : roundHalfEven(initialRadius);
    const straightX = Math.max(0, width - 2 * radius);
    const straightY = Math.max(0, height - 2 * radius);
    return pathOf([
      [PULL, 0, 0, radius, PULL, -45],
      [PULL, 45, radius, 0, 0, 0],
      [0, 0, radius + straightX, 0, PULL, -45],
      [PULL, 45, 2 * radius + straightX, radius, 0, 0],
      [0, 0, 2 * radius + straightX, radius + straightY, PULL, -45],
      [PULL, 45, radius + straightX, 2 * radius + straightY, 0, 0],
      [0, 0, radius, 2 * radius + straightY, PULL, -45],
      [PULL, 45, 0, radius + straightY, PULL, 0]
    ]);
  }
  function sign3(first, second, polarity) {
    if (first === second)
      return 0;
    if (Math.abs(first - second) <= ROUNDING * Math.min(Math.abs(first), Math.abs(second)))
      return 0;
    return first > second ? polarity : -polarity;
  }
  var ROUNDING = 1e-9;
  function augment(polarity, initial, rows) {
    const result = [];
    let previous = initial;
    for (const row of rows) {
      result.push([row.x, row.h, sign3(row.x, previous, polarity), 0]);
      previous = row.x;
    }
    let following = initial;
    for (let index = result.length - 1; index >= 0; index -= 1) {
      const row = result[index];
      row[3] = sign3(row[0], following, polarity);
      following = row[0];
    }
    return result;
  }
  function fourPoints(polarity, rowNumber, offset, longerPrevious, longerNext, initialHeight, finalHeight, radius) {
    const y1 = 2 * rowNumber * radius + initialHeight;
    const y2 = y1 + polarity * radius;
    const y3 = 2 * rowNumber * radius + polarity * radius + finalHeight;
    const y4 = 2 * rowNumber * radius + polarity * 2 * radius + finalHeight;
    const x1 = offset - polarity * longerPrevious * radius;
    const x4 = offset - polarity * longerNext * radius;
    return [
      [PULL, 0, x1, y1, PULL, longerPrevious * -45],
      [PULL, longerPrevious * 45, offset, y2, PULL, 0],
      [PULL, 0, offset, y3, PULL, longerNext * -45],
      [PULL, longerNext * 45, x4, y4, PULL, 0]
    ];
  }
  function roundedBackingPath(box3, radius) {
    const rightRows = box3.rightProfile.map((row) => ({ x: row.x, h: row.h - 2 * radius }));
    const leftRows = box3.leftProfile.map((row) => ({ x: row.x, h: row.h - 2 * radius }));
    const points = [];
    let rowNumber = 0;
    let totalHeight = 0;
    const augmented = augment(1, 0, rightRows);
    const firstRow = augmented[0];
    if (box3.headerException && firstRow !== void 0)
      firstRow[3] = Math.abs(firstRow[3]);
    for (const [width, rowHeight, previous, following] of augmented) {
      points.push(...fourPoints(1, rowNumber, width, previous, following, totalHeight, totalHeight + rowHeight, radius));
      rowNumber += 1;
      totalHeight += rowHeight;
    }
    for (const [width, rowHeight, previous, following] of augment(-1, Infinity, [...leftRows].reverse())) {
      points.push(...fourPoints(-1, rowNumber, width, previous, following, totalHeight, totalHeight - rowHeight, radius));
      rowNumber -= 1;
      totalHeight -= rowHeight;
    }
    return pathOf(points);
  }
  function pathKey(path2) {
    return `[${path2.map((item) => escapedPart(item)).join(",")}]`;
  }
  function escapedPart(part) {
    return String(part).replaceAll("%", "%25").replaceAll(",", "%2C").replaceAll("]", "%5D");
  }
  function unescapedPart(part) {
    return part.replaceAll("%2C", ",").replaceAll("%5D", "]").replaceAll("%25", "%");
  }
  function boxMarks(boxes) {
    const names = /* @__PURE__ */ new Map();
    const contained = [];
    const stack = [...boxes];
    while (stack.length > 0) {
      const box3 = stack.pop();
      const key2 = pathKey(box3.path);
      if (box3.identity !== "" && box3.identity !== key2)
        names.set(key2, box3.identity);
      if (box3.container !== null)
        contained.push(key2);
      for (const child of box3.children)
        stack.push(child);
    }
    contained.sort(byCodePoint);
    return [names, contained];
  }
  function boxesToPrimitives(boxes, s = SITE_SETTINGS) {
    const primitives = [];
    const pending2 = [];
    for (let index = boxes.length - 1; index >= 0; index -= 1) {
      pending2.push([boxes[index], s.canvas]);
    }
    while (pending2.length > 0) {
      const [box3, background] = pending2.pop();
      const where = pathKey(box3.path);
      const key2 = where;
      const identity3 = box3.identity === "" ? where : box3.identity;
      const radius = s.radius * box3.scale;
      const font = s.fontSize * box3.scale;
      if (box3.kind === "expr") {
        primitives.push(makePrimitive({
          kind: "path",
          key: `b:${key2}`,
          path: box3.orient === "h" ? roundedRectPath(box3.w, box3.h, radius) : roundedBackingPath(box3, radius),
          tx: box3.x,
          ty: box3.y,
          w: box3.w,
          h: box3.h,
          radius,
          fill: box3.fill,
          stroke: box3.outline,
          dataPath: where,
          identity: identity3
        }));
        if (box3.children.length === 0) {
          primitives.push(makePrimitive({
            kind: "text",
            key: `t:${key2}`,
            x: box3.x + box3.w / 2,
            y: box3.y + box3.h / 2,
            text: "()",
            fill: s.identifierColor,
            size: font,
            role: box3.role,
            identity: identity3,
            backing: box3.fill
          }));
        }
        for (let index = box3.children.length - 1; index >= 0; index -= 1) {
          pending2.push([box3.children[index], box3.fill]);
        }
        continue;
      }
      if (box3.kind === "hole") {
        const { path: path2, ty, height } = pill(box3.y, box3.w, box3.h, box3.scale, s);
        primitives.push(makePrimitive({
          kind: "path",
          key: `b:${key2}`,
          path: path2,
          tx: box3.x,
          ty,
          w: box3.w,
          h: height,
          radius: height / 2,
          fill: s.holeFill,
          stroke: "none",
          dataPath: where,
          identity: identity3
        }), makePrimitive({
          kind: "text",
          key: `t:${key2}`,
          x: box3.x + box3.w / 2,
          y: box3.y + box3.h / 2,
          text: box3.text,
          fill: s.holeText,
          size: font,
          role: box3.role,
          identity: identity3,
          backing: s.holeFill
        }));
        continue;
      }
      if (box3.container !== null) {
        primitives.push(makePrimitive({
          kind: "path",
          key: `b:${key2}`,
          path: roundedRectPath(box3.w, box3.h, radius),
          tx: box3.x,
          ty: box3.y,
          w: box3.w,
          h: box3.h,
          radius,
          fill: box3.fill,
          stroke: box3.outline,
          dataPath: where,
          identity: box3.container
        }));
      }
      let across = 0;
      if (box3.role === "spaceref") {
        const width = (textUnits(box3.text) + 1) * s.unitWidth * box3.scale;
        const { ty, height } = pill(box3.y, width, box3.h, box3.scale, s);
        const outline2 = nodeSilhouette("spaceref", width, height / NODE_H);
        across = labelX(silhouettePoints(outline2));
        primitives.push(makePrimitive({
          kind: "path",
          key: `o:${key2}`,
          path: spacePath(outline2),
          tx: box3.x + (box3.w - width) / 2,
          ty,
          w: width,
          h: height,
          radius: height / 2,
          fill: "none",
          stroke: s.spacerefColor,
          strokeWidth: 1.5 * box3.scale,
          dataPath: where,
          identity: `o:${identity3}`
        }));
      }
      primitives.push(makePrimitive({
        kind: "hit",
        key: `r:${key2}`,
        x: box3.x,
        y: box3.y,
        w: box3.w,
        h: box3.h,
        dataPath: where,
        identity: identity3
      }), makePrimitive({
        kind: "text",
        key: `t:${key2}`,
        x: box3.x + box3.w / 2 + across,
        y: box3.y + box3.h / 2,
        text: box3.text,
        fill: box3.color,
        size: font,
        role: box3.role,
        identity: identity3,
        backing: box3.container === null ? background : box3.fill
      }));
    }
    return primitives;
  }
  var drawnByArray = /* @__PURE__ */ new WeakMap();
  function drawnNames(primitives) {
    let names = drawnByArray.get(primitives);
    if (names === void 0) {
      names = new Set(primitives.flatMap((primitive) => primitive.kind === "hit" ? [] : [named(primitive)]));
      drawnByArray.set(primitives, names);
    }
    return names;
  }
  var BOUND = ":bound";
  function heldMarks(primitives, held, s = SITE_SETTINGS) {
    const drawn2 = drawnNames(primitives);
    const marks = /* @__PURE__ */ new Map();
    if (held.size === 0)
      return { held: marks, drawn: drawn2 };
    const backed = new Set(primitives.flatMap((primitive) => primitive.kind === "path" && primitive.key.startsWith("b:") && primitive.dataPath !== null ? [primitive.dataPath] : []));
    const glyphs = new Map(primitives.flatMap((primitive) => primitive.kind === "text" ? [[primitive.key, primitive]] : []));
    for (const primitive of primitives) {
      const where = primitive.dataPath;
      if (where === null || !held.has(where))
        continue;
      if (primitive.kind === "path" && primitive.key.startsWith("b:")) {
        marks.set(named(primitive), null);
        continue;
      }
      const glyph = primitive.kind === "hit" && !backed.has(where) ? glyphs.get(`t:${where}`) : void 0;
      if (glyph === void 0)
        continue;
      const scale = glyph.size / s.fontSize;
      const unit = s.unitWidth * scale * (glyph.textScaleX ?? 1);
      const { ty, height } = pill(primitive.y, primitive.w + unit, primitive.h, scale, s);
      marks.set(named(glyph), {
        left: primitive.x - unit / 2 - glyph.x,
        top: ty - glyph.y,
        width: primitive.w + unit,
        height,
        glyphWidth: glyph.size * (glyph.textScaleX ?? 1),
        glyphHeight: glyph.size
      });
    }
    return { held: marks, drawn: drawn2 };
  }
  function heldOutlines(drawn2, was, now, amount, scale, s = SITE_SETTINGS) {
    if (now.held.size === 0 && (was === null || was.held.size === 0))
      return [...drawn2];
    const dash = `${HELD_DOT * scale} ${(HELD_PERIOD - HELD_DOT) * scale}`;
    const marked = (name) => now.held.has(name) || (was?.held.has(name) ?? false);
    const partOf = (primitive) => {
      if (primitive.kind === "hit" || primitive.opacity <= 0)
        return void 0;
      const name = named(primitive);
      if (marked(name))
        return name;
      if (primitive.kind !== "path" || !primitive.identity.endsWith(BOUND))
        return void 0;
      const identity3 = primitive.identity.slice(0, -BOUND.length);
      return [`text:${identity3}`, `path:${identity3}`].find(marked);
    };
    const parts = /* @__PURE__ */ new Map();
    for (const primitive of drawn2) {
      const part = partOf(primitive);
      if (part !== void 0)
        parts.set(part, [...parts.get(part) ?? [], primitive]);
    }
    const strongest = (stands) => stands.reduce((best, one2) => one2.opacity > best.opacity ? one2 : best);
    const outlines = /* @__PURE__ */ new Map();
    for (const [part, stands] of parts) {
      const from = was?.held.get(part);
      const to = now.held.get(part);
      const inWas = was?.drawn.has(part) ?? false;
      const both2 = inWas && now.drawn.has(part);
      const strength = both2 ? Number(from !== void 0) + (Number(to !== void 0) - Number(from !== void 0)) * amount : Number((inWas ? from : to) !== void 0);
      const opacity = Math.min(1, stands.reduce((sum, one2) => sum + one2.opacity, 0)) * strength;
      if (opacity <= 0)
        continue;
      const own = stands.filter((one2) => named(one2) === part);
      const anchor = strongest(own.length > 0 ? own : stands);
      const identity3 = anchor.identity.endsWith(BOUND) ? anchor.identity.slice(0, -BOUND.length) : anchor.identity;
      const outline2 = {
        kind: "path",
        key: `h:${anchor.key.slice(2)}`,
        identity: `h:${identity3}`,
        fill: "none",
        stroke: s.identifierColor,
        strokeWidth: 1.2 * scale,
        dash,
        dataPath: null,
        opacity
      };
      if (anchor.kind === "path") {
        outlines.set(anchor, makePrimitive({
          ...outline2,
          path: anchor.path,
          tx: anchor.tx,
          ty: anchor.ty,
          w: anchor.w,
          h: anchor.h,
          radius: anchor.radius
        }));
        continue;
      }
      const first = from ?? to, last = to ?? from;
      if (first == null || last == null)
        continue;
      const at = both2 ? amount : 1;
      const total = own.reduce((sum, glyph) => sum + glyph.opacity, 0);
      const [tx, ty, width, height] = own.reduce((pill2, glyph) => {
        const [left, top, w, h] = ["left", "top", "width", "height"].map((side) => {
          const horizontal = side === "left" || side === "width";
          const dimension = horizontal ? "glyphWidth" : "glyphHeight";
          const unit = first[side] / first[dimension] * (1 - at) + last[side] / last[dimension] * at;
          return unit * glyph.size * (horizontal ? glyph.textScaleX ?? 1 : 1);
        });
        const share = glyph.opacity / total;
        return [pill2[0] + (glyph.x + left) * share, pill2[1] + (glyph.y + top) * share, pill2[2] + w * share, pill2[3] + h * share];
      }, [0, 0, 0, 0]);
      outlines.set(anchor, makePrimitive({
        ...outline2,
        path: roundedRectPath(width, height, height / 2),
        tx,
        ty,
        w: width,
        h: height,
        radius: height / 2
      }));
    }
    const output = [];
    for (const primitive of drawn2) {
      const outline2 = outlines.get(primitive);
      if (outline2 === void 0)
        output.push(primitive);
      else if (primitive.kind === "text")
        output.push(outline2, primitive);
      else
        output.push(primitive, outline2);
    }
    return output;
  }
  function pill(y, w, h, scale, s = SITE_SETTINGS) {
    const height = s.fontSize * scale + 6 * scale;
    return { path: roundedRectPath(w, height, height / 2), ty: y + (h - height) / 2, height };
  }
  function spacePath(outline2) {
    const { halfWidth, halfHeight } = outline2;
    const points = silhouettePolygon(outline2);
    return `M ${points.map(([x, y]) => `${fmt(x + halfWidth)} ${fmt(y + halfHeight)}`).join(" L ")} Z`;
  }
  function union(first, second) {
    const x = Math.min(first[0], second[0]);
    const y = Math.min(first[1], second[1]);
    return [
      x,
      y,
      Math.max(first[0] + first[2], second[0] + second[2]) - x,
      Math.max(first[1] + first[3], second[1] + second[3]) - y
    ];
  }
  function primitiveSvg(primitives, wrap) {
    return serializeChildren(primitiveMarkup(primitives, wrap));
  }
  var DEPARTED = ":x";
  var DEPARTED_MARK = new RegExp(`${DEPARTED}(?=:|$)`);
  function departed2(primitive) {
    return { ...primitive, key: `${primitive.key}${DEPARTED}` };
  }
  function inkOf(primitive) {
    const key2 = primitive.key.replace(DEPARTED_MARK, "");
    return ["block", primitive.kind, primitive.identity || key2, key2.replace(/\[[^\]]*\]/, ""), primitive.dash, primitive.text];
  }
  function primitiveMarkup(primitives, wrap) {
    const output = [];
    for (const primitive of paintedInk(primitives)) {
      if (primitive.kind === "hit")
        continue;
      const ink = inkOf(primitive);
      let written;
      if (primitive.kind === "path") {
        const data = primitive.dataPath !== null && primitive.dataPath !== "" ? ` data-path="${escapeAttr(primitive.dataPath)}"` : "";
        written = `<path class="blk-block" d="${primitive.path}" transform="translate(${fmt(primitive.tx)} ${fmt(primitive.ty)})" fill="${primitive.fill}" stroke="${primitive.stroke}" stroke-width="${primitive.strokeWidth.toFixed(3)}" ` + (primitive.dash === "" ? "" : `stroke-dasharray="${primitive.dash}" `) + `opacity="${primitive.opacity.toFixed(3)}"${data}${primitive.dataPath === null ? ' pointer-events="none"' : ""} ${inkKey(...ink)}/>`;
      } else {
        written = `<text class="${primitive.role === "variable" ? "blk-hole-text" : "blk-glyph"}" ${inkKey(...ink)} x="${fmt(primitive.x)}" y="${fmt(primitive.y)}" ` + (primitive.textScaleX === void 0 || primitive.textScaleX === 1 ? "" : `transform="translate(${fmt(primitive.x)} ${fmt(primitive.y)}) scale(${primitive.textScaleX.toFixed(8)} 1) translate(${fmt(-primitive.x)} ${fmt(-primitive.y)})" `) + // Fitted long text can be smaller than .01. Rounding the size can
        // erase it or widen it past its backing; preserve the measured size
        // [tested 2026-09-29T13:06:32+10:00: test/block-fit.test.ts].
        `font-size="${primitive.size}" fill="${primitive.fill}" opacity="${primitive.opacity.toFixed(3)}" text-anchor="middle" dominant-baseline="central" ${faceAttributes(faceOf(primitive.role))}>${escapeAttr(primitive.text)}</text>`;
      }
      output.push([JSON.stringify(ink), wrap === void 0 ? written : wrap(primitive, written)]);
    }
    return keyed(output);
  }
  function paintedInk(primitives) {
    return primitives.flatMap((primitive) => {
      if (primitive.kind !== "text" || primitive.backing === void 0)
        return [primitive];
      const [w, h] = glyphRoom(primitive);
      return [makePrimitive({
        kind: "path",
        key: `${primitive.key}:surface`,
        identity: primitive.identity === "" ? "" : `${primitive.identity}:surface`,
        text: primitive.text,
        path: roundedRectPath(w, h, 0),
        tx: primitive.x - w / 2,
        ty: primitive.y - h / 2,
        w,
        h,
        fill: primitive.backing,
        stroke: "none",
        opacity: primitive.opacity
      }), primitive];
    });
  }
  function frameMarkup(primitives, viewbox, width, height, background, options = {}) {
    const [x, y, viewWidth, viewHeight] = viewbox;
    const camera = options.camera ?? null;
    const scene = keyed([["underlay", options.underlay ?? ""], ...primitiveMarkup(primitives, options.wrap), ["overlay", options.overlay ?? ""]]);
    const framed = camera === null ? scene : [["camera", {
      open: `<g transform="translate(${fmt(camera[1])} ${fmt(camera[2])}) scale(${fmt(camera[0])})">`,
      children: scene,
      close: "</g>"
    }]];
    return {
      open: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${fmt(x)} ${fmt(y)} ${fmt(viewWidth)} ${fmt(viewHeight)}">`,
      children: keyed([
        ["background", `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(viewWidth)}" height="${fmt(viewHeight)}" fill="${background}"/>`],
        ...framed,
        ["furniture", options.furniture ?? ""]
      ]),
      close: "</svg>"
    };
  }
  function lerp(first, second, amount) {
    return first + (second - first) * amount;
  }
  function structuralPath(key2) {
    if (key2.length < 4 || !"btroh".includes(key2[0]) || !key2.startsWith(":[", 1)) {
      return null;
    }
    const end = key2.indexOf("]", 3);
    if (end < 0)
      return null;
    return key2.slice(3, end).split(",").filter((part) => part !== "").map((part) => unescapedPart(part));
  }
  function numbersIn(path2) {
    return path2.match(PATH_NUMBER) ?? [];
  }
  function pathBounds(primitive) {
    const numbers = numbersIn(primitive.path).map(Number);
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (let at = 0; at + 1 < numbers.length; at += 2) {
      left = Math.min(left, numbers[at]);
      right = Math.max(right, numbers[at]);
      top = Math.min(top, numbers[at + 1]);
      bottom = Math.max(bottom, numbers[at + 1]);
    }
    return [left + primitive.tx, top + primitive.ty, right + primitive.tx, bottom + primitive.ty];
  }
  function glyphRoom(primitive) {
    return [textUnits(primitive.text) * ADVANCE * primitive.size * (primitive.textScaleX ?? 1), primitive.size];
  }
  function primitiveBounds(primitive) {
    if (primitive.kind === "path")
      return pathBounds(primitive);
    if (primitive.kind === "hit")
      return [primitive.x, primitive.y, primitive.x + primitive.w, primitive.y + primitive.h];
    const [w, h] = glyphRoom(primitive);
    return [primitive.x - w / 2, primitive.y - h / 2, primitive.x + w / 2, primitive.y + h / 2];
  }
  function fitBlockInk(ink, from, to) {
    const sx = (to[2] - to[0]) / (from[2] - from[0]);
    const sy = (to[3] - to[1]) / (from[3] - from[1]);
    const scale = Math.min(sx, sy);
    const dx = (to[0] + to[2] - (from[0] + from[2]) * scale) / 2;
    const dy = (to[1] + to[3] - (from[1] + from[3]) * scale) / 2;
    return ink.map((primitive) => scaledInk(primitive, scale, dx, dy));
  }
  function glyphBacking(glyph) {
    if (glyph.backing !== void 0 && glyph.backing !== "none")
      return glyph.backing;
    const style2 = ROLE_STYLES[glyph.role] ?? ROLE_STYLES.symbol;
    return glyph.fill === style2.text ? style2.fill : style2.text;
  }
  function scaledInk(primitive, scale, dx, dy) {
    return {
      ...primitive,
      x: primitive.x * scale + dx,
      y: primitive.y * scale + dy,
      tx: primitive.tx * scale + dx,
      ty: primitive.ty * scale + dy,
      w: primitive.w * scale,
      h: primitive.h * scale,
      radius: primitive.radius * scale,
      size: primitive.size * scale,
      strokeWidth: primitive.strokeWidth * scale,
      dash: primitive.dash.replace(PATH_NUMBER, (value) => String(Number(value) * scale)),
      path: primitive.path.replace(PATH_NUMBER, (value) => String(Number(value) * scale))
    };
  }
  function interpolateCarry(previous, following, amount) {
    const old = new Map(previous.map((one2) => [named(one2), one2]));
    const next = new Map(following.map((one2) => [named(one2), one2]));
    const root2 = following.find((one2) => one2.kind === "text" && old.has(named(one2)));
    if (root2 === void 0)
      return interpolate(previous, following, amount);
    const from = old.get(named(root2));
    const fit = root2.size / from.size;
    const scale = fit ** amount;
    const dx = lerp(from.x, root2.x, amount) - from.x * scale;
    const dy = lerp(from.y, root2.y, amount) - from.y * scale;
    return [...interpolate(previous, following, amount), ...following.filter((one2) => one2.kind === "hit")].map((one2) => {
      const was = old.get(named(one2));
      if (was === void 0)
        return one2;
      const added = was.kind === "path" && was.fill === "none" && one2.fill !== "none";
      const fresh2 = added ? next.get(named(one2)) : void 0;
      const source = fresh2 === void 0 ? was : scaledInk(fresh2, 1 / fit, from.x - root2.x / fit, from.y - root2.y / fit);
      const fitted2 = scaledInk(source, scale, dx, dy);
      return {
        ...one2,
        ...added ? { opacity: one2.opacity * amount } : {},
        x: fitted2.x,
        y: fitted2.y,
        tx: fitted2.tx,
        ty: fitted2.ty,
        w: fitted2.w,
        h: fitted2.h,
        radius: fitted2.radius,
        size: fitted2.size,
        strokeWidth: fitted2.strokeWidth,
        dash: fitted2.dash,
        path: fitted2.path,
        ...was.textScaleX === void 0 ? {} : { textScaleX: was.textScaleX }
      };
    });
  }
  function lerpPath(first, second, amount) {
    if (commandsOf(first) !== commandsOf(second))
      return morphPath(first, second, amount);
    const before = numbersIn(first);
    const after = numbersIn(second);
    let at = 0;
    return second.replace(PATH_NUMBER, () => {
      const blended = fmt(lerp(Number(before[at]), Number(after[at]), amount));
      at += 1;
      return blended;
    });
  }
  function commandsOf(path2) {
    return path2.replace(PATH_NUMBER, "").replace(/[^a-z]/gi, "");
  }
  function morphable(old, fresh2) {
    return old.kind === fresh2.kind && old.dash === fresh2.dash && old.text === fresh2.text;
  }
  function named(primitive) {
    return `${primitive.kind}:${primitive.identity === "" ? primitive.key : primitive.identity}`;
  }
  function faded(primitive, opacity) {
    return primitive.kind === "hit" ? primitive : { ...primitive, opacity };
  }
  var painted = (paint) => paint !== "" && paint !== "none";
  var HEX_COLOR = /^#[0-9a-f]{6}$/i;
  function blendPaint(from, to, amount) {
    if (amount <= 0 && painted(from))
      return from;
    if (amount >= 1 || from === to || !HEX_COLOR.test(from) || !HEX_COLOR.test(to))
      return to;
    return lerpColor(from, to, amount);
  }
  function morphed(old, fresh2, amount) {
    if (fresh2.kind === "path") {
      const strokes = painted(old.stroke) === painted(fresh2.stroke);
      return {
        ...fresh2,
        path: lerpPath(old.path, fresh2.path, amount),
        tx: lerp(old.tx, fresh2.tx, amount),
        ty: lerp(old.ty, fresh2.ty, amount),
        w: lerp(old.w, fresh2.w, amount),
        h: lerp(old.h, fresh2.h, amount),
        radius: lerp(old.radius, fresh2.radius, amount),
        fill: blendPaint(old.fill, fresh2.fill, amount),
        stroke: painted(fresh2.stroke) ? blendPaint(old.stroke, fresh2.stroke, amount) : painted(old.stroke) && amount < 1 ? old.stroke : fresh2.stroke,
        strokeWidth: strokes ? lerp(old.strokeWidth, fresh2.strokeWidth, amount) : lerp(painted(old.stroke) ? old.strokeWidth : 0, painted(fresh2.stroke) ? fresh2.strokeWidth : 0, amount),
        opacity: lerp(old.opacity, fresh2.opacity, amount)
      };
    }
    if (fresh2.kind === "text") {
      return {
        ...fresh2,
        x: lerp(old.x, fresh2.x, amount),
        y: lerp(old.y, fresh2.y, amount),
        size: lerp(old.size, fresh2.size, amount),
        fill: blendPaint(old.fill, fresh2.fill, amount),
        ...old.backing !== void 0 && fresh2.backing !== void 0 && old.fill === fresh2.fill ? { backing: lerpColor(old.backing, fresh2.backing, amount) } : {},
        ...old.textScaleX === void 0 && fresh2.textScaleX === void 0 ? {} : {
          textScaleX: lerp(old.size * (old.textScaleX ?? 1), fresh2.size * (fresh2.textScaleX ?? 1), amount) / lerp(old.size, fresh2.size, amount)
        },
        opacity: lerp(old.opacity, fresh2.opacity, amount)
      };
    }
    return fresh2;
  }
  function interpolate(previous, following, amount, departure = leaving(amount)) {
    const previousByKey = /* @__PURE__ */ new Map();
    for (const primitive of previous)
      previousByKey.set(named(primitive), primitive);
    const followingKeys = new Set(following.map((primitive) => named(primitive)));
    const output = [];
    const going = /* @__PURE__ */ new Set();
    const leave = (primitive) => {
      going.add(primitive);
      output.push(primitive);
    };
    const nesting = (primitive) => (primitive.at ?? []).length;
    const travelling = /* @__PURE__ */ new Map();
    for (const fresh2 of following) {
      if (fresh2.kind === "hit")
        continue;
      const old = previousByKey.get(named(fresh2));
      if (old === void 0) {
        output.push(faded(fresh2, fresh2.opacity * amount));
      } else if (morphable(old, fresh2)) {
        const drawn2 = morphed(old, fresh2, amount);
        travelling.set(drawn2, Math.max(nesting(old), nesting(fresh2)));
        output.push(drawn2);
      } else if (old.kind === "text" && fresh2.kind === "text") {
        const at = morphed(old, fresh2, amount);
        const depth = Math.max(nesting(old), nesting(fresh2));
        const arriving = faded(at, fresh2.opacity * amount);
        const departing2 = faded({
          ...departed2(old),
          x: at.x,
          y: at.y,
          size: at.size,
          ...at.textScaleX === void 0 ? {} : { textScaleX: at.textScaleX }
        }, old.opacity * (1 - amount));
        travelling.set(arriving, depth);
        travelling.set(departing2, depth);
        output.push(arriving);
        leave(departing2);
      } else {
        output.push(faded(fresh2, fresh2.opacity * amount));
        leave(faded(departed2(old), old.opacity * departure));
      }
    }
    for (const old of previous) {
      if (old.kind === "hit")
        continue;
      if (!followingKeys.has(named(old)))
        leave(faded(old, old.opacity * departure));
    }
    const cells = /* @__PURE__ */ new Map();
    for (const primitive of [...following, ...previous]) {
      const cell = primitive.at?.[0];
      if (!cells.has(cell))
        cells.set(cell, cells.size);
    }
    const blocks2 = /* @__PURE__ */ new Map();
    output.forEach((primitive, index) => {
      if (primitive.identity === "")
        return;
      const block = blocks2.get(primitive.identity);
      if (block === void 0)
        blocks2.set(primitive.identity, { first: index, stays: !going.has(primitive) });
      else if (!going.has(primitive))
        block.stays = true;
    });
    const keyed2 = output.map((primitive, index) => {
      const block = blocks2.get(primitive.identity);
      return [primitive, [
        // Separate cells are independent surfaces. Interleaving their depths
        // paints one fork's holes between another fork's backing and glyphs.
        cells.get(primitive.at?.[0]),
        travelling.get(primitive) ?? nesting(primitive),
        Number(block === void 0 ? !going.has(primitive) : block.stays),
        block?.first ?? index,
        Number(primitive.kind === "text"),
        index
      ]];
    });
    return keyed2.sort(([, left], [, right]) => {
      for (let at = 0; at < left.length; at++)
        if (left[at] !== right[at])
          return left[at] - right[at];
      return 0;
    }).map(([primitive]) => primitive);
  }

  // build/src/primitive-index.js
  function spanPaths(path2, run) {
    if (run === void 0)
      return [path2];
    const first = path2.at(-1);
    if (first === void 0)
      return [];
    return Array.from({ length: run }, (_unused, index) => [...path2.slice(0, -1), first + index]);
  }
  var indexes = /* @__PURE__ */ new WeakMap();
  function primitiveIndex(primitives) {
    const existing = indexes.get(primitives);
    if (existing !== void 0)
      return existing;
    const root2 = { children: /* @__PURE__ */ new Map(), under: [], own: [] };
    for (const [order, primitive] of primitives.entries()) {
      const path2 = primitive.at;
      if (path2 === null)
        continue;
      const entry = { primitive, at: path2.slice(1).map(Number), order };
      let node = root2;
      for (const component of path2) {
        let child = node.children.get(component);
        if (child === void 0) {
          child = { children: /* @__PURE__ */ new Map(), under: [], own: [] };
          node.children.set(component, child);
        }
        child.under.push(entry);
        node = child;
      }
      node.own.push(entry);
    }
    indexes.set(primitives, root2);
    return root2;
  }
  function branchAt(primitives, path2) {
    let node = primitiveIndex(primitives);
    for (const component of path2)
      node = node?.children.get(String(component));
    return node;
  }
  function primitivesUnder(primitives, path2) {
    if (path2.length === 0)
      return primitives;
    return (branchAt(primitives, path2)?.under ?? []).map(({ primitive }) => primitive);
  }
  function primitivesAt(primitives, path2) {
    if (path2.length === 0)
      return primitives.filter((primitive) => (primitive.at ?? []).length === 0);
    return (branchAt(primitives, path2)?.own ?? []).map(({ primitive }) => primitive);
  }
  function primitivesUnderSpan(primitives, prefix, root2, run) {
    const spans = spanPaths(root2, run);
    if (spans.length === 1)
      return primitivesUnder(primitives, [...prefix, ...spans[0]]);
    return spans.flatMap((one2) => [...prefix, ...one2].length === 0 ? primitives.map((primitive, order) => ({ primitive, order })) : branchAt(primitives, [...prefix, ...one2])?.under ?? []).sort((a, b) => a.order - b.order).map(({ primitive }) => primitive);
  }

  // build/src/binding-drawing.js
  function beneath(path2, root2) {
    return path2.length >= root2.length && root2.every((part, index) => String(part) === String(path2[index]));
  }
  function beneathSpan(path2, prefix, root2, run) {
    return spanPaths(root2, run).some((one2) => beneath(path2, [...prefix, ...one2]));
  }
  function spanRelative(at, path2, run) {
    if (run === void 0)
      return at.slice(path2.length);
    return [at[path2.length - 1] - path2.at(-1), ...at.slice(path2.length)];
  }
  function blockSilhouette(box3, aboutX, aboutY) {
    if (box3.w <= 0 || box3.h <= 0)
      return null;
    return boxSilhouette(box3.w, box3.h, box3.radius, box3.tx + box3.w / 2 - aboutX, box3.ty + box3.h / 2 - aboutY);
  }
  function graphBindingDrawing(frame2, cell, path2, run) {
    const roots = spanPaths(path2, run);
    const nodes = frame2.nodes.filter((node) => node.cell === cell && roots.some((one2) => beneath(node.at ?? [], one2)));
    const tops = roots.map((one2) => nodes.find((node) => node.at?.length === one2.length && beneath(node.at ?? [], one2)));
    if (tops.length === 0 || tops.some((top) => top === void 0))
      return null;
    const heads2 = tops;
    const outlineOf = (node) => sampleShape(node.role, node.width, SHAPE_POINTS, node.scale ?? 1);
    let root2;
    let outline2;
    if (run === void 0) {
      const [only2] = heads2;
      root2 = only2;
      outline2 = nodeSilhouette(only2.role, only2.width, only2.scale ?? 1);
    } else {
      const points = heads2.flatMap((node) => outlineOf(node).map(([px, py]) => [px + node.x, py + node.y]));
      const left = Math.min(...points.map(([px]) => px)), right = Math.max(...points.map(([px]) => px));
      const top = Math.min(...points.map(([, py]) => py)), bottom = Math.max(...points.map(([, py]) => py));
      root2 = { x: (left + right) / 2, y: (top + bottom) / 2 };
      outline2 = boxSilhouette(right - left, bottom - top, (bottom - top) / 2);
    }
    const ink = [];
    const byKey = new Map(nodes.map((node) => [node.key, node]));
    for (const edge of frame2.edges) {
      const a = byKey.get(edge.a), b = byKey.get(edge.b);
      if (!a || !b)
        continue;
      const ends = clipLine({ x: a.x - root2.x, y: a.y - root2.y, points: outlineOf(a) }, { x: b.x - root2.x, y: b.y - root2.y, points: outlineOf(b) });
      if (ends === null)
        continue;
      const key2 = `e:${spanRelative(b.at, path2, run).join(".")}`;
      ink.push(makePrimitive({
        kind: "path",
        key: key2,
        identity: key2,
        path: `M ${ends[0]} ${ends[1]} L ${ends[2]} ${ends[3]}`,
        fill: "none",
        stroke: b.fill,
        strokeWidth: 1.6
      }));
    }
    for (const node of nodes) {
      const key2 = spanRelative(node.at, path2, run).join("."), x = node.x - root2.x, y = node.y - root2.y;
      const points = outlineOf(node);
      ink.push(makePrimitive({
        kind: "path",
        key: `b:${key2}`,
        identity: `b:${key2}`,
        tx: x,
        ty: y,
        path: points.map(([px, py], i) => `${i ? "L" : "M"} ${px} ${py}`).join(" ") + " Z",
        fill: node.hollow ? "none" : node.fill,
        stroke: node.border,
        strokeWidth: 1.6
      }));
      ink.push(makePrimitive({
        kind: "text",
        key: `t:${key2}`,
        identity: `t:${key2}`,
        x: x + labelX(points),
        y,
        text: node.text,
        size: NODE_FONT * (node.scale ?? 1),
        fill: node.textColor,
        role: node.role
      }));
    }
    return { x: root2.x, y: root2.y, ink, outline: outline2 };
  }
  function blockBindingDrawing(primitives, cell, path2, run) {
    const spans = spanPaths(path2, run);
    if (spans.length === 0)
      return null;
    const index = primitiveIndex(primitives);
    const roots = spans.map((one2) => {
      let node = index.children.get(cell);
      for (const part of one2)
        node = node?.children.get(String(part));
      return node;
    });
    const under2 = roots.length === 1 ? roots[0]?.under ?? [] : roots.flatMap((node) => node?.under ?? []).sort((a, b) => a.order - b.order);
    const inside2 = under2.filter(({ primitive }) => primitive.kind !== "hit");
    const root2 = inside2.find(({ primitive }) => primitive.kind === "text")?.primitive;
    if (!root2)
      return null;
    const ink = inside2.map(({ primitive: p, at }) => {
      const key2 = `${p.kind}:${spanRelative(at, path2, run).join(".")}`;
      return {
        ...p,
        key: key2,
        identity: key2,
        at: null,
        dataPath: null,
        x: p.x - root2.x,
        y: p.y - root2.y,
        tx: p.tx - root2.x,
        ty: p.ty - root2.y
      };
    });
    const scale = root2.size / SITE_SETTINGS.fontSize;
    const unit = SITE_SETTINGS.unitWidth * scale * (root2.textScaleX ?? 1);
    const rooms = roots.flatMap((node) => {
      const own = node?.own ?? [];
      const box3 = own.find(({ primitive }) => primitive.kind === "path")?.primitive;
      if (box3 !== void 0)
        return [[box3.tx, box3.ty, box3.tx + box3.w, box3.ty + box3.h]];
      const hit2 = own.find(({ primitive }) => primitive.kind === "hit")?.primitive;
      return hit2 === void 0 ? [] : [[hit2.x - unit / 2, hit2.y, hit2.x + hit2.w + unit / 2, hit2.y + hit2.h]];
    });
    if (run !== void 0 && rooms.length > 0) {
      const left = Math.min(...rooms.map(([x]) => x)), right = Math.max(...rooms.map(([, , x]) => x));
      const top = Math.min(...rooms.map(([, y]) => y)), bottom = Math.max(...rooms.map(([, , , y]) => y));
      const line2 = pill(top, right - left, bottom - top, scale);
      const { path: outline2, ty, height } = bottom - top > line2.height ? { path: roundedRectPath(right - left, bottom - top, line2.height / 2), ty: top, height: bottom - top } : line2;
      ink.unshift(makePrimitive({
        kind: "path",
        key: "path:",
        identity: "path:",
        path: outline2,
        tx: left - root2.x,
        ty: ty - root2.y,
        w: right - left,
        h: height,
        radius: line2.height / 2,
        fill: "none",
        stroke: "none"
      }));
    }
    const hit = under2.find(({ primitive, at }) => primitive.kind === "hit" && at.length === path2.length)?.primitive;
    if (run === void 0 && hit !== void 0 && !inside2.some(({ primitive }) => primitive.kind === "path")) {
      const { path: path3, ty, height } = pill(hit.y, hit.w + unit, hit.h, scale);
      ink.unshift(makePrimitive({
        kind: "path",
        key: "path:",
        identity: "path:",
        path: path3,
        tx: hit.x - unit / 2 - root2.x,
        ty: ty - root2.y,
        w: hit.w + unit,
        h: height,
        radius: height / 2,
        fill: glyphBacking(root2),
        stroke: "none"
      }));
      for (let i = 1; i < ink.length; i++)
        if (ink[i].kind === "text")
          ink[i] = { ...ink[i], backing: glyphBacking(root2) };
    }
    const silhouette = ink.find((p) => p.key === "path:");
    return {
      x: root2.x,
      y: root2.y,
      ink,
      outline: silhouette === void 0 ? null : blockSilhouette(silhouette, 0, 0),
      ring: silhouette === void 0 ? [] : [silhouette]
    };
  }

  // build/src/substitution.js
  var POSITIVE = { least: 0, most: Infinity, openLeast: true, openMost: true };
  var NON_NEGATIVE = { least: 0, most: Infinity, openLeast: false, openMost: true };
  var UNIT = { least: 0, most: 1, openLeast: false, openMost: false };
  var START = { least: 0, most: 1, openLeast: false, openMost: true };
  var SHARE = { least: 0, most: 1, openLeast: true, openMost: false };
  var MOTION_RANGES = {
    curveDistanceRatio: NON_NEGATIVE,
    curveMinBend: NON_NEGATIVE,
    curveMaxBend: POSITIVE,
    fanSpacing: NON_NEGATIVE,
    overlapPadding: NON_NEGATIVE,
    strokeWidth: POSITIVE,
    targetStrokeWidth: POSITIVE,
    targetGlowStart: START,
    targetGlowExitFraction: SHARE,
    routeOpacity: UNIT,
    sourceOpacity: UNIT,
    materializeScaleStart: UNIT,
    materializeMoveStart: START,
    fanoutSplitStartRatio: NON_NEGATIVE,
    fanoutSplitEndRatio: NON_NEGATIVE,
    arrowLengthRatio: NON_NEGATIVE,
    arrowMinLength: NON_NEGATIVE,
    arrowMaxLength: POSITIVE,
    arrowWidthRatio: POSITIVE,
    arrowRevealStart: START,
    enterFraction: SHARE,
    exitFraction: SHARE,
    arrivalStagger: UNIT,
    pathSamples: { least: 2, most: Infinity, openLeast: false, openMost: true, whole: true }
  };
  function asked(range) {
    const kind = range.whole === true ? "a whole number" : "a number";
    const floor = `${range.openLeast ? "greater than" : "of at least"} ${range.least}`;
    if (range.most === Infinity)
      return `${kind} ${floor}`;
    if (!range.openLeast && !range.openMost)
      return `${kind} from ${range.least} through ${range.most}`;
    return `${kind} ${floor} and ${range.openMost ? "less than" : "at most"} ${range.most}`;
  }
  function substitutionMotion(motion) {
    for (const [field, range] of Object.entries(MOTION_RANGES)) {
      const value = motion[field];
      const inside2 = typeof value === "number" && Number.isFinite(value) && (range.whole !== true || Number.isInteger(value)) && (range.openLeast ? value > range.least : value >= range.least) && (range.openMost ? value < range.most : value <= range.most);
      if (!inside2)
        throw new RangeError(`${field} must be ${asked(range)}, got ${quoted(value)}`);
    }
    const ordered = [
      ["curveMinBend", "curveMaxBend", "at most"],
      ["arrowMinLength", "arrowMaxLength", "at most"],
      ["fanoutSplitStartRatio", "fanoutSplitEndRatio", "less than"]
    ];
    for (const [first, second, relation] of ordered) {
      const holds = relation === "at most" ? motion[first] <= motion[second] : motion[first] < motion[second];
      if (!holds) {
        throw new RangeError(`${first} must be ${relation} ${second}, got ${motion[first]} and ${motion[second]}`);
      }
    }
    return motion;
  }
  var DEFAULT_SUBSTITUTION_MOTION = substitutionMotion({
    curveDistanceRatio: 0.06,
    curveMinBend: 6,
    curveMaxBend: 18,
    fanSpacing: 1.5,
    overlapPadding: 6,
    strokeWidth: 1.35,
    targetStrokeWidth: 2.2,
    targetGlowStart: 0.72,
    targetGlowExitFraction: 1 / 3,
    routeOpacity: 0.68,
    sourceOpacity: 0.82,
    materializeScaleStart: 0,
    materializeMoveStart: 0.55,
    fanoutSplitStartRatio: 0.12,
    fanoutSplitEndRatio: 0.65,
    arrowLengthRatio: 0.06,
    arrowMinLength: 4,
    arrowMaxLength: 8.5,
    arrowWidthRatio: 0.52,
    arrowRevealStart: 0.72,
    enterFraction: 0.5,
    exitFraction: 1 / 3,
    arrivalStagger: 0.28,
    pathSamples: 12
  });
  var MINIATURE_WIDTH = 88;
  var MINIATURE_ROW = 26;
  function miniature(value) {
    if (!(value instanceof Expression) || value.items.length === 0)
      return null;
    const graph = atomToGraph([value]);
    layout(graph);
    const nodes = [...graph.nodes.values()];
    if (nodes.length < 2)
      return null;
    const left = Math.min(...nodes.map((node) => node.x - nodeWidth(node) / 2));
    const right = Math.max(...nodes.map((node) => node.x + nodeWidth(node) / 2));
    const across = MINIATURE_WIDTH / Math.max(1, right - left);
    const middle = (left + right) / 2;
    const levels = nodes.map((node) => node.y);
    const top = Math.min(...levels);
    const deepest = (Math.max(...levels) - top) / ROW;
    const index = new Map(nodes.map((node, position) => [node.id, position]));
    const edges = [];
    for (const node of nodes) {
      for (const child of graph.childrenOf(node.id)) {
        const at = index.get(child);
        if (at !== void 0)
          edges.push([index.get(node.id), at]);
      }
    }
    return {
      nodes: nodes.map((node) => ({
        x: (node.x - middle) * across,
        y: ((node.y - top) / ROW - deepest / 2) * MINIATURE_ROW,
        w: Math.max(10, nodeWidth(node) * across),
        text: displayText(node),
        role: String(nodeRole(node))
      })),
      edges,
      height: (deepest + 1) * MINIATURE_ROW
    };
  }
  function distanceBetween(dx, dy) {
    return Math.sqrt(dx * dx + dy * dy);
  }
  function substitutionRecords(bindings) {
    return bindings.map((binding) => {
      const canonical = canonicalAtom(binding.value);
      const role = atomRole(binding.value);
      const record = {
        variable: `$${binding.name}`,
        path: [...binding.path],
        ...binding.run === void 0 ? {} : { run: binding.run },
        ...binding.at === void 0 ? {} : { at: [...binding.at] },
        // Drawn the way the node that carries it is, each name in its notation
        // and shortened as a label is, so the token and the node it leaves read
        // the same.
        value: drawnText(canonical),
        role,
        glyphColor: semanticGlyphColor(role)
      };
      const shape = miniature(canonical);
      return shape === null ? record : { ...record, shape };
    });
  }
  function holesOf(group, binding, currentNodes, places) {
    const told = group.holes;
    if (told === void 0) {
      return currentNodes.filter((node) => node.text === binding.variable && (node.cell ?? "") === group.into).map((node) => [node, null]);
    }
    const found = [];
    for (const hole of told) {
      if (hole.variable !== binding.variable)
        continue;
      const node = drawnAt(places.get(group.into), hole.at ?? hole.path);
      if (node !== void 0)
        found.push([node, hole]);
    }
    return found;
  }
  function spanNode(places, path2, run) {
    if (run === void 0)
      return drawnAt(places, path2);
    const nodes = spanPaths(path2, run).map((one2) => drawnAt(places, one2));
    if (nodes.length === 0 || nodes.some((node) => node === void 0))
      return void 0;
    const drawn2 = nodes;
    const [first] = drawn2;
    const half = (node) => (node.width ?? 0) / 2;
    const left = Math.min(...drawn2.map((node) => node.x - half(node)));
    const right = Math.max(...drawn2.map((node) => node.x + half(node)));
    return {
      ...first,
      x: (left + right) / 2,
      y: drawn2.reduce((sum, node) => sum + node.y, 0) / drawn2.length,
      width: right - left,
      at: path2,
      ...first.key === void 0 ? {} : { key: `${first.key}+${run}` }
    };
  }
  function geometryRecords(groups, currentNodes, options = {}) {
    const motion = options.motion ?? DEFAULT_SUBSTITUTION_MOTION;
    const tokenSurface = options.tokenSurface ?? "graph";
    if (tokenSurface !== "graph" && tokenSurface !== "blocks") {
      throw new RangeError(`unknown token surface ${quoted(tokenSurface)}`);
    }
    const records2 = [];
    const places = /* @__PURE__ */ new Map();
    for (const node of currentNodes) {
      const cell = node.cell ?? "";
      const held = places.get(cell) ?? /* @__PURE__ */ new Map();
      held.set((node.at ?? []).join(","), node);
      places.set(cell, held);
    }
    for (const group of groups) {
      for (const binding of group.bindings) {
        if (binding.run === 0)
          continue;
        const targets = holesOf(group, binding, currentNodes, places);
        const origin = spanNode(places.get(group.from), binding.path, binding.run);
        if (origin === void 0)
          continue;
        const sourceDrawing = options.drawing?.(group.from, binding.path, false, binding.run);
        const landed = ([node, hole]) => hole === null ? [node.at ?? [], void 0] : [hole.path, hole.run];
        const [bound] = targets[0] ?? [];
        const [boundPath2, boundRun] = targets[0] === void 0 ? [[], void 0] : landed(targets[0]);
        const boundDrawing = bound === void 0 || targets.length < 2 ? void 0 : options.drawing?.(group.into, boundPath2, true, boundRun);
        const fills = targets.length - 1;
        targets.forEach(([target, hole], targetIndex) => {
          const from = targetIndex === 0 ? origin : bound;
          if (targetIndex === 0 && target.key !== void 0 && target.key === origin.key)
            return;
          const targetKey = target.key ?? "";
          const distance = distanceBetween(target.x - from.x, target.y - from.y);
          const direction = target.x < from.x ? -1 : 1;
          const spread = targetIndex === 0 ? 0 : (targetIndex - 1 - (fills - 1) / 2) * motion.fanSpacing;
          const fill = options.targetFills?.get(targetKey) ?? from.fill ?? origin.fill ?? "#58a6ff";
          const [landingPath, landingRun] = landed([target, hole]);
          const landsElsewhere = landingRun !== void 0 || landingPath.join() !== (target.at ?? []).join();
          const { run, at: _written, ...shown } = binding;
          const routed = {
            ...shown,
            ...targetIndex === 0 && run !== void 0 ? { sourceRun: run } : {},
            // The cell the value came OUT of, which is what says two bindings in
            // different frames are about the same call rather than about two
            // heads that share a name.
            cell: group.from,
            into: group.into,
            targetPath: target.at ?? [],
            ...group.landsIn === void 0 ? {} : { landingCell: group.landsIn },
            ...landsElsewhere ? { landingPath, ...landingRun === void 0 ? {} : { landingRun } } : {},
            originX: from.x,
            originY: from.y,
            targetX: target.x,
            targetY: target.y,
            targetKey,
            sourceKey: from.key ?? "",
            // The token is drawn at the size of the trees it moves between.
            // Without this it was drawn at full size while the graph around it
            // was scaled to fit its box, so on a program drawn at 0.35 a binding
            // was nearly three times the height of the nodes it was travelling
            // between.
            scale: target.scale ?? from.scale ?? 1,
            originWidth: from.width ?? Math.max(28, textUnits(binding.value) * CHAR_W + 14),
            targetWidth: target.width ?? Math.max(26, (textUnits(binding.variable) + 1) * SITE_SETTINGS.unitWidth),
            bend: direction * Math.min(motion.curveMaxBend, motion.curveMinBend + distance * motion.curveDistanceRatio) + spread,
            fill,
            textColor: semanticTokenTextColor(binding.role, tokenSurface)
          };
          const targetDrawing = options.drawing?.(group.landsIn ?? group.into, landingPath, true, landingRun);
          const fromDrawing = targetIndex === 0 ? sourceDrawing : boundDrawing;
          const scope = options.lambdaAround?.(group.into, target.at ?? []) ?? null;
          const inside2 = scope !== null && (from.cell ?? group.from) === group.into && (from.at ?? []).length >= scope.length && scope.every((step, depth) => (from.at ?? [])[depth] === step);
          const captured = scope !== null && !inside2 ? { captures: [group.into, scope] } : {};
          records2.push(fromDrawing && targetDrawing ? {
            ...routed,
            ...captured,
            drawing: { source: fromDrawing, target: targetDrawing }
          } : { ...routed, ...captured });
        });
      }
    }
    return records2;
  }
  function identity(record) {
    return [record.variable, record.value, record.sourceKey, record.targetKey].join("\0");
  }
  function phaseOf(table2, id) {
    const held = table2.get(id);
    return held === void 0 ? "" : held.phase ?? "transfer";
  }
  var SETTING_OUT = /* @__PURE__ */ new Set(["transfer", "probe"]);
  function probing(records2) {
    return records2.map((record) => ({ ...record, phase: "probe" }));
  }
  function routeSchedule(first, second, motion) {
    const firstById = new Map(first.map((record) => [identity(record), record]));
    const secondById = new Map(second.map((record) => [identity(record), record]));
    const order = [.../* @__PURE__ */ new Set([...firstById.keys(), ...secondById.keys()])];
    const settingOut = order.filter((id) => SETTING_OUT.has(phaseOf(secondById, id)) && phaseOf(firstById, id) !== phaseOf(secondById, id));
    const byTarget = /* @__PURE__ */ new Map();
    const endpoint = (record, key2) => JSON.stringify([record.variable, record.value, key2]);
    for (const id of order) {
      const record = secondById.get(id) ?? firstById.get(id);
      if (record.targetKey !== "")
        byTarget.set(endpoint(record, record.targetKey), id);
    }
    const predecessor = /* @__PURE__ */ new Map();
    for (const id of order) {
      const record = secondById.get(id) ?? firstById.get(id);
      const parent = byTarget.get(endpoint(record, record.sourceKey));
      if (parent !== void 0 && parent !== id)
        predecessor.set(id, parent);
    }
    const pending2 = new Set(settingOut);
    const starts = /* @__PURE__ */ new Map();
    const children = /* @__PURE__ */ new Map();
    const ready = [];
    const beats = /* @__PURE__ */ new Map();
    for (const id of settingOut) {
      const parent = predecessor.get(id);
      if (parent === void 0 || !pending2.has(parent)) {
        const record = secondById.get(id) ?? firstById.get(id);
        const place3 = endpoint(record, record.sourceKey);
        const lane = record.into ?? record.cell;
        const local = beats.get(lane) ?? /* @__PURE__ */ new Map();
        beats.set(lane, local);
        let beat = local.get(place3);
        if (beat === void 0) {
          beat = local.size * motion.arrivalStagger;
          local.set(place3, beat);
        }
        starts.set(id, beat);
        ready.push(id);
      } else {
        const followers = children.get(parent) ?? [];
        followers.push(id);
        children.set(parent, followers);
      }
    }
    let duration = 1;
    for (let index = 0; index < ready.length; index += 1) {
      const id = ready[index];
      const finish = starts.get(id) + 1;
      duration = Math.max(duration, finish);
      for (const child of children.get(id) ?? []) {
        starts.set(child, finish);
        ready.push(child);
      }
    }
    if (ready.length !== settingOut.length)
      throw new RangeError("cyclic substitution routes cannot propagate a value");
    const span = 1 / duration;
    for (const [id, start2] of starts)
      starts.set(id, start2 * span);
    return { firstById, secondById, order, predecessor, starts, span, length: duration };
  }
  function interpolateSubstitutions(first, second, amount, motion = DEFAULT_SUBSTITUTION_MOTION, morphSource = false) {
    const { firstById, secondById, order, predecessor, starts, span } = routeSchedule(first, second, motion);
    const placements = [];
    for (const id of order) {
      const before = firstById.get(id);
      const after = secondById.get(id);
      const record = after ?? before;
      const beforePhase = before === void 0 ? "" : before.phase ?? "transfer";
      const afterPhase = after === void 0 ? "" : after.phase ?? "transfer";
      const began = starts.get(id);
      const local = began === void 0 ? amount : Math.min(1, Math.max(0, (amount - began) / span));
      let progress;
      let routeOpacity;
      let tokenOpacity;
      let targetOpacity;
      let sourceHighlight;
      let reveal = 0, prepare2 = 0;
      if (afterPhase === "source") {
        progress = 0;
        routeOpacity = 0;
        tokenOpacity = 0;
        sourceHighlight = predecessor.has(id) ? 0 : beforePhase === "" ? amount : 1;
        targetOpacity = 0;
      } else if (afterPhase === "transfer") {
        const continuing = beforePhase === "transfer";
        reveal = continuing ? 1 : Math.min(1, local * 3);
        prepare2 = continuing ? 1 : Math.max(0, Math.min(1, local * 3 - 1));
        progress = continuing ? 1 : Math.max(0, Math.min(1, local * 3 - 2));
        routeOpacity = continuing ? 1 : Math.min(1, local / motion.enterFraction);
        sourceHighlight = beforePhase === "source" && !predecessor.has(id) ? 1 : routeOpacity;
        tokenOpacity = prepare2 < 1 ? 0 : beforePhase === "transfer" || morphSource && beforePhase === "source" && !predecessor.has(id) ? 1 : routeOpacity * (motion.sourceOpacity + (1 - motion.sourceOpacity) * progress);
        targetOpacity = Math.min(1, Math.max(0, progress - motion.targetGlowStart) / (1 - motion.targetGlowStart));
      } else if (afterPhase === "probe") {
        const out = local <= 0 || local >= 1 ? 0 : Math.sin(Math.PI * local);
        progress = out * out;
        reveal = Math.min(1, local * 2);
        routeOpacity = out;
        tokenOpacity = Math.min(1, out * 3);
        targetOpacity = 0;
        sourceHighlight = out;
      } else if (beforePhase === "probe") {
        progress = 0;
        routeOpacity = 0;
        tokenOpacity = 0;
        targetOpacity = 0;
        sourceHighlight = 0;
      } else if (beforePhase === "transfer") {
        reveal = prepare2 = 1;
        progress = 1;
        routeOpacity = Math.max(0, 1 - amount / motion.exitFraction);
        tokenOpacity = Math.max(0, 1 - amount);
        targetOpacity = Math.max(0, 1 - amount / motion.targetGlowExitFraction);
        sourceHighlight = routeOpacity;
      } else {
        progress = 0;
        routeOpacity = 0;
        tokenOpacity = 0;
        sourceHighlight = predecessor.has(id) ? 0 : Math.max(0, 1 - amount);
        targetOpacity = 0;
      }
      if (Math.max(routeOpacity, tokenOpacity, targetOpacity, sourceHighlight) <= 0)
        continue;
      placements.push({
        ...record.drawing ? { drawing: record.drawing } : {},
        reveal,
        prepare: prepare2,
        variable: record.variable,
        value: record.value,
        shape: record.shape ?? null,
        originX: record.originX,
        originY: record.originY,
        targetX: record.targetX,
        targetY: record.targetY,
        scale: record.scale || 1,
        targetKey: record.targetKey,
        originWidth: record.originWidth,
        targetWidth: record.targetWidth,
        bend: record.bend,
        fill: record.fill,
        progress,
        opacity: routeOpacity,
        tokenOpacity,
        targetOpacity,
        sourceHighlight,
        sourceKey: record.sourceKey,
        textColor: record.textColor,
        role: record.role,
        ...record.captures === void 0 ? {} : { captures: record.captures }
      });
    }
    return placements;
  }
  function outgoingSubstitutionTargets(first, second) {
    if (second.length > 0)
      return /* @__PURE__ */ new Map();
    return new Map(first.filter((record) => record.targetKey !== "" && record.phase !== "probe").map((record) => [record.targetKey, record.variable]));
  }
  function tokenOpacityOf(placement) {
    return placement.tokenOpacity ?? placement.opacity;
  }
  function handover(amount) {
    const landed = Math.min(1, Math.max(0, 2 * amount));
    const copy = amount <= 0.5 ? 1 : Math.max(0, 2 - 2 * amount);
    return { landed, copy };
  }
  function fanoutTokens(placements, sourceGroups, motion) {
    const grouped = /* @__PURE__ */ new Map();
    placements.forEach((placement, index) => {
      const group = sourceGroups[index];
      const key2 = group.join("\0");
      const held = grouped.get(key2);
      if (held === void 0)
        grouped.set(key2, { key: group, items: [placement] });
      else
        held.items.push(placement);
    });
    const output = [];
    for (const { key: group, items } of grouped.values()) {
      if (items.length === 1) {
        const only2 = items[0];
        if (only2.opacity > 0)
          output.push(only2);
        continue;
      }
      let separation = 0;
      for (let index = 0; index < items.length; index += 1) {
        for (let other = index + 1; other < items.length; other += 1) {
          const left = items[index];
          const right = items[other];
          separation = Math.max(separation, distanceBetween(left.x - right.x, left.y - right.y));
        }
      }
      const tokenWidth2 = Math.max(...items.map((item) => item.width));
      const separationRatio = separation / Math.max(1, tokenWidth2);
      const linear = Math.min(1, Math.max(0, (separationRatio - motion.fanoutSplitStartRatio) / (motion.fanoutSplitEndRatio - motion.fanoutSplitStartRatio)));
      const split2 = linear * linear * (3 - 2 * linear);
      const shared = Math.max(...items.map((item) => item.opacity)) * (1 - split2);
      const leader = items[0];
      if (shared > 0) {
        output.push({
          key: JSON.stringify(["shared", group[0], group[3]]),
          value: leader.value,
          fill: leader.fill,
          x: group[1],
          y: group[2],
          width: tokenWidth2,
          opacity: shared,
          textColor: leader.textColor,
          role: leader.role,
          scale: leader.scale,
          shape: leader.shape
        });
      }
      for (const item of items) {
        if (item.opacity * split2 <= 0)
          continue;
        output.push({
          ...item,
          opacity: item.opacity * split2
          // The value's own shape, and its own little graph where it has one.
          // Dropping the role here drew a fanned-out copy as a generic pill while
          // the shared token before it wore the value's shape, so one value
          // changed shape as it split.
        });
      }
    }
    return output;
  }
  function tokenBody(token, fontSize) {
    if (token.shape === null) {
      const points = sampleShape(token.role, token.width, SHAPE_POINTS, token.scale);
      return `<polygon points="${pointsAttr(points)}" fill="${escapeAttr(token.fill)}" stroke="#d29922" stroke-width="0.8"/><text x="${labelX(points).toFixed(3)}" y="0" font-size="${(fontSize * token.scale).toFixed(3)}" fill="${escapeAttr(token.textColor)}" text-anchor="middle" dominant-baseline="central" ${faceAttributes(faceOf(token.role))}>${escapeText(token.value)}</text>`;
    }
    const parts = [];
    const places = token.shape.nodes;
    const scale = token.scale;
    const outlines = places.map((place3) => sampleShape(place3.role, place3.w, SHAPE_POINTS, scale));
    for (const [left, right] of token.shape.edges) {
      const start2 = places[left];
      const end = places[right];
      const ends = clipLine({ x: start2.x * scale, y: start2.y * scale, points: outlines[left] }, { x: end.x * scale, y: end.y * scale, points: outlines[right] });
      if (ends === null)
        continue;
      parts.push(`<line x1="${ends[0].toFixed(3)}" y1="${ends[1].toFixed(3)}" x2="${ends[2].toFixed(3)}" y2="${ends[3].toFixed(3)}" stroke="#d29922" stroke-width="1" opacity="0.8"/>`);
    }
    places.forEach((place3, index) => {
      parts.push(`<g transform="translate(${(place3.x * scale).toFixed(3)} ${(place3.y * scale).toFixed(3)})"><polygon points="${pointsAttr(outlines[index])}" fill="${escapeAttr(token.fill)}" stroke="#d29922" stroke-width="0.8"/><text x="${labelX(outlines[index]).toFixed(3)}" y="0" font-size="${(fontSize * scale * 0.72).toFixed(3)}" fill="${escapeAttr(token.textColor)}" text-anchor="middle" dominant-baseline="central" ${faceAttributes(faceOf(place3.role))}>${escapeText(place3.text)}</text></g>`);
    });
    return parts.join("");
  }
  function flightControl(placement) {
    const dx = placement.targetX - placement.originX;
    const dy = placement.targetY - placement.originY;
    const distance = Math.max(1, distanceBetween(dx, dy));
    return [
      (placement.originX + placement.targetX) / 2 + -dy / distance * placement.bend,
      (placement.originY + placement.targetY) / 2 + dx / distance * placement.bend
    ];
  }
  function flightPoint(placement) {
    const [controlX, controlY] = flightControl(placement);
    const along = placement.progress, rest = 1 - along;
    return [
      rest * rest * placement.originX + 2 * rest * along * controlX + along * along * placement.targetX,
      rest * rest * placement.originY + 2 * rest * along * controlY + along * along * placement.targetY
    ];
  }
  function inkBounds(ink, x, y) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const primitive of ink) {
      if (primitive.kind === "hit" || primitive.opacity <= 0)
        continue;
      const [l, t, r, b] = primitiveBounds(primitive);
      left = Math.min(left, l);
      top = Math.min(top, t);
      right = Math.max(right, r);
      bottom = Math.max(bottom, b);
    }
    return left > right ? null : [left + x, top + y, right + x, bottom + y];
  }
  function sharedArea(first, second) {
    if (first === null)
      return 0;
    return Math.max(0, Math.min(first[2], second[2]) - Math.max(first[0], second[0])) * Math.max(0, Math.min(first[3], second[3]) - Math.max(first[1], second[1]));
  }
  function covered(placement, hole, interpolateInk, progress) {
    const drawing = placement.drawing;
    if (drawing === void 0 || tokenOpacityOf(placement) <= 0)
      return 0;
    const landed = sharedArea(inkBounds(drawing.target.ink, placement.targetX, placement.targetY), hole);
    if (landed <= 0)
      return progress >= 1 ? 1 : 0;
    const [x, y] = flightPoint({ ...placement, progress });
    return Math.min(1, sharedArea(inkBounds(interpolateInk(drawing.source.ink, drawing.target.ink, progress), x, y), hole) / landed);
  }
  var routeKey = (placement) => JSON.stringify([placement.sourceKey, placement.targetKey]);
  var GIVE_WAY_DRAWINGS = 3;
  function giveWay(covers, left) {
    let shaped = Infinity;
    covers.forEach((cover, back) => {
      shaped = Math.min(shaped, cover + back / GIVE_WAY_DRAWINGS);
    });
    return Math.min(1, Math.max(0, shaped, 1 - left / GIVE_WAY_DRAWINGS));
  }
  function opened(placement, hole, interpolateInk = interpolate, left = Infinity) {
    const covers = [placement.progress, ...placement.earlier ?? []].map((progress) => progress === null ? 0 : covered(placement, hole, interpolateInk, progress));
    return giveWay(covers, left);
  }
  function drawn(points) {
    return points !== void 0 && points.length > 0 ? points : void 0;
  }
  function sampled(silhouette) {
    return silhouette === null || silhouette === void 0 ? void 0 : silhouettePoints(silhouette);
  }
  function routeEnds(placement, outlineAt) {
    const scale = placement.scale || 1;
    const source = sampled(placement.drawing?.source.outline) ?? drawn(outlineAt?.(placement.sourceKey)) ?? sampleShape(placement.role, placement.originWidth, SHAPE_POINTS, scale);
    const hole = placement.targetOutline ?? drawn(outlineAt?.(placement.targetKey)) ?? sampleShape("variable", placement.targetWidth, SHAPE_POINTS, scale);
    const landing2 = sampled(placement.drawing?.target.outline);
    const target = landing2 === void 0 || landing2.length !== hole.length ? hole : hole.map(([x, y], index) => {
      const [toX, toY] = landing2[index];
      return [x + (toX - x) * placement.prepare, y + (toY - y) * placement.prepare];
    });
    return [
      { x: placement.originX, y: placement.originY, points: source },
      { x: placement.targetX, y: placement.targetY, points: target }
    ];
  }
  function curveLength({ start: start2, control, end }, samples) {
    let length = 0;
    let [previousX, previousY] = start2;
    for (let sample2 = 1; sample2 <= samples; sample2 += 1) {
      const at = sample2 / samples;
      const rest = 1 - at;
      const x = rest * rest * start2[0] + 2 * rest * at * control[0] + at * at * end[0];
      const y = rest * rest * start2[1] + 2 * rest * at * control[1] + at * at * end[1];
      length += distanceBetween(x - previousX, y - previousY);
      previousX = x;
      previousY = y;
    }
    return length;
  }
  function curvePath({ start: start2, control, end }) {
    return `M ${start2[0].toFixed(3)} ${start2[1].toFixed(3)} Q ${control[0].toFixed(3)} ${control[1].toFixed(3)} ${end[0].toFixed(3)} ${end[1].toFixed(3)}`;
  }
  function substitutionLayers(placements, options = {}) {
    const fontSize = options.fontSize ?? 12;
    const motion = options.motion ?? DEFAULT_SUBSTITUTION_MOTION;
    const lines = [];
    const values = [];
    const outlines = [];
    const tokens = [];
    const groups = [];
    for (const placement of placements) {
      const [origin, target] = routeEnds(placement, options.outlineAt);
      const [controlX, controlY] = flightControl(placement);
      const [x, y] = flightPoint(placement);
      const progress = placement.progress;
      const reveal = placement.reveal;
      const width = placement.scale * Math.max(28, textUnits(placement.value) * fontSize * ADVANCE + 14);
      const route2 = placement.opacity > 0 ? clipQuadratic(origin, [controlX, controlY], target) : null;
      const routeLength = route2 === null ? 0 : curveLength(route2, motion.pathSamples);
      const coverage = Math.min(1, routeLength / motion.overlapPadding);
      const routeOpacity = placement.opacity * motion.routeOpacity * coverage;
      const arrowheadOpacity = routeOpacity * Math.min(1, Math.max(0, (reveal - motion.arrowRevealStart) / Math.max(1e-9, 1 - motion.arrowRevealStart)));
      if (route2 !== null && routeOpacity > 0) {
        const headSize = Math.min(routeLength, motion.arrowMaxLength, Math.max(motion.arrowMinLength, routeLength * motion.arrowLengthRatio));
        const [endX, endY] = route2.end;
        const arriving = Math.max(1e-9, distanceBetween(endX - route2.control[0], endY - route2.control[1]));
        const endUnitX = (endX - route2.control[0]) / arriving;
        const endUnitY = (endY - route2.control[1]) / arriving;
        const headHalfWidth = headSize * motion.arrowWidthRatio;
        const headBaseX = endX - endUnitX * headSize;
        const headBaseY = endY - endUnitY * headSize;
        const headPerpendicularX = -endUnitY * headHalfWidth;
        const headPerpendicularY = endUnitX * headHalfWidth;
        lines.push(`<path class="mg-sub-arrow" ${inkKey("route", placement.sourceKey, placement.targetKey, "line")} d="${curvePath(route2)}" fill="none" stroke="#f2cc60" stroke-width="${motion.strokeWidth.toFixed(3)}" stroke-linecap="round" opacity="${routeOpacity.toFixed(3)}" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${(1 - reveal).toFixed(3)}"/><polygon class="mg-sub-arrowhead" ${inkKey("route", placement.sourceKey, placement.targetKey, "head")} points="${endX.toFixed(3)},${endY.toFixed(3)} ${(headBaseX + headPerpendicularX).toFixed(3)},${(headBaseY + headPerpendicularY).toFixed(3)} ${(headBaseX - headPerpendicularX).toFixed(3)},${(headBaseY - headPerpendicularY).toFixed(3)}" fill="#f2cc60" opacity="${arrowheadOpacity.toFixed(3)}"/>`);
      }
      const drawing = placement.drawing;
      if (drawing) {
        const outlined = (end) => (end.ring === void 0 ? end.ink.filter((p) => p.kind === "path") : end.ring.filter((p) => p.kind === "path").map((p, place3) => ({ ...p, key: `ring:${place3}`, identity: `ring:${place3}` }))).map((p) => ({ ...p, fill: "none", stroke: "#f2cc60", strokeWidth: motion.targetStrokeWidth, opacity: 1 }));
        const draw2 = (layer, name, ink, px, py, opacity, scale = 1) => {
          if (opacity <= 0)
            return;
          if (name === "mg-sub-value")
            options.onValueInk?.(ink.map((p) => ({
              ...p,
              x: p.x + px,
              y: p.y + py,
              tx: p.tx + px,
              ty: p.ty + py,
              opacity: p.opacity * opacity
            })));
          layer.push(`<g class="${name}" data-source="${escapeAttr(placement.sourceKey)}" data-target="${escapeAttr(placement.targetKey)}" ${inkKey(name, placement.sourceKey, placement.targetKey)} transform="translate(${px.toFixed(3)} ${py.toFixed(3)}) scale(${scale.toFixed(5)})" opacity="${opacity.toFixed(3)}">${primitiveSvg(ink)}</g>`);
        };
        draw2(values, "mg-sub-value", (options.interpolateInk ?? interpolate)(drawing.source.ink, drawing.target.ink, progress), x, y, tokenOpacityOf(placement));
        draw2(outlines, "mg-sub-source-outline", outlined(drawing.source), placement.originX, placement.originY, placement.sourceHighlight);
        const prepare2 = placement.prepare;
        draw2(outlines, "mg-sub-target-outline", outlined(drawing.target), placement.targetX, placement.targetY, placement.opacity * prepare2, prepare2);
        continue;
      }
      tokens.push({
        key: JSON.stringify([placement.sourceKey, placement.targetKey]),
        value: placement.value,
        fill: placement.fill,
        x,
        y,
        width,
        opacity: tokenOpacityOf(placement),
        textColor: placement.textColor,
        role: placement.role,
        scale: placement.scale,
        shape: placement.shape
      });
      groups.push([placement.sourceKey, placement.originX, placement.originY, placement.value]);
    }
    for (const token of fanoutTokens(tokens, groups, motion)) {
      values.push(`<g class="mg-sub-token" ${inkKey("token", token.key ?? "")} transform="translate(${token.x.toFixed(3)} ${token.y.toFixed(3)})" opacity="${token.opacity.toFixed(3)}">` + tokenBody(token, fontSize) + "</g>");
    }
    return { lines: lines.join(""), values: values.join(""), outlines: outlines.join("") };
  }
  function substitutionOverlaySvg(placements, options = {}) {
    if (placements.length === 0)
      return "";
    const { lines, values, outlines } = substitutionLayers(placements, options);
    return `<g class="mg-substitutions" aria-label="substitution motion">${lines}${values}${outlines}</g>`;
  }

  // build/src/settings.js
  var MAX_DIMENSION = 4096;
  var OUTPUT_VIEWS = ["blocks", "graph", "side-by-side"];
  var MAX_FRAMES = 360;
  var MAX_STEPS = 1e4;
  var MAX_EVENTS = 1e7;
  var MAX_MILLISECONDS = 6e4;
  var MAX_GROWTH_LIMIT = 16;
  var DEFAULTS = {
    gifView: "blocks",
    editorView: "graph",
    width: 720,
    scale: 1,
    framesPerStep: null,
    maxFrames: DEFAULT_MAX_FRAMES,
    maxSteps: DEFAULT_MAX_STEPS,
    maxEvents: DEFAULT_MAX_EVENTS,
    showPruned: false,
    minScale: MIN_SCALE,
    maxStageGrowth: MAX_STAGE_GROWTH,
    holdMs: DEFAULT_HOLD_MS,
    stepMs: DEFAULT_STEP_MS,
    morphMs: DEFAULT_MORPH_MS,
    autoplay: true,
    loop: false,
    progressCurve: DEFAULT_PROGRESS_CURVE,
    settleCurve: DEFAULT_SETTLE_CURVE,
    activationGlow: DEFAULT_ACTIVATION_GLOW,
    substitutionMotion: DEFAULT_SUBSTITUTION_MOTION
  };
  function wholeNumber(name, value, maximum) {
    if (!Number.isInteger(value) || value < 1 || value > maximum) {
      throw new RangeError(`${name} must be a whole number from 1 to ${maximum}, got ${value}`);
    }
  }
  function milliseconds(name, value, positive = false) {
    const lower = positive ? 1 : 0;
    if (!Number.isFinite(value) || value < lower || value > MAX_MILLISECONDS) {
      throw new RangeError(`${name} must be a finite number from ${lower} to ${MAX_MILLISECONDS}, got ${quoted(value)}`);
    }
  }
  function inRange(name, value, least, most) {
    if (!Number.isFinite(value) || value < least || value > most) {
      throw new RangeError(`${name} must be a number from ${least} to ${most}, got ${value}`);
    }
  }
  function grapherSettings(fields = {}) {
    const settings = { ...DEFAULTS, ...fields };
    if (!OUTPUT_VIEWS.includes(settings.gifView)) {
      throw new RangeError(`gifView must be one of ${OUTPUT_VIEWS.map((view) => quoted(view)).join(", ")}, got ${quoted(settings.gifView)}`);
    }
    if (!["graph", "blocks"].includes(settings.editorView)) {
      throw new RangeError(`editorView must be "graph" or "blocks", got ${quoted(settings.editorView)}`);
    }
    wholeNumber("width", settings.width, MAX_DIMENSION);
    if (!Number.isFinite(settings.scale) || settings.scale <= 0) {
      throw new RangeError(`scale must be a finite number greater than 0, got ${quoted(settings.scale)}`);
    }
    wholeNumber("scaled width", Math.round(settings.width * settings.scale), MAX_DIMENSION);
    inRange("minScale", settings.minScale, 0, MAX_ZOOM);
    inRange("maxStageGrowth", settings.maxStageGrowth, 1, MAX_GROWTH_LIMIT);
    if (settings.framesPerStep !== null) {
      wholeNumber("framesPerStep", settings.framesPerStep, MAX_FRAMES);
    }
    wholeNumber("maxFrames", settings.maxFrames, MAX_FRAMES);
    wholeNumber("maxSteps", settings.maxSteps, MAX_STEPS);
    wholeNumber("maxEvents", settings.maxEvents, MAX_EVENTS);
    for (const name of ["showPruned", "autoplay", "loop"]) {
      if (typeof settings[name] !== "boolean") {
        throw new TypeError(`${name} must be a boolean, got ${typeof settings[name]}`);
      }
    }
    milliseconds("holdMs", settings.holdMs);
    milliseconds("stepMs", settings.stepMs, true);
    milliseconds("morphMs", settings.morphMs);
    if (!(settings.progressCurve instanceof ProgressCurve)) {
      throw new TypeError("progressCurve must be a ProgressCurve");
    }
    if (!(settings.settleCurve instanceof SettleCurve)) {
      throw new TypeError("settleCurve must be a SettleCurve");
    }
    activationGlow(settings.activationGlow.expansion, settings.activationGlow.blur, settings.activationGlow.opacity);
    substitutionMotion(settings.substitutionMotion);
    return settings;
  }
  var DEFAULT_GRAPHER_SETTINGS = grapherSettings();
  function groundedValue(atom, path2) {
    if (!(atom instanceof Grounded)) {
      throw new TypeError(`${path2} must evaluate to a grounded value, got ${text(atom)}`);
    }
    return atom.value;
  }
  function readNumber(atom, path2) {
    const value = numberOf(atom);
    if (value === null) {
      throw new TypeError(`${path2} must evaluate to a number, got ${text(atom)}`);
    }
    if (!Number.isFinite(value)) {
      throw new RangeError(`${path2} must evaluate to a finite number, got ${text(atom)}`);
    }
    return value;
  }
  function readWholeNumber(atom, path2) {
    const value = groundedValue(atom, path2);
    if (typeof value !== "number" || !Number.isInteger(value)) {
      throw new TypeError(`${path2} must evaluate to a whole number, got ${text(atom)}`);
    }
    return value;
  }
  function readBoolean(atom, path2) {
    const value = groundedValue(atom, path2);
    if (typeof value !== "boolean") {
      throw new TypeError(`${path2} must evaluate to True or False, got ${text(atom)}`);
    }
    return value;
  }
  function readChoice(...choices) {
    return (atom, path2) => {
      const value = atom instanceof Sym ? text(atom) : groundedValue(atom, path2);
      if (typeof value !== "string" || !choices.includes(value)) {
        throw new RangeError(`${path2} must evaluate to one of ${choices.join(", ")}, got ${text(atom)}`);
      }
      return value;
    };
  }
  function readOptionalWholeNumber(atom, path2) {
    if (atom instanceof Sym && text(atom) === "auto")
      return null;
    return readWholeNumber(atom, path2);
  }
  var SETTING_SPECS = /* @__PURE__ */ new Map([
    ["output view", ["gifView", readChoice(...OUTPUT_VIEWS)]],
    ["output width", ["width", readWholeNumber]],
    ["output scale", ["scale", readNumber]],
    ["output max-frames", ["maxFrames", readWholeNumber]],
    ["output min-scale", ["minScale", readNumber]],
    ["output max-stage-growth", ["maxStageGrowth", readNumber]],
    ["editor view", ["editorView", readChoice("graph", "blocks")]],
    ["animation frames-per-step", ["framesPerStep", readOptionalWholeNumber]],
    ["animation hold-ms", ["holdMs", readNumber]],
    ["animation step-ms", ["stepMs", readNumber]],
    ["animation morph-ms", ["morphMs", readNumber]],
    ["evaluation max-steps", ["maxSteps", readWholeNumber]],
    ["evaluation max-events", ["maxEvents", readWholeNumber]],
    ["evaluation show-pruned", ["showPruned", readBoolean]],
    ["playback autoplay", ["autoplay", readBoolean]],
    ["playback loop", ["loop", readBoolean]]
  ]);
  var ACTIVATION_SPECS = /* @__PURE__ */ new Map([
    ["expansion", "expansion"],
    ["blur", "blur"],
    ["opacity", "opacity"]
  ]);
  var SUBSTITUTION_SPECS = /* @__PURE__ */ new Map([
    ["curve-distance-ratio", "curveDistanceRatio"],
    ["curve-min-bend", "curveMinBend"],
    ["curve-max-bend", "curveMaxBend"],
    ["fan-spacing", "fanSpacing"],
    ["overlap-padding", "overlapPadding"],
    ["stroke-width", "strokeWidth"],
    ["target-stroke-width", "targetStrokeWidth"],
    ["target-glow-start", "targetGlowStart"],
    ["target-glow-exit-fraction", "targetGlowExitFraction"],
    ["route-opacity", "routeOpacity"],
    ["source-opacity", "sourceOpacity"],
    ["materialize-scale-start", "materializeScaleStart"],
    ["materialize-move-start", "materializeMoveStart"],
    ["fanout-split-start-ratio", "fanoutSplitStartRatio"],
    ["fanout-split-end-ratio", "fanoutSplitEndRatio"],
    ["arrow-length-ratio", "arrowLengthRatio"],
    ["arrow-min-length", "arrowMinLength"],
    ["arrow-max-length", "arrowMaxLength"],
    ["arrow-width-ratio", "arrowWidthRatio"],
    ["arrow-reveal-start", "arrowRevealStart"],
    ["enter-fraction", "enterFraction"],
    ["exit-fraction", "exitFraction"],
    ["arrival-stagger", "arrivalStagger"],
    ["path-samples", "pathSamples"]
  ]);
  var SETTING_PATHS = [
    ...SETTING_SPECS.keys(),
    ...[...ACTIVATION_SPECS.keys()].map((key2) => `activation ${key2}`),
    ...[...SUBSTITUTION_SPECS.keys()].map((key2) => `substitution ${key2}`)
  ];

  // build/src/workspace/dom.js
  function element(name, attributes = {}, children = []) {
    const made = document.createElement(name);
    for (const [key2, value] of Object.entries(attributes))
      made.setAttribute(key2, value);
    for (const child of children) {
      made.append(typeof child === "string" ? document.createTextNode(child) : child);
    }
    return made;
  }
  var SVG_NS = "http://www.w3.org/2000/svg";
  function svg(name, attributes = {}, children = []) {
    const made = document.createElementNS(SVG_NS, name);
    for (const [key2, value] of Object.entries(attributes))
      made.setAttribute(key2, value);
    for (const child of children)
      made.append(child);
    return made;
  }
  function draw(into, svg2) {
    into.innerHTML = svg2;
  }
  function setFace(node, face2) {
    for (const [name, value] of Object.entries(faceProperties(face2)))
      node.style.setProperty(name, value);
  }

  // build/src/workspace/cost.js
  function costs() {
    return {
      built: { count: 0, ms: 0 },
      reused: { count: 0, ms: 0 },
      painted: { count: 0, ms: 0 },
      stepped: { count: 0, ms: 0 },
      booted: { count: 0, ms: 0 },
      reduced: { count: 0, ms: 0 }
    };
  }
  var spent = 0;
  function charge(phase, run) {
    const outer = spent;
    spent = 0;
    const at = performance.now();
    try {
      return run();
    } finally {
      const took = performance.now() - at - spent;
      phase.count += 1;
      phase.ms += took;
      spent = outer + took;
    }
  }
  async function awaited(phase, run) {
    const at = performance.now();
    try {
      return await run();
    } finally {
      phase.count += 1;
      phase.ms += performance.now() - at;
    }
  }
  function clearCosts(all) {
    for (const phase of [all.built, all.reused, all.painted, all.stepped, all.booted, all.reduced]) {
      phase.count = 0;
      phase.ms = 0;
    }
  }

  // build/src/workspace/grid.js
  var TARGET = 26;
  var MAJOR = 5;
  var FAINT = TARGET * 0.632;
  var E10 = Math.sqrt(50);
  var E5 = Math.sqrt(10);
  var E2 = Math.sqrt(2);
  function niceStep(wanted) {
    if (!Number.isFinite(wanted) || wanted <= 0)
      return 1;
    const power = Math.floor(Math.log10(wanted));
    const decade = Math.pow(10, power);
    const error = wanted / decade;
    const factor = error >= E10 ? 10 : error >= E5 ? 5 : error >= E2 ? 2 : 1;
    return factor * decade;
  }
  function gridOf(scale) {
    const safe = Number.isFinite(scale) && scale > 0 ? scale : 1;
    const fine = niceStep(TARGET / safe);
    const finePixels = fine * safe;
    return {
      fine,
      major: fine * MAJOR,
      finePixels,
      majorPixels: finePixels * MAJOR,
      fineOpacity: Math.max(0, Math.min(1, (finePixels - FAINT) / (TARGET - FAINT)))
    };
  }

  // build/src/workspace/icons.js
  var path = (d) => ["path", { d }];
  var circle = (cx, cy, r) => [
    "circle",
    { cx: String(cx), cy: String(cy), r: String(r) }
  ];
  var box2 = (x, y, width, height, rx = 2) => [
    "rect",
    { x: String(x), y: String(y), width: String(width), height: String(height), rx: String(rx) }
  ];
  var ICON_SHAPES = {
    "chevron-down": [path("m6 9 6 6 6-6")],
    "circle-question-mark": [circle(12, 12, 10), path("M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"), path("M12 17h.01")],
    "share-2": [
      circle(18, 5, 3),
      circle(6, 12, 3),
      circle(18, 19, 3),
      path("M8.59 13.51 15.42 17.49"),
      path("M15.41 6.51 8.59 10.49")
    ],
    // GitHub's mark, MIT licensed; the notice is in THIRD-PARTY-NOTICES.md.
    // https://github.com/primer/octicons/blob/90af1f14984832de34e94b2d530043fbcf85eb7f/icons/mark-github-24.svg
    github: [["path", { fill: "currentColor", stroke: "none", d: "M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943" }]],
    eye: [
      path("M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"),
      circle(12, 12, 3)
    ],
    "eye-off": [
      path("M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"),
      path("M14.084 14.158a3 3 0 0 1-4.242-4.242"),
      path("M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"),
      path("m2 2 20 20")
    ],
    lock: [box2(3, 11, 18, 11), path("M7 11V7a5 5 0 0 1 10 0v4")],
    "lock-open": [box2(3, 11, 18, 11), path("M7 11V7a5 5 0 0 1 9.9-1")],
    play: [path("M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z")],
    pause: [box2(14, 3, 5, 18, 1), box2(5, 3, 5, 18, 1)],
    "step-back": [
      path("M13.971 4.285A2 2 0 0 1 17 6v12a2 2 0 0 1-3.029 1.715l-9.997-5.998a2 2 0 0 1-.003-3.432z"),
      path("M21 20V4")
    ],
    "step-forward": [
      path("M10.029 4.285A2 2 0 0 0 7 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z"),
      path("M3 4v16")
    ],
    plus: [path("M5 12h14"), path("M12 5v14")],
    minus: [path("M5 12h14")],
    ellipsis: [circle(12, 12, 1), circle(19, 12, 1), circle(5, 12, 1)],
    trash: [
      path("M10 11v6"),
      path("M14 11v6"),
      path("M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"),
      path("M3 6h18"),
      path("M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2")
    ],
    image: [box2(3, 3, 18, 18), circle(9, 9, 2), path("m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21")],
    film: [
      box2(3, 3, 18, 18),
      path("M7 3v18"),
      path("M3 7.5h4"),
      path("M3 12h18"),
      path("M3 16.5h4"),
      path("M17 3v18"),
      path("M17 7.5h4"),
      path("M17 16.5h4")
    ],
    video: [
      path("m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"),
      box2(2, 6, 14, 12)
    ],
    "layout-grid": [box2(3, 3, 7, 7, 1), box2(14, 3, 7, 7, 1), box2(14, 14, 7, 7, 1), box2(3, 14, 7, 7, 1)],
    maximize: [
      path("M8 3H5a2 2 0 0 0-2 2v3"),
      path("M21 8V5a2 2 0 0 0-2-2h-3"),
      path("M3 16v3a2 2 0 0 0 2 2h3"),
      path("M16 21h3a2 2 0 0 0 2-2v-3")
    ],
    "panel-left-close": [box2(3, 3, 18, 18), path("M9 3v18"), path("m16 15-3-3 3-3")],
    "panel-left-open": [box2(3, 3, 18, 18), path("M9 3v18"), path("m14 9 3 3-3 3")],
    "file-plus": [
      path("M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"),
      path("M14 2v5a1 1 0 0 0 1 1h5"),
      path("M9 15h6"),
      path("M12 18v-6")
    ],
    x: [path("M18 6 6 18"), path("m6 6 12 12")],
    copy: [box2(8, 8, 14, 14, 2), path("M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2")],
    download: [path("M12 15V3"), path("M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"), path("m7 10 5 5 5-5")]
  };
  var ICON_NAMES = Object.keys(ICON_SHAPES);
  var WEIGHT = 1.35;
  function icon(name, size = 16) {
    const made = svg("svg", {
      width: String(size),
      height: String(size),
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": (WEIGHT * 24 / size).toFixed(3),
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
      focusable: "false"
    });
    for (const [tag, attributes] of ICON_SHAPES[name])
      made.append(svg(tag, attributes));
    return made;
  }

  // build/src/workspace/catalog.js
  init_sources();
  var CATALOG = EXAMPLES;
  var CHAPTERS = Object.fromEntries(CATALOG.map(({ topic }) => [topic, topic]));
  var RESERVED2 = new Map(CATALOG.flatMap((lesson) => lesson.boxes === void 0 ? [] : [[lesson.source, lesson.boxes]]));
  function reservedBox(source, view) {
    return RESERVED2.get(source)?.[view];
  }

  // build/src/workspace/gallery.js
  function openExamples(parent, choose) {
    const dialog = element("dialog", { class: "ws-gallery", "aria-labelledby": "examples-title" });
    const search = element("input", { type: "search", placeholder: "Search examples or MeTTa code", "aria-label": "Search examples" });
    const topic = element("select", { "aria-label": "Example topic" }, [
      element("option", { value: "" }, ["All topics"]),
      ...Object.keys(CHAPTERS).map((name) => element("option", { value: name }, [name]))
    ]);
    const results = element("div", { class: "ws-gallery-results" });
    const count = element("p", { role: "status" });
    const close = element("button", { type: "button", "aria-label": "Close examples" }, ["Close"]);
    close.addEventListener("click", () => dialog.close());
    dialog.append(element("header", {}, [element("h2", { id: "examples-title" }, ["MeTTa examples"]), close]), element("div", { class: "ws-gallery-filter" }, [search, topic]), count, results);
    const render = () => {
      const query = search.value.trim().toLocaleLowerCase();
      const matches = CATALOG.filter((example) => (topic.value === "" || example.topic === topic.value) && `${example.title} ${example.topic} ${example.shows} ${example.source}`.toLocaleLowerCase().includes(query));
      count.textContent = `${matches.length} of ${CATALOG.length} examples`;
      const groups = /* @__PURE__ */ new Map();
      for (const example of matches) {
        const group = groups.get(example.topic) ?? [];
        group.push(example);
        groups.set(example.topic, group);
      }
      results.replaceChildren(...[...groups].map(([name, lessons], index) => element("section", { class: "ws-example-topic", "aria-labelledby": `example-topic-${index}` }, [
        element("h3", { id: `example-topic-${index}` }, [`${name} (${lessons.length})`]),
        element("div", { class: "ws-example-grid" }, lessons.map((example) => {
          const button = element("button", { type: "button", class: "ws-example", "data-example": example.id }, [
            element("strong", {}, [example.title]),
            element("span", {}, [example.shows]),
            element("pre", {}, [example.source.replace(/^(?:[\t ]*;[^\n]*\n|[\t ]*\n)+/, "").trim()])
          ]);
          button.addEventListener("click", () => {
            dialog.close();
            choose(example);
          });
          return button;
        }))
      ])));
      if (matches.length === 0)
        results.append(element("p", {}, ["No examples match. Try another search or topic."]));
    };
    search.addEventListener("input", render);
    topic.addEventListener("change", render);
    dialog.addEventListener("keydown", (event) => {
      if (event.key !== "Escape")
        return;
      event.preventDefault();
      event.stopPropagation();
      dialog.close();
    });
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    parent.append(dialog);
    render();
    dialog.showModal();
    search.focus();
  }

  // build/src/legend.js
  init_browser();

  // build/src/frames.js
  init_browser();

  // build/src/regions.js
  init_browser();

  // build/src/lambda.js
  init_browser();
  function isLambda(atom) {
    if (!(atom instanceof Expression) || atom.items.length !== 3)
      return false;
    const head = atom.items[0];
    return head instanceof Sym && head.name === "|->";
  }

  // build/src/regions.js
  function cellsOf(semantic) {
    return semantic.slots ?? semantic.frontier.map((_atom, position) => `h${position}`);
  }
  var STATE_CELL = "v:";
  function stateCell(handle) {
    return `${STATE_CELL}${handle}`;
  }
  function isStateCell(cell) {
    return cell.startsWith(STATE_CELL);
  }
  function ruleReplacements(before, after) {
    const was = cellsOf(before), now = cellsOf(after);
    const [offset, count] = before.focus ?? [0, was.length];
    const targets = /* @__PURE__ */ new Map();
    for (const [head, path2] of after.redexes) {
      const cell = now[(after.focus?.[0] ?? 0) + head];
      if (cell === void 0)
        continue;
      const paths = targets.get(cell) ?? /* @__PURE__ */ new Map();
      paths.set(JSON.stringify(path2), path2);
      targets.set(cell, paths);
    }
    const here = new Set(now);
    return before.matches.flatMap((match, index) => {
      const instance = was[offset + count - before.matches.length + index];
      const call = was[offset + match.call];
      if (instance === void 0 || call === void 0 || here.has(instance))
        return [];
      return [...targets.get(call)?.values() ?? []].map((path2) => [instance, call, path2]);
    });
  }
  function subtermAt(atom, path2) {
    let current = atom;
    for (const index of path2) {
      if (!(current instanceof Expression))
        return void 0;
      current = current.items[index];
    }
    return current;
  }
  function rewrittenRedexes(before, after) {
    const distinct2 = [...new Map(after.redexes.map((redex) => [JSON.stringify(redex), redex])).values()];
    if (before === void 0)
      return distinct2;
    const was = cellsOf(before), now = cellsOf(after);
    const termWas = new Map(was.map((cell, at) => [cell, before.frontier[at]]));
    const offset = after.focus?.[0] ?? 0;
    return distinct2.filter(([head, at]) => {
      const cell = now[offset + head];
      const stood = cell === void 0 ? void 0 : subtermAt(termWas.get(cell), at);
      const stands = subtermAt(after.frontier[offset + head], at);
      return stood === void 0 || stands === void 0 || alphaKey(stood) !== alphaKey(stands);
    });
  }
  function equationCells(frame2) {
    const cells = cellsOf(frame2);
    const [offset, count] = frame2.focus ?? [0, cells.length];
    return new Set(cells.slice(offset + count - frame2.matches.length, offset + count));
  }
  function subtreesOf(cells) {
    const found = [];
    for (const [cell, term] of cells) {
      const order = [];
      const stack = [[term, [], -1]];
      while (stack.length > 0) {
        const [atom, path2, parent] = stack.pop();
        const at = order.length;
        order.push({ atom, path: path2, parent });
        if (atom instanceof Expression) {
          for (let index = atom.items.length - 1; index >= 0; index -= 1)
            stack.push([atom.items[index], [...path2, index], at]);
        }
      }
      const heights = order.map(() => 1);
      const ends = order.map((_, index) => index + 1);
      for (let at = order.length - 1; at > 0; at -= 1) {
        const parent = order[at].parent;
        heights[parent] = Math.max(heights[parent], heights[at] + 1);
        ends[parent] = Math.max(ends[parent], ends[at]);
      }
      const offset = found.length;
      order.forEach(({ atom, path: path2 }, at) => found.push({
        cell,
        path: path2,
        key: alphaKey(atom),
        height: heights[at],
        index: offset + at,
        end: offset + ends[at]
      }));
    }
    return found;
  }
  function sameSubtrees(used, made) {
    const kept = new Map(used.map(([cell, , after]) => [cell, new Set(after === void 0 ? [] : subtreesOf([[cell, after]]).map((tree) => tree.key))]));
    const byHeight = (trees) => {
      const grouped = /* @__PURE__ */ new Map();
      for (const tree of trees) {
        const group = grouped.get(tree.height);
        if (group === void 0)
          grouped.set(tree.height, [tree]);
        else
          group.push(tree);
      }
      return grouped;
    };
    const sources = subtreesOf(used.map(([cell, term]) => [cell, term]));
    const targets = subtreesOf(made);
    const from = byHeight(sources.filter((tree) => !kept.get(tree.cell).has(tree.key)));
    const to = byHeight(targets);
    const pairedFrom = new Uint8Array(sources.length), pairedTo = new Uint8Array(targets.length);
    const byKey = (trees, paired) => {
      const grouped = /* @__PURE__ */ new Map();
      for (const tree of trees)
        if (paired[tree.index] === 0) {
          const group = grouped.get(tree.key);
          if (group === void 0)
            grouped.set(tree.key, [tree]);
          else
            group.push(tree);
        }
      return grouped;
    };
    const found = [];
    for (const height of [...from.keys()].filter((height2) => to.has(height2)).sort((a, b) => b - a)) {
      const targets2 = byKey(to.get(height), pairedTo);
      for (const [key2, sources2] of byKey(from.get(height), pairedFrom)) {
        const matching = targets2.get(key2);
        if (matching === void 0 || matching.length !== 1 || sources2.length !== 1)
          continue;
        const source = sources2[0], target = matching[0];
        if (source.path.length !== 0 && target.path.length !== 0)
          continue;
        found.push([source.cell, source.path, target.cell, target.path]);
        pairedFrom.fill(1, source.index, source.end);
        pairedTo.fill(1, target.index, target.end);
      }
    }
    return found;
  }
  function stepCarries(before, after) {
    if (before === void 0)
      return [];
    const was = cellsOf(before), now = cellsOf(after);
    const termWas = new Map(was.map((cell, at) => [cell, before.frontier[at]]));
    const termNow = new Map(now.map((cell, at) => [cell, after.frontier[at]]));
    const found = [];
    const seen = /* @__PURE__ */ new Set();
    const carry = (fromCell, from, toCell, to) => {
      const key2 = JSON.stringify([fromCell, from, toCell, to]);
      if (!termWas.has(fromCell) || !termNow.has(toCell) || seen.has(key2))
        return;
      seen.add(key2);
      const stood = subtermAt(termWas.get(fromCell), from), stands = subtermAt(termNow.get(toCell), to);
      found.push([fromCell, from, toCell, to, stood !== void 0 && stands !== void 0 && alphaKey(stood) === alphaKey(stands)]);
    };
    const offset = after.focus?.[0] ?? 0;
    const focusedBefore = before.focus === null ? [] : was.slice(before.focus[0], before.focus[0] + before.focus[1]);
    const existed = new Set(was);
    const accounted = /* @__PURE__ */ new Set();
    for (const [head, at, promoted] of after.redexes) {
      const cell = now[offset + head];
      if (cell === void 0)
        continue;
      if (existed.has(cell)) {
        if (promoted !== null)
          carry(cell, promoted, cell, at);
        continue;
      }
      if (promoted === null) {
        if (at.length === 0)
          accounted.add(cell);
        continue;
      }
      const branched = subtermAt(termNow.get(cell), at);
      const parents = focusedBefore.length === 1 ? focusedBefore : focusedBefore.filter((parent) => {
        const held = subtermAt(termWas.get(parent), promoted);
        return held !== void 0 && branched !== void 0 && alphaKey(held) === alphaKey(branched);
      });
      if (parents.length !== 1)
        continue;
      carry(parents[0], promoted, cell, at);
      accounted.add(cell);
    }
    for (const [head, from, to] of after.moves) {
      const cell = now[offset + head];
      if (cell !== void 0)
        carry(cell, from, cell, to);
    }
    for (const [head, value, handle] of after.writes) {
      const cell = now[offset + head];
      if (cell === void 0)
        continue;
      carry(cell, value, stateCell(handle), []);
      accounted.add(stateCell(handle));
    }
    for (const [instance, call, path2] of ruleReplacements(before, after))
      carry(instance, [2], call, path2);
    const rules = equationCells(before), instances = equationCells(after);
    const reduced = after.redexes.map(([head]) => now[offset + head]).filter((cell) => cell !== void 0 && existed.has(cell));
    const used = [.../* @__PURE__ */ new Set([...focusedBefore, ...reduced])].filter((cell) => !rules.has(cell));
    let made = now.filter((cell) => !existed.has(cell) && !instances.has(cell) && !accounted.has(cell));
    const consumed = focusedBefore.filter((cell) => !termNow.has(cell) && !rules.has(cell));
    if (consumed.length > 0) {
      const gathered = after.kind === "join-pass" ? after.redexes.flatMap(([head, path2]) => path2.length === 0 ? [now[offset + head]] : []) : [];
      for (const cell of /* @__PURE__ */ new Set([...made, ...gathered])) {
        const list = termNow.get(cell);
        if (!(list instanceof Expression) || list.items.length !== consumed.length)
          continue;
        consumed.forEach((from, index) => {
          const stood = termWas.get(from);
          if (stood !== void 0 && alphaKey(stood) === alphaKey(list.items[index]))
            carry(from, [], cell, [index]);
        });
        accounted.add(cell);
      }
      made = made.filter((cell) => !accounted.has(cell));
    }
    if (made.length > 0) {
      for (const [fromCell, from, toCell, to] of sameSubtrees(used.map((cell) => [cell, termWas.get(cell), termNow.get(cell)]), made.map((cell) => [cell, termNow.get(cell)])))
        carry(fromCell, from, toCell, to);
    }
    const destinations = /* @__PURE__ */ new Map();
    for (const carry2 of found) {
      const cell = carry2[2];
      let node = destinations.get(cell) ?? { carry: null, children: /* @__PURE__ */ new Map() };
      destinations.set(cell, node);
      for (const index of carry2[3]) {
        let child = node.children.get(index);
        if (child === void 0) {
          child = { carry: null, children: /* @__PURE__ */ new Map() };
          node.children.set(index, child);
        }
        node = child;
      }
      node.carry = carry2;
    }
    const selected = /* @__PURE__ */ new Set(), pending2 = [...destinations.values()];
    while (pending2.length > 0) {
      const node = pending2.pop();
      if (node.carry !== null)
        selected.add(node.carry);
      if (!node.carry?.[4])
        pending2.push(...node.children.values());
    }
    return found.filter((carry2) => selected.has(carry2));
  }
  function focusSlots(semantic) {
    const cells = cellsOf(semantic);
    if (semantic.focus === null)
      return new Set(cells);
    const [offset, count] = semantic.focus;
    return new Set(cells.slice(offset, offset + count));
  }
  function regionOf(cell, spaces, fan) {
    if (isStateCell(cell))
      return `state:${cell.slice(STATE_CELL.length)}`;
    const slot = slotOf(cell);
    const mark = callCell(cell)?.[1] ?? "";
    if (fan.has(cell))
      return `parallel:${slot}`;
    if (mark.startsWith("m"))
      return `rule:${slot}`;
    return `space:${spaces.get(slot) ?? "&self"}`;
  }
  function fanFrames(frames) {
    const fanned = /* @__PURE__ */ new Set();
    frames.forEach((semantic, index) => {
      if (semantic.kind !== "parallel")
        return;
      if (index > 0 && frames[index - 1].kind === "parallel")
        return;
      fanned.add(index);
    });
    return fanned;
  }
  function fannedCells(frames) {
    const cells = /* @__PURE__ */ new Set();
    for (const index of fanFrames(frames)) {
      const semantic = frames[index];
      if (semantic.focus === null || semantic.slots === null)
        continue;
      const [offset, count] = semantic.focus;
      if (count < 2)
        continue;
      for (const cell of semantic.slots.slice(offset, offset + count))
        cells.add(cell);
    }
    return cells;
  }
  function innerRegion(key2) {
    if (key2.startsWith("rule:"))
      return new Region(key2, "rule", "rule");
    return new Region(key2, "hyperpose", "parallel", true);
  }
  function regionsOf(keys, spaces = /* @__PURE__ */ new Map()) {
    const inner = /* @__PURE__ */ new Map();
    const seen = [];
    for (const key2 of keys) {
      const at = key2.indexOf(":");
      const kind = at < 0 ? key2 : key2.slice(0, at);
      if (kind === "parallel" || kind === "rule") {
        const parent = spaces.get(key2) ?? "";
        const held = inner.get(parent);
        if (held === void 0)
          inner.set(parent, [key2]);
        else
          held.push(key2);
      } else if (!seen.includes(key2)) {
        seen.push(key2);
      }
    }
    for (const parent of inner.keys()) {
      if (parent !== "" && !seen.includes(parent))
        seen.push(parent);
    }
    const made = [];
    for (const key2 of [...seen].sort(byCodePoint)) {
      const at = key2.indexOf(":");
      const name = at < 0 ? "" : key2.slice(at + 1);
      made.push(new Region(key2, name, key2.startsWith("state:") ? "state" : "space", false, [...new Set(inner.get(key2) ?? [])].sort(byCodePoint).map((child) => innerRegion(child))));
    }
    for (const orphan of [...new Set(inner.get("") ?? [])].sort(byCodePoint)) {
      made.push(innerRegion(orphan));
    }
    return made;
  }
  function programRegions(frames) {
    const fan = fannedCells(frames);
    const named2 = frames.map((semantic) => cellsOf(semantic));
    const places = frames.map((semantic, index) => {
      const spaces = new Map(semantic.spaces);
      const mapping = /* @__PURE__ */ new Map();
      for (const cell of named2[index]) {
        mapping.set(cell, regionOf(cell, spaces, fan));
      }
      return mapping;
    });
    const parents = /* @__PURE__ */ new Map();
    frames.forEach((semantic, index) => {
      const spaces = new Map(semantic.spaces);
      for (const [cell, region] of places[index]) {
        if (!region.startsWith("parallel:") && !region.startsWith("rule:"))
          continue;
        const slot = slotOf(cell);
        parents.set(region, `space:${spaces.get(slot) ?? "&self"}`);
      }
    });
    const keys = /* @__PURE__ */ new Set();
    for (const mapping of places)
      for (const region of mapping.values())
        keys.add(region);
    return { regions: regionsOf(keys, parents), places, cells: named2 };
  }
  function stateLabels(frames) {
    return frames.map((semantic) => new Map(semantic.spaces.flatMap(([slot, name]) => isStateCell(slot) ? [[regionOf(slot, /* @__PURE__ */ new Map(), /* @__PURE__ */ new Set()), name]] : [])));
  }
  function bindingGroups(semantic) {
    if (semantic.matches.length === 0 && semantic.locals.length === 0)
      return [];
    const cells = cellsOf(semantic);
    const [offset, count] = semantic.focus ?? [0, cells.length];
    const first = offset + count - semantic.matches.length;
    const named2 = (at) => {
      const cell = cells[at];
      if (cell === void 0) {
        throw new RangeError(`a match names head ${at}, and this frame has ${cells.length}`);
      }
      return cell;
    };
    const groups = [];
    for (const local of semantic.locals) {
      const cell = named2(offset + local.call);
      groups.push({
        from: cell,
        into: cell,
        bindings: substitutionRecords(local.bindings),
        carried: [],
        holes: substitutionRecords(local.holes)
      });
    }
    semantic.matches.forEach((match, position) => {
      if (match.bindings.length === 0)
        return;
      groups.push({
        from: named2(offset + match.call),
        into: named2(first + position),
        bindings: substitutionRecords(match.bindings),
        carried: substitutionRecords(match.carried),
        holes: substitutionRecords(match.holes)
      });
    });
    return groups;
  }
  function gapsIn(groups, cell) {
    return new Map(groups.filter((group) => group.into === cell).flatMap((group) => group.holes ?? []).filter((hole) => hole.run !== void 0).map((hole) => {
      const written = hole.at ?? hole.path;
      return [
        JSON.stringify(written.slice(0, -1)),
        { index: written.at(-1), run: hole.run, shift: written.at(-1) - hole.path.at(-1) }
      ];
    }));
  }
  function boundPath(written, gaps) {
    return written.map((index, depth) => {
      const gap = gaps.get(JSON.stringify(written.slice(0, depth)));
      if (gap === void 0)
        return index;
      if (index < gap.shift)
        return -0.5;
      if (index > gap.index)
        return index - gap.shift + gap.run - 1;
      return index === gap.index && gap.run === 0 ? index - gap.shift - 0.5 : index - gap.shift;
    });
  }
  function writtenPath(bound, gaps) {
    const written = [];
    for (const index of bound) {
      const gap = gaps.get(JSON.stringify(written));
      if (gap === void 0)
        written.push(index);
      else if (index < gap.index - gap.shift)
        written.push(index + gap.shift);
      else if (index < gap.index - gap.shift + gap.run)
        return null;
      else
        written.push(index - gap.run + 1 + gap.shift);
    }
    return written;
  }
  function bindMoves(before, after) {
    if (before === void 0 || after.kind !== "bind")
      return [];
    const groups = bindingGroups(before);
    const termWas = new Map(cellsOf(before).map((cell, at) => [cell, before.frontier[at]]));
    const found = [];
    cellsOf(after).forEach((cell, index) => {
      const gaps = gapsIn(groups, cell);
      if (gaps.size === 0)
        return;
      const visit = (term, at) => {
        const written = writtenPath(at, gaps);
        if (written !== null && written.join() !== at.join()) {
          const stood = subtermAt(termWas.get(cell), written);
          if (stood !== void 0)
            found.push([cell, written, cell, at, alphaKey(stood) === alphaKey(term)]);
        }
        if (term instanceof Expression)
          term.items.forEach((child, place3) => visit(child, [...at, place3]));
      };
      visit(after.frontier[index], []);
    });
    return found;
  }
  function probeGroups(semantic) {
    if (semantic.tried.length === 0)
      return [];
    const cells = cellsOf(semantic);
    const offset = semantic.focus?.[0] ?? 0;
    return semantic.tried.flatMap(([head, value, pattern]) => {
      const cell = cells[offset + head];
      const term = semantic.frontier[offset + head];
      const atom = term === void 0 ? void 0 : subtermAt(term, value);
      if (cell === void 0 || atom === void 0)
        return [];
      const [tried] = substitutionRecords([{ name: "tried", value: atom, path: value }]);
      return [{ from: cell, into: cell, bindings: [tried], carried: [], holes: [{ ...tried, path: pattern }] }];
    });
  }
  function storedCell(semantic, ref) {
    const spaces = new Map(semantic.spaces);
    const alike = cellsOf(semantic).filter((cell) => {
      if ((spaces.get(cell) ?? "&self") !== ref.space)
        return false;
      if (isStateCell(cell))
        return true;
      const stored = /^s\d+:/.exec(cell);
      return stored !== null && cell.slice(stored[0].length) === ref.text;
    });
    return alike[alike.length - 1 - ref.after] ?? null;
  }
  function fetchGroups(semantic, next) {
    const transfers = [];
    if (semantic.fetched.length === 0)
      return transfers;
    const cells = cellsOf(semantic);
    const offset = semantic.focus?.[0] ?? 0;
    const after = next === void 0 ? [] : cellsOf(next);
    const afterOffset = next?.focus?.[0] ?? 0;
    for (const [head, ref, pattern, lands] of semantic.fetched) {
      const into = cells[offset + head];
      const from = storedCell(semantic, ref);
      const atom = from === null ? void 0 : semantic.frontier[cells.indexOf(from)];
      if (into === void 0 || from === null || atom === void 0)
        continue;
      const [copy] = substitutionRecords([{ name: "stored", value: atom, path: [] }]);
      const group = { from, into, bindings: [copy], carried: [], holes: [{ ...copy, path: pattern }] };
      const landsIn = after[afterOffset + lands];
      if (landsIn === void 0)
        continue;
      transfers.push(landsIn === into ? group : { ...group, landsIn });
    }
    return transfers;
  }
  function litPlaces(semantic) {
    if (semantic.lit.length === 0)
      return [];
    const cells = cellsOf(semantic);
    const offset = semantic.focus?.[0] ?? 0;
    return semantic.lit.flatMap(([head, at]) => {
      const cell = cells[offset + head];
      return cell === void 0 ? [] : [[cell, at]];
    });
  }
  function lambdaAround(semantic) {
    const terms = new Map(cellsOf(semantic).map((cell, index) => [cell, semantic.frontier[index]]));
    return (cell, at) => {
      for (let depth = at.length - 1; depth >= 0; depth -= 1) {
        const prefix = at.slice(0, depth);
        const form = subtermAt(terms.get(cell), prefix);
        if (form !== void 0 && isLambda(form))
          return prefix;
      }
      return null;
    };
  }
  function instancesOf(semantic) {
    if (semantic.matches.length === 0)
      return [];
    const cells = cellsOf(semantic);
    const [offset, count] = semantic.focus ?? [0, cells.length];
    const first = offset + count - semantic.matches.length;
    const stored = /* @__PURE__ */ new Map();
    cells.forEach((cell, at) => {
      if (at >= offset && at < offset + count)
        return;
      const atom = semantic.frontier[at];
      if (atom === void 0)
        return;
      const key2 = atomKey(atom);
      if (!stored.has(key2))
        stored.set(key2, cell);
    });
    const found = [];
    semantic.matches.forEach((match, position) => {
      const cell = cells[first + position];
      const from = stored.get(atomKey(match.atom));
      if (cell === void 0 || from === void 0)
        return;
      found.push([cell, from]);
    });
    return found;
  }
  function firings(perFrame, style2 = "rule") {
    const begun = /* @__PURE__ */ new Map();
    let before = /* @__PURE__ */ new Set();
    const turns = [];
    for (const regions of perFrame) {
      const present = new Set(regions.filter((region) => region.style === style2).map((region) => region.key));
      const turn = /* @__PURE__ */ new Map();
      for (const key2 of present) {
        if (!before.has(key2))
          begun.set(key2, (begun.get(key2) ?? 0) + 1);
        turn.set(key2, begun.get(key2));
      }
      before = present;
      turns.push(turn);
    }
    for (const turn of turns) {
      for (const key2 of [...turn.keys()]) {
        if ((begun.get(key2) ?? 0) < 2)
          turn.delete(key2);
      }
    }
    return turns;
  }

  // build/src/bag-drawing.js
  function bagFrame(before, frame2) {
    const cells = cellsOf(frame2), previous = before === void 0 ? [] : cellsOf(before);
    const existed = new Set(previous);
    const fired = instancesOf(frame2).flatMap(([cell, from]) => !existed.has(cell) && existed.has(from) ? [{ cell, from, at: [] }] : []);
    if (frame2.verdicts.length === 0 && frame2.born.length === 0 && fired.length === 0)
      return void 0;
    const offset = frame2.focus?.[0] ?? 0, was = before?.focus?.[0] ?? 0;
    const patternKey = (one2) => JSON.stringify([one2.head, one2.pattern]);
    const patterns = [...new Map(frame2.verdicts.map((one2) => [patternKey(one2), one2])).values()];
    const numbers = new Map(patterns.map((one2, index) => [patternKey(one2), index + 1]));
    return {
      ...fired.length === 0 ? {} : { fired },
      verdicts: frame2.verdicts.flatMap((one2) => {
        const cell = storedCell(frame2, one2.atom);
        return cell === null ? [] : [{
          cell,
          kind: one2.kind,
          witnesses: one2.witnesses,
          ...patterns.length > 1 ? { query: numbers.get(patternKey(one2)) } : {}
        }];
      }),
      born: frame2.born.map((one2) => {
        const cell = cells[offset + one2.head], from = previous[was + one2.from];
        if (cell === void 0 || from === void 0)
          throw new RangeError("a bag birth must name its child and preceding parent");
        return { cell, from, at: one2.at };
      }),
      ...patterns.length > 1 ? { queries: patterns.map((one2) => {
        const cell = cells[offset + one2.head];
        if (cell === void 0)
          throw new RangeError("a match verdict must name its query head");
        return { cell, at: one2.pattern, query: numbers.get(patternKey(one2)) };
      }) } : {}
    };
  }
  function bagCopies(frame2) {
    return [...frame2?.born ?? [], ...frame2?.fired ?? []];
  }
  function firingStrength(amount) {
    return amount <= 0 || amount >= 1 ? 0 : Math.sin(Math.PI * amount);
  }
  function firingTravel(amount) {
    const share = Math.max(0, Math.min(1, amount * 2 - 1));
    return share * share * (3 - 2 * share);
  }
  function firingLights(before, after, amount) {
    const was = new Set(before?.fired?.map((one2) => one2.from));
    const now = new Set(after?.fired?.map((one2) => one2.from));
    return new Map([.../* @__PURE__ */ new Set([...was, ...now])].flatMap((cell) => {
      const strength = 0.5 * (now.has(cell) ? was.has(cell) ? 1 : Math.min(1, amount * 2) : 1 - amount);
      return strength <= 0 ? [] : [[cell, strength]];
    }));
  }
  var BAG_COLORS = {
    taken: PALETTE.paren.fill,
    near: PALETTE.control.fill,
    refused: ANSWER_COLOR,
    born: PALETTE.parallel.fill,
    query: PALETTE.symbol.text
  };
  var SHAKE = 0.14;
  var GLOW_MARGIN = { x: 0.35, y: 0.5 };
  function bagMotion(before, after, amount) {
    const found = /* @__PURE__ */ new Map();
    const keep = (one2) => {
      const key2 = JSON.stringify([one2.cell, one2.kind, one2.query, one2.at]);
      const previous = found.get(key2);
      const strength = (previous?.strength ?? 0) + one2.strength;
      found.set(key2, { ...one2, strength, lift: one2.kind === "born" ? 0.32 * strength : 0 });
    };
    const add = (frame2, strength, entering) => {
      for (const one2 of frame2?.verdicts ?? []) {
        const shake = entering && one2.kind !== "taken" ? SHAKE * Math.sin(6 * Math.PI * amount) * Math.sin(Math.PI * amount) : 0;
        keep({ ...one2, strength, shake, lift: 0 });
      }
      for (const one2 of frame2?.queries ?? [])
        keep({ ...one2, kind: "query", strength, shake: 0, lift: 0, witnesses: [] });
      for (const one2 of frame2?.born ?? [])
        keep({
          cell: one2.cell,
          kind: "born",
          strength,
          lift: 0.32 * strength,
          shake: 0,
          witnesses: []
        });
    };
    add(before, 1 - amount, false);
    add(after, amount, true);
    for (const one2 of after?.fired ?? [])
      keep({
        cell: one2.cell,
        kind: "born",
        strength: firingStrength(amount),
        lift: 0,
        shake: 0,
        witnesses: [],
        firing: true
      });
    const visible = [...found.values()].filter((one2) => one2.strength > 0);
    const cells = /* @__PURE__ */ new Map();
    for (const one2 of visible) {
      const cell = cells.get(one2.cell) ?? { shake: 0, lift: 0, queries: /* @__PURE__ */ new Map() };
      if (Math.abs(one2.shake) > Math.abs(cell.shake))
        cell.shake = one2.shake;
      cell.lift = Math.max(cell.lift, one2.lift);
      if (one2.kind !== "born" && one2.kind !== "query" && !cell.queries.has(one2.query))
        cell.queries.set(one2.query, cell.queries.size);
      cells.set(one2.cell, cell);
    }
    return visible.map((one2) => {
      const cell = cells.get(one2.cell);
      return {
        ...one2,
        shake: cell.shake,
        lift: cell.lift,
        ...cell.queries.size > 1 && one2.kind !== "query" ? { ordinal: cell.queries.get(one2.query), siblings: cell.queries.size } : {}
      };
    });
  }
  var number = (n) => n.toFixed(3);
  function bagDefs(prefix = "") {
    return `<pattern id="${escapeAttr(prefix)}mg-bag-hatch" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M-1 1L1 -1M0 7L7 0M6 8L8 6" fill="none" stroke="${BAG_COLORS.born}" stroke-width="1.35"/></pattern><filter id="${escapeAttr(prefix)}mg-bag-glow" x="${-GLOW_MARGIN.x * 100}%" y="${-GLOW_MARGIN.y * 100}%" width="${(1 + 2 * GLOW_MARGIN.x) * 100}%" height="${(1 + 2 * GLOW_MARGIN.y) * 100}%"><feGaussianBlur stdDeviation="1.5"/></filter><style>@media (prefers-reduced-motion: reduce) { .mg-verdict-shake { transform: none; } }</style>`;
  }
  function bagWrap(body, drawing) {
    if (drawing === void 0 || drawing.shake === 0)
      return body;
    return `<g class="mg-verdict-shake" data-cell="${escapeAttr(drawing.cell)}" transform="translate(${number(drawing.shake * drawing.unit)} 0)">${body}</g>`;
  }
  function verdictMark(kind) {
    if (kind === "taken")
      return "M-3 0L-1 2L3 -2";
    if (kind === "near")
      return "M-3 -1L3 -1M-3 2L3 2M2 -4L-2 4";
    if (kind === "refused")
      return "M-2.7 -2.7L2.7 2.7M2.7 -2.7L-2.7 2.7";
    if (kind === "query")
      return "";
    return "M-3 -2L1 -2L1 2L-3 2ZM-1 -4L3 -4L3 0";
  }
  function bagLayers(drawings, prefix = "") {
    const under2 = [], over = [];
    let bounds = null;
    let masks = 0;
    for (const one2 of drawings) {
      if (one2.shapes.length === 0)
        continue;
      const color = BAG_COLORS[one2.kind], scale = one2.unit / 28;
      const surfaces = one2.kind === "query" ? one2.shapes.filter((shape) => shape.at.join() === (one2.at ?? []).join()) : one2.shapes.filter((shape) => shape.surface);
      if (surfaces.length === 0)
        continue;
      const weight = surfaces.reduce((sum, shape) => sum + (shape.opacity ?? 1), 0);
      if (weight === 0)
        continue;
      const anchor = [0, 1, 2, 3].map((i) => surfaces.reduce((sum, shape) => sum + shape.bounds[i] * (shape.opacity ?? 1), 0) / weight);
      const edge = (i, min) => (min ? Math.min : Math.max)(...surfaces.map((shape) => anchor[i] + (shape.bounds[i] - anchor[i]) * (shape.opacity ?? 1)));
      const [left, top, right, bottom] = [edge(0, true), edge(1, true), edge(2, false), edge(3, false)];
      const presence = Math.max(...surfaces.map((shape) => shape.opacity ?? 1));
      const shake = Math.max(Math.abs(one2.shake), one2.kind === "near" || one2.kind === "refused" ? SHAKE : 0) * one2.unit;
      const include = ([left2, top2, right2, bottom2], pad = 0) => {
        const next = [left2 - pad - shake, top2 - pad, right2 + pad + shake, bottom2 + pad];
        bounds = bounds === null ? next : [
          Math.min(bounds[0], next[0]),
          Math.min(bounds[1], next[1]),
          Math.max(bounds[2], next[2]),
          Math.max(bounds[3], next[3])
        ];
      };
      const outline2 = (shape, attributes, dx = 0, dy = 0) => {
        include([shape.bounds[0] + dx, shape.bounds[1] + dy, shape.bounds[2] + dx, shape.bounds[3] + dy], 2 * scale);
        const path2 = `<path ${inkKey("shape", shape.key)} d="${escapeAttr(shape.path)}" transform="translate(${number(shape.x + dx)} ${number(shape.y + dy)})" opacity="${number(shape.opacity ?? 1)}" ${attributes}/>`;
        if (one2.siblings === void 0)
          return path2;
        const [left2, top2, right2, bottom2] = shape.bounds, ordinal = one2.ordinal ?? 0;
        const pad = 4 * scale, width = (right2 - left2) / one2.siblings;
        const x = left2 + ordinal * width - (ordinal === 0 ? pad : 0);
        const clippedWidth = width + (ordinal === 0 ? pad : 0) + (ordinal + 1 === one2.siblings ? pad : 0);
        const y = top2 - pad, height = bottom2 - top2 + pad * 2;
        return `<svg class="mg-verdict-segment" x="${number(x)}" y="${number(y)}" width="${number(clippedWidth)}" height="${number(height)}" viewBox="${number(x)} ${number(y)} ${number(clippedWidth)} ${number(height)}" overflow="hidden">${path2}</svg>`;
      };
      if (one2.kind === "born") {
        under2.push(`<g class="mg-bag-shadow" ${inkKey("bag", one2.cell, one2.kind, one2.query ?? "", "shadow")} pointer-events="none" opacity="${number(0.32 * one2.strength)}">` + surfaces.map((shape) => outline2(shape, 'fill="#000000"', 2 * scale, one2.lift * one2.unit + 3 * scale)).join("") + "</g>");
      } else if (one2.kind !== "query") {
        const x = (right - left) * GLOW_MARGIN.x, y = (bottom - top) * GLOW_MARGIN.y;
        include([left - x, top - y, right + x, bottom + y], 2 * scale);
        under2.push(bagWrap(`<g class="mg-verdict-glow" ${inkKey("bag", one2.cell, one2.kind, one2.query ?? "", "glow")} pointer-events="none" opacity="${number(0.55 * one2.strength)}" filter="url(#${escapeAttr(prefix)}mg-bag-glow)">` + surfaces.map((shape) => outline2(shape, `fill="none" stroke="${color}" stroke-width="${number(4 * scale)}"`)).join("") + "</g>", one2));
      }
      const ink = [
        `<g class="mg-bag-${one2.kind}" ${inkKey("bag", one2.cell, one2.kind, one2.query ?? "", "marks")} pointer-events="none" data-cell="${escapeAttr(one2.cell)}"${one2.query === void 0 ? "" : ` data-query="${one2.query}"`} data-strength="${number(one2.strength)}" opacity="${number(one2.strength)}">`,
        `<title>${one2.firing ? "Rule instance born from its stored equation" : one2.kind === "query" ? `Pattern ${one2.query}` : one2.kind === "near" ? "Near miss: repeated-variable constraint" : one2.kind === "born" ? "Alternative born with its siblings" : one2.kind === "taken" ? "Taken by the pattern" : "Refused at the marked part"}</title>`
      ];
      const protect = one2.kind === "born" && (one2.lettering?.length ?? 0) > 0;
      if (protect) {
        const id = `${prefix}mg-bag-lettering-${masks++}`, pad = 4 * scale;
        const area = `x="${left - pad}" y="${top - pad}" width="${right - left + 2 * pad}" height="${bottom - top + 2 * pad}"`;
        ink.push(`<defs><mask id="${escapeAttr(id)}" maskUnits="userSpaceOnUse" mask-type="luminance" ${area}><rect ${area} fill="white"/>` + one2.lettering.map(({ key: key2, bounds: [x, y, r, b], opacity }) => `<rect ${inkKey("lettering", key2)} x="${x}" y="${y}" width="${r - x}" height="${b - y}" fill="black" opacity="${number(opacity)}"/>`).join("") + `</mask></defs><g mask="url(#${escapeAttr(id)})">`);
      }
      for (const shape of one2.kind === "query" ? [] : surfaces) {
        ink.push(outline2(shape, `fill="${one2.kind === "born" ? `url(#${escapeAttr(prefix)}mg-bag-hatch)` : "none"}" fill-opacity="0.42" stroke="${color}" stroke-width="${number(1.8 * scale)}" stroke-linejoin="round"`));
      }
      if (protect)
        ink.push("</g>");
      const badgeX = left + (one2.siblings === void 0 ? -5 : 20 * (one2.ordinal ?? 0)) * scale;
      const badgeY = top + (one2.siblings === void 0 ? 3 : -8) * scale;
      const radius = 6, stroke = 1.4, reach2 = (radius + stroke / 2) * scale;
      include([badgeX - reach2, badgeY - reach2, badgeX + reach2, badgeY + reach2]);
      if (one2.query !== void 0) {
        const x = badgeX + (one2.kind === "query" ? 0 : 9) * scale;
        const halfWidth = String(one2.query).length * 9 * ADVANCE * scale / 2;
        include([x - halfWidth, badgeY - 9 * scale, x + halfWidth, badgeY + 9 * scale]);
      }
      ink.push(`<g class="mg-verdict-mark" ${inkKey("badge")} opacity="${number(presence)}" transform="translate(${number(badgeX)} ${number(badgeY)}) scale(${number(scale)})"><circle r="${radius}" fill="${CANVAS_BG}" stroke="${color}" stroke-width="${stroke}"/>` + (one2.kind === "query" ? "" : `<path d="${verdictMark(one2.kind)}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`) + (one2.query === void 0 ? "" : `<text x="${one2.kind === "query" ? 0 : 9}" y="0" fill="${color}" font-size="9" text-anchor="middle" dominant-baseline="central" ${faceAttributes(PLAIN_FACE)}>${one2.query}</text>`) + "</g>");
      const witnesses = one2.witnesses.flatMap((at) => {
        const equal = (path2) => one2.shapes.find((shape2) => shape2.at.join() === path2.join());
        const shape = equal(at) ?? (at.at(-1) === 0 ? equal(at.slice(0, -1)) : void 0);
        return shape === void 0 ? [] : [{ shape, at }];
      });
      const points = [];
      for (const { shape, at } of witnesses) {
        const [left2, , right2, bottom2] = shape.bounds;
        const x = (left2 + right2) / 2, y = bottom2 + 3 * scale;
        points.push([x, y, shape.opacity ?? 1]);
        include([left2, y, right2, y], scale);
        include(one2.kind === "refused" ? [x - 3 * scale, y + 2 * scale, x + 3 * scale, y + 8 * scale] : [x - 2.5 * scale, y - 2.5 * scale, x + 2.5 * scale, y + 2.5 * scale], scale);
        ink.push(`<g class="mg-match-witness" data-path="${at.join(".")}" ${inkKey("witness", at.join("."))} opacity="${number(shape.opacity ?? 1)}" stroke="${color}" fill="none" stroke-width="${number(2 * scale)}"><path d="M${number(left2)} ${number(y)}H${number(right2)}"/>` + (one2.kind === "refused" ? `<path d="M${number(x - 3 * scale)} ${number(y + 2 * scale)}l${number(6 * scale)} ${number(6 * scale)}m0 ${number(-6 * scale)}l${number(-6 * scale)} ${number(6 * scale)}"/>` : `<circle cx="${number(x)}" cy="${number(y)}" r="${number(2.5 * scale)}" fill="${CANVAS_BG}"/>`) + "</g>");
      }
      if (one2.kind === "near")
        for (let i = 1; i < points.length; i++) {
          const [x, y, previous] = points[i - 1], [a, b, next] = points[i];
          const below = Math.max(y, b) + 8 * scale;
          include([Math.min(x, a), Math.min(y, b), Math.max(x, a), below], 0.7 * scale);
          ink.push(`<path class="mg-match-tie" ${inkKey("tie", i)} opacity="${number(Math.min(previous, next))}" d="M${number(x)} ${number(y)}C${number(x)} ${number(below)} ${number(a)} ${number(below)} ${number(a)} ${number(b)}" fill="none" stroke="${color}" stroke-width="${number(1.4 * scale)}" stroke-dasharray="${number(3 * scale)} ${number(2 * scale)}"/>`);
        }
      ink.push("</g>");
      over.push(bagWrap(ink.join(""), one2));
    }
    return { under: under2.join(""), over: over.join(""), bounds };
  }

  // build/src/frames.js
  var lerp2 = (first, second, amount) => first + (second - first) * amount;
  function holderOf(containment, node) {
    const cell = node.cell ?? node.slot;
    return containment === void 0 || cell === void 0 || !Object.hasOwn(containment.cells, cell) ? void 0 : containment.cells[cell];
  }
  function holders(frame2) {
    const found = {};
    for (const slot of frame2.slots) {
      const box3 = holderOf(frame2.containment, slot);
      if (box3 !== void 0)
        found[slot.key] = box3;
    }
    return found;
  }
  function fitRegions(regions, parents, contents, hug, pad = (_holder, edges) => boxRound(edges)) {
    const given = new Map(regions.map((region) => [region.key, region]));
    const ink = /* @__PURE__ */ new Map();
    const outlines = /* @__PURE__ */ new Map();
    const hold = (table2, key2, edges, weight) => {
      if (weight <= 0)
        return;
      const held = table2.get(key2);
      if (held === void 0)
        table2.set(key2, [[edges, Math.min(1, weight)]]);
      else
        held.push([edges, Math.min(1, weight)]);
    };
    for (const [key2, edges, weight] of contents) {
      if (key2 !== void 0 && given.has(key2))
        hold(ink, key2, pad(key2, edges), weight);
    }
    const remaining = new Map([...given.keys()].map((key2) => [key2, 0]));
    for (const key2 of given.keys()) {
      const parent = parents[key2];
      if (parent !== void 0 && given.has(parent))
        remaining.set(parent, remaining.get(parent) + 1);
    }
    const fitted2 = /* @__PURE__ */ new Map();
    const ready = [...remaining].filter(([, count]) => count === 0).map(([key2]) => key2);
    for (let at = 0; at < ready.length; at++) {
      const key2 = ready[at];
      const region = given.get(key2);
      const held = [...ink.get(key2) ?? [], ...outlines.get(key2) ?? []];
      let core = [region.x, region.y, region.x + region.width, region.y + region.height];
      if (hug) {
        let whole = null;
        for (const [edges, weight] of held) {
          if (weight < 1)
            continue;
          whole = whole === null ? [...edges] : [Math.min(whole[0], edges[0]), Math.min(whole[1], edges[1]), Math.max(whole[2], edges[2]), Math.max(whole[3], edges[3])];
        }
        if (whole !== null)
          core = whole;
      }
      const box3 = [...core];
      for (const [edges, weight] of held) {
        box3[0] = Math.min(box3[0], core[0] + weight * Math.min(0, edges[0] - core[0]));
        box3[1] = Math.min(box3[1], core[1] + weight * Math.min(0, edges[1] - core[1]));
        box3[2] = Math.max(box3[2], core[2] + weight * Math.max(0, edges[2] - core[2]));
        box3[3] = Math.max(box3[3], core[3] + weight * Math.max(0, edges[3] - core[3]));
      }
      const drawn2 = { ...region, x: box3[0], y: box3[1], width: box3[2] - box3[0], height: box3[3] - box3[1] };
      fitted2.set(key2, drawn2);
      const parent = parents[key2];
      if (parent === void 0 || !given.has(parent))
        continue;
      for (const [edges, weight] of ink.get(key2) ?? [])
        hold(ink, parent, edges, weight);
      hold(outlines, parent, pad(parent, box3), drawn2.opacity ?? 1);
      const count = remaining.get(parent) - 1;
      remaining.set(parent, count);
      if (count === 0)
        ready.push(parent);
    }
    if (ready.length !== given.size)
      throw new RangeError("cyclic region containment");
    return regions.map((region) => fitted2.get(region.key));
  }
  function paintLayer(node) {
    return node.paintLayer ?? Number(node.active);
  }
  function nodeBounds(node) {
    const xs = node.points.map(([x]) => x + node.x), ys = node.points.map(([, y]) => y + node.y);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  function framePreparer() {
    const shapes = /* @__PURE__ */ new Map();
    const made = /* @__PURE__ */ new WeakMap();
    return (frame2) => prepare(frame2, (node) => {
      const key2 = JSON.stringify([node.role, node.width, node.scale ?? 1]);
      let shape = shapes.get(key2);
      if (shape === void 0) {
        const points = sampleShape(node.role, node.width, SHAPE_POINTS, node.scale ?? 1);
        shape = { points, radius: Math.max(...points.map(([x, y]) => Math.sqrt(x * x + y * y))) };
        shapes.set(key2, shape);
      }
      return shape;
    }, made);
  }
  function prepareFrame(frame2) {
    return framePreparer()(frame2);
  }
  function preparePositionedFrame(frame2, original) {
    return prepare(frame2, (_node, index) => original.slots[index]);
  }
  function prepare(frame2, outline2, made) {
    const substitutions = phasedRoutes(frame2);
    const reads = new Map(substitutions.filter((one2) => one2.phase === "source" && one2.drawing === void 0).map((one2) => [one2.sourceKey, one2]));
    const slots = frame2.nodes.map((node, index) => {
      let slot = made?.get(node);
      if (slot === void 0) {
        const { points, radius } = outline2(node, index);
        slot = { ...node, points, radius };
        made?.set(node, slot);
      }
      const record = reads.get(node.key);
      if (record?.value !== node.text)
        return slot;
      const shown = sourceHandoff(slot, record, 1);
      return {
        ...slot,
        points: shown.points,
        radius: Math.max(...shown.points.map(([x, y]) => Math.hypot(x, y))),
        fill: shown.fill,
        hollow: false,
        border: shown.border,
        borderOpacity: shown.borderOpacity,
        textColor: shown.texts[0].color,
        role: shown.role,
        active: shown.active,
        label: shown.label
      };
    });
    return {
      ...frame2,
      substitutions,
      slots
    };
  }
  function phasedRoutes(frame2) {
    return [
      ...(frame2.substitutionSources ?? []).map((record) => ({ ...record, phase: "source" })),
      ...(frame2.substitutions ?? []).map((record) => ({ ...record, phase: "transfer" })),
      ...(frame2.probes ?? []).map((record) => ({ ...record, phase: "probe" }))
    ];
  }
  function single(slot, opacity) {
    return {
      key: slot.key,
      x: slot.x,
      y: slot.y,
      opacity,
      points: slot.points,
      scale: slot.scale ?? 1,
      fill: slot.fill,
      fillOpacity: slot.hollow ? 0 : 1,
      border: slot.border,
      borderOpacity: slot.borderOpacity,
      role: slot.role,
      texts: [{ text: slot.text, color: slot.textColor, opacity: 1 }],
      active: slot.active,
      control: slot.control,
      label: slot.label,
      labelOpacity: 1,
      // What a reader cannot see by looking: a label is shortened to fit, so the
      // whole of it travels with the node for the hover to say.
      name: slot.name ?? slot.text
    };
  }
  function sourceHandoff(slot, record, amount) {
    const scale = slot.scale ?? 1;
    const width = scale * Math.max(28, textUnits(record.value) * 7.44 + 14);
    const tokenPoints = sampleShape(record.role ?? "symbol", width, SHAPE_POINTS, scale);
    return {
      key: slot.key,
      x: slot.x,
      y: slot.y,
      opacity: 1,
      // The size the token's label is drawn at, which is the size the node it
      // came out of was drawn at.
      scale: slot.scale ?? 1,
      // Over the TOKEN's points, taking the source's where it has one. Zipping
      // the two instead silently truncates to whichever is shorter: a node
      // sampled at fewer points than the token morphed into a fragment of it.
      points: tokenPoints.map((target, index) => {
        const from = slot.points[index] ?? target;
        return [lerp2(from[0], target[0], amount), lerp2(from[1], target[1], amount)];
      }),
      fill: lerpColor(slot.fill, record.fill, amount),
      fillOpacity: lerp2(slot.hollow ? 0 : 1, 1, amount),
      border: lerpColor(slot.border, "#d29922", amount),
      borderOpacity: lerp2(slot.borderOpacity, 1, amount),
      // The value's own role the whole way, so the border and the text keep the
      // treatment the value has at both ends of the journey.
      role: record.role ?? slot.role,
      texts: [
        {
          text: slot.text,
          color: lerpColor(slot.textColor, record.textColor ?? semanticGlyphColor("symbol"), amount),
          opacity: 1
        }
      ],
      active: false,
      control: slot.control,
      label: "",
      labelOpacity: 0
    };
  }
  function arc(first, second, amount) {
    const x = lerp2(first.x, second.x, amount);
    const y = lerp2(first.y, second.y, amount);
    const dx = second.x - first.x;
    const dy = second.y - first.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance < 1)
      return [x, y];
    const offset = Math.sin(Math.PI * amount) * Math.min(distance * 0.16, 36);
    return [x + -dy / distance * offset, y + dx / distance * offset];
  }
  function morph(first, second, amount, travel) {
    const [x, y] = arc(first, second, travel);
    const points = first.points.map((source, index) => {
      const target = second.points[index] ?? source;
      return [lerp2(source[0], target[0], amount), lerp2(source[1], target[1], amount)];
    });
    const texts = first.text === second.text ? [
      {
        text: second.text,
        color: lerpColor(first.textColor, second.textColor, amount),
        opacity: 1
      }
    ] : [
      { text: first.text, color: first.textColor, opacity: 1 - amount },
      { text: second.text, color: second.textColor, opacity: amount }
    ];
    return {
      key: second.key,
      x,
      y,
      opacity: 1,
      points,
      scale: lerp2(first.scale ?? 1, second.scale ?? 1, amount),
      fill: lerpColor(first.fill, second.fill, amount),
      fillOpacity: lerp2(first.hollow ? 0 : 1, second.hollow ? 0 : 1, amount),
      border: lerpColor(first.border, second.border, amount),
      borderOpacity: lerp2(first.borderOpacity, second.borderOpacity, amount),
      role: amount < 0.5 ? first.role : second.role,
      texts,
      active: amount < 0.5 ? first.active : second.active,
      control: amount < 0.5 ? first.control : second.control,
      label: second.label,
      labelOpacity: first.label === second.label ? 1 : amount,
      ...first.label === second.label ? {} : { captions: [
        ...first.label === "" ? [] : [{ text: first.label, opacity: 1 - amount }],
        ...second.label === "" ? [] : [{ text: second.label, opacity: amount }]
      ] },
      name: second.name ?? second.text
    };
  }
  function slotDepth(slot, byKey) {
    let depth = 0;
    let current = slot.parent ?? null;
    while (current !== null && depth <= byKey.size) {
      depth += 1;
      current = byKey.get(current)?.parent ?? null;
    }
    return depth;
  }
  function under(slot, rootKey, byKey) {
    let current = slot.key;
    let steps = 0;
    while (current !== null && current !== rootKey && steps <= byKey.size) {
      steps += 1;
      current = byKey.get(current)?.parent ?? null;
    }
    return current === rootKey;
  }
  function departing(slot, amount) {
    return {
      ...single(slot, leaving(amount)),
      active: false,
      control: slot.control
    };
  }
  function merge(slot, anchor, amount, travel) {
    const placement = single(slot, leaving(amount));
    placement.x = lerp2(slot.x, anchor.x, departed(travel));
    placement.y = lerp2(slot.y, anchor.y, departed(travel));
    placement.active = false;
    placement.control = slot.control;
    return placement;
  }
  function absorb(slot, anchor, amount, travel) {
    const placement = merge(slot, anchor, amount, travel);
    const scale = shrinking(amount);
    placement.points = slot.points.map(([x, y]) => [x * scale, y * scale]);
    return placement;
  }
  function lightStored(placement, slot, beat) {
    const palette = slot.unfaded;
    if (beat === 0 || palette === void 0)
      return;
    placement.fill = lerpColor(placement.fill, palette.fill, beat);
    placement.border = lerpColor(placement.border, palette.border, beat);
    placement.borderOpacity = lerp2(placement.borderOpacity, palette.borderOpacity, beat);
    placement.texts = placement.texts.map((ink) => ({ ...ink, color: lerpColor(ink.color, palette.textColor, beat) }));
  }
  function unfold(slot, origin, amount, travel) {
    const placement = single(slot, appearing(amount));
    placement.x = lerp2(origin.x, slot.x, arrived(travel));
    placement.y = lerp2(origin.y, slot.y, arrived(travel));
    return placement;
  }
  function emerge(slot, origin, amount, travel) {
    const placement = unfold(slot, origin, amount, travel);
    const scale = growing(amount);
    placement.points = slot.points.map(([x, y]) => [x * scale, y * scale]);
    return placement;
  }
  function activationStrength(amount) {
    const phase = amount * 1.7;
    return phase <= 0 || phase >= 1 ? 0 : Math.sin(Math.PI * phase);
  }
  function activationRedex(first, used, targets, amount, drawn2, lit2 = []) {
    const opacity = activationStrength(amount);
    if (opacity <= 0)
      return null;
    const byKey = new Map(first.slots.map((slot) => [slot.key, slot]));
    const roots = lit2.filter((key2) => byKey.has(key2));
    if (roots.length === 0) {
      let root2 = null;
      let depth = Infinity;
      for (const slot of first.slots) {
        const target = targets.get(slot.key);
        const changed = !used.has(slot.key) || target !== void 0 && target.text !== slot.text;
        const candidate = slotDepth(slot, byKey);
        if (changed && candidate < depth) {
          depth = candidate;
          root2 = slot;
        }
      }
      if (root2 === null)
        return null;
      roots.push(root2.key);
    }
    return {
      opacity,
      shapes: first.slots.filter((slot) => roots.some((root2) => under(slot, root2, byKey)) && (drawn2.get(slot.key)?.opacity ?? 1) > 0).map((slot) => {
        const at = drawn2.get(slot.key);
        return at === void 0 ? { key: slot.key, x: slot.x, y: slot.y, points: slot.points, color: slot.fill, strength: 1 } : { key: slot.key, x: at.x, y: at.y, points: at.points, color: slot.fill, strength: at.opacity };
      })
    };
  }
  function captureGlows(first, placements, drawn2) {
    const shapes = [];
    for (const placement of placements) {
      if (placement.captures === void 0)
        continue;
      const strength = Math.sin(Math.PI * placement.progress) * placement.opacity;
      if (strength <= 0)
        continue;
      const [cell, scope] = placement.captures;
      for (const slot of first.slots) {
        const at = slot.at ?? [];
        if (slot.cell !== cell || at.length < scope.length || !scope.every((step, depth) => at[depth] === step))
          continue;
        const node = drawn2.get(slot.key);
        if (node === void 0 || node.opacity <= 0)
          continue;
        shapes.push({ key: JSON.stringify([placement.sourceKey, placement.targetKey, slot.key]), x: node.x, y: node.y, points: node.points, color: slot.fill, strength: strength * node.opacity });
      }
    }
    return shapes;
  }
  function interpolate2(first, second, amount, motion = DEFAULT_SUBSTITUTION_MOTION, travel = amount, grid) {
    const bindingAmount = amount;
    const transfer = second.substitutions.some((record) => record.phase === "transfer" && record.drawing);
    if (transfer) {
      amount = Math.min(1, amount * 3);
      travel = amount;
    }
    const viewport = {
      panX: lerp2(first.viewport.panX, second.viewport.panX, amount),
      panY: lerp2(first.viewport.panY, second.viewport.panY, amount),
      scale: lerp2(first.viewport.scale, second.viewport.scale, amount)
    };
    const firstByKey = new Map(first.slots.map((slot) => [slot.key, slot]));
    const secondByKey = new Map(second.slots.map((slot) => [slot.key, slot]));
    const used = /* @__PURE__ */ new Set();
    const matches = /* @__PURE__ */ new Map();
    const sourceHandoffs = /* @__PURE__ */ new Map();
    for (const record of second.substitutions) {
      if (record.phase === "source" && record.sourceKey !== "" && record.drawing === void 0) {
        sourceHandoffs.set(record.sourceKey, record);
      }
    }
    const byCell = /* @__PURE__ */ new Map();
    for (const slot of first.slots) {
      const cells = byCell.get(slot.cell ?? "") ?? /* @__PURE__ */ new Map();
      cells.set((slot.at ?? []).join(), slot);
      byCell.set(slot.cell ?? "", cells);
    }
    const roots = new Map(second.slots.filter((slot) => (slot.at ?? []).length === 0).map((slot) => [slot.cell, slot]));
    const births = new Map(bagCopies(second.bag).map((one2) => [one2.cell, one2]));
    const fired = new Set(second.bag?.fired?.map((one2) => one2.cell));
    const copies = /* @__PURE__ */ new Map();
    const copiedSources = /* @__PURE__ */ new Set();
    for (const slot of second.slots) {
      if (firstByKey.has(slot.key))
        continue;
      const birth = births.get(slot.cell ?? "");
      if (birth === void 0)
        continue;
      const source = byCell.get(birth.from), root2 = source?.get("");
      const into2 = roots.get(slot.cell);
      if (source === void 0 || root2 === void 0 || into2 === void 0)
        continue;
      const stood = source.get((slot.at ?? []).join());
      if (stood === void 0)
        continue;
      copies.set(slot.key, { source: stood, root: root2, into: into2 });
      if (!secondByKey.has(stood.key)) {
        used.add(stood.key);
        copiedSources.add(stood.key);
      }
    }
    const available = (previous) => !used.has(previous.key) && sourceHandoffs.get(previous.key)?.value !== previous.text;
    const retain = (slot, previous) => {
      matches.set(slot.key, previous);
      used.add(previous.key);
    };
    for (const slot of second.slots) {
      if (copies.has(slot.key))
        continue;
      const previous = firstByKey.get(slot.key);
      if (previous !== void 0 && available(previous)) {
        retain(slot, previous);
      }
    }
    const children = /* @__PURE__ */ new Map();
    for (const slot of second.slots) {
      const parent = slot.parent ?? null;
      const siblings = children.get(parent) ?? [];
      siblings.push(slot);
      children.set(parent, siblings);
    }
    const groups = /* @__PURE__ */ new Map();
    const promotedRoots = new Set((second.promotions ?? []).map((one2) => one2.value));
    const rising = /* @__PURE__ */ new Map();
    const queue = [...children.get(null) ?? []];
    for (let index = 0; index < queue.length; index++) {
      const slot = queue[index];
      const old = matches.get(slot.key);
      const rise = promotedRoots.has(slot.key) ? slot.key : rising.get(slot.parent ?? "");
      if (rise !== void 0 && old !== void 0)
        rising.set(slot.key, rise);
      const inherited = groups.get(slot.parent ?? "");
      if (inherited !== void 0)
        groups.set(slot.key, inherited);
      else if (old?.parent != null && !used.has(old.parent) && firstByKey.has(old.parent))
        groups.set(slot.key, slot.key);
      for (const child of children.get(slot.key) ?? [])
        queue.push(child);
    }
    const afterDeparture = (value) => Math.max(0, (value - DEPARTURE) / (1 - DEPARTURE));
    const phase = (key2) => groups.has(key2) && !rising.has(key2) ? afterDeparture(amount) : amount;
    const promotedTravel = amount <= DEPARTURE ? 0 : afterDeparture(amount) * travel / amount;
    const bows = /* @__PURE__ */ new Map();
    for (const slot of queue) {
      const old = matches.get(slot.key);
      if (old === void 0 || groups.has(slot.key))
        continue;
      const parent = slot.parent ?? null;
      const parentWas = parent === null ? void 0 : matches.get(parent);
      const kept = parent !== null && parentWas !== void 0 && old.parent === parentWas.key && !groups.has(parent);
      bows.set(slot.key, kept ? bows.get(parent) ?? parent : slot.key);
    }
    const bySecond = /* @__PURE__ */ new Map();
    const byFirst = /* @__PURE__ */ new Map();
    const handoffs = outgoingSubstitutionTargets(first.substitutions, second.substitutions);
    const nodes = [];
    const emerges = first.emerges ?? {};
    const depth = (key2) => secondByKey.get(key2)?.at?.length ?? Infinity;
    const shallowest = /* @__PURE__ */ new Map();
    for (const [arriving, origin] of Object.entries(emerges)) {
      if (!secondByKey.has(arriving))
        continue;
      const standing = shallowest.get(origin);
      if (standing === void 0 || depth(arriving) < depth(standing) || depth(arriving) === depth(standing) && byCodePoint(arriving, standing) < 0) {
        shallowest.set(origin, arriving);
      }
    }
    const promotedRedexes = (second.promotions ?? []).map((one2) => one2.redex);
    const turningFrom = /* @__PURE__ */ new Map();
    const turnsInto = /* @__PURE__ */ new Map();
    for (const [origin, arriving] of shallowest) {
      const root2 = firstByKey.get(origin);
      if (root2 === void 0 || secondByKey.has(origin) || used.has(origin) || sourceHandoffs.has(origin) || matches.has(arriving) || copies.has(arriving) || promotedRedexes.some((redex) => under(root2, redex, firstByKey)))
        continue;
      turningFrom.set(arriving, root2);
      turnsInto.set(origin, arriving);
    }
    for (const slot of second.slots) {
      const copy = copies.get(slot.key);
      if (copy !== void 0) {
        const firing = fired.has(slot.cell ?? ""), moved2 = firing ? firingTravel(amount) : travel;
        const source = firing ? { ...copy.source, ...copy.source.unfaded } : copy.source;
        const placement2 = morph(source, slot, firing ? moved2 : amount, moved2);
        if (firing)
          placement2.opacity = Math.min(1, amount * 2);
        const [x, y] = arc(copy.root, copy.into, moved2);
        placement2.x = x + lerp2(copy.source.x - copy.root.x, slot.x - copy.into.x, moved2);
        placement2.y = y + lerp2(copy.source.y - copy.root.y, slot.y - copy.into.y, moved2);
        bySecond.set(slot.key, placement2);
        if (!secondByKey.has(copy.source.key) && !byFirst.has(copy.source.key))
          byFirst.set(copy.source.key, placement2);
        nodes.push(placement2);
        continue;
      }
      const previous = matches.get(slot.key);
      const standing = previous === void 0 ? firstByKey.get(slot.key) : void 0;
      const handing = standing === void 0 ? void 0 : sourceHandoffs.get(standing.key);
      if (standing !== void 0 && handing !== void 0 && handing.value === standing.text) {
        const placement2 = sourceHandoff(standing, handing, amount);
        used.add(standing.key);
        bySecond.set(slot.key, placement2);
        byFirst.set(standing.key, placement2);
        nodes.push(placement2);
        continue;
      }
      const origin = previous !== void 0 ? void 0 : firstByKey.get(emerges[slot.key] ?? "\0");
      const turning = previous === void 0 ? turningFrom.get(slot.key) : void 0;
      const placement = previous !== void 0 ? morph(previous, slot, phase(slot.key), groups.has(slot.key) && !rising.has(slot.key) ? promotedTravel : travel) : turning !== void 0 ? morph(turning, slot, amount, travel) : origin !== void 0 ? (turnsInto.has(origin.key) ? unfold : emerge)(slot, origin, amount, travel) : single(slot, amount);
      if (turning !== void 0) {
        used.add(turning.key);
        byFirst.set(turning.key, placement);
      }
      const group = rising.get(slot.key) ?? groups.get(slot.key);
      if (previous !== void 0 && group !== void 0) {
        const root2 = secondByKey.get(group);
        const was2 = matches.get(group);
        const distance = rising.has(slot.key) ? travel : promotedTravel;
        const [x, y] = arc(was2, root2, distance);
        placement.x = x + lerp2(previous.x - was2.x, slot.x - root2.x, distance);
        placement.y = y + lerp2(previous.y - was2.y, slot.y - root2.y, distance);
        if (rising.has(slot.key)) {
          placement.points = previous.points;
          placement.scale = previous.scale ?? 1;
        }
      } else if (previous !== void 0) {
        const bow = bows.get(slot.key);
        if (bow !== void 0 && bow !== slot.key) {
          const root2 = secondByKey.get(bow);
          const was2 = matches.get(bow);
          const [x, y] = arc(was2, root2, travel);
          placement.x = x + lerp2(previous.x - was2.x, slot.x - root2.x, travel);
          placement.y = y + lerp2(previous.y - was2.y, slot.y - root2.y, travel);
        }
      }
      const obsolete = handoffs.get(slot.key);
      if (previous !== void 0 && previous.text === obsolete) {
        placement.texts = placement.texts.filter((text2) => text2.text !== obsolete);
      }
      bySecond.set(slot.key, placement);
      if (previous !== void 0)
        byFirst.set(previous.key, placement);
      nodes.push(placement);
    }
    const replacements = /* @__PURE__ */ new Map();
    for (const [origin, arriving] of shallowest) {
      replacements.set(origin, bySecond.get(arriving));
    }
    const anchor = (slot) => {
      let current = slot;
      let steps = 0;
      while (current !== void 0 && steps <= firstByKey.size) {
        if (turnsInto.has(current.key))
          return byFirst.get(current.key) ?? null;
        const replacement = replacements.get(current.key);
        if (replacement !== void 0) {
          const promoted = firstByKey.get(replacement.key);
          if (promoted === void 0 || promoted.key === current.key || !under(promoted, current.key, firstByKey))
            return single(current, 1);
          if (current.parent == null)
            return single(current, 1);
        }
        if (used.has(current.key))
          return byFirst.get(current.key) ?? null;
        const parentKey = current.parent ?? null;
        current = parentKey === null ? void 0 : firstByKey.get(parentKey);
        steps += 1;
      }
      return null;
    };
    const retiring = /* @__PURE__ */ new Map();
    for (const promotion of second.promotions ?? []) {
      const target = secondByKey.get(promotion.value);
      const call = firstByKey.get(promotion.redex);
      if (target === void 0 || call === void 0 || !matches.has(target.key))
        continue;
      const placement = { ...morph(call, target, amount, travel), key: call.key, opacity: 1 - amount };
      for (const slot of first.slots) {
        if (!used.has(slot.key) && under(slot, promotion.redex, firstByKey))
          retiring.set(slot.key, { call, placement });
      }
    }
    const absorbedInto = /* @__PURE__ */ new Map();
    for (const slot of first.slots) {
      if (used.has(slot.key))
        continue;
      const handoff = sourceHandoffs.get(slot.key);
      if (handoff !== void 0 && handoff.value === slot.text) {
        const placement2 = sourceHandoff(slot, handoff, amount);
        byFirst.set(slot.key, placement2);
        nodes.push(placement2);
        continue;
      }
      const settled2 = retiring.get(slot.key);
      const target = settled2 === void 0 ? anchor(slot) : null;
      const placement = settled2 !== void 0 ? settled2.call.key === slot.key ? settled2.placement : merge(slot, settled2.placement, amount, travel) : target === null ? departing(slot, amount) : (turningFrom.has(target.key) ? merge : absorb)(slot, target, amount, travel);
      const into2 = settled2 !== void 0 ? settled2.call.key : target?.key;
      if (into2 !== void 0 && into2 !== slot.key)
        absorbedInto.set(slot.key, into2);
      byFirst.set(slot.key, placement);
      nodes.push(placement);
    }
    const unmasked = /* @__PURE__ */ new Map();
    const hide = (node, share) => {
      if (!unmasked.has(node.key))
        unmasked.set(node.key, node.opacity);
      node.opacity *= share;
    };
    const substitutions = interpolateSubstitutions(first.substitutions, second.substitutions, bindingAmount, motion, true);
    const earlier2 = (grid?.earlier ?? []).map((at) => new Map(interpolateSubstitutions(first.substitutions, second.substitutions, at, motion, true).map((one2) => [routeKey(one2), one2])));
    const motions = bagMotion(first.bag, second.bag, bindingAmount);
    const moving = new Map(motions.map((one2) => [one2.cell, one2]));
    const slots = new Map([...first.slots, ...second.slots].map((slot) => [slot.key, slot]));
    const units = /* @__PURE__ */ new Map();
    for (const slot of [...first.slots, ...second.slots]) {
      if ((slot.at ?? []).length === 0 && slot.cell !== void 0)
        units.set(slot.cell, NODE_H * (slot.scale ?? 1));
    }
    for (const node of nodes) {
      const cell = slots.get(node.key)?.cell;
      if (cell !== void 0)
        node.y -= (moving.get(cell)?.lift ?? 0) * (units.get(cell) ?? NODE_H);
    }
    const here = new Map(nodes.map((node) => [node.key, node]));
    const holeOf = (key2) => {
      const hole = first.slots.find((slot) => slot.key === key2);
      if (hole === void 0)
        return here.has(key2) ? [here.get(key2)] : [];
      return first.slots.filter((slot) => slot.key === key2 || slot.cell === hole.cell && beneath(slot.at ?? [], hole.at ?? [])).flatMap((slot) => here.get(slot.key) ?? []);
    };
    const openedBy = (placement) => {
      const hole = first.slots.find((slot) => slot.key === placement.targetKey);
      if (hole === void 0 || placement.drawing === void 0)
        return holeOf(placement.targetKey);
      const lands = new Map(placement.drawing.target.ink.flatMap((ink) => ink.kind === "text" ? [[ink.key, ink.text]] : []));
      const depth2 = (hole.at ?? []).length;
      return first.slots.filter((slot) => slot.key === hole.key || slot.cell === hole.cell && beneath(slot.at ?? [], hole.at ?? [])).filter((slot) => lands.get(`t:${(slot.at ?? []).slice(depth2).join(".")}`) !== slot.text).flatMap((slot) => here.get(slot.key) ?? []);
    };
    const landedAt = (record) => {
      if (record.targetPath === void 0)
        return void 0;
      const landingCell = record.landingCell ?? record.into;
      const roots2 = spanPaths(record.landingPath ?? record.targetPath, record.landingRun).map((one2) => one2.join());
      const landed = second.slots.filter((slot) => slot.cell === landingCell && roots2.includes((slot.at ?? []).join())).flatMap((slot) => here.get(slot.key) ?? []);
      if (landed.length === 0 || landed.length !== roots2.length)
        return void 0;
      const xs = landed.map((node) => node.x);
      return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: landed.reduce((sum, node) => sum + node.y, 0) / landed.length };
    };
    const runsLanded = new Map(second.substitutions.length > 0 ? [] : first.substitutions.flatMap((record) => {
      if (record.landingRun === void 0)
        return [];
      const at = landedAt(record);
      return at === void 0 ? [] : [[record.targetKey, at]];
    }));
    for (const placement of substitutions) {
      if (!placement.drawing)
        continue;
      const source = runsLanded.get(placement.sourceKey) ?? here.get(placement.sourceKey), target = here.get(placement.targetKey);
      if (source)
        Object.assign(placement, { originX: source.x, originY: source.y });
      if (target)
        Object.assign(placement, { targetX: target.x, targetY: target.y });
      if (transfer && target) {
        const back = earlier2.map((routes) => {
          const then = routes.get(routeKey(placement));
          return then === void 0 || tokenOpacityOf(then) <= 0 ? null : then.progress;
        });
        for (const node of openedBy(placement))
          hide(node, 1 - opened({ ...placement, earlier: back }, nodeBounds(node), void 0, grid?.left));
      }
      if (second.substitutions.length === 0) {
        for (const node of openedBy(placement))
          if (!secondByKey.has(node.key))
            hide(node, 0);
        const record = first.substitutions.find((record2) => record2.targetKey === placement.targetKey && record2.sourceKey === placement.sourceKey);
        if (record?.targetPath === void 0)
          continue;
        const landingCell = record.landingCell ?? record.into;
        const landingPath = record.landingPath ?? record.targetPath;
        const landed = landedAt(record);
        if (landed !== void 0)
          Object.assign(placement, { targetX: landed.x, targetY: landed.y });
        const { landed: risen, copy } = handover(bindingAmount);
        Object.assign(placement, { tokenOpacity: copy });
        for (const slot of second.slots) {
          if (slot.cell !== landingCell || !beneathSpan(slot.at ?? [], [], landingPath, record.landingRun))
            continue;
          const node = here.get(slot.key);
          if (node === void 0)
            continue;
          if (firstByKey.get(slot.key)?.text === slot.text)
            continue;
          Object.assign(node, single(slot, 1), { x: node.x, y: node.y });
          hide(node, risen);
        }
      }
    }
    const lights = firingLights(first.bag, second.bag, bindingAmount);
    if (lights.size > 0) {
      const foreground = /* @__PURE__ */ new Set([
        ...[...first.slots, ...second.slots].filter((slot) => slot.active).map((slot) => slot.cell),
        ...[...first.bag?.fired ?? [], ...second.bag?.fired ?? []].map((copy) => copy.cell)
      ]);
      for (const node of nodes) {
        const slot = slots.get(node.key);
        if (slot !== void 0)
          lightStored(node, slot, lights.get(slot.cell ?? "") ?? 0);
        node.paintLayer = foreground.has(slot?.cell) ? 2 : lights.has(slot?.cell ?? "") ? 1 : 0;
      }
    }
    const shapes = /* @__PURE__ */ new Map();
    for (const node of nodes) {
      const slot = slots.get(node.key), cell = slot?.cell;
      if (cell === void 0 || !moving.has(cell))
        continue;
      const held = shapes.get(cell) ?? [];
      held.push({
        key: node.key,
        at: slot?.at ?? [],
        surface: true,
        opacity: node.opacity,
        path: `M${node.points.map(([x, y]) => `${number2(x)} ${number2(y)}`).join("L")}Z`,
        x: node.x,
        y: node.y,
        bounds: nodeBounds(node)
      });
      shapes.set(cell, held);
    }
    const bag = motions.flatMap((one2) => {
      const ink = shapes.get(one2.cell);
      return ink === void 0 ? [] : [{ ...one2, shapes: ink, unit: units.get(one2.cell) ?? NODE_H }];
    });
    const edges = [];
    const firstEdges = new Map(first.edges.map((edge) => [edge.key, edge]));
    const retained = /* @__PURE__ */ new Set();
    const heldOf = (edge) => edge?.held === true ? 1 : 0;
    const line2 = (a, b, colorA, colorB, presence, held, covers = []) => {
      const opacity = Math.min(a.strength, b.opacity, presence);
      if (opacity <= 0)
        return;
      const clipped = clipCoveredLine(a, b, covers);
      if (clipped === null)
        return;
      const [x1, y1, x2, y2] = clipped.ends;
      edges.push({
        into: clipped.cover === void 0 ? b.key : covers[clipped.cover].key,
        colorA,
        colorB,
        x1,
        y1,
        x2,
        y2,
        opacity,
        ...b.paintLayer === void 0 ? {} : { paintLayer: b.paintLayer },
        ...held > 0 ? { held } : {}
      });
    };
    const edgeColor = (before, edge, moved2, end) => {
      const blend = (from, to) => before === edge ? to : lerpColor(from, to, moved2);
      const resting = blend(before[end], edge[end]);
      const light = lights.get(slots.get(edge.a)?.cell ?? "") ?? 0;
      if (light === 0 || edge.unfaded === void 0)
        return resting;
      return lerpColor(resting, blend(before.unfaded?.[end] ?? before[end], edge.unfaded[end]), light);
    };
    const push = (edge, a, b, presence, held) => {
      if (a === void 0 || b === void 0)
        return;
      const joining = unmasked.has(a.key) !== unmasked.has(b.key);
      const strength = (node) => joining ? unmasked.get(node.key) ?? node.opacity : node.opacity;
      line2({ x: a.x, y: a.y, strength: strength(a), points: a.points }, { ...b, opacity: strength(b) }, edgeColor(edge, edge, 1, "colorA"), edgeColor(edge, edge, 1, "colorB"), presence, held);
    };
    const into = (frame2) => {
      const found = /* @__PURE__ */ new Map();
      for (const edge of frame2.edges)
        found.set(edge.b, found.has(edge.b) ? null : edge);
      return found;
    };
    const intoFirst = into(first);
    const intoSecond = into(second);
    for (const edge of second.edges) {
      const origin = emerges[edge.b];
      const replacement = origin !== void 0 && !secondByKey.has(origin) && !firstByKey.has(edge.b) && shallowest.get(origin) === edge.b ? origin : void 0;
      const same = firstEdges.get(edge.key);
      const before = same ?? intoFirst.get(replacement ?? edge.b);
      const child = bySecond.get(edge.b);
      const was2 = before == null ? void 0 : byFirst.get(before.a);
      const now2 = bySecond.get(edge.a);
      if (before != null && (same !== void 0 || intoSecond.get(edge.b) === edge) && child !== void 0 && (replacement !== void 0 || byFirst.get(before.b) === child) && was2 !== void 0 && now2 !== void 0 && !retained.has(before.key)) {
        retained.add(before.key);
        const moved2 = phase(edge.b);
        const joining = unmasked.has(now2.key) !== unmasked.has(child.key);
        const strength = (node) => {
          const original = unmasked.get(node.key);
          return joining || original === void 0 ? 1 : original === 0 ? 0 : node.opacity / original;
        };
        const oldChild = replacement === void 0 ? void 0 : byFirst.get(replacement);
        line2({
          x: lerp2(was2.x, now2.x, moved2),
          y: lerp2(was2.y, now2.y, moved2),
          strength: lerp2(strength(was2), strength(now2), moved2),
          // Both outlines are sampled at the same angles, so the end the line
          // leaves morphs point for point from the old parent's to the new's.
          points: was2 === now2 ? now2.points : was2.points.map(([x, y], index) => {
            const [toX, toY] = now2.points[index] ?? [x, y];
            return [lerp2(x, toX, moved2), lerp2(y, toY, moved2)];
          })
        }, { ...child, opacity: strength(child) }, edgeColor(before, edge, moved2, "colorA"), edgeColor(before, edge, moved2, "colorB"), 1, lerp2(heldOf(before), heldOf(edge), moved2), oldChild === void 0 || oldChild.opacity <= 0.02 ? [] : [oldChild]);
        continue;
      }
      push(edge, bySecond.get(edge.a), child, copies.has(edge.a) && copies.has(edge.b) ? 1 : Math.min(phase(edge.a), phase(edge.b)), heldOf(edge));
    }
    for (const edge of first.edges) {
      if (copiedSources.has(edge.a) && copiedSources.has(edge.b))
        continue;
      if (!retained.has(edge.key)) {
        push(edge, byFirst.get(edge.a), byFirst.get(edge.b), 1 - amount, heldOf(edge));
      }
    }
    const parents = { ...first.containment?.parents, ...second.containment?.parents };
    const holding2 = (key2) => {
      const chain = [];
      for (let at = key2; at !== void 0 && !chain.includes(at); at = parents[at])
        chain.push(at);
      return chain;
    };
    const was = holders(first), now = holders(second);
    for (const [key2, copy] of copies)
      was[key2] ??= was[copy.source.key];
    const ownership2 = { ...was, ...now };
    for (const key2 of Object.keys(was)) {
      if (now[key2] === void 0 || now[key2] === was[key2])
        continue;
      const before = new Set(holding2(was[key2]));
      ownership2[key2] = holding2(now[key2]).find((box3) => before.has(box3));
    }
    const waiting = /* @__PURE__ */ new Map();
    for (const slot of first.slots) {
      if (used.has(slot.key))
        continue;
      const handoff = sourceHandoffs.get(slot.key);
      if (handoff !== void 0 && handoff.value === slot.text)
        continue;
      for (const box3 of holding2(was[slot.key]))
        waiting.set(box3, retiring.has(slot.key) ? travel : promotedTravel);
    }
    const regions = interpolateRegions(first.regions, second.regions, amount, travel, waiting);
    const bounds = nodes.map((node) => {
      let left = node.x, top = node.y, right = node.x, bottom = node.y;
      for (const [x, y] of node.points) {
        left = Math.min(left, node.x + x);
        right = Math.max(right, node.x + x);
        top = Math.min(top, node.y + y);
        bottom = Math.max(bottom, node.y + y);
      }
      return [ownership2[node.key], [left, top, right, bottom], node.opacity];
    });
    const fitted2 = fitRegions(regions, parents, bounds, false);
    const stage2 = first.stage ?? second.stage ?? DEFAULT_STAGE;
    const tray = interpolateTray(first.tray ?? null, second.tray ?? null, amount, travel);
    const drawn2 = nodes.filter((node) => node.opacity > 0);
    const built = new Map(drawn2.map((node, index) => [node.key, index]));
    const placeOf = (node, index) => {
      const into2 = absorbedInto.get(node.key);
      const anchorAt = into2 === void 0 ? void 0 : built.get(into2);
      return anchorAt === void 0 ? index : anchorAt - 0.5;
    };
    const callOf = new Map((second.promotions ?? []).map((one2) => [one2.value, one2.redex]));
    const layerOf = (node) => {
      const root2 = rising.get(node.key);
      const call = root2 === void 0 ? void 0 : byFirst.get(callOf.get(root2) ?? "");
      return call === void 0 ? paintLayer(node) : Math.max(paintLayer(node), paintLayer(call));
    };
    return {
      // Paint layers put stored ink, then a held firing source, then the active
      // expression; within a layer a promoted value paints above its retiring
      // call, an absorbed node paints beneath the node it enters, and otherwise
      // nodes keep their construction order.
      nodes: drawn2.map((node, index) => [node, index, placeOf(node, index)]).sort((left, right) => layerOf(left[0]) - layerOf(right[0]) || Number(rising.has(left[0].key)) - Number(rising.has(right[0].key)) || left[2] - right[2] || left[1] - right[1]).map(([node]) => node),
      edges,
      viewport,
      // One size for the whole run, so it is carried rather than blended.
      stage: stage2,
      substitutions,
      redex: activationRedex(first, used, secondByKey, amount, byFirst, second.lit),
      captures: captureGlows(first, substitutions, byFirst),
      tray,
      regions: fitted2,
      ...bag.length === 0 ? {} : { bag }
    };
  }
  function interpolateRegions(first, second, amount, travel = amount, waiting = /* @__PURE__ */ new Map()) {
    const previous = new Map((first ?? []).map((region) => [region.key, region]));
    const following = new Set((second ?? []).map((region) => region.key));
    const output = [];
    for (const region of second ?? []) {
      const was = previous.get(region.key);
      if (was === void 0) {
        output.push({ ...region, opacity: amount });
        continue;
      }
      const clock2 = waiting.get(region.key) ?? travel;
      output.push({
        ...region,
        x: lerp2(was.x, region.x, clock2),
        y: lerp2(was.y, region.y, clock2),
        width: lerp2(was.width, region.width, clock2),
        height: lerp2(was.height, region.height, clock2),
        opacity: 1
      });
    }
    for (const region of first ?? []) {
      if (!following.has(region.key))
        output.push({ ...region, opacity: 1 - amount });
    }
    return output;
  }
  function interpolateTray(first, second, amount, travel = amount) {
    if (second === null)
      return first === null ? null : { ...first, opacity: (first.opacity ?? 1) * (1 - amount) };
    const settled2 = amount >= 0.999;
    const previous = new Map((first?.items ?? []).map((item) => [item.key, item]));
    const items = [];
    for (const item of second.items) {
      const was = previous.get(item.key);
      if (was !== void 0) {
        items.push({
          ...item,
          x: lerp2(was.x, item.x, travel),
          y: lerp2(was.y, item.y, travel),
          opacity: 1
        });
        continue;
      }
      if (settled2 || item.originX === void 0) {
        items.push({ ...item, opacity: settled2 ? 1 : amount });
        continue;
      }
      items.push({
        ...item,
        x: lerp2(item.originX, item.x, travel),
        y: lerp2(item.originY, item.y, travel),
        opacity: Math.min(1, amount * 1.6)
      });
    }
    return { ...second, items, opacity: lerp2(first === null ? 0 : first.opacity ?? 1, second.opacity ?? 1, amount) };
  }
  function number2(value) {
    const rounded = Math.round(value * 1e3) / 1e3;
    return Number.isInteger(rounded) ? String(rounded) : String(rounded);
  }
  function pointsAttr2(points) {
    return points.map(([x, y]) => `${number2(x)},${number2(y)}`).join(" ");
  }
  var DEFAULT_STAGE = { width: 800, height: 440 };
  function telling(node) {
    const full = node.name ?? "";
    const drawn2 = node.texts[0]?.text ?? "";
    return full !== "" && full !== drawn2 ? full : "";
  }
  function edgeSvg(edge) {
    const held = edge.held ?? 0;
    const length = Math.hypot(edge.x2 - edge.x1, edge.y2 - edge.y1);
    const dash = lerp2(HELD_PERIOD, HELD_DOT, held);
    const output = [];
    for (let index = 0; index < 8; index += 1) {
      const start2 = index / 8;
      const end = (index + 1) / 8;
      output.push(`<line ${inkKey("edge", edge.into, index)} x1="${number2(lerp2(edge.x1, edge.x2, start2))}" y1="${number2(lerp2(edge.y1, edge.y2, start2))}" x2="${number2(lerp2(edge.x1, edge.x2, end))}" y2="${number2(lerp2(edge.y1, edge.y2, end))}" stroke="${lerpColor(edge.colorA, edge.colorB, (index + 0.5) / 8)}" stroke-width="1.6" opacity="${number2(edge.opacity)}"` + (held > 0 ? ` stroke-dasharray="${number2(dash)} ${number2(HELD_PERIOD - dash)}" stroke-dashoffset="${number2(start2 * length)}"` : "") + "/>");
    }
    return output.join("");
  }
  function nodeSvg(node) {
    const output = [
      `<g class="mg-node mg-${node.role}" ${inkKey("node", node.key)} transform="translate(${number2(node.x)} ${number2(node.y)})" opacity="${number2(node.opacity)}">`
    ];
    const told = telling(node);
    if (told !== "")
      output.push(`<title>${escapeText(told)}</title>`);
    output.push(`<polygon points="${pointsAttr2(node.points)}" fill="${node.fill}" fill-opacity="${number2(node.fillOpacity)}" stroke="${node.border}" stroke-opacity="${number2(node.borderOpacity)}" stroke-width="1.6"/>`);
    const across = number2(labelX(node.points));
    for (const text2 of node.texts) {
      output.push(`<text ${inkKey("glyph", text2.text)} x="${across}" y="0" font-size="${number2(NODE_FONT * node.scale)}" fill="${text2.color}" opacity="${number2(text2.opacity)}" text-anchor="middle" dominant-baseline="central" ${faceAttributes(faceOf(node.role))}>${escapeText(text2.text)}</text>`);
    }
    for (const caption of node.captions ?? [{ text: node.label, opacity: node.labelOpacity }]) {
      if (caption.text === "" || caption.opacity <= 0)
        continue;
      const size = node.scale;
      const bottom = Math.max(...node.points.map(([, y]) => y));
      output.push(`<text class="mg-answer-label" ${inkKey("caption", caption.text)} x="0" y="${number2(bottom + 14 * size)}" font-size="${number2(11 * size)}" fill="#f87171" opacity="${number2(caption.opacity)}" text-anchor="middle" dominant-baseline="central" ${faceAttributes(PLAIN_FACE)}>${escapeText(caption.text)}</text>`);
    }
    output.push("</g>");
    return output.join("");
  }
  function litBorderSvg(node, glow2, glowWidth) {
    return `<polygon class="mg-lit-border" ${inkKey("binding-border", node.key)} points="${pointsAttr2(node.points)}" transform="translate(${number2(node.x)} ${number2(node.y)})" fill="none" stroke="#f2cc60" stroke-width="${number2(lerp2(1.6, glowWidth, glow2))}" stroke-linejoin="round" opacity="${number2(node.opacity * glow2)}"/>`;
  }
  function graphFrameSvg(frame2, width, height, background = CANVAS_BG, motion = DEFAULT_SUBSTITUTION_MOTION, activation = DEFAULT_ACTIVATION_GLOW, idPrefix = "") {
    return serialize(graphFrameMarkup(frame2, width, height, background, motion, activation, idPrefix));
  }
  function graphFrameMarkup(frame2, width, height, background = CANVAS_BG, motion = DEFAULT_SUBSTITUTION_MOTION, activation = DEFAULT_ACTIVATION_GLOW, idPrefix = "") {
    const glow2 = `${idPrefix}mg-activation-glow`;
    const viewport = frame2.viewport;
    const transform = `translate(${number2(viewport.panX)} ${number2(viewport.panY)}) scale(${number2(viewport.scale)})`;
    const stage2 = frame2.stage ?? DEFAULT_STAGE;
    const output = [];
    output.push(["regions", regionsSvg(frame2.regions)]);
    const bags = frame2.bag ?? [];
    const decoration = bagLayers(bags, idPrefix);
    const bagAt = new Map(bags.flatMap((one2) => one2.shapes.map((shape) => [shape.key, one2])));
    output.push(["bag-under", decoration.under]);
    if (frame2.redex !== null) {
      for (const shape of frame2.redex.shapes) {
        const strength = frame2.redex.opacity * activation.opacity * shape.strength;
        if (strength <= 0)
          continue;
        output.push([
          `activation:${shape.key}`,
          `<polygon class="mg-activation-silhouette" ${inkKey("activation", shape.key)} points="${pointsAttr2(shape.points)}" transform="translate(${number2(shape.x)} ${number2(shape.y)})" fill="${shape.color}" opacity="${number2(strength)}" filter="url(#${glow2})"/>`
        ]);
      }
    }
    for (const shape of frame2.captures) {
      const strength = activation.opacity * shape.strength;
      if (strength <= 0)
        continue;
      output.push([
        `capture:${shape.key}`,
        `<polygon class="mg-capture-silhouette" ${inkKey("capture", shape.key)} points="${pointsAttr2(shape.points)}" transform="translate(${number2(shape.x)} ${number2(shape.y)})" fill="${shape.color}" opacity="${number2(strength)}" filter="url(#${glow2})"/>`
      ]);
    }
    const drawnAt4 = new Map(frame2.nodes.map((node) => [node.key, node.points]));
    const bindings = substitutionLayers(frame2.substitutions, { motion, outlineAt: (key2) => drawnAt4.get(key2) });
    const substitutionTargets = /* @__PURE__ */ new Map();
    for (const placement of frame2.substitutions) {
      if (placement.targetKey !== "") {
        substitutionTargets.set(placement.targetKey, Math.max(substitutionTargets.get(placement.targetKey) ?? 0, placement.targetOpacity));
      }
    }
    const raised = frame2.nodes.some((node) => node.paintLayer !== void 0);
    const layers = new Map(frame2.nodes.map((node) => [node.key, raised ? paintLayer(node) : 0]));
    for (const layer of [0, 1, 2]) {
      for (const edge of frame2.edges)
        if ((edge.paintLayer ?? layers.get(edge.into) ?? 0) === layer && edge.colorA !== "")
          output.push([`edge:${edge.into}`, bagWrap(edgeSvg(edge), bagAt.get(edge.into))]);
      if (layer === 0 && bindings.lines !== "")
        output.push(["substitution-lines", `<g class="mg-substitution-lines">${bindings.lines}</g>`]);
      for (const node of frame2.nodes)
        if (layers.get(node.key) === layer)
          output.push([`node:${node.key}`, bagWrap(nodeSvg(node), bagAt.get(node.key))]);
    }
    output.push(["bag-over", decoration.over]);
    if (bindings.values !== "") {
      output.push(["substitutions", `<g class="mg-substitutions" aria-label="substitution motion">${bindings.values}</g>`]);
    }
    const lit2 = [];
    for (const node of frame2.nodes) {
      const glow3 = substitutionTargets.get(node.key) ?? 0;
      if (glow3 > 0)
        lit2.push(litBorderSvg(node, glow3, motion.targetStrokeWidth));
    }
    if (lit2.length > 0 || bindings.outlines !== "") {
      output.push(["binding-outlines", `<g class="mg-binding-outlines">${lit2.join("")}${bindings.outlines}</g>`]);
    }
    return {
      open: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${number2(stage2.width)} ${number2(stage2.height)}">`,
      children: keyed([
        ["defs", `<defs>${glowFilter(glow2, activation)}${frame2.bag?.length ? bagDefs(idPrefix) : ""}</defs>`],
        ["background", `<rect width="${number2(stage2.width)}" height="${number2(stage2.height)}" fill="${background}"/>`],
        ["camera", { open: `<g transform="${transform}">`, children: keyed(output), close: "</g>" }],
        ["tray", traySvg(frame2.tray, background)]
      ]),
      close: "</svg>"
    };
  }
  function glowFilter(id, activation) {
    return `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feMorphology in="SourceGraphic" operator="dilate" radius="${number2(activation.expansion)}" result="expanded"/><feGaussianBlur in="expanded" stdDeviation="${number2(activation.blur)}"/></filter>`;
  }
  function regionsSvg(regions) {
    const output = [];
    for (const region of regions ?? []) {
      const opacity = region.opacity ?? 1;
      if (opacity <= 0)
        continue;
      const style2 = REGION_STYLES[region.style] ?? REGION_STYLES["space"];
      if (style2 === void 0)
        continue;
      output.push(`<rect ${inkKey("region", region.key, "border")} x="${number2(region.x)}" y="${number2(region.y)}" width="${number2(region.width)}" height="${number2(region.height)}" rx="${number2(style2.radius)}" fill="none" stroke="${style2.stroke}" stroke-width="1.25" stroke-dasharray="${style2.dash}" stroke-opacity="${number2(style2.opacity * opacity)}"/>`);
      if (region.label === void 0 || region.label === "")
        continue;
      output.push(`<text ${inkKey("region", region.key, "label")} x="${number2(region.x + 12)}" y="${number2(region.y + 12)}" font-size="${region.style === "rule" ? 14 : 11}" fill="${style2.label}" text-anchor="start" dominant-baseline="central" ${faceAttributes(PLAIN_FACE)} opacity="${number2(style2.labelOpacity * opacity)}">${escapeText(region.label)}</text>`);
    }
    return output.join("");
  }
  function traySvg(tray, background) {
    if (tray === null)
      return "";
    const output = [
      `<g ${inkKey("belt")} opacity="${number2(tray.opacity ?? 1)}">`,
      `<rect x="${number2(tray.x)}" y="${number2(tray.y)}" width="${number2(tray.width)}" height="${number2(tray.height)}" rx="9" fill="${background}" fill-opacity="0.86" stroke="${TRAY_BORDER}" stroke-width="1"/>`
    ];
    for (let lane = 1; lane < Math.trunc(tray.lanes); lane += 1) {
      const y = tray.y + 7 + lane * tray.laneHeight;
      output.push(`<line x1="${number2(tray.x + 7)}" x2="${number2(tray.x + tray.width - 7)}" y1="${number2(y)}" y2="${number2(y)}" stroke="${TRAY_BORDER}" stroke-width="1" stroke-opacity="0.45" stroke-dasharray="3 4"/>`);
    }
    const note = tray.note ?? (tray.hidden > 0 ? `+${tray.hidden} earlier` : "");
    if (note !== "") {
      output.push(`<text x="${number2(tray.x + 5)}" y="${number2(tray.y - 4)}" font-size="9" fill="${TRAY_BORDER}" text-anchor="start" ${faceAttributes(PLAIN_FACE)}>${escapeText(note)}</text>`);
    }
    const height = tray.itemHeight;
    for (const item of tray.items) {
      const opacity = item.opacity ?? 1;
      if (opacity <= 0)
        continue;
      output.push(`<g ${inkKey("answer", item.key)} opacity="${number2(opacity)}"><rect x="${number2(item.x - item.width / 2)}" y="${number2(item.y - height / 2)}" width="${number2(item.width)}" height="${number2(height)}" rx="${number2(height / 2)}" fill="${ANSWER_COLOR}" stroke="${ANSWER_COLOR}"/><text class="mg-belt-answer" x="${number2(item.x)}" y="${number2(item.y)}" font-size="${number2(tray.fontSize ?? 12)}" fill="${CANVAS_BG}" text-anchor="middle" dominant-baseline="central" ${faceAttributes(faceOf(item.role))}>${escapeText(item.text)}</text></g>`);
    }
    return output.join("") + "</g>";
  }

  // build/src/rule-label.js
  function ruleLabel(firing) {
    return firing === void 0 ? "\u03C1" : `\u03C1${String(firing).replace(/\d/g, (digit) => "\u2070\xB9\xB2\xB3\u2074\u2075\u2076\u2077\u2078\u2079"[Number(digit)])}`;
  }

  // build/src/legend.js
  var MEANING = {
    operator: [0, "car-atom", "an operation the engine computes"],
    control: [0, "if", "a form that decides what is evaluated"],
    binder: [0, "let", "binds a pattern, then hands over its body"],
    parallel: [0, "hyperpose", "runs alternatives side by side"],
    join: [0, "collapse", "gathers alternatives into a list"],
    async: [0, "spawn", "starts work that answers later"],
    function: [0, "fact", "a name the program writes equations for"],
    symbol: [1, "pair", "a name nothing rewrites"],
    paren: [1, "( )", "a list whose first item is not a head"],
    number: [1, "42", "a number"],
    string: [1, '"hi"', "a string"],
    boolean: [1, "True", "a truth value"],
    variable: [1, "$x", "a hole a binding fills"],
    spaceref: [1, "&self", "a space, where atoms are stored"],
    at: [1, "@doc", "a name beginning with @"]
  };
  var LINES = [
    [0, "an argument evaluated before its form acts"],
    [1, "an argument its form takes as written"]
  ];
  var REGIONS = {
    rule: [ruleLabel(), "\u03C1: the rewrite rule applied here; a superscript counts repeated firings"],
    space: ["&self", "a space and the atoms stored in it"],
    state: ["&counter", "a state and the one value it holds, which a write replaces"],
    parallel: ["", "hyperpose's branches, running side by side"]
  };
  var KEY_ROW = 32;
  function widthOf(label) {
    return Math.max(MIN_W, textUnits(label) * CHAR_W + PAD_X);
  }
  function sample(role, label, left, y) {
    const width = widthOf(label);
    const style2 = ROLE_STYLES[role];
    const hollow = role === "variable";
    return {
      key: role,
      x: left + width / 2,
      y,
      opacity: 1,
      points: sampleShape(role, width, SHAPE_POINTS),
      scale: 1,
      fill: PALETTE[role].fill,
      fillOpacity: hollow ? 0 : 1,
      border: style2.border,
      borderOpacity: style2.borderOpacity,
      role,
      texts: [{ text: label, color: PALETTE[role].text, opacity: 1 }],
      active: false,
      control: false,
      label: "",
      labelOpacity: 0
    };
  }
  function roleEntry(role) {
    const [, label, meaning] = MEANING[role];
    return { width: widthOf(label), draw: (left, y) => nodeSvg(sample(role, label, left, y)), meaning };
  }
  var SPAN = 90;
  function lineEntry([held, meaning]) {
    return {
      width: SPAN,
      draw: (left, y) => edgeSvg({
        into: "",
        colorA: ROLE_STYLES.control.fill,
        colorB: PALETTE.number.fill,
        x1: left,
        y1: y,
        x2: left + SPAN,
        y2: y,
        opacity: 1,
        held
      }),
      meaning
    };
  }
  function regionEntry(style2) {
    const row = REGIONS[style2];
    if (row === void 0)
      throw new RangeError(`the key has no row for the region style ${style2}`);
    const [label, meaning] = row;
    return {
      width: SPAN,
      draw: (left, y) => regionsSvg([{ key: `key-${style2}`, style: style2, x: left, y: y - 12, width: SPAN, height: 24, label }]),
      meaning
    };
  }
  function bagEntry(kind, meaning) {
    return { width: SPAN, meaning, draw: (left, y) => {
      const words = kind === "near" ? ["a", "b"] : [kind === "born" ? "match" : "a"];
      const nodes = words.map((word, index) => {
        const node = sample("symbol", word, left + 12 + index * 38, y);
        return {
          ...node,
          scale: 0.6,
          x: left + 20 + index * 38,
          y: y - (kind === "born" ? 5 : 0),
          points: node.points.map(([x, y2]) => [x * 0.6, y2 * 0.6])
        };
      });
      const bag = {
        cell: `key-${kind}`,
        kind,
        strength: 1,
        lift: kind === "born" ? 0.32 : 0,
        shake: 0,
        ...kind === "query" ? { query: 1, at: [1] } : {},
        unit: 28 * 0.6,
        witnesses: kind === "near" ? [[1], [2]] : kind === "refused" ? [[1]] : [],
        shapes: nodes.map((node, index) => ({
          key: `${kind}-${index}`,
          at: [index + 1],
          surface: true,
          path: `M${node.points.map(([x, y2]) => `${x} ${y2}`).join("L")}Z`,
          x: node.x,
          y: node.y,
          bounds: [node.x - widthOf(words[index]) * 0.3, node.y - 8.4, node.x + widthOf(words[index]) * 0.3, node.y + 8.4]
        }))
      };
      const layers = bagLayers([bag], `key-${kind}-`);
      return `<defs>${bagDefs(`key-${kind}-`)}</defs>${layers.under}${nodes.map(nodeSvg).join("")}${layers.over}`;
    } };
  }
  var ROUTE = 116;
  var route = {
    width: ROUTE,
    draw: (left, y) => {
      const value = sample("number", "5", left, y);
      const hole = sample("variable", "$x", left + ROUTE - widthOf("$x"), y);
      const { lines, values } = substitutionLayers([{
        reveal: 1,
        prepare: 1,
        variable: "$x",
        value: "5",
        originX: value.x,
        originY: y,
        targetX: hole.x,
        targetY: y,
        targetKey: "",
        sourceKey: "",
        originWidth: widthOf("5"),
        targetWidth: widthOf("$x"),
        bend: 10,
        fill: PALETTE.number.fill,
        textColor: PALETTE.number.text,
        progress: 0.5,
        opacity: 1,
        tokenOpacity: 1,
        targetOpacity: 0,
        sourceHighlight: 0,
        role: "number",
        scale: 1,
        shape: null
      }]);
      return nodeSvg(value) + nodeSvg(hole) + lines + values;
    },
    meaning: "a value on its way to the hole it fills"
  };
  var lit = {
    width: widthOf("5"),
    draw: (left, y) => {
      const node = sample("number", "5", left, y);
      return nodeSvg(node) + litBorderSvg(node, 1, DEFAULT_SUBSTITUTION_MOTION.targetStrokeWidth);
    },
    meaning: "where a binding reads a value, and where it lands"
  };
  var glow = {
    width: widthOf("fact"),
    draw: (left, y) => {
      const node = sample("function", "fact", left, y);
      const id = "mg-key-glow";
      return `<defs>${glowFilter(id, DEFAULT_ACTIVATION_GLOW)}</defs><polygon points="${pointsAttr(node.points)}" transform="translate(${node.x.toFixed(3)} ${node.y.toFixed(3)})" fill="${node.fill}" opacity="${DEFAULT_ACTIVATION_GLOW.opacity}" filter="url(#${id})"/>` + nodeSvg(node);
    },
    meaning: "the form this step rewrites"
  };
  var belt = {
    width: SPAN,
    draw: (left, y) => traySvg({
      x: left,
      y: y - 12,
      width: SPAN,
      height: 24,
      lanes: 1,
      laneHeight: 24,
      itemHeight: 16,
      hidden: 0,
      fontSize: 11,
      items: [
        { key: "a", text: "6", role: "number", x: left + 18, y, width: 22 },
        { key: "b", text: "True", role: "boolean", x: left + 55, y, width: 40 }
      ]
    }, CANVAS_BG),
    meaning: "the answers so far, in the order they came"
  };
  function blockEntry(atom, meaning, held = []) {
    const boxes = placeProgram([atom], SITE_SETTINGS);
    const [box3] = boxes;
    if (box3 === void 0)
      throw new RangeError("a block sample drew no block");
    const cell = box3.path[0] ?? "";
    const primitives = boxesToPrimitives(boxes, SITE_SETTINGS);
    const marks = heldMarks(primitives, new Set(held.map((path2) => pathKey([cell, ...path2]))));
    const drawn2 = primitiveSvg(heldOutlines(primitives, null, marks, 1, 1));
    return {
      width: box3.w,
      draw: (left, y) => `<g transform="translate(${(left - box3.x).toFixed(3)} ${(y - box3.y - box3.h / 2).toFixed(3)})">${drawn2}</g>`,
      meaning
    };
  }
  function keyGroups() {
    const roles = (column) => Object.keys(MEANING).filter((role) => MEANING[role][0] === column).map(roleEntry);
    return [
      { heading: "What a head does", entries: roles(0) },
      { heading: "What an atom is", entries: roles(1) },
      { heading: "What a line means", entries: LINES.map(lineEntry) },
      { heading: "Alternatives move together", entries: [
        bagEntry("taken", "taken: the pattern accepts this atom"),
        bagEntry("near", "near miss: tied places cannot share one value"),
        bagEntry("refused", "refused: the marked part does not fit"),
        bagEntry("born", "hatched and raised: a new copy, alternatives born together"),
        bagEntry("query", "numbers pair simultaneous patterns and verdicts")
      ] },
      { heading: "What else a drawing shows", entries: [route, lit, glow, ...Object.keys(REGION_STYLES).map(regionEntry), belt] },
      {
        heading: "In the block view",
        entries: [
          blockEntry(expr(sym("+"), G(1n), G(2n)), "an expression: its head, then each argument"),
          blockEntry(variable("x"), "a value shrinks evenly into its hole, then regains its size after reflow"),
          blockEntry(sym("&self"), "a space's name"),
          blockEntry(expr(sym("let"), variable("x"), G(1n), expr(sym("+"), variable("x"), G(1n))), "dotted round what a form takes as written, its pattern and body here", [[1], [3]])
        ]
      }
    ];
  }
  var BLEED = 6;
  function entrySvg(entry) {
    const width = entry.width + 2 * BLEED;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${KEY_ROW}" viewBox="0 0 ${width} ${KEY_ROW}">${entry.draw(BLEED, KEY_ROW / 2)}</svg>`;
  }

  // build/src/workspace/guide.js
  var STEPS = [
    ["Choose a workspace", "Examples opens first. Choose Empty workspace for a blank canvas, or use + beside the dropdown to create another. Switching keeps your programs and layout for this tab and pauses playback in the workspace you leave.", ".ws-workspaces"],
    ["Explore a program", "Each sidebar entry is a MeTTa program. Select one to edit its source and control its animation. You can try the controls while this guide stays open.", ".ws-side"],
    ["Write MeTTa", "Edit the selected program\u2019s code. Expressions beginning with ! run; other atoms are stored in a space. The drawing updates from the code you write.", ".ws-selected .ws-code"],
    ["Follow the evaluation", "Play runs the computation continuously. In Steps, On one plays the next transition and Back one plays it in reverse, then stops. Press again to finish that move and start the next. Frames and the timeline let you inspect a drawing directly. Reduced motion makes steps instant. The speed slider changes playback speed.", ".ws-selected .ws-transport"],
    ["Switch the view", "Graph shows atoms and their connections: a node's outline says what kind of atom it is, and a dotted line leads to an argument its form takes as written. Blocks shows the same computation as nested expressions. Switch views at any point in the animation. The key says what every outline, line and mark means.", ".ws-selected .ws-grains"],
    ["Move a space", "Drag a space by its labelled grip. Its graphs move with it. Drag empty canvas to pan, and use the zoom controls to look closer.", ".ws-space-handle"],
    ["Move a graph", "Drag its topmost parent node or block. Drop it in another space to update the code and rerun the original call there. A drag during playback pauses that exact drawing.", ".ws-graph-root"],
    ["Set something aside", "Drop a graph outside every space to leave it inactive. Drag it back into a space to include it again. Within a space it stays where you put it; Play smoothly returns it to its layout.", ".ws-canvas"],
    ["Try more examples", "Browse runnable examples by topic or search their code. Choosing one adds a program, so you can keep your current work alongside it.", ".ws-examples"],
    ["Export your work", "Use the share symbol on a program to export its source, a picture, or an animation. Reopen the key and this walkthrough any time with the question mark above.", ".ws-selected .ws-share"]
  ];
  function key() {
    const section = element("section", { class: "ws-key", "aria-label": "Key" });
    for (const group of keyGroups()) {
      const rows = element("ul", {});
      for (const entry of group.entries) {
        const sample2 = element("span", { class: "ws-key-sample", "aria-hidden": "true" });
        draw(sample2, entrySvg(entry));
        rows.append(element("li", { class: "ws-key-row" }, [sample2, element("span", {}, [entry.meaning])]));
      }
      section.append(element("h3", {}, [group.heading]), rows);
    }
    return section;
  }
  function openGuide(root2, trigger, show2) {
    const existing = root2.querySelector(".ws-guide");
    if (existing) {
      existing.querySelector("button")?.focus();
      return;
    }
    const events = new AbortController();
    const dialog = element("dialog", { class: "ws-guide", "aria-labelledby": "guide-title", "aria-describedby": "guide-description" });
    const highlight = element("div", { class: "ws-guide-highlight", "aria-hidden": "true" });
    const count = element("p", { class: "ws-guide-count", "aria-live": "polite" });
    const title = element("h2", { id: "guide-title", tabindex: "-1" });
    const description = element("p", { id: "guide-description" });
    const close = element("button", { type: "button", class: "ws-guide-close", "aria-label": "Close help" }, ["\xD7"]);
    const back = element("button", { type: "button", class: "ws-examples" }, ["Back"]);
    const next = element("button", { type: "button", class: "ws-primary" }, ["Next"]);
    const legend = key();
    let step = null;
    let revealed = false;
    let cancelReveal = () => {
    };
    const locate = () => {
      if (step === null) {
        highlight.hidden = true;
        return;
      }
      const selected = show2.target(STEPS[step][2]);
      const target = selected && !selected.closest("[inert]") && selected.getClientRects().length ? selected : root2.querySelector(".ws-canvas");
      if (selected === target && target && !revealed) {
        revealed = true;
        cancelReveal = show2.reveal(target, dialog.getBoundingClientRect());
      }
      const rect = target?.getBoundingClientRect();
      highlight.hidden = !rect;
      if (rect)
        Object.assign(highlight.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    };
    const render = () => {
      cancelReveal();
      revealed = false;
      dialog.classList.toggle("ws-guide-key", step === null);
      legend.hidden = step !== null;
      back.hidden = step === null;
      if (step === null) {
        title.textContent = "What the drawing shows";
        description.textContent = "Each mark as a drawing draws it, and what it means.";
        count.textContent = "Key";
        next.textContent = "Walk through the workspace";
      } else {
        title.textContent = STEPS[step][0];
        description.textContent = STEPS[step][1];
        count.textContent = `Step ${step + 1} of ${STEPS.length}`;
        back.textContent = step === 0 ? "Key" : "Back";
        next.textContent = step === STEPS.length - 1 ? "Finish" : "Next";
      }
      locate();
      title.focus({ preventScroll: true });
    };
    close.addEventListener("click", () => dialog.close());
    back.addEventListener("click", () => {
      step = step === null || step === 0 ? null : step - 1;
      render();
    });
    next.addEventListener("click", () => {
      if (step === STEPS.length - 1) {
        dialog.close();
        return;
      }
      step = step === null ? 0 : step + 1;
      render();
    });
    dialog.addEventListener("close", () => {
      cancelReveal();
      events.abort();
      observer.disconnect();
      sizes.disconnect();
      highlight.remove();
      dialog.remove();
      trigger.focus({ preventScroll: true });
    }, { once: true });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || document.querySelector("dialog:modal"))
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      dialog.close();
    }, { capture: true, signal: events.signal });
    window.addEventListener("resize", locate, { signal: events.signal });
    root2.addEventListener("scroll", locate, { capture: true, signal: events.signal });
    const observer = new MutationObserver(locate);
    const sizes = new ResizeObserver(locate);
    const side = root2.querySelector(".ws-side");
    if (side) {
      observer.observe(side, { childList: true, subtree: true, attributes: true, attributeFilter: ["inert"] });
      sizes.observe(side);
    }
    const world = root2.querySelector(".ws-world");
    if (world)
      observer.observe(world, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "transform"] });
    dialog.append(close, count, title, description, legend, element("footer", {}, [back, next]));
    root2.append(highlight, dialog);
    dialog.show();
    render();
  }

  // build/src/fonts-node.js
  var import_node_fs = __toESM(require_absent(), 1);
  var import_node_url = __toESM(require_absent(), 1);

  // build/src/raster.js
  var TRANSPARENT = "none";
  async function encodeSvgAnimation(animation, rasterize, lib, maxColors = 128) {
    const { frames, width, height, background } = animation;
    if (frames.length === 0)
      throw new RangeError("no SVG frames to encode");
    if (!Number.isInteger(width) || width < 1 || !Number.isInteger(height) || height < 1) {
      throw new RangeError(`invalid GIF dimensions: ${width}x${height}`);
    }
    if (!Number.isInteger(maxColors) || maxColors < 2 || maxColors > 256) {
      throw new RangeError(`maxColors must be an integer from 2 to 256, got ${maxColors}`);
    }
    const expected = width * height * 4;
    const gif = lib.GIFEncoder();
    const transparent = background === TRANSPARENT;
    let at = 0;
    for await (const rgba of rasterize(frames.map((frame2) => frame2.svg), width, height, background)) {
      const frame2 = frames[at];
      if (frame2 === void 0) {
        throw new RangeError(`the rasterizer answered more than the ${frames.length} frames it was handed`);
      }
      at += 1;
      if (rgba.byteLength !== expected) {
        throw new RangeError(`the rasterizer returned ${rgba.byteLength} bytes for ${width}x${height}; expected ${expected}`);
      }
      if (!transparent) {
        const palette2 = lib.quantize(rgba, maxColors);
        gif.writeFrame(lib.applyPalette(rgba, palette2), width, height, {
          palette: palette2,
          delay: frame2.delay
        });
        continue;
      }
      const palette = lib.quantize(rgba, maxColors, { format: "rgba4444", oneBitAlpha: true });
      const clear = palette.findIndex((colour) => colour[3] === 0);
      gif.writeFrame(lib.applyPalette(rgba, palette, "rgba4444"), width, height, {
        palette,
        delay: frame2.delay,
        transparent: clear >= 0,
        transparentIndex: Math.max(0, clear)
      });
    }
    if (at !== frames.length) {
      throw new RangeError(`the rasterizer answered ${at} of the ${frames.length} frames it was handed`);
    }
    gif.finish();
    return gif.bytes();
  }
  async function gifEncoder() {
    const loaded = await Promise.resolve().then(() => __toESM(require_gifenc(), 1));
    const lib = loaded.default ?? loaded;
    if (typeof lib.GIFEncoder !== "function" || typeof lib.quantize !== "function" || typeof lib.applyPalette !== "function") {
      throw new Error("gifenc did not expose GIFEncoder, quantize and applyPalette");
    }
    return lib;
  }

  // build/src/workspace/export.js
  var TRANSPARENT2 = "none";
  var fetchedFaces = null;
  function facesAsData() {
    fetchedFaces ??= Promise.all(FACES.map(async (face2) => {
      const response = await fetch(new URL(servedFace(face2), document.baseURI));
      if (!response.ok) {
        throw new Error(`the page could not fetch the face ${face2.file}: ${response.status}`);
      }
      return [face2.file, faceDataUrl(new Uint8Array(await response.arrayBuffer()))];
    })).then((pairs) => new Map(pairs), (error) => {
      fetchedFaces = null;
      throw error;
    });
    return fetchedFaces;
  }
  var FRAMES_PER_IMAGE = 64;
  async function imageOf(svg2) {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("the browser could not read this drawing"));
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg2)}`;
    });
    return image;
  }
  function sized(svg2, drawing, output, y = 0) {
    return `<svg y="${y}" width="${output.width}" height="${output.height}" viewBox="0 0 ${drawing.width} ${drawing.height}" preserveAspectRatio="none">${svg2}</svg>`;
  }
  function stacked(frames, drawing, output, faces) {
    const tall = output.height * frames.length;
    const document2 = `<svg xmlns="http://www.w3.org/2000/svg" width="${output.width}" height="${tall}" viewBox="0 0 ${output.width} ${tall}">` + frames.map((svg2, at) => sized(svg2, drawing, output, at * output.height)).join("") + "</svg>";
    return embedFaces(document2, FACES, (face2) => faces.get(face2.file));
  }
  function surface(size, purpose, readBack = false) {
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d", { willReadFrequently: readBack });
    if (context === null)
      throw new Error(`this browser has no 2d canvas to ${purpose}`);
    return [canvas, context];
  }
  function canvasHolds(size) {
    const test = document.createElement("canvas");
    const crop = document.createElement("canvas");
    test.width = size.width;
    test.height = size.height;
    crop.width = 1;
    crop.height = 1;
    const drawn2 = test.getContext("2d");
    const read = crop.getContext("2d", { willReadFrequently: true });
    let holds = false;
    if (drawn2 !== null && read !== null) {
      drawn2.fillRect(size.width - 1, size.height - 1, 1, 1);
      read.drawImage(test, size.width - 1, size.height - 1, 1, 1, 0, 0, 1, 1);
      holds = read.getImageData(0, 0, 1, 1).data[3] !== 0;
    }
    for (const canvas of [test, crop]) {
      canvas.width = 0;
      canvas.height = 0;
    }
    return holds;
  }
  function holding(size) {
    if (!canvasHolds(size)) {
      throw new RangeError(`this browser cannot draw a picture ${size.width} \xD7 ${size.height} pixels; choose a smaller size`);
    }
  }
  async function* drawInto(context, frames, drawing, output, background) {
    const faces = await facesAsData();
    const next = frames[Symbol.iterator]();
    let index = 0;
    for (; ; ) {
      const batch = [];
      for (let taken = next.next(); ; taken = next.next()) {
        if (taken.done === true)
          break;
        batch.push(taken.value);
        if (batch.length === FRAMES_PER_IMAGE)
          break;
      }
      if (batch.length === 0)
        return;
      const image = await imageOf(stacked(batch, drawing, output, faces));
      for (let at = 0; at < batch.length; at += 1) {
        context.clearRect(0, 0, output.width, output.height);
        if (background !== TRANSPARENT2) {
          context.fillStyle = background;
          context.fillRect(0, 0, output.width, output.height);
        }
        context.drawImage(image, 0, at * output.height, output.width, output.height, 0, 0, output.width, output.height);
        yield index;
        index += 1;
      }
    }
  }
  function canvasRasterizer() {
    return async function* rasterize(svgs, width, height, background) {
      const size = { width, height };
      holding(size);
      const [, context] = surface(size, "rasterize into", true);
      for await (const _ of drawInto(context, svgs, size, size, background)) {
        yield context.getImageData(0, 0, width, height).data;
      }
    };
  }
  async function pictureOf(svg2, drawing, output, background) {
    holding(output);
    const [canvas, context] = surface(output, "draw into");
    for await (const _ of drawInto(context, [svg2], drawing, output, background)) {
    }
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob === null)
          reject(new Error(`the browser would not encode a ${output.width} \xD7 ${output.height} picture`));
        else
          resolve(blob);
      }, "image/png");
    });
  }
  async function vectorOf(svg2, drawing, output) {
    const faces = await facesAsData();
    const document2 = embedFaces(`<svg xmlns="http://www.w3.org/2000/svg" width="${output.width}" height="${output.height}" viewBox="0 0 ${output.width} ${output.height}">${sized(svg2, drawing, output)}</svg>`, FACES, (face2) => faces.get(face2.file));
    return new Blob([document2], { type: "image/svg+xml;charset=utf-8" });
  }
  async function gifOf(animation, onProgress, signal) {
    const rasterize = canvasRasterizer();
    const counted = async function* (svgs, width, height, background) {
      let drawn2 = 0;
      for await (const rgba of rasterize(svgs, width, height, background)) {
        signal?.throwIfAborted();
        yield rgba;
        drawn2 += 1;
        onProgress?.(drawn2, svgs.length);
      }
    };
    const bytes2 = await encodeSvgAnimation(animation, counted, await gifEncoder());
    return new Blob([bytes2], { type: "image/gif" });
  }
  var encoder = null;
  function videoEncoder() {
    const url = new URL("workspace-video.js", document.baseURI).href;
    encoder ??= import(url).catch((error) => {
      encoder = null;
      throw new Error(`the page could not load its video encoder: ${error.message}`);
    });
    return encoder;
  }
  async function videoOf(video, plan, onProgress, signal) {
    signal?.throwIfAborted();
    const { openVideo } = await videoEncoder();
    const [canvas, context] = surface(plan, "record from");
    const writer = await openVideo(plan, canvas);
    try {
      for await (const at of drawInto(context, video.frames, video.drawing, plan, video.background)) {
        signal?.throwIfAborted();
        await writer.add(at);
        onProgress?.(at + 1, video.count);
      }
      signal?.throwIfAborted();
      return await writer.finish();
    } catch (error) {
      await writer.cancel();
      throw error;
    }
  }
  function save(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  }
  function fileName(name, extension) {
    const stem = name.trim().replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
    return `${stem === "" ? "program" : stem}.${extension}`;
  }

  // build/src/workspace/preferences.js
  var RefusedPreference = class extends Error {
  };
  var PREFIX = "mettagrapher.";
  function pageStorage() {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  }
  function preference(key2, decode, fallback, storage, problem) {
    const name = `${PREFIX}${key2}`;
    let kept;
    const told = /* @__PURE__ */ new Set();
    const tell = (message) => {
      if (told.has(message))
        return;
      told.add(message);
      problem(message);
    };
    const unavailable = (error) => {
      tell(`This browser is not letting the page keep your ${key2} choices, so they last until this tab closes (${error.message}).`);
    };
    return {
      read() {
        if (kept !== void 0)
          return kept;
        if (storage === null)
          return fallback;
        let text2;
        try {
          text2 = storage.getItem(name);
        } catch (error) {
          unavailable(error);
          return fallback;
        }
        if (text2 === null)
          return fallback;
        try {
          return decode(JSON.parse(text2));
        } catch (error) {
          if (!(error instanceof SyntaxError) && !(error instanceof RefusedPreference))
            throw error;
          tell(`Your saved ${key2} choices could not be read, so the defaults are back (${error.message}).`);
          return fallback;
        }
      },
      write(value) {
        if (storage === null) {
          kept = value;
          tell(`This browser is not letting the page keep your ${key2} choices, so they last until this tab closes.`);
          return;
        }
        try {
          storage.setItem(name, JSON.stringify(value));
          kept = void 0;
        } catch (error) {
          kept = value;
          unavailable(error);
        }
      }
    };
  }

  // build/src/workspace/export-options.js
  var EXPORT_KINDS = ["picture", "gif", "video"];
  var PICTURE_TYPES = ["png", "svg"];
  var VIDEO_ENCODINGS = ["mp4-h264", "webm-vp9", "mp4-av1"];
  var BACKDROPS = ["canvas", "transparent"];
  var FRAME_RATES = [30, 60];
  var QUALITIES = ["standard", "high", "maximum"];
  var END_HOLDS = [0, 1, 2, 3];
  var SPEEDS = [0.5, 1, 1.5, 2];
  var SCALES = [1, 2, 3, 4];
  var RESOLUTIONS = [720, 1080, 1440, 2160];
  var MAX_CUSTOM_WIDTH = 16384;
  var DEFAULT_CHOICES = {
    kind: "video",
    backdrop: "canvas",
    sizes: { picture: { preset: 2 }, gif: { preset: 1 }, video: { preset: 1080 } },
    pictureType: "png",
    encoding: "mp4-h264",
    fps: 60,
    quality: "high",
    speed: 1,
    endHold: 1
  };
  function presetsOf(kind) {
    return kind === "video" ? RESOLUTIONS : SCALES;
  }
  function keepsAlpha(encoding) {
    return encoding === "webm-vp9";
  }
  function containerOf(encoding) {
    return encoding === "webm-vp9" ? { extension: "webm", mime: "video/webm" } : { extension: "mp4", mime: "video/mp4" };
  }
  function even(value) {
    return Math.max(2, 2 * Math.round(value / 2));
  }
  function outputSize(kind, drawing, size) {
    const scale = "width" in size ? size.width / drawing.width : kind === "video" ? size.preset / Math.min(drawing.width, drawing.height) : size.preset;
    if (kind === "video") {
      return { width: even(drawing.width * scale), height: even(drawing.height * scale), scale };
    }
    const [width, height] = scaledSize(drawing.width, drawing.height, scale);
    return { width, height, scale };
  }
  function scaledSize(width, height, scale) {
    return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
  }
  function presetName(kind, preset) {
    if (kind !== "video")
      return `${preset}\xD7`;
    return preset === 2160 ? "4K" : `${preset}p`;
  }
  function runLength(paces, holdMs, endHoldMs) {
    return holdMs + paces.reduce((sum, pace) => sum + pace.morphMs + holdMs, 0) + endHoldMs;
  }
  function videoLength(paces, holdMs, endHoldMs, fps) {
    const durationMs = runLength(paces, holdMs, endHoldMs);
    const settled2 = paces.length === 0 ? 0 : Math.ceil((durationMs - holdMs - endHoldMs) * fps / 1e3);
    return { durationMs, frames: Math.max(1, Math.ceil(durationMs * fps / 1e3), settled2 + 1) };
  }
  function atSpeed(paces, speed) {
    if (!(speed > 0) || !Number.isFinite(speed))
      throw new RangeError(`a speed must be a positive number, got ${speed}`);
    return paces.map((pace) => ({ drawings: pace.drawings, morphMs: pace.morphMs / speed }));
  }
  function* videoSamples(paces, holdMs, endHoldMs, fps) {
    if (!(fps > 0) || !Number.isFinite(fps))
      throw new RangeError(`a video's frame rate must be a positive number, got ${fps}`);
    const { frames } = videoLength(paces, holdMs, endHoldMs, fps);
    const duration = 1e3 / fps;
    let step = 0;
    let start2 = holdMs;
    for (let frame2 = 0; frame2 < frames; frame2 += 1) {
      const at = frame2 * 1e3 / fps;
      while (step < paces.length && at >= start2 + paces[step].morphMs + holdMs) {
        start2 += paces[step].morphMs + holdMs;
        step += 1;
      }
      if (step >= paces.length) {
        yield paces.length === 0 ? null : { index: paces.length, amount: 1, duration };
        continue;
      }
      const morph2 = paces[step].morphMs;
      if (at <= start2) {
        yield step === 0 ? null : { index: step, amount: 1, duration };
      } else if (at < start2 + morph2) {
        yield { index: step + 1, amount: (at - start2) / morph2, duration };
      } else {
        yield { index: step + 1, amount: 1, duration };
      }
    }
  }
  function one(name, value, allowed) {
    if (!allowed.includes(value)) {
      throw new RefusedPreference(`${name} was ${JSON.stringify(value)}, not one of ${allowed.join(", ")}`);
    }
    return value;
  }
  function sizeChoice(kind, value) {
    if (typeof value !== "object" || value === null)
      throw new RefusedPreference(`the ${kind} size was not an object`);
    const said = value;
    if ("preset" in said)
      return { preset: one(`the ${kind} preset`, said["preset"], presetsOf(kind)) };
    const width = said["width"];
    if (typeof width === "number" && Number.isInteger(width) && width >= 2 && width <= MAX_CUSTOM_WIDTH)
      return { width };
    throw new RefusedPreference(`the ${kind} size was neither a preset nor a whole width from 2 to ${MAX_CUSTOM_WIDTH}`);
  }
  function decodeChoices(stored) {
    if (typeof stored !== "object" || stored === null || Array.isArray(stored)) {
      throw new RefusedPreference("the export choices were not an object");
    }
    const said = stored;
    const pick = (key2, read) => key2 in said ? read(said[key2]) : DEFAULT_CHOICES[key2];
    return {
      kind: pick("kind", (value) => one("the export kind", value, EXPORT_KINDS)),
      backdrop: pick("backdrop", (value) => one("the background", value, BACKDROPS)),
      sizes: pick("sizes", (value) => {
        if (typeof value !== "object" || value === null)
          throw new RefusedPreference("the sizes were not an object");
        const sizes = value;
        return Object.fromEntries(EXPORT_KINDS.map((kind) => [
          kind,
          kind in sizes ? sizeChoice(kind, sizes[kind]) : DEFAULT_CHOICES.sizes[kind]
        ]));
      }),
      pictureType: pick("pictureType", (value) => one("the picture type", value, PICTURE_TYPES)),
      encoding: pick("encoding", (value) => one("the video encoding", value, VIDEO_ENCODINGS)),
      fps: pick("fps", (value) => one("the frame rate", value, FRAME_RATES)),
      quality: pick("quality", (value) => one("the quality", value, QUALITIES)),
      speed: pick("speed", (value) => one("the speed", value, SPEEDS)),
      endHold: pick("endHold", (value) => one("the final hold", value, END_HOLDS))
    };
  }

  // build/src/block-rewrites.js
  var identity2 = (one2) => `${one2.kind}:${one2.identity || one2.key}`;
  function toward(one2, x, y, share) {
    const cx = one2.kind === "path" ? one2.tx + one2.w / 2 : one2.x;
    const cy = one2.kind === "path" ? one2.ty + one2.h / 2 : one2.y;
    const dx = (x - cx) * share, dy = (y - cy) * share;
    return { ...one2, x: one2.x + dx, y: one2.y + dy, tx: one2.tx + dx, ty: one2.ty + dy };
  }
  function replacedInk(drawn2, changing) {
    const placed = /* @__PURE__ */ new Set();
    return drawn2.flatMap((one2) => {
      const key2 = identity2(one2), replacement = changing.get(key2);
      if (replacement === void 0)
        return [one2];
      if (placed.has(key2))
        return [];
      placed.add(key2);
      return [replacement];
    });
  }
  function growRewrites(before, after, drawn2, rewrites, amount) {
    if (rewrites.length === 0)
      return drawn2;
    const was = new Map(before.map((one2) => [identity2(one2), one2])), kept = new Set(after.map(identity2));
    const changing = /* @__PURE__ */ new Map();
    const exit = { opacity: leaving(amount), travel: departed(amount) };
    const enter = { opacity: appearing(amount), travel: arrived(amount) };
    for (const { at, from } of [...rewrites].sort((a, b) => a.at.length - b.at.length)) {
      const root2 = pathKey(at);
      const old = before.filter((one2) => beneath(one2.at ?? [], at));
      const fresh2 = after.filter((one2) => beneath(one2.at ?? [], at));
      const promoted = from.length > at.length && beneath(from, at) && fresh2.some((one2) => {
        const source = was.get(identity2(one2));
        return (one2.key === `b:${root2}` || one2.key === `t:${root2}`) && source !== void 0 && beneath(source.at ?? [], from);
      });
      if (promoted || old.length === 0)
        continue;
      const backing = old.find((one2) => one2.kind === "path" && one2.key === `b:${root2}`);
      const head = old.find((one2) => one2.kind === "text" && one2.key === `t:${pathKey([...at, 0])}`) ?? old.find((one2) => one2.kind === "text" && one2.key === `t:${root2}`);
      if (head === void 0 && backing === void 0)
        continue;
      const x = head?.x ?? backing.tx + backing.w / 2, y = head?.y ?? backing.ty + backing.h / 2;
      for (const one2 of old) {
        if (one2.kind === "hit" || kept.has(identity2(one2)))
          continue;
        changing.set(identity2(one2), { ...toward(one2, x, y, exit.travel), opacity: one2.opacity * exit.opacity });
      }
      for (const one2 of fresh2) {
        if (one2.kind === "hit" || was.has(identity2(one2)))
          continue;
        changing.set(identity2(one2), { ...toward(one2, x, y, 1 - enter.travel), opacity: one2.opacity * enter.opacity });
      }
      const target = fresh2.find((one2) => one2.kind === "path" && one2.key === `b:${root2}`);
      if (backing !== void 0 && target !== void 0 && identity2(backing) === identity2(target)) {
        const blend = (a, b) => a + (b - a) * amount;
        changing.set(identity2(backing), {
          ...target,
          path: morphPath(backing.path, target.path, amount),
          tx: blend(backing.tx, target.tx),
          ty: blend(backing.ty, target.ty),
          w: blend(backing.w, target.w),
          h: blend(backing.h, target.h),
          radius: blend(backing.radius, target.radius),
          opacity: blend(backing.opacity, target.opacity)
        });
      }
    }
    return replacedInk(drawn2, changing);
  }
  function retireIntoValues(before, after, drawn2, promotions, amount) {
    if (promotions.length === 0)
      return drawn2;
    const retained = new Set(after.map(identity2)), changing = /* @__PURE__ */ new Map();
    const going = leaving(amount), gone = departed(amount);
    for (const promotion of promotions) {
      const source = before.filter((one2) => beneath(one2.at ?? [], [promotion.cell, ...promotion.value]));
      const sourceKeys = new Set(source.map(identity2));
      const root2 = pathKey([promotion.cell, ...promotion.redex]);
      const destination = after.filter((one2) => beneath(one2.at ?? [], [promotion.cell, ...promotion.redex]));
      if (!destination.some((one2) => (one2.key === `b:${root2}` || one2.key === `t:${root2}`) && sourceKeys.has(identity2(one2))))
        continue;
      const backing = destination.find((one2) => one2.kind === "path" && one2.key === `b:${root2}`) ?? destination.find((one2) => one2.kind === "path" && one2.key === `o:${root2}`);
      const glyph = destination.find((one2) => one2.kind === "text" && sourceKeys.has(identity2(one2)));
      const hit = destination.find((one2) => one2.kind === "hit" && one2.key === `r:${root2}`);
      const room = backing === void 0 ? hit : { ...backing, x: backing.tx, y: backing.ty };
      if (room === void 0 || glyph === void 0)
        throw new RangeError(`promoted block ${root2} has no settled room or glyph`);
      const x = room.x + room.w / 2, y = room.y + room.h / 2;
      const path2 = backing?.path ?? roundedRectPath(room.w, room.h, room.h / 2);
      for (const old of before) {
        const container = backing !== void 0 && identity2(old) === identity2(backing) && !sourceKeys.has(identity2(old));
        if (old.kind === "hit" || retained.has(identity2(old)) && !container || !beneath(old.at ?? [], [promotion.cell, ...promotion.redex]))
          continue;
        const blend = (from, to) => from + (to - from) * amount;
        const call = old.kind === "path" && old.key === `b:${root2}`;
        changing.set(identity2(old), container || call ? {
          ...container ? backing : old,
          path: morphPath(old.path, path2, amount),
          tx: blend(old.tx, room.x),
          ty: blend(old.ty, room.y),
          w: blend(old.w, room.w),
          h: blend(old.h, room.h),
          radius: blend(old.radius, backing?.radius ?? room.h / 2),
          opacity: container ? blend(old.opacity, backing.opacity) : old.opacity * (1 - amount)
        } : { ...toward(old, x, y, gone), opacity: old.opacity * going });
      }
    }
    return replacedInk(drawn2, changing);
  }

  // build/src/promotions.js
  function promotionsOf(before, after) {
    const cells = cellsOf(after), offset = after.focus?.[0] ?? 0;
    const redexes = new Set(after.redexes.map(([head, at]) => JSON.stringify([cells[offset + head], at])));
    return stepCarries(before, after).flatMap(([fromCell, from, cell, at, whole]) => whole && fromCell === cell && from.length > at.length && at.every((part, i) => from[i] === part) && redexes.has(JSON.stringify([cell, at])) ? [{ cell, redex: at, value: from }] : []);
  }

  // build/src/camera.js
  function widened(span, edges) {
    return span === null ? edges : [
      Math.min(span[0], edges[0]),
      Math.max(span[1], edges[1]),
      Math.min(span[2], edges[2]),
      Math.max(span[3], edges[3])
    ];
  }
  function fitting2(span, usable) {
    return Math.min(MAX_ZOOM, usable[0] / Math.max(1e-6, span[1] - span[0]), usable[1] / Math.max(1e-6, span[3] - span[2]));
  }
  function wholeView(spans, size, inset) {
    let span = null;
    for (const own of spans)
      if (own !== null)
        span = widened(span, own);
    if (span === null)
      return { scale: 1, panX: 0, panY: 0 };
    const usable = [Math.max(1, size[0]), Math.max(1, size[1] - inset)];
    const scale = fitting2(span, usable), [left, right, top, bottom] = span;
    return {
      scale,
      panX: (usable[0] - (right - left) * scale) / 2 - left * scale,
      panY: (usable[1] - (bottom - top) * scale) / 2 - top * scale
    };
  }

  // build/src/graph-frames.js
  init_browser();

  // build/src/graph.js
  var GRAPH_STYLE = `
.mg-svg { display: block; overflow: hidden; user-select: none;
  ${faceDeclarations(PLAIN_FACE)} }
.mg-edge { stroke-width: 1.6; }
.mg-node text { font-size: 12px; text-anchor: middle; dominant-baseline: central;
  pointer-events: none; }
.mg-node .box, .mg-node .var { vector-effect: non-scaling-stroke; }
.mg-sel { fill: none; stroke: #38bdf8; stroke-width: 1.5; }
.mg-sel.primary { stroke: #f59e0b; }
.mg-viz-hi { fill: none; stroke: #f2cc60; stroke-width: 2.5; }
.mg-viz-label { font-size: 11px; fill: #f2cc60; text-anchor: middle;
  dominant-baseline: central; }
.mg-result { font-size: 11px; fill: #9ca3af; }
.mg-result.error { fill: #f87171; }
`;
  var PAGE_STYLE = `
html, body { min-height: 100%; }
body { margin: 0; padding: 24px; box-sizing: border-box; background: #0d1117;
  color: #e6edf3; ${faceDeclarations(PLAIN_FACE)} }
h1 { margin: 0 0 16px; font-size: 1.1rem; font-weight: 600; }
.mg-frame { max-width: 100%; overflow: auto; }
.mg-frame > svg { max-width: 100%; height: auto; }
`;
  function isAtom(value) {
    return typeof value?.kind === "string";
  }
  function fitViewport(graph, widths, scales) {
    if (graph.nodes.size === 0)
      return { scale: 1, panX: 400, panY: 220 };
    let minimumX = Infinity;
    let maximumX = -Infinity;
    let minimumY = Infinity;
    let maximumY = -Infinity;
    for (const node of graph.nodes.values()) {
      const half = widths.get(node.id) / 2;
      const halfHeight = NODE_H * scales.get(node.id) / 2;
      minimumX = Math.min(minimumX, node.x - half);
      maximumX = Math.max(maximumX, node.x + half);
      minimumY = Math.min(minimumY, node.y - halfHeight);
      maximumY = Math.max(maximumY, node.y + halfHeight);
    }
    const scale = Math.min(1.5, 704 / (maximumX - minimumX), 344 / (maximumY - minimumY));
    return {
      scale,
      panX: (800 - (minimumX + maximumX) * scale) / 2,
      panY: (440 - (minimumY + maximumY) * scale) / 2
    };
  }
  function traceFrame(frontier, options) {
    const atoms = isAtom(frontier) ? [frontier] : [...frontier];
    for (const atom of atoms) {
      if (!isAtom(atom))
        throw new TypeError("trace frontier must contain metta Atoms");
    }
    if (atoms.length === 0) {
      return { nodes: [], edges: [], viewport: { scale: 1, panX: 0, panY: 0 } };
    }
    const graph = atomToGraph(atoms);
    const keys = graph.pathKeys(options.slots ?? void 0);
    const keyOf2 = (id) => keys.get(id);
    const headOf = /* @__PURE__ */ new Map();
    const cellFor = /* @__PURE__ */ new Map();
    for (const [index, head] of graph.heads().entries()) {
      const cell = options.slots?.[index] ?? `h${index}`;
      const pending2 = [head.id];
      while (pending2.length > 0) {
        const nodeId = pending2.pop();
        headOf.set(nodeId, head.id);
        cellFor.set(nodeId, cell);
        pending2.push(...graph.childrenOf(nodeId));
      }
    }
    const scales = options.scales ?? null;
    const scaleOf = /* @__PURE__ */ new Map();
    for (const [nodeId, cell] of cellFor) {
      scaleOf.set(nodeId, scales === null ? 1 : scales.get(slotOf(cell)) ?? 1);
    }
    const reserved = options.reserved ?? null;
    const widths = /* @__PURE__ */ new Map();
    for (const node of graph.nodes.values()) {
      const own = nodeWidth(node);
      widths.set(node.id, scaleOf.get(node.id) * (reserved === null ? own : reserved.get(keyOf2(node.id)) ?? own));
    }
    if (reserved !== null || scales !== null) {
      layout(graph, { scaleOf: (node) => widths.get(node.id) / nodeWidth(node) });
    }
    let heads2 = graph.heads();
    const focus = options.focus ?? null;
    if (focus !== null) {
      const [offset, count] = focus;
      if (offset < 0 || offset > heads2.length || count < 0 || count > heads2.length - offset) {
        throw new RangeError(`focus (${offset}, ${count}) does not name heads of a ${heads2.length}-head frontier`);
      }
      heads2 = heads2.slice(offset, offset + count);
    }
    const marked = new Set(heads2.map((head) => head.id));
    const answerHeads = options.answer ? marked : /* @__PURE__ */ new Set();
    const activeHeads = options.active ? marked : /* @__PURE__ */ new Set();
    const parents = /* @__PURE__ */ new Map();
    for (const parent of graph.nodes.values()) {
      for (const childId of graph.childrenOf(parent.id))
        parents.set(childId, keyOf2(parent.id));
    }
    const named2 = new Set(options.functions ?? []);
    const nodes = [];
    for (const node of graph.nodes.values()) {
      let color = colorFor(node);
      let role = nodeRole(node);
      if (role === "symbol" && named2.has(node.name)) {
        role = "function";
        color = PALETTE.function;
      }
      const style2 = ROLE_STYLES[role] ?? ROLE_STYLES.symbol;
      const isAnswer = answerHeads.has(node.id);
      const cell = cellFor.get(node.id);
      nodes.push({
        key: keyOf2(node.id),
        // Which top-level form this node belongs to. Two forms of a program are
        // independent, so nothing downstream may pair a node of one with a node of
        // another, whatever they look like.
        slot: slotOf(cell),
        // Which HEAD it belongs to, which is finer: one hyperpose call fans into
        // several heads that share its slot, and they are placed separately
        // because they are separate things on screen. For everything else this is
        // the slot.
        cell,
        parent: parents.get(node.id) ?? null,
        at: [...node.at],
        scale: scaleOf.get(node.id),
        leaf: graph.childrenOf(node.id).length === 0,
        x: node.x,
        y: node.y,
        name: node.name,
        kind: node.kind,
        role,
        width: widths.get(node.id),
        text: displayText(node),
        fill: isAnswer ? ANSWER_COLOR : color.fill,
        textColor: isAnswer ? DARK : color.text,
        border: isAnswer ? ANSWER_COLOR : style2.border,
        borderOpacity: style2.borderOpacity,
        hollow: role === "variable",
        active: activeHeads.has(node.id),
        control: role === "control" || role === "parallel" || role === "async",
        label: isAnswer ? "answer" : ""
      });
    }
    const edges = [];
    const drawn2 = new Map(nodes.map((node) => [node.key, node.fill]));
    const first = focus?.[0] ?? 0;
    const headAt = new Map(graph.heads().map((head, index) => [head.id, index - first]));
    const held = new Set((options.held ?? []).map(([head, path2]) => `${head}|${path2.join(",")}`));
    for (const parent of graph.nodes.values()) {
      const parentKey = keyOf2(parent.id);
      const parentColor = drawn2.get(parentKey) ?? colorFor(parent).fill;
      for (const childId of graph.childrenOf(parent.id)) {
        const child = graph.nodes.get(childId);
        const childKey = keyOf2(child.id);
        const holds = held.has(`${headAt.get(headOf.get(child.id))}|${child.at.join(",")}`);
        edges.push({
          key: `${parentKey}>${childKey}`,
          a: parentKey,
          b: childKey,
          colorA: parentColor,
          colorB: drawn2.get(childKey) ?? colorFor(child).fill,
          ...holds ? { held: true } : {}
        });
      }
    }
    return { nodes, edges, viewport: fitViewport(graph, widths, scaleOf) };
  }

  // build/src/stage.js
  function cellOf(node) {
    const cell = node.cell ?? node.slot;
    if (cell === void 0)
      throw new TypeError(`node ${node.key} has no cell or slot`);
    return cell;
  }

  // build/src/tray.js
  var TRAY_MARGIN = 12;
  var TRAY_LANE_HEIGHT = 30;
  var TRAY_PADDING = 7;
  var TRAY_GAP = 7;
  var TRAY_ITEM_HEIGHT = 22;
  var TRAY_BUDGET = 0.36;
  var TRAY_LANE_MIN = 23;
  var TRAY_LANE_INSET = TRAY_LANE_HEIGHT - TRAY_ITEM_HEIGHT;
  var TRAY_TEXT_SIZE = 12;
  function trayLabel(item) {
    return drawnText(canonicalAtom(item.atom));
  }
  function trayItemWidth(label) {
    return Math.max(MIN_W, textUnits(label) * CHAR_W + PAD_X);
  }
  function trayHeight(lanes, laneHeight = TRAY_LANE_HEIGHT) {
    return 2 * TRAY_PADDING + lanes * laneHeight;
  }
  function trayLanes(lanes, band) {
    const room = Math.max(TRAY_LANE_MIN, band - 2 * TRAY_MARGIN - 2 * TRAY_PADDING);
    if (lanes * TRAY_LANE_HEIGHT <= room) {
      return [lanes, TRAY_LANE_HEIGHT, TRAY_ITEM_HEIGHT, 0];
    }
    const squeezed = room / lanes;
    if (squeezed >= TRAY_LANE_MIN) {
      return [lanes, squeezed, squeezed - TRAY_LANE_INSET, 0];
    }
    const shown = Math.max(1, Math.floor(room / TRAY_LANE_MIN));
    return [shown, TRAY_LANE_MIN, TRAY_LANE_MIN - TRAY_LANE_INSET, lanes - shown];
  }
  function trayNote(items, lanes) {
    const said = [];
    if (items > 0)
      said.push(`+${items} earlier`);
    if (lanes > 0)
      said.push(`+${lanes} lane${lanes === 1 ? "" : "s"}`);
    return said.join(", ");
  }
  function trayView(collected, options = {}) {
    if (collected.length === 0)
      return null;
    for (const item of collected) {
      if (!Number.isInteger(item.lane) || item.lane < 0) {
        throw new RangeError(`a belt lane must be a whole number of at least 0, got ${item.lane}`);
      }
    }
    const x = options.x ?? TRAY_MARGIN;
    const bottom = options.bottom ?? STAGE_HEIGHT - TRAY_MARGIN;
    const width = options.width ?? STAGE_WIDTH - 2 * TRAY_MARGIN;
    const band = options.band ?? TRAY_BUDGET * STAGE_HEIGHT;
    let produced = 0;
    for (const item of collected)
      produced = Math.max(produced, item.lane);
    const [lanes, laneHeight, itemHeight, hiddenLanes] = trayLanes(produced + 1, band);
    const height = trayHeight(lanes, laneHeight);
    const inner = width - 2 * TRAY_PADDING;
    const rows = Array.from({ length: lanes }, () => []);
    for (const item of collected) {
      rows[Math.min(item.lane, lanes - 1)].push(item);
    }
    const fits = (depth2) => {
      for (const row of rows) {
        let used = 0;
        for (const item of depth2 > 0 ? row.slice(row.length - depth2) : []) {
          used += trayItemWidth(trayLabel(item)) + TRAY_GAP;
        }
        if (used - TRAY_GAP > inner)
          return false;
      }
      return true;
    };
    let depth = 0;
    for (const row of rows)
      depth = Math.max(depth, row.length);
    while (depth > 1 && !fits(depth))
      depth -= 1;
    const items = [];
    const top = bottom - height;
    let hidden = 0;
    rows.forEach((row, lane) => {
      const shown = depth > 0 ? row.slice(row.length - depth) : [];
      hidden += row.length - shown.length;
      let cursor = x + TRAY_PADDING;
      const centre = top + TRAY_PADDING + lane * laneHeight + laneHeight / 2;
      for (const item of shown) {
        const label = trayLabel(item);
        const itemWidth = trayItemWidth(label);
        items.push({
          key: item.key,
          text: label,
          role: atomRole(item.atom),
          x: cursor + itemWidth / 2,
          y: centre,
          width: itemWidth,
          lane
        });
        cursor += itemWidth + TRAY_GAP;
      }
    });
    return {
      x,
      y: top,
      width,
      height,
      lanes,
      laneHeight,
      itemHeight,
      // The text shrinks with its lane rather than being clipped by it.
      fontSize: TRAY_TEXT_SIZE * itemHeight / TRAY_ITEM_HEIGHT,
      items,
      hidden,
      hiddenLanes,
      // Composed once, so the two renderers cannot word it differently.
      note: trayNote(hidden, hiddenLanes),
      total: collected.length
    };
  }

  // build/src/space-placement.js
  var STILL = { x: 0, y: 0 };
  var ownership = /* @__PURE__ */ new WeakMap();
  function spacePlacement(frames, positions, cells = /* @__PURE__ */ new Map()) {
    let held = ownership.get(frames);
    if (held === void 0) {
      const plan2 = programRegions(frames);
      const owners2 = /* @__PURE__ */ new Map();
      for (const region2 of plan2.regions) {
        const owner = isStore(region2.style) ? region2.key : "";
        for (const child of region2.walk())
          owners2.set(child.key, owner);
      }
      held = { plan: plan2, owners: owners2 };
      ownership.set(frames, held);
    }
    const { plan, owners } = held;
    const region = (key2) => positions.get(owners.get(key2) ?? key2) ?? STILL;
    return {
      region,
      cell: (index, key2) => {
        const space2 = region(plan.places[index]?.get(key2) ?? "");
        const cell = cells.get(key2) ?? STILL;
        return { x: space2.x + cell.x, y: space2.y + cell.y };
      }
    };
  }

  // build/src/share.js
  function plain(value) {
    if (value === null || typeof value !== "object")
      return false;
    const prototype = Object.getPrototypeOf(value);
    return Array.isArray(value) || prototype === Object.prototype || prototype === null;
  }
  var keyOf = (value) => plain(value) && !Array.isArray(value) && typeof value.key === "string" ? value.key : void 0;
  var distinct = (keys) => keys.every((key2) => key2 !== void 0) && new Set(keys).size === keys.length;
  function shareFrom(previous, current) {
    const done = /* @__PURE__ */ new Map();
    function visit(before, now) {
      if (Object.is(before, now) || !plain(now) || !plain(before) || Object.getPrototypeOf(now) !== Object.getPrototypeOf(before))
        return now;
      const seen = done.get(now);
      if (seen !== void 0)
        return seen;
      done.set(now, now);
      let same;
      if (Array.isArray(now)) {
        const old = before;
        const keys = now.map(keyOf), oldKeys = old.map(keyOf);
        const partners = distinct(keys) && distinct(oldKeys) ? new Map(old.map((one2, index) => [oldKeys[index], one2])) : null;
        same = now.length === old.length;
        for (let index = 0; index < now.length; index++) {
          const partner = partners === null ? old[index] : partners.get(keys[index]);
          if (partner !== void 0)
            now[index] = visit(partner, now[index]);
          if (now[index] !== old[index])
            same = false;
        }
      } else {
        const old = before, fields = Object.keys(now);
        same = fields.length === Object.keys(old).length;
        for (const field of fields) {
          if (!Object.hasOwn(old, field)) {
            same = false;
            continue;
          }
          now[field] = visit(old[field], now[field]);
          if (now[field] !== old[field])
            same = false;
        }
      }
      const result = same ? before : now;
      done.set(now, result);
      return result;
    }
    return visit(previous, current);
  }

  // build/src/graph-frames.js
  function functionNames(semanticFrames) {
    const names = /* @__PURE__ */ new Set();
    for (const semantic of semanticFrames) {
      for (const atom of semantic.frontier) {
        if (!(atom instanceof Expression))
          continue;
        const items = atom.items;
        if (items.length < 2 || text(items[0]) !== "=")
          continue;
        let head = items[1];
        if (head instanceof Expression && head.items.length > 0)
          head = head.items[0];
        if (!(head instanceof Expression))
          names.add(text(head));
      }
    }
    return names;
  }
  function targetFills(frames) {
    const answers2 = frames.map(() => /* @__PURE__ */ new Map());
    const pending2 = /* @__PURE__ */ new Map();
    const seen = /* @__PURE__ */ new Map();
    const later = /* @__PURE__ */ new Map();
    for (let index = frames.length - 1; index >= 0; index -= 1) {
      const drawn2 = /* @__PURE__ */ new Map();
      for (const node of frames[index].nodes) {
        if (!drawn2.has(node.key))
          drawn2.set(node.key, { text: node.text, fill: node.fill });
      }
      const target = answers2[index];
      for (const [key2, node] of drawn2) {
        const was = seen.get(key2);
        const landing2 = was !== void 0 && was !== node.text ? later.get(key2) : pending2.get(key2);
        if (landing2 !== void 0)
          target.set(key2, landing2);
      }
      for (const [key2, node] of drawn2) {
        pending2.set(key2, target.get(key2));
        seen.set(key2, node.text);
        later.set(key2, node.fill);
      }
    }
    return answers2;
  }
  function sharingRepeats(frames) {
    for (let index = 1; index < frames.length; index++)
      shareFrom(frames[index - 1], frames[index]);
    return frames;
  }
  function routeFrames(semanticFrames, frames, motion) {
    const fills = targetFills(frames);
    frames.forEach((frame2, index) => {
      const fetched = fetchGroups(semanticFrames[index], semanticFrames[index + 1]);
      frame2.substitutions = geometryRecords([...bindingGroups(semanticFrames[index]), ...fetched], frame2.nodes, {
        motion,
        targetFills: fills[index],
        drawing: (cell, path2, future, run) => graphBindingDrawing(frames[future ? Math.min(index + 1, frames.length - 1) : index], cell, path2, run),
        lambdaAround: lambdaAround(semanticFrames[index])
      });
      const probes = probeGroups(semanticFrames[index]);
      frame2.probes = probes.flatMap((group) => probing(geometryRecords([group], frame2.nodes, { motion, drawing: () => graphBindingDrawing(frame2, group.from, group.bindings[0].path) })));
    });
    frames.forEach((frame2, index) => {
      const records2 = frame2.substitutions;
      if (index === 0 || records2 === void 0 || records2.length === 0)
        return;
      const before = frames[index - 1];
      if (before.substitutionSources === void 0)
        before.substitutionSources = [];
      before.substitutionSources.push(...records2.filter((record) => record.into !== record.cell));
    });
  }
  function positionGraphSpaces(base, semantic, motion, positions, cells = /* @__PURE__ */ new Map()) {
    const placement = spacePlacement(semantic, positions, cells);
    const frames = base.map((frame2, index) => {
      const nodes = frame2.nodes.map((node) => {
        const offset = placement.cell(index, cellOf(node));
        return { ...node, x: node.x + offset.x, y: node.y + offset.y };
      });
      const regions = (frame2.regions ?? []).map((region) => {
        const offset = placement.region(region.key);
        return { ...region, x: region.x + offset.x, y: region.y + offset.y };
      });
      const { substitutions: _routes, substitutionSources: _sources, probes: _probes, ...kept } = frame2;
      const moved2 = {
        ...kept,
        nodes,
        regions,
        edges: frame2.edges.map((edge) => ({ ...edge })),
        ...frame2.emerges === void 0 ? {} : { emerges: { ...frame2.emerges } }
      };
      if (frame2.containment !== void 0) {
        const owned = { ...frame2.containment.cells };
        for (const cell of cells.keys())
          delete owned[cell];
        moved2.containment = { cells: owned, parents: frame2.containment.parents };
      }
      if (frame2.tray != null) {
        moved2.tray = { ...frame2.tray, items: frame2.tray.items.map((item) => {
          if (item.originX === void 0)
            return { ...item };
          const offset = placement.cell(Math.max(0, index - 1), item.key.split("#")[0]);
          return {
            ...item,
            originX: item.originX + offset.x * frame2.viewport.scale,
            originY: item.originY + offset.y * frame2.viewport.scale
          };
        }) };
      }
      return moved2;
    });
    routeFrames(semantic, frames, motion);
    return sharingRepeats(frames);
  }

  // build/src/animation.js
  var HIGHLIGHT = "#f2cc60";
  function blockStage(frames, options = {}) {
    const { regions: tree, places, cells: named2 } = programRegions(frames);
    const parents = {};
    for (const root2 of tree) {
      for (const region of root2.walk())
        for (const child of region.children)
          parents[child.key] = region.key;
    }
    const turns = frames.map((frame2, index) => {
      const cells = named2[index];
      if (cells.length !== frame2.frontier.length) {
        throw new RangeError(`frame ${index} names ${cells.length} heads and holds ${frame2.frontier.length} terms`);
      }
      return cells.map((cell, at) => [cell, canonicalAtom(frame2.frontier[at])]);
    });
    const rewrites = frames.map((frame2, index) => {
      const cells = named2[index];
      const offset = frame2.focus === null ? 0 : frame2.focus[0];
      const pairs = [];
      for (const [head, at, promoted] of rewrittenRedexes(frames[index - 1], frame2)) {
        const cell = cells[offset + head];
        if (cell === void 0)
          continue;
        pairs.push({ at: [cell, ...at], from: [cell, ...promoted ?? at] });
      }
      return pairs;
    });
    const carries = frames.map((frame2, index) => [...stepCarries(frames[index - 1], frame2), ...bindMoves(frames[index - 1], frame2)].map(([fromCell, from, toCell, to, whole2]) => ({ at: [toCell, ...to], from: [fromCell, ...from], whole: whole2 })));
    const minScale = options.minScale ?? null;
    const maxGrowth = options.maxGrowth ?? null;
    const staged = stageProgram(turns, places, tree, {
      ...minScale === null ? {} : { minScale },
      ...maxGrowth === null ? {} : { maxGrowth },
      // The names the run writes equations for, which the graph lane draws as
      // functions, so a block sets them in a function's face as a node does.
      functions: functionNames(frames)
    }, rewrites, carries);
    const bags = frames.map((frame2, index) => bagFrame(frames[index - 1], frame2));
    const held = staged.frames.map((placed, index) => {
      let span = null;
      for (const record of placed.regions) {
        const edges = [
          record.x - 1,
          record.y - 1,
          record.width + 2,
          record.height + 2
        ];
        span = span === null ? edges : union(span, edges);
      }
      for (const box3 of placed.boxes) {
        const edges = [box3.x, box3.y, box3.w, box3.h];
        span = span === null ? edges : union(span, edges);
      }
      const next = bags[index + 1];
      const anticipated = next === void 0 ? void 0 : {
        ...next,
        born: [...new Map(bagCopies(next).map((one2) => [one2.from, { ...one2, cell: one2.from }])).values()],
        fired: []
      };
      if (bags[index - 1] !== void 0 || bags[index] !== void 0 || anticipated !== void 0) {
        const unit = SITE_SETTINGS.fontSize * staged.scale * 2;
        const primitives = boxesToPrimitives(placed.boxes, SITE_SETTINGS);
        for (const bag of [bags[index - 1], bags[index], anticipated]) {
          if (bag === void 0)
            continue;
          const motions = bagMotion(void 0, { ...bag, born: bagCopies(bag), fired: [] }, 1);
          const marks = bagLayers(blockBags(motions, liftedPrimitives(primitives, motions, unit), unit)).bounds;
          if (marks !== null) {
            const edges = [marks[0], marks[1], marks[2] - marks[0], marks[3] - marks[1]];
            span = span === null ? edges : union(span, edges);
          }
        }
      }
      return span;
    });
    const spans = held.map((span) => span === null ? null : [span[0], span[0] + span[2], span[1], span[1] + span[3]]);
    const size = [staged.stage[2], staged.stage[3]];
    const asView = ({ scale, panX, panY }) => ({ x: -panX / scale, y: -panY / scale, width: size[0] / scale, height: size[1] / scale });
    const whole = asView(wholeView(spans, size, 0));
    const records2 = staged.frames.map((placed, index) => {
      const cells = named2[index];
      if (placed.cells.length !== placed.boxes.length) {
        throw new RangeError(`turn ${index} laid out ${placed.cells.length} cells as ${placed.boxes.length} blocks`);
      }
      const byCell = /* @__PURE__ */ new Map();
      placed.cells.forEach((cell, at) => byCell.set(cell, placed.boxes[at]));
      const [identities2, contained] = boxMarks(placed.boxes);
      return {
        stage: { width: staged.stage[2], height: staged.stage[3] },
        scale: staged.scale,
        spots: cells.map((cell) => {
          const box3 = byCell.get(cell);
          if (box3 === void 0) {
            throw new RangeError(`turn ${index} shows '${cell}', which was not laid out`);
          }
          return { cell, x: box3.x, y: box3.y };
        }),
        regions: placed.regions.map((record) => ({ ...record })),
        // What the browser cannot work out from one turn's terms: which block is
        // which across a rewrite, and which slots keep the container the term in
        // them had.
        identities: Object.fromEntries(identities2),
        contained
      };
    });
    return { staged, rewrites, records: records2, whole, places, parents };
  }
  function pacing(fields) {
    return {
      width: fields.width,
      paces: fields.paces,
      holdMs: fields.holdMs,
      motion: fields.motion,
      activation: fields.activation,
      progressCurve: fields.progressCurve,
      settleCurve: fields.settleCurve,
      minScale: fields.minScale ?? null,
      maxGrowth: fields.maxGrowth ?? null
    };
  }
  function tokenWidth(text2, scale) {
    return scale * Math.max(26, textUnits(text2) * SITE_SETTINGS.unitWidth + 10);
  }
  function atomPath(parts) {
    const at = [];
    for (const part of parts) {
      if (/^[0-9]+$/.test(part))
        at.push(Number(part));
    }
    return at;
  }
  function destinationFill(targetKey, backings) {
    if (!targetKey.startsWith("t:[") || !targetKey.endsWith("]")) {
      return SITE_SETTINGS.backgroundBlockColor;
    }
    const body = targetKey.slice(3, -1);
    const path2 = body === "" ? [] : body.split(",");
    for (let length = path2.length - 1; length >= 0; length -= 1) {
      const fill = backings.get(`b:[${path2.slice(0, length).join(",")}]`);
      if (fill !== void 0)
        return fill;
    }
    return SITE_SETTINGS.backgroundBlockColor;
  }
  function blockPlan(semanticFrames, paced) {
    const { paces, holdMs, motion, progressCurve, settleCurve } = paced;
    if (semanticFrames.length === 0) {
      throw new RangeError("an animation needs at least one frame to open on");
    }
    if (paces.length !== semanticFrames.length - 1) {
      throw new RangeError(`${semanticFrames.length - 1} transitions were given ${paces.length} paces`);
    }
    const { staged, rewrites, records: records2, whole, places, parents } = blockStage(semanticFrames, {
      minScale: paced.minScale,
      maxGrowth: paced.maxGrowth
    });
    const boxes = staged.frames.map((frame2) => frame2.boxes);
    const primitives = [];
    const written = [];
    let next = boxesToPrimitives(boxes[0], SITE_SETTINGS);
    for (let index = 0; index < boxes.length; index++) {
      const current = next;
      next = index + 1 < boxes.length ? boxesToPrimitives(boxes[index + 1], SITE_SETTINGS) : [];
      const holes = index + 1 === boxes.length ? [] : [
        ...bindingGroups(semanticFrames[index]),
        ...fetchGroups(semanticFrames[index], semanticFrames[index + 1])
      ].flatMap((group) => group.landsIn !== void 0 ? [] : group.holes.map((hole) => [group.into, hole.at ?? hole.path, hole.path, hole.run]));
      const drawn2 = holes.length === 0 ? current : landedPrimitives(current, next, holes);
      primitives.push(index === 0 ? drawn2 : shareFrom(primitives[index - 1], drawn2));
      if (holes.length > 0)
        written[index] = shareFrom(primitives[index], current);
    }
    const laid = records2;
    const laidAs = primitives.map((_drawn, index) => index);
    const marks = primitives.map((drawn2, index) => {
      const semantic = semanticFrames[laidAs[index]];
      const cells = cellsOf(semantic);
      const offset = semantic.focus?.[0] ?? 0;
      return heldMarks(drawn2, new Set(semantic.held.flatMap(([head, path2]) => {
        const cell = cells[offset + head];
        return cell === void 0 ? [] : [pathKey([cell, ...path2])];
      }))).held;
    });
    const owners = places;
    const regions = laid.map((record) => record.regions.map((one2) => ({ ...one2 })));
    const bags = semanticFrames.map((frame2, index) => bagFrame(semanticFrames[index - 1], frame2));
    const promotions = semanticFrames.map((frame2, index) => promotionsOf(semanticFrames[index - 1], frame2));
    const margins = regions.map((turn, index) => {
      const held = /* @__PURE__ */ new Map();
      const grow = (key2, edges) => {
        if (key2 === void 0)
          return;
        const was = held.get(key2);
        held.set(key2, was === void 0 ? [...edges] : [Math.min(was[0], edges[0]), Math.min(was[1], edges[1]), Math.max(was[2], edges[2]), Math.max(was[3], edges[3])]);
      };
      const ink = liftedPrimitives(primitives[index], bagMotion(void 0, bags[index], 1), SITE_SETTINGS.fontSize * staged.scale * 2);
      for (const primitive of ink) {
        if (primitive.kind === "path" && primitive.dataPath !== null)
          grow(owners[index].get(primitive.at?.[0] ?? ""), pathBounds(primitive));
      }
      for (const region of turn)
        grow(parents[region.key], [region.x, region.y, region.x + region.width, region.y + region.height]);
      const side = REGION_PAD / 2 * staged.scale;
      return new Map(turn.map((region) => {
        const inner = held.get(region.key);
        return [region.key, inner === void 0 ? [side, side + REGION_LABEL * staged.scale, side, side] : [
          Math.max(0, inner[0] - region.x),
          Math.max(0, inner[1] - region.y),
          Math.max(0, region.x + region.width - inner[2]),
          Math.max(0, region.y + region.height - inner[3])
        ]];
      }));
    });
    firings(regions).forEach((turn, index) => {
      for (const region of regions[index] ?? []) {
        if (region.style === "rule")
          region.label = ruleLabel(turn.get(region.key));
      }
    });
    const named2 = stateLabels(semanticFrames);
    regions.forEach((turn, index) => {
      const names = named2[laidAs[index]];
      for (const region of turn)
        region.label = names.get(region.key) ?? region.label;
    });
    let viewbox = staged.stage;
    const sampleTrays = semanticFrames.map((frame2) => trayView(frame2.collected));
    let widestItem = 0;
    let tallestTray = 0;
    let anyBelt = false;
    for (const tray of sampleTrays) {
      if (tray === null)
        continue;
      anyBelt = true;
      tallestTray = Math.max(tallestTray, tray.height);
      for (const item of tray.items)
        widestItem = Math.max(widestItem, item.width);
    }
    let trays;
    if (anyBelt) {
      const stageWidth = Math.max(viewbox[2], widestItem + 2 * TRAY_PADDING + 2 * TRAY_MARGIN);
      const stageX = viewbox[0] - (stageWidth - viewbox[2]) / 2;
      const trayBottom = viewbox[1] + viewbox[3] + TRAY_MARGIN + tallestTray;
      const trayWidth = stageWidth - 2 * TRAY_MARGIN;
      trays = semanticFrames.map((frame2) => trayView(frame2.collected, {
        x: stageX + TRAY_MARGIN,
        bottom: trayBottom,
        width: trayWidth
      }));
      viewbox = [stageX, viewbox[1], stageWidth, trayBottom + TRAY_MARGIN - viewbox[1]];
    } else {
      trays = semanticFrames.map(() => null);
    }
    const belts = trays.map((tray, index) => {
      if (tray === null || index === 0)
        return tray;
      const previous = trays[index - 1];
      const settled2 = new Set((previous?.items ?? []).map((item) => item.key));
      const laid2 = staged.frames[index - 1]?.cells ?? [];
      const drawn2 = boxes[index - 1] ?? [];
      if (laid2.length !== drawn2.length) {
        throw new RangeError(`turn ${index - 1} laid out ${laid2.length} cells as ${drawn2.length} blocks`);
      }
      const bySlot = /* @__PURE__ */ new Map();
      laid2.forEach((cell, at) => bySlot.set(cell, drawn2[at]));
      return {
        ...tray,
        items: tray.items.map((item) => {
          if (settled2.has(item.key))
            return item;
          const origin = bySlot.get(item.key.split("#")[0]);
          if (origin === void 0)
            return item;
          return {
            ...item,
            originX: origin.x + origin.w / 2,
            originY: origin.y + origin.h / 2
          };
        })
      };
    });
    const travelExtremes = [
      Math.min(...settleCurve.samples),
      Math.max(...settleCurve.samples)
    ];
    for (let index = 1; index < semanticFrames.length; index += 1) {
      for (const travel of travelExtremes) {
        const travelling = interpolateTray(belts[index - 1] ?? null, belts[index] ?? null, 0.5, travel);
        if (travelling === null)
          continue;
        const itemHeight = travelling.itemHeight;
        for (const item of travelling.items) {
          viewbox = union(viewbox, [
            item.x - item.width / 2 - 1,
            item.y - itemHeight / 2 - 1,
            item.width + 2,
            itemHeight + 2
          ]);
        }
      }
    }
    const canvas = viewbox;
    const width = Math.max(1, roundHalfEven(paced.width * staged.stage[2] / STAGE_WIDTH));
    const height = Math.max(1, roundHalfEven(width * canvas[3] / canvas[2]));
    const probes = [];
    const substitutions = semanticFrames.map((semantic, index) => {
      const framePrimitives = written[index] ?? primitives[index];
      const currentNodes = [];
      for (const primitive of framePrimitives) {
        if (primitive.kind !== "text")
          continue;
        const parts = primitive.at;
        const named3 = parts === null || parts.length === 0 ? [""] : parts;
        currentNodes.push({
          text: primitive.text,
          key: primitive.key,
          x: primitive.x,
          y: primitive.y,
          fill: primitive.fill,
          width: tokenWidth(primitive.text, staged.scale),
          scale: staged.scale,
          // The cell this glyph belongs to, which a block key names in its first
          // component, and where its atom sits inside that form, which is the rest
          // of the key. A block draws the head as its own child, so the key path
          // IS the atom path.
          cell: named3[0],
          at: atomPath(named3.slice(1))
        });
      }
      const positions = new Set(currentNodes.map((n) => JSON.stringify([n.cell, n.at])));
      for (const primitive of framePrimitives) {
        if (primitive.kind !== "path")
          continue;
        const parts = primitive.at;
        if (!parts?.length)
          continue;
        const cell = parts[0], at = atomPath(parts.slice(1));
        if (positions.has(JSON.stringify([cell, at])))
          continue;
        const drawing = blockBindingDrawing(framePrimitives, cell, at);
        if (drawing)
          currentNodes.push({
            cell,
            at,
            key: primitive.key,
            x: drawing.x,
            y: drawing.y,
            fill: primitive.fill,
            scale: staged.scale
          });
      }
      const future = primitives[Math.min(index + 1, primitives.length - 1)];
      const backings = /* @__PURE__ */ new Map();
      for (const primitive of future) {
        if (primitive.kind === "path")
          backings.set(primitive.key, primitive.fill);
      }
      const targetFills2 = /* @__PURE__ */ new Map();
      for (const node of currentNodes) {
        const key2 = node.key;
        targetFills2.set(key2, destinationFill(key2, backings));
      }
      const fetched = fetchGroups(semantic, semanticFrames[index + 1]);
      probes.push(probeGroups(semantic).flatMap((group) => probing(geometryRecords([group], currentNodes, {
        motion,
        tokenSurface: "blocks",
        drawing: () => blockBindingDrawing(framePrimitives, group.from, group.bindings[0].path)
      }))));
      return geometryRecords([...bindingGroups(semantic), ...fetched], currentNodes, {
        motion,
        targetFills: targetFills2,
        tokenSurface: "blocks",
        drawing: (cell, path2, later, run) => blockBindingDrawing(later ? future : framePrimitives, cell, path2, run),
        lambdaAround: lambdaAround(semantic)
      });
    });
    const routed = substitutions.map((each, index) => [
      ...each.map((record) => ({ ...record, phase: "transfer" })),
      ...probes[index] ?? []
    ]);
    substitutions.forEach((each, index) => {
      if (index === 0 || each.length === 0)
        return;
      routed[index - 1].push(...each.filter((record) => record.into !== record.cell).map((record) => ({ ...record, phase: "source" })));
    });
    const arrivals = semanticFrames.map((semantic, index) => {
      if (index === 0)
        return null;
      const before = primitives[index - 1], after = primitives[index];
      const cells = cellsOf(semantic), offset = semantic.focus?.[0] ?? 0;
      const born = new Set(bags[index]?.born.map((one2) => one2.cell));
      const carries = stepCarries(semanticFrames[index - 1], semantic).filter(([fromCell, from, cell, at, whole2]) => whole2 && !born.has(cell) && (fromCell !== cell || from.join() !== at.join()) && (semantic.lit.length > 0 || semantic.redexes.some(([head, path2]) => cells[offset + head] === cell && path2.join() === at.join())));
      const sources = /* @__PURE__ */ new Map();
      const slots = carries.flatMap(([fromCell, from, cell, at]) => {
        if (slotBounds(before, cell, at) !== null) {
          const slot = [cell, at];
          sources.set(slot, [fromCell, ...from]);
          return [slot];
        }
        for (let depth = at.length - 1; depth >= 0; depth--) {
          const parent = after.find((one2) => one2.key === `b:${pathKey([cell, ...at.slice(0, depth)])}`);
          const previous = parent === void 0 ? void 0 : before.find((one2) => one2.kind === "path" && one2.identity === parent.identity);
          const path2 = previous === void 0 ? null : previous.at;
          if (path2 === null)
            continue;
          const old = [...path2.slice(1).map(Number), ...at.slice(depth)];
          if (slotBounds(before, path2[0], old) !== null) {
            const slot = [path2[0], old, at, void 0, cell];
            sources.set(slot, [fromCell, ...from]);
            return [slot];
          }
        }
        return [];
      });
      slots.push(...routed[index - 1].filter((record) => record.phase === "transfer" && record.drawing && record.landingCell !== void 0).map(recordSlot));
      if (slots.length === 0)
        return null;
      const fits = slots.filter((slot) => before.some((one2) => one2.kind === "text" && one2.role === "variable" && JSON.stringify(one2.at) === JSON.stringify(slotPrefix(slot).map(String))) || slot[4] !== void 0 && routed[index - 1].some((record) => record.phase === "transfer" && slotKey2(recordSlot(record)) === slotKey2(slot)));
      const bodies = slots.filter((slot) => !fits.includes(slot));
      const retained = new Set(after.map((one2) => JSON.stringify([one2.kind, one2.key, one2.identity])));
      const emptied = before.filter((one2) => slots.some((slot) => beneath(one2.at ?? [], slotPrefix(slot))) || !carries.some(([cell, at]) => beneath(one2.at ?? [], [cell, ...at])) || retained.has(JSON.stringify([one2.kind, one2.key, one2.identity])));
      return { parked: landedPrimitives(emptied, after, fits), slots: fits, bodies, sources };
    });
    const samples = [...transitionSamples(paces, holdMs)];
    return {
      count: 1 + samples.length,
      drawings: paces.map((pace) => pace.drawings),
      bags,
      rewrites,
      promotions,
      active: semanticFrames.map((frame2) => frame2.kind === "query" || frame2.kind === "answer" ? /* @__PURE__ */ new Set() : focusSlots(frame2)),
      durations: [roundHalfEven(holdMs), ...samples.map((sample2) => sample2.duration)],
      width,
      height,
      samples,
      motion,
      progressCurve,
      settleCurve,
      canvas,
      stageWidth: staged.stage[2],
      primitives,
      laidAs,
      held: marks,
      scale: staged.scale,
      lit: semanticFrames.map(litPlaces),
      regions,
      belts,
      whole: [whole.x, whole.y, whole.width, whole.height],
      places: owners,
      parents,
      margins,
      routed,
      arrivals
    };
  }
  var slotKey2 = ([cell, at]) => JSON.stringify([cell, at]);
  var slotPrefix = ([cell, at]) => [cell, ...at];
  var landedSpan = ([cell, at, landed, run, landsIn]) => [landsIn ?? cell, landed ?? at, run];
  var landedIn = (primitives, slot) => {
    const [cell, at, run] = landedSpan(slot);
    return primitivesUnderSpan(primitives, [cell], at, run);
  };
  function slotBounds(primitives, cell, at) {
    let hit = null;
    for (const primitive of primitivesAt(primitives, [cell, ...at])) {
      if (primitive.kind === "path")
        return pathBounds(primitive);
      if (primitive.kind === "hit")
        hit = [primitive.x, primitive.y, primitive.x + primitive.w, primitive.y + primitive.h];
    }
    return hit;
  }
  function spanBounds(primitives, [cell, at, run]) {
    const rooms = spanPaths(at, run).map((one2) => slotBounds(primitives, cell, one2));
    if (rooms.length === 0 || rooms.some((room) => room === null))
      return null;
    const held = rooms;
    return [
      Math.min(...held.map(([left]) => left)),
      Math.min(...held.map(([, top]) => top)),
      Math.max(...held.map(([, , right]) => right)),
      Math.max(...held.map(([, , , bottom]) => bottom))
    ];
  }
  function landedPrimitives(current, future, holes) {
    const gaps = /* @__PURE__ */ new Map();
    for (const [cell, at, landed, run] of holes) {
      if (run === void 0 || landed === void 0 || at.length === 0)
        continue;
      const written = gaps.get(cell) ?? /* @__PURE__ */ new Map();
      written.set(JSON.stringify(at.slice(0, -1)), { index: at.at(-1), run, shift: at.at(-1) - landed.at(-1) });
      gaps.set(cell, written);
    }
    const output = [];
    const placed = /* @__PURE__ */ new Set();
    for (const primitive of current) {
      const path2 = primitive.at ?? [];
      const matching = holes.filter((slot) => beneath(path2, slotPrefix(slot)));
      if (matching.length === 0) {
        const written = path2.length === 0 ? void 0 : gaps.get(path2[0]);
        if (written === void 0) {
          output.push(primitive);
          continue;
        }
        const bound = [path2[0], ...boundPath(path2.slice(1).map(Number), written).map(String)];
        output.push({ ...primitive, at: bound, key: primitive.key.replace(/\[[^\]]*\]/, pathKey(bound)) });
        continue;
      }
      for (const hole of matching) {
        const key2 = JSON.stringify(hole);
        if (placed.has(key2))
          continue;
        const [cell, at] = hole;
        const value = landedSpan(hole);
        const was = slotBounds(current, cell, at);
        const now = spanBounds(future, value);
        if (was === null || now === null) {
          output.push(primitive);
          continue;
        }
        placed.add(key2);
        output.push(...fitBlockInk(landedIn(future, hole), now, was));
      }
    }
    return output;
  }
  function landingSlots(records2) {
    const slots = /* @__PURE__ */ new Map();
    for (const record of records2) {
      if (record.phase !== "transfer" || !record.drawing || record.into === void 0 || record.targetPath === void 0)
        continue;
      if (record.landingCell !== void 0)
        continue;
      const slot = recordSlot(record);
      slots.set(slotKey2(slot), slot);
    }
    return [...slots.values()];
  }
  function recordSlot(record) {
    return [
      record.into,
      record.targetPath,
      record.landingPath ?? record.targetPath,
      record.landingRun,
      record.landingCell
    ];
  }
  function landing(before, after, slot, layout2) {
    const [cell, at] = slot;
    const value = landedSpan(slot);
    const was = slotBounds(before, cell, at);
    const now = spanBounds(after, value);
    if (was === null || now === null)
      return null;
    const fullDx = slot[4] === void 0 ? (now[0] + now[2] - was[0] - was[2]) / 2 : 0;
    const fullDy = slot[4] === void 0 ? (now[1] + now[3] - was[1] - was[3]) / 2 : 0;
    const dx = fullDx * layout2;
    const dy = fullDy * layout2;
    const hole = [was[0] + dx, was[1] + dy, was[2] + dx, was[3] + dy];
    const drawing = blockBindingDrawing(fitBlockInk(landedIn(after, slot), now, hole), ...value);
    if (drawing === null)
      return null;
    return {
      dx,
      dy,
      fullDx,
      fullDy,
      x: drawing.x,
      y: drawing.y,
      hole,
      drawing
    };
  }
  function openings(plan, sample2, flying, whole) {
    const after = plan.routed[sample2.index];
    const left = (1 - sample2.amount) * plan.drawings[sample2.index - 1];
    const holes = /* @__PURE__ */ new Map();
    for (const placement of flying) {
      const record = after.find((one2) => one2.phase === "transfer" && one2.drawing && one2.targetKey === placement.targetKey && one2.sourceKey === placement.sourceKey);
      if (record?.into === void 0 || record.targetPath === void 0)
        continue;
      const key2 = slotKey2([record.into, record.targetPath]);
      const hole = slotBounds(whole, record.into, record.targetPath);
      const held = holes.get(key2);
      holes.set(key2, {
        // Dependency scheduling can leave a final hop a rounding below one; its
        // variable is open by the completed transition all the same (`left`).
        opened: Math.max(held?.opened ?? 0, hole === null ? giveWay([0], left) : opened(placement, hole, interpolateCarry, left)),
        materialized: 0
      });
    }
    return holes;
  }
  function holdingHoles(before, after, drawn2, slots, layout2, opening, future) {
    const held = /* @__PURE__ */ new Map();
    const variables = new Set(before.filter((p) => p.kind === "text" && p.role === "variable").map((p) => p.key.slice(2)));
    for (const slot of slots) {
      const next = slot[4] === void 0 ? after : future;
      const moved2 = landing(before, next, slot, layout2);
      const dx = moved2?.dx ?? 0;
      const dy = moved2?.dy ?? 0;
      const toGo = dx - (moved2?.fullDx ?? 0);
      const down = dy - (moved2?.fullDy ?? 0);
      const { opened: opened2, materialized } = opening.get(slotKey2(slot)) ?? { opened: 0, materialized: 0 };
      const splice = slot[3] !== void 0;
      const [, landAt] = landedSpan(slot);
      const landed = splice ? [] : landedIn(next, slot);
      const lands = new Map(landed.filter((primitive) => primitive.kind === "text").map((primitive) => [(primitive.at ?? []).slice(1 + landAt.length).join("."), primitive]));
      const backings = new Map(landed.filter((primitive) => primitive.kind === "path" && primitive.key.startsWith("b:")).map((primitive) => [(primitive.at ?? []).slice(1 + landAt.length).join("."), primitive]));
      const opens = (primitive) => splice ? primitive.kind !== "hit" : primitive.kind === "text" && lands.get((primitive.at ?? []).slice(1 + slot[1].length).join("."))?.text !== primitive.text;
      const was = primitivesUnder(before, slotPrefix(slot)).flatMap((primitive) => {
        const relative = (primitive.at ?? []).slice(1 + slot[1].length).join(".");
        const value = lands.get(relative);
        const backing = backings.get(relative);
        const bound = primitive.kind === "path" && variables.has(primitive.key.slice(2)) && (backing !== void 0 || value && value.role !== "variable");
        const moved3 = {
          ...primitive,
          x: primitive.x + dx,
          y: primitive.y + dy,
          tx: primitive.tx + dx,
          ty: primitive.ty + dy,
          opacity: primitive.opacity * (opens(primitive) ? 1 - opened2 : 1)
        };
        return bound ? [
          {
            ...moved3,
            identity: `${moved3.identity}${BOUND}`,
            fill: backing?.fill ?? glyphBacking(value),
            stroke: ROLE_STYLES.variable.fill,
            opacity: moved3.opacity * opened2
          },
          { ...moved3, opacity: moved3.opacity * (1 - opened2) }
        ] : [moved3];
      });
      const now = (slot[4] === void 0 ? landedIn(after, slot) : []).map((primitive) => ({
        ...primitive,
        x: primitive.x + toGo,
        y: primitive.y + down,
        tx: primitive.tx + toGo,
        ty: primitive.ty + down
      }));
      const arriving = new Map(now.map((primitive) => [primitive.key, primitive]));
      const materializing = interpolate(was, now, materialized, 1 - materialized).map((primitive) => {
        const fresh2 = arriving.get(primitive.key);
        return materialized > 0 && primitive.kind === "text" && fresh2?.kind === "text" && fresh2.identity === primitive.identity && fresh2.text === primitive.text ? { ...fresh2, opacity: primitive.opacity } : primitive;
      });
      held.set(slotKey2(slot), [
        ...materializing,
        ...was.filter((p) => p.kind === "hit").map((p) => ({ ...p, opacity: p.opacity * (1 - materialized) })),
        ...now.filter((p) => p.kind === "hit").map((p) => ({ ...p, opacity: p.opacity * materialized }))
      ].filter((primitive) => primitive.opacity > 0));
    }
    const owner = /* @__PURE__ */ new Map();
    for (const slot of slots) {
      for (const primitive of [...primitivesUnder(before, slotPrefix(slot)), ...landedIn(slot[4] === void 0 ? after : future, slot)]) {
        if (!owner.has(named(primitive)))
          owner.set(named(primitive), slot);
      }
    }
    const output = [];
    const placed = /* @__PURE__ */ new Set();
    for (const primitive of drawn2) {
      const slot = owner.get(named(primitive));
      if (slot === void 0) {
        output.push(primitive);
        continue;
      }
      if (placed.has(slotKey2(slot)))
        continue;
      placed.add(slotKey2(slot));
      output.push(...held.get(slotKey2(slot)) ?? []);
    }
    for (const slot of slots)
      if (!placed.has(slotKey2(slot)))
        output.push(...held.get(slotKey2(slot)) ?? []);
    return output;
  }
  function settleLandings(before, after, slots, amount, curve) {
    const layout2 = curve.at(Math.min(1, amount * 2)), restore = curve.at(Math.max(0, amount * 2 - 1));
    const drawn2 = interpolate(before, after, layout2, 1 - layout2);
    const fitted2 = /* @__PURE__ */ new Map();
    for (const slot of slots) {
      const was = spanBounds(before, landedSpan(slot)), now = spanBounds(after, landedSpan(slot));
      if (was === null || now === null)
        continue;
      const dimensions = [0, 1].map((axis) => {
        const old = was[axis + 2] - was[axis], full = now[axis + 2] - now[axis];
        return Math.min(old + (full - old) * layout2, old + (full - old) * restore);
      });
      const centres = [0, 1].map((axis) => ((was[axis] + was[axis + 2]) * (1 - layout2) + (now[axis] + now[axis + 2]) * layout2) / 2);
      const room = [
        centres[0] - dimensions[0] / 2,
        centres[1] - dimensions[1] / 2,
        centres[0] + dimensions[0] / 2,
        centres[1] + dimensions[1] / 2
      ];
      fitted2.set(slot, fitBlockInk(landedIn(after, slot), now, room));
    }
    const slotOf2 = /* @__PURE__ */ new Map();
    for (const slot of slots) {
      if (!fitted2.has(slot))
        continue;
      for (const one2 of landedIn(drawn2, slot))
        if (!slotOf2.has(one2))
          slotOf2.set(one2, slot);
    }
    const placed = /* @__PURE__ */ new Set();
    return drawn2.flatMap((one2) => {
      const slot = slotOf2.get(one2);
      if (slot === void 0)
        return [one2];
      if (placed.has(slot))
        return [];
      placed.add(slot);
      return [...fitted2.get(slot)];
    });
  }
  function flyLandings(before, parked, slots, amount, surrounding = interpolate(before, parked, amount), origins) {
    const fitted2 = /* @__PURE__ */ new Map();
    for (const slot of slots) {
      const origin = origins?.get(slot);
      const departing2 = origin === void 0 ? before : primitivesUnder(before, origin);
      const carried = new Set(departing2.map((one2) => `${one2.kind}:${one2.identity || one2.key}`));
      const target = landedIn(parked, slot).filter((one2) => origin === void 0 || carried.has(`${one2.kind}:${one2.identity || one2.key}`));
      const identities3 = new Set(target.map((one2) => `${one2.kind}:${one2.identity || one2.key}`));
      const source = departing2.filter((one2) => identities3.has(`${one2.kind}:${one2.identity || one2.key}`));
      for (const one2 of interpolateCarry(source, target, amount))
        fitted2.set(one2.key, one2);
    }
    const identities2 = new Set([...fitted2.values()].map((one2) => `${one2.kind}:${one2.identity || one2.key}`));
    return [...surrounding.filter((one2) => !identities2.has(`${one2.kind}:${one2.identity || one2.key}`)), ...fitted2.values()];
  }
  function alignMaterializing(motion, framePrimitives, previous, following, placements) {
    const targets = outgoingSubstitutionTargets(previous, following);
    if (targets.size === 0)
      return [...placements];
    const byKey = /* @__PURE__ */ new Map();
    for (const primitive of framePrimitives) {
      if (primitive.kind === "text")
        byKey.set(primitive.key, primitive);
    }
    return placements.map((placement) => {
      const primitive = byKey.get(placement.targetKey);
      if (primitive === void 0 || !targets.has(placement.targetKey))
        return placement;
      const progress = Math.max(0, 1 - (placement.tokenOpacity ?? 0));
      const linear = Math.min(1, Math.max(0, (progress - motion.materializeMoveStart) / (1 - motion.materializeMoveStart)));
      const move = linear * linear * (3 - 2 * linear);
      return {
        ...placement,
        targetX: placement.targetX + (primitive.x - placement.targetX) * move,
        targetY: placement.targetY + (primitive.y - placement.targetY) * move
      };
    });
  }
  function withoutOutgoingHoles(motion, framePrimitives, previous, following, placements) {
    const targets = outgoingSubstitutionTargets(previous.filter((record) => !record.drawing), following);
    const departed3 = /* @__PURE__ */ new Set();
    const backing = /* @__PURE__ */ new Set();
    for (const target of targets.keys()) {
      departed3.add(`${target}:x`);
      backing.add(target.replace("t:", "b:"));
    }
    const glows = /* @__PURE__ */ new Map();
    const materialization = /* @__PURE__ */ new Map();
    const lit2 = /* @__PURE__ */ new Map();
    for (const placement of placements) {
      if (placement.drawing)
        continue;
      if (placement.targetKey.startsWith("t:")) {
        glows.set(placement.targetKey.replace("t:", "b:"), placement.targetOpacity);
      }
      if (placement.targetKey !== "")
        materialization.set(placement.targetKey, placement);
      if (placement.sourceKey !== "") {
        lit2.set(placement.sourceKey, Math.max(lit2.get(placement.sourceKey) ?? 0, placement.sourceHighlight));
      }
    }
    const output = [];
    const outlined = [];
    for (const primitive of framePrimitives) {
      if (departed3.has(primitive.key))
        continue;
      if (backing.has(primitive.key)) {
        const glow2 = glows.get(primitive.key) ?? 0;
        if (glow2 > 0) {
          outlined.push({
            ...primitive,
            key: `${primitive.key}:glow`,
            identity: `${primitive.identity}:glow`,
            fill: "none",
            stroke: HIGHLIGHT,
            strokeWidth: motion.targetStrokeWidth * glow2,
            dataPath: null
          });
        }
        continue;
      }
      if (primitive.kind === "text" && targets.has(primitive.key)) {
        const placement = materialization.get(primitive.key);
        const progress = placement === void 0 ? 1 : Math.max(0, 1 - (placement.tokenOpacity ?? 0));
        const scale = motion.materializeScaleStart + (1 - motion.materializeScaleStart) * progress;
        output.push({
          ...primitive,
          x: placement === void 0 ? primitive.x : placement.targetX,
          y: placement === void 0 ? primitive.y : placement.targetY,
          size: primitive.size * scale
        });
        continue;
      }
      output.push(primitive);
    }
    for (const primitive of output) {
      if (primitive.kind !== "path")
        continue;
      const light = lit2.get(primitive.key.replace("b:", "t:"));
      if (light === void 0)
        continue;
      outlined.push({
        ...primitive,
        key: `${primitive.key}:source`,
        identity: `${primitive.identity}:source`,
        fill: "none",
        stroke: HIGHLIGHT,
        strokeWidth: motion.targetStrokeWidth,
        opacity: primitive.opacity * light,
        dataPath: null
      });
    }
    return { primitives: output, lit: outlined };
  }
  function cameraFor(stageWidth, view) {
    const scale = stageWidth / Math.max(1e-6, view[2]);
    return [scale, -view[0] * scale, -view[1] * scale];
  }
  function renderFrame(plan, framePrimitives, placements, frameRegions, tray, view, background = SITE_SETTINGS.canvas, onPrimitives, lit2 = [], motions = [], idPrefix = "") {
    const motion = plan.motion;
    const targetPaths = /* @__PURE__ */ new Map();
    for (const placement of placements) {
      const path2 = placement.targetKey.replace("t:", "b:");
      targetPaths.set(path2, Math.max(targetPaths.get(path2) ?? 0, placement.targetOpacity));
    }
    const strokes = [...lit2];
    const glyphs = /* @__PURE__ */ new Map();
    const backings = /* @__PURE__ */ new Map();
    for (const primitive of framePrimitives) {
      if (primitive.kind === "text")
        glyphs.set(primitive.key, primitive);
      if (primitive.kind === "path")
        backings.set(primitive.key, primitive);
      const glow2 = targetPaths.get(primitive.key);
      if (glow2 === void 0 || glow2 <= 0)
        continue;
      const bare = primitive.stroke === "" || primitive.stroke === "none";
      const base = bare ? 0 : primitive.strokeWidth;
      strokes.push({
        ...primitive,
        key: `${primitive.key}:lit`,
        identity: `${primitive.identity}:lit`,
        fill: "none",
        stroke: HIGHLIGHT,
        strokeWidth: base + (motion.targetStrokeWidth - base) * glow2,
        opacity: primitive.opacity * glow2,
        dataPath: null
      });
    }
    const outlineAt = (key2) => {
      const glyph = glyphs.get(key2);
      const backing = backings.get(key2.replace("t:", "b:"));
      const silhouette = glyph === void 0 || backing === void 0 ? null : blockSilhouette(backing, glyph.x, glyph.y);
      return silhouette === null ? void 0 : silhouettePoints(silhouette);
    };
    const bags = blockBags(motions, framePrimitives, SITE_SETTINGS.fontSize * plan.scale * 2);
    const bagAt = new Map(bags.map((one2) => [one2.cell, one2]));
    const bagPrefix = `${idPrefix}blocks-`;
    const decoration = bagLayers(bags, bagPrefix);
    const values = [];
    const overlay = decoration.over + substitutionOverlaySvg(placements, {
      fontSize: SITE_SETTINGS.fontSize,
      motion,
      outlineAt,
      interpolateInk: interpolateCarry,
      onValueInk: (ink) => values.push(...ink)
    }) + primitiveSvg(strokes);
    onPrimitives?.(paintedInk(framePrimitives), paintedInk(values));
    return frameMarkup(framePrimitives, plan.canvas, plan.width, plan.height, background, {
      underlay: regionsSvg(frameRegions) + (bags.length === 0 ? "" : `<defs>${bagDefs(bagPrefix)}</defs>`) + decoration.under,
      ...bags.length === 0 ? {} : { wrap: (primitive, svg2) => bagWrap(svg2, bagAt.get(primitive.at?.[0] ?? "")) },
      overlay,
      furniture: traySvg(tray, SITE_SETTINGS.canvas),
      camera: cameraFor(plan.stageWidth, view)
    });
  }
  function blockBags(motions, primitives, unit) {
    if (motions.length === 0)
      return [];
    const marked = new Set(motions.map((one2) => one2.cell));
    const grouped = /* @__PURE__ */ new Map();
    const lettering = /* @__PURE__ */ new Map();
    for (const p of paintedInk(primitives)) {
      const cell = p.at?.[0];
      if (p.kind !== "path" || !p.key.endsWith(":surface") || cell === void 0 || !marked.has(cell))
        continue;
      const bounds = lettering.get(cell) ?? [];
      bounds.push({ key: p.identity || p.key, bounds: pathBounds(p), opacity: p.opacity });
      lettering.set(cell, bounds);
    }
    const paths = new Set(primitives.filter((one2) => one2.kind === "path" && one2.dataPath !== null).map((one2) => JSON.stringify(one2.at)));
    for (const primitive of primitives) {
      const path2 = primitive.at, cell = path2?.[0];
      if (cell === void 0 || !marked.has(cell) || primitive.kind === "hit")
        continue;
      const held = grouped.get(cell) ?? [];
      const at = atomPath(path2.slice(1));
      if (primitive.kind === "path" && primitive.dataPath !== null)
        held.push({
          key: JSON.stringify([primitive.kind, primitive.identity || primitive.key]),
          at,
          surface: true,
          opacity: primitive.opacity,
          path: primitive.path,
          x: primitive.tx,
          y: primitive.ty,
          bounds: pathBounds(primitive)
        });
      else if (primitive.kind === "text" && !paths.has(JSON.stringify(path2))) {
        const width = tokenWidth(primitive.text, unit / (SITE_SETTINGS.fontSize * 2));
        const x = primitive.x - width / 2, y = primitive.y - unit / 2;
        held.push({
          key: JSON.stringify([primitive.kind, primitive.identity || primitive.key]),
          at,
          surface: true,
          opacity: primitive.opacity,
          path: `M0 0H${width}V${unit}H0Z`,
          x,
          y,
          bounds: [x, y, x + width, y + unit]
        });
      }
      grouped.set(cell, held);
    }
    return motions.flatMap((one2) => {
      const shapes = grouped.get(one2.cell);
      if (shapes === void 0 || shapes.length === 0)
        return [];
      const depth = Math.min(...shapes.map((shape) => shape.at.length));
      return [{
        ...one2,
        unit,
        lettering: lettering.get(one2.cell) ?? [],
        shapes: shapes.map((shape) => ({ ...shape, surface: shape.at.length === depth }))
      }];
    });
  }
  function blockDrawingAt(plan, sample2, background, onPrimitives, idPrefix = "") {
    return serialize(blockDrawingMarkupAt(plan, sample2, background, onPrimitives, idPrefix));
  }
  function blockDrawingMarkupAt(plan, sample2, background, onPrimitives, idPrefix = "") {
    if (sample2 === null) {
      const scene2 = blockSceneAt(plan, null);
      const opening = plan.routed[0];
      const belt2 = plan.belts[0] ?? null;
      return renderFrame(plan, heldOutlines(plan.primitives[0], null, heldAt(plan, 0), 1, plan.scale), interpolateSubstitutions(opening, opening, 1, plan.motion), scene2.regions, interpolateTray(belt2, belt2, 1), scene2.view, background, onPrimitives);
    }
    const { index: turn, amount } = sample2;
    const progress = plan.progressCurve.at(amount);
    const travel = plan.settleCurve.at(amount);
    const motions = bagMotion(plan.bags[turn - 1], plan.bags[turn], progress);
    const before = plan.routed[turn - 1];
    const after = plan.routed[turn];
    const { primitives: interpolated, heldBefore, placements } = blockInkAt(plan, sample2);
    const scene = blockSceneAt(plan, sample2);
    const { layout: layout2 } = turnLayout(plan, turn, progress);
    const { primitives: shown, lit: lit2 } = withoutOutgoingHoles(plan.motion, interpolated, before, after, placements);
    const lights = [
      ...(plan.lit[turn] ?? []).map(([cell, at]) => [cell, at, activationStrength(progress)]),
      ...placements.flatMap((placement) => placement.captures === void 0 ? [] : [
        [...placement.captures, Math.sin(Math.PI * placement.progress) * placement.opacity]
      ])
    ];
    const lighting = shown.flatMap((primitive) => {
      if (primitive.kind !== "path")
        return [];
      const parts = primitive.at;
      if (parts === null)
        return [];
      const at = atomPath(parts.slice(1)).join();
      const strength = Math.max(0, ...lights.filter(([cell, path2]) => parts[0] === cell && path2.join() === at).map(([, , one2]) => one2));
      if (strength <= 0)
        return [];
      const bare = primitive.stroke === "" || primitive.stroke === "none";
      const base = bare ? 0 : primitive.strokeWidth;
      return [{
        ...primitive,
        key: `${primitive.key}:lit`,
        identity: `${primitive.identity}:lit`,
        fill: "none",
        stroke: HIGHLIGHT,
        strokeWidth: base + (plan.motion.targetStrokeWidth - base) * strength,
        opacity: primitive.opacity * strength,
        dataPath: null
      }];
    });
    return renderFrame(plan, heldOutlines(shown, heldBefore, heldAt(plan, turn), layout2, plan.scale), placements, scene.regions, interpolateTray(plan.belts[turn - 1] ?? null, plan.belts[turn] ?? null, progress, travel), scene.view, background, onPrimitives, [...lit2, ...lighting], motions, idPrefix);
  }
  function turnLayout(plan, turn, progress) {
    const transfer = plan.routed[turn].some((record) => record.phase === "transfer" && record.drawing);
    return { transfer, layout: transfer ? Math.min(1, progress * 3) : progress };
  }
  function flights(plan, sample2, interpolated, geometry) {
    const { index: turn, amount } = sample2;
    const progress = plan.progressCurve.at(amount);
    const motions = bagMotion(plan.bags[turn - 1], plan.bags[turn], progress);
    const lifts = new Map(motions.map((one2) => [one2.cell, one2.lift * SITE_SETTINGS.fontSize * plan.scale * 2]));
    const before = plan.routed[turn - 1];
    const after = plan.routed[turn];
    const aligned = alignMaterializing(plan.motion, interpolated, before, after, interpolateSubstitutions(before, after, amount, plan.motion));
    const drawings = plan.drawings[turn - 1];
    const earlier2 = Array.from({ length: GIVE_WAY_DRAWINGS - 1 }, (_, back) => new Map(interpolateSubstitutions(before, after, Math.max(0, amount - (back + 1) / drawings), plan.motion).map((one2) => [routeKey(one2), one2])));
    const { transfer, layout: layout2 } = turnLayout(plan, turn, progress);
    const landings = /* @__PURE__ */ new Map();
    if (transfer) {
      for (const slot of landingSlots(after)) {
        const one2 = landing(plan.primitives[turn - 1], plan.primitives[turn], slot, layout2);
        if (one2 !== null) {
          const lift2 = lifts.get(slot[0]) ?? 0;
          landings.set(slotKey2(slot), { ...one2, y: one2.y - lift2, hole: [one2.hole[0], one2.hole[1] - lift2, one2.hole[2], one2.hole[3] - lift2] });
        }
      }
    }
    return aligned.map((placement) => {
      if (!placement.drawing)
        return placement;
      const record = [...after, ...before].find((record2) => record2.targetKey === placement.targetKey && record2.sourceKey === placement.sourceKey) ?? [...after, ...before].find((record2) => record2.targetKey === placement.targetKey);
      if (!record?.into || !record.targetPath)
        return placement;
      const from = structuralPath(placement.sourceKey) ?? [];
      const prior = before.find((one2) => one2.phase === "transfer" && one2.drawing && one2.targetKey === placement.sourceKey);
      const settling = prior === void 0 ? null : blockBindingDrawing(geometry, ...landedSpan(recordSlot(prior)));
      const leaving2 = from.length === 0 ? void 0 : [from[0], atomPath(from.slice(1))];
      const filled = leaving2 === void 0 ? void 0 : landings.get(slotKey2(leaving2));
      const left = filled ?? (settling === null ? void 0 : { x: settling.x, y: settling.y, drawing: settling });
      const holeAt = left === void 0 ? void 0 : filled !== void 0 ? leaving2 : prior === void 0 ? void 0 : landedSpan(recordSlot(prior));
      const hole = holeAt === void 0 ? void 0 : interpolated.find((one2) => one2.kind === "path" && one2.key.startsWith("b:") && one2.at?.join() === [holeAt[0], ...holeAt[1]].join());
      const departure = left === void 0 ? placement.drawing.source : hole === void 0 ? left.drawing : { ...left.drawing, ring: [{ ...hole, tx: hole.tx - left.x, ty: hole.ty - left.y }] };
      const source = left ?? (record.sourceRun !== void 0 ? blockBindingDrawing(interpolated, record.cell, record.path, record.sourceRun) : from.length === 0 ? null : blockBindingDrawing(interpolated, from[0], atomPath(from.slice(1))));
      const origin = source === null ? {} : { originX: source.x, originY: source.y };
      const slot = recordSlot(record);
      const elsewhere = record.landingCell !== void 0;
      const landed = elsewhere ? landing(plan.primitives[turn - 1], plan.primitives[turn + 1] ?? [], slot, 0) ?? void 0 : landings.get(slotKey2(slot));
      const setting = after.some((one2) => one2.phase === "transfer" && one2.targetKey === placement.targetKey && one2.sourceKey === placement.sourceKey);
      if (landed !== void 0 && setting) {
        const carried = progress === 1 ? 1 : plan.progressCurve.at(placement.progress);
        const hole2 = blockBindingDrawing(plan.primitives[turn - 1], slot[0], slot[1]);
        return {
          ...placement,
          ...origin,
          drawing: { source: departure, target: landed.drawing },
          ...hole2?.outline == null ? {} : { targetOutline: silhouettePoints(hole2.outline).map(([x, y]) => [x + hole2.x + landed.dx - landed.x, y + hole2.y + landed.dy - (lifts.get(slot[0]) ?? 0) - landed.y]) },
          targetX: landed.x,
          targetY: landed.y,
          progress: carried,
          earlier: earlier2.map((routes) => {
            const then = routes.get(routeKey(placement));
            const at = then === void 0 ? 0 : plan.progressCurve.at(then.progress);
            return at > 0 ? at : null;
          }),
          prepare: 0,
          tokenOpacity: carried > 0 ? 1 : 0,
          targetOpacity: placement.prepare
        };
      }
      const target = blockBindingDrawing(geometry, ...landedSpan(slot));
      const landedBefore = before.some((one2) => one2.phase === "transfer" && one2.drawing && one2.targetKey === placement.targetKey && one2.sourceKey === placement.sourceKey);
      if (landedBefore && !setting) {
        const { copy } = handover(progress);
        const border = interpolated.find((one2) => one2.kind === "path" && one2.key.startsWith("b:") && one2.at?.join() === [slot[0], ...slot[1]].join());
        const outline2 = border === void 0 || target === null ? null : blockSilhouette(border, target.x, target.y);
        return {
          ...placement,
          ...origin,
          ...target === null ? {} : {
            targetX: target.x,
            targetY: target.y,
            drawing: { source: departure, target: { ...target, ink: target.ink.map((one2) => ({ ...one2, opacity: 1 })) } }
          },
          tokenOpacity: copy,
          prepare: 0,
          ...outline2 === null ? {} : { targetOutline: silhouettePoints(outline2) }
        };
      }
      return {
        ...placement,
        ...origin,
        drawing: { ...placement.drawing, source: departure },
        ...target === null ? {} : { targetX: target.x, targetY: target.y }
      };
    });
  }
  var lastSample = /* @__PURE__ */ new WeakMap();
  function sampleEntry(plan, sample2) {
    const index = sample2?.index ?? -1, amount = sample2?.amount ?? 1;
    const held = lastSample.get(plan);
    if (held !== void 0 && held.index === index && held.amount === amount)
      return held;
    const entry = { index, amount };
    lastSample.set(plan, entry);
    return entry;
  }
  function blockInkAt(plan, sample2) {
    const entry = sampleEntry(plan, sample2);
    entry.ink ??= inkOf2(plan, sample2);
    return entry.ink;
  }
  function inkOf2(plan, sample2) {
    const progress = plan.progressCurve.at(sample2.amount);
    const { transfer, layout: layout2 } = turnLayout(plan, sample2.index, progress);
    const before = plan.primitives[sample2.index - 1];
    const after = plan.primitives[sample2.index];
    const arrival = plan.arrivals[sample2.index];
    const settledSlots = transfer ? [] : landingSlots(plan.routed[sample2.index - 1]);
    const fitting4 = arrival !== null && arrival !== void 0 && arrival.slots.length > 0;
    const base = fitting4 ? sample2.amount <= 0.5 ? flyLandings(before, arrival.parked, arrival.slots, plan.progressCurve.at(sample2.amount * 2)) : settleLandings(arrival.parked, after, arrival.slots, sample2.amount * 2 - 1, plan.progressCurve) : settledSlots.length > 0 ? settleLandings(before, after, settledSlots, sample2.amount, plan.progressCurve) : interpolateBirths(before, after, plan.bags[sample2.index], layout2);
    const drawn2 = arrival?.bodies.length ? flyLandings(before, after, arrival.bodies, progress, base, arrival.sources) : base;
    const fading = arrival != null || settledSlots.length > 0 ? (() => {
      const retained = new Set(after.map((one2) => `${one2.kind}:${one2.identity || one2.key}`));
      const original = new Map(before.map((one2) => [`${one2.kind}:${one2.identity || one2.key}`, one2.opacity]));
      return drawn2.map((one2) => {
        const key2 = `${one2.kind}:${one2.identity || one2.key}`;
        return retained.has(key2) || !original.has(key2) ? one2 : { ...one2, opacity: original.get(key2) * leaving(progress) };
      });
    })() : drawn2;
    const rewrites = settledSlots.length === 0 ? plan.rewrites[sample2.index] : plan.rewrites[sample2.index].filter(({ at }) => !settledSlots.some((slot) => {
      const [cell, landing2, run] = landedSpan(slot);
      return beneathSpan(at, [cell], landing2, run);
    }));
    const computed = growRewrites(before, after, fading, rewrites, progress);
    const continuous = retireIntoValues(before, after, computed, plan.promotions[sample2.index], progress);
    const arriving = plan.routed[sample2.index - 1].filter((record) => record.phase === "transfer" && record.drawing && record.landingCell !== void 0 && record.targetPath !== void 0);
    const risen = arriving.length === 0 ? continuous : (() => {
      const { landed } = handover(progress);
      const settled2 = new Map(after.map((primitive) => [primitive.key, primitive.opacity]));
      return continuous.map((primitive) => {
        const path2 = primitive.at ?? [];
        const under2 = arriving.some((record) => beneathSpan(path2, [record.landingCell], record.landingPath ?? record.targetPath, record.landingRun));
        return under2 && primitive.kind !== "hit" ? { ...primitive, opacity: (settled2.get(primitive.key) ?? primitive.opacity) * landed } : primitive;
      });
    })();
    const holes = transfer ? [...landingSlots(plan.routed[sample2.index]), ...plan.routed[sample2.index].filter((record) => record.phase === "transfer" && record.drawing && record.landingCell !== void 0).map(recordSlot)] : [];
    const heldWith = (opening) => transfer ? holdingHoles(before, after, risen, holes, layout2, opening, plan.primitives[sample2.index + 1] ?? []) : settledSlots.length > 0 ? holdingHoles(plan.primitives[sample2.index - 2], continuous, risen, settledSlots, 1, new Map(settledSlots.map((slot) => [slotKey2(slot), { opened: 1, materialized: handover(progress).landed }])), []) : risen;
    const motions = bagMotion(plan.bags[sample2.index - 1], plan.bags[sample2.index], progress);
    const lift2 = SITE_SETTINGS.fontSize * plan.scale * 2;
    const previous = heldAt(plan, sample2.index - 1);
    const origin = settledSlots.length === 0 ? void 0 : heldAt(plan, sample2.index - 2);
    const heldBefore = origin === void 0 ? previous : {
      held: new Map([...origin.held].filter(([key2]) => !previous.drawn.has(key2)).concat([...previous.held])),
      drawn: /* @__PURE__ */ new Set([...origin.drawn, ...previous.drawn])
    };
    const lights = firingLights(plan.bags[sample2.index - 1], plan.bags[sample2.index], progress);
    const active = /* @__PURE__ */ new Set([
      ...plan.active[sample2.index - 1],
      ...plan.active[sample2.index],
      ...[...plan.bags[sample2.index - 1]?.fired ?? [], ...plan.bags[sample2.index]?.fired ?? []].map((copy) => copy.cell)
    ]);
    const layer = (one2) => {
      const cell = one2.at?.[0] ?? "";
      return active.has(cell) ? 2 : lights.has(cell) ? 1 : 0;
    };
    const finished = (held) => {
      const lit2 = lights.size === 0 ? held : held.flatMap((one2) => one2.kind !== "path" || !one2.key.startsWith("b:") || !lights.has(one2.at?.[0] ?? "") ? [one2] : [one2, {
        ...one2,
        key: `${one2.key}:firing`,
        identity: `${one2.identity}:firing`,
        dataPath: null,
        fill: one2.fill === SITE_SETTINGS.holeFill ? "none" : SITE_SETTINGS.outlineBlockColor,
        stroke: HIGHLIGHT,
        opacity: one2.opacity * lights.get(one2.at[0])
      }]);
      const ordered = lights.size === 0 ? lit2 : [...lit2].sort((a, b) => layer(a) - layer(b));
      return liftedPrimitives(ordered, motions, lift2);
    };
    const geometry = liftedPrimitives(continuous, motions, lift2);
    const whole = finished(heldWith(/* @__PURE__ */ new Map()));
    if (!transfer)
      return { geometry, primitives: whole, heldBefore, placements: flights(plan, sample2, whole, geometry) };
    const primitives = finished(heldWith(openings(plan, sample2, flights(plan, sample2, whole, geometry), whole)));
    return { geometry, primitives, heldBefore, placements: flights(plan, sample2, primitives, geometry) };
  }
  function interpolateBirths(before, after, bag, amount) {
    const origins = birthCopies(before, after, bag);
    const firing = new Set(bag?.fired?.map((one2) => one2.cell));
    const isFiring = (one2) => firing.has(one2.at?.[0] ?? "");
    if (firing.size === 0)
      return interpolate(origins, after, amount);
    return [
      ...interpolate(origins.filter((one2) => !isFiring(one2)), after.filter((one2) => !isFiring(one2)), amount),
      ...interpolate(origins.filter(isFiring), after.filter(isFiring), firingTravel(amount)).map((one2) => ({ ...one2, opacity: one2.opacity * Math.min(1, amount * 2) }))
    ];
  }
  function liftedPrimitives(primitives, motions, unit) {
    if (motions.length === 0)
      return primitives;
    const lifts = new Map(motions.map((one2) => [one2.cell, one2.lift * unit]));
    return primitives.map((one2) => {
      const lift2 = lifts.get(one2.at?.[0] ?? "") ?? 0;
      return lift2 === 0 ? one2 : { ...one2, y: one2.y - lift2, ty: one2.ty - lift2 };
    });
  }
  function heldAt(plan, turn) {
    return { held: plan.held[turn], drawn: drawnNames(plan.primitives[turn]) };
  }
  function birthCopies(before, after, bag) {
    const births = new Map(bagCopies(bag).map((one2) => [one2.cell, one2]));
    if (births.size === 0)
      return before;
    const firing = new Set(bag?.fired?.map((one2) => one2.cell));
    const byCell = (primitives) => {
      const cells = /* @__PURE__ */ new Map();
      for (const primitive of primitives) {
        const path2 = primitive.at;
        if (path2 === null)
          continue;
        const held = cells.get(path2[0]) ?? /* @__PURE__ */ new Map();
        held.set(`${primitive.key[0]}:${JSON.stringify(path2.slice(1))}`, primitive);
        cells.set(path2[0], held);
      }
      return cells;
    };
    const was = byCell(before), now = byCell(after);
    const identities2 = new Set(before.map((one2) => `${one2.kind}:${one2.identity}`));
    const retained = new Set(after.map((one2) => `${one2.kind}:${one2.identity}`));
    const root2 = (cell) => cell?.get("b:[]") ?? cell?.get("t:[]");
    const used = /* @__PURE__ */ new Set(), copies = [];
    for (const fresh2 of after) {
      if (identities2.has(`${fresh2.kind}:${fresh2.identity}`))
        continue;
      const path2 = fresh2.at, birth = births.get(path2?.[0] ?? "");
      if (path2 === null || birth === void 0)
        continue;
      const source = was.get(birth.from), parent = root2(source), target = root2(now.get(birth.cell));
      if (parent === void 0 || target === void 0)
        throw new RangeError(`bag birth ${birth.cell} has no drawn parent or child`);
      const old = source?.get(`${fresh2.key[0]}:${JSON.stringify(path2.slice(1))}`);
      if (old === void 0 || !morphable(old, fresh2) && !(firing.has(birth.cell) && old.kind === "text"))
        continue;
      if (!retained.has(`${old.kind}:${old.identity}`))
        used.add(old);
      copies.push({ ...old, key: fresh2.key, identity: fresh2.identity, at: fresh2.at });
    }
    return [...before.filter((one2) => !used.has(one2)), ...copies];
  }
  function blockSceneAt(plan, sample2) {
    const entry = sampleEntry(plan, sample2);
    entry.scene ??= sceneOf(plan, sample2, sample2 === null ? null : blockInkAt(plan, sample2).primitives);
    return entry.scene;
  }
  function sceneOf(plan, sample2, drawn2) {
    const turn = sample2?.index ?? 0;
    const before = Math.max(0, turn - 1);
    const progress = sample2 == null ? 1 : plan.progressCurve.at(sample2.amount);
    const travel = sample2 == null ? 1 : plan.settleCurve.at(sample2.amount);
    const blended = interpolateRegions(plan.regions[before], plan.regions[turn], progress, travel);
    const settled2 = sample2 === null || sample2.amount === 1;
    const regions = drawn2 === null || settled2 ? blended : fittedRegions(plan, turn, progress, blended, drawn2);
    return { regions, camera: cameraFor(plan.stageWidth, plan.whole), view: plan.whole };
  }
  function fittedRegions(plan, turn, progress, blended, drawn2) {
    const was = plan.places[turn - 1], now = plan.places[turn];
    const origins = new Map(bagCopies(plan.bags[turn]).map((one2) => [one2.cell, one2.from]));
    const holding2 = (key2) => {
      const chain = [];
      for (let at = key2; at !== void 0 && !chain.includes(at); at = plan.parents[at])
        chain.push(at);
      return chain;
    };
    const owner = (cell) => {
      if (cell === void 0)
        return void 0;
      const from2 = was.get(cell) ?? was.get(origins.get(cell) ?? ""), to2 = now.get(cell);
      if (from2 === void 0 || to2 === void 0 || from2 === to2)
        return to2 ?? from2;
      const before = new Set(holding2(from2));
      return holding2(to2).find((box3) => before.has(box3));
    };
    const contents = drawn2.filter((primitive) => primitive.kind === "path" && primitive.dataPath !== null).map((primitive) => [owner(primitive.at?.[0]), pathBounds(primitive), primitive.opacity]);
    const from = plan.margins[turn - 1], to = plan.margins[turn];
    const pad = (holder, edges) => {
      const a = from.get(holder) ?? to.get(holder), b = to.get(holder) ?? a;
      const margin = a.map((value, side) => value + (b[side] - value) * progress);
      return [edges[0] - margin[0], edges[1] - margin[1], edges[2] + margin[2], edges[3] + margin[3]];
    };
    return fitRegions(blended, plan.parents, contents, false, pad);
  }

  // build/src/workspace/lazy.js
  function lazyMap(source, map) {
    const result = new Array(source.length);
    for (let index = 0; index < source.length; index += 1) {
      Object.defineProperty(result, index, {
        enumerable: true,
        configurable: true,
        get() {
          const value = map(source[index], index);
          Object.defineProperty(result, index, { value, enumerable: true, configurable: false, writable: false });
          return value;
        }
      });
    }
    return result;
  }

  // build/src/workspace/spaces.js
  function positionBlockSpaces(base, semantic, positions, cells = /* @__PURE__ */ new Map()) {
    const placement = spacePlacement(semantic, positions, cells);
    const at = (index, key2) => placement.cell(index, structuralPath(key2)?.[0] ?? "");
    const move = (frame2, offsetOf) => frame2.map((one2) => {
      const offset = offsetOf(one2.key);
      return {
        ...one2,
        x: one2.x + offset.x,
        y: one2.y + offset.y,
        tx: one2.tx + offset.x,
        ty: one2.ty + offset.y
      };
    });
    return {
      ...base,
      primitives: lazyMap(base.primitives, (frame2, index) => move(frame2, (key2) => at(index, key2))),
      arrivals: lazyMap(base.arrivals, (arrival, index) => arrival === null ? null : {
        ...arrival,
        parked: move(arrival.parked, (key2) => {
          const path2 = structuralPath(key2) ?? [];
          const slot = arrival.slots.find(([cell, at2, landed, run, landsIn]) => beneathSpan(path2, [landsIn ?? cell], landed ?? at2, run));
          return placement.cell(index - 1, slot?.[0] ?? path2[0] ?? "");
        })
      }),
      regions: lazyMap(base.regions, (frame2) => frame2.map((one2) => {
        const offset = placement.region(one2.key);
        return { ...one2, x: one2.x + offset.x, y: one2.y + offset.y };
      })),
      routed: lazyMap(base.routed, (frame2, index) => frame2.map((one2) => {
        const turn = one2.phase === "source" ? index + 1 : index;
        const from = at(turn, one2.sourceKey);
        const into = at(turn, one2.targetKey);
        return {
          ...one2,
          originX: one2.originX + from.x,
          originY: one2.originY + from.y,
          targetX: one2.targetX + into.x,
          targetY: one2.targetY + into.y
        };
      })),
      belts: lazyMap(base.belts, (belt2, index) => belt2 === null ? null : {
        ...belt2,
        items: belt2.items.map((one2) => {
          if (one2.originX === void 0)
            return one2;
          const offset = placement.cell(Math.max(0, index - 1), one2.key.split("#")[0]);
          return { ...one2, originX: one2.originX + offset.x, originY: one2.originY + offset.y };
        })
      })
    };
  }

  // build/src/workspace/model.js
  function stepDrawing(run, step) {
    const bounded = Math.max(0, Math.min(step, run.semantic.length - 1));
    return timeline(run).settledAt[bounded];
  }
  function drawingStep(run, drawing) {
    if (drawing <= 0)
      return 0;
    const samples = timeline(run).samples;
    return samples[Math.min(drawing, samples.length) - 1].index;
  }
  function settled(run, drawing) {
    return drawing <= 0 || timeline(run).samples[drawing - 1]?.amount === 1;
  }
  function sampleAt(run, drawing) {
    const at = Math.max(0, Math.min(drawing, run.count - 1));
    if (at === 0)
      return null;
    const sample2 = timeline(run).samples[at - 1];
    if (sample2 === void 0)
      throw new RangeError(`drawing ${drawing} names a transition this run does not have`);
    return sample2;
  }
  var timelines = /* @__PURE__ */ new WeakMap();
  function timeline(run) {
    let made = timelines.get(run.paces);
    if (made === void 0) {
      const samples = [...transitionSamples(run.paces, 0)];
      const settledAt = [0];
      samples.forEach((sample2, at) => {
        if (sample2.amount === 1)
          settledAt.push(at + 1);
      });
      made = { samples, settledAt };
      timelines.set(run.paces, made);
    }
    return made;
  }
  function editable(program2) {
    return program2.run !== null && program2.grain === "step";
  }
  var playbackTimes = /* @__PURE__ */ new WeakMap();
  function advancePlayback(run, cursor, held, elapsed, speed) {
    let times = playbackTimes.get(run);
    if (times === void 0) {
      const prefix = [0];
      for (const duration of run.durations)
        prefix.push(prefix.at(-1) + duration);
      times = prefix;
      playbackTimes.set(run, times);
    }
    const rate = Math.max(0.05, speed);
    const time = times[cursor] + (held + Math.max(0, elapsed)) * rate;
    const total = times.at(-1);
    const tolerance = Number.EPSILON * Math.max(total, time) * 4;
    let phase = time % total;
    if (total - phase <= tolerance)
      phase = 0;
    let low = 0, high = run.count;
    while (low + 1 < high) {
      const mid = low + high >>> 1;
      if (times[mid] <= phase + tolerance)
        low = mid;
      else
        high = mid;
    }
    return { cursor: low, held: Math.max(0, phase - times[low]) / rate };
  }
  function beginStep(program2, by, previous, reducedMotion = false) {
    const run = program2.run;
    if (run === null)
      return { cursor: 0, motion: null };
    const from = program2.playing && previous !== null ? previous.to : program2.cursor;
    const to = moved({ ...program2, cursor: from }, by);
    if (program2.grain === "frame" || reducedMotion || from === to)
      return { cursor: to, motion: null };
    const pace = run.paces[drawingStep(run, Math.max(from, to)) - 1];
    const duration = pace.morphMs * Math.abs(to - from) / pace.drawings;
    return duration === 0 ? { cursor: to, motion: null } : { cursor: from, motion: { from, to, duration, elapsed: 0 } };
  }
  function advanceStep(motion, elapsed, speed, reducedMotion = false) {
    const time = reducedMotion ? motion.duration : motion.elapsed + Math.max(0, elapsed) * Math.max(0.05, speed);
    const tolerance = Number.EPSILON * Math.max(1, motion.duration, time) * 4;
    if (time >= motion.duration - tolerance)
      return { cursor: motion.to, motion: null };
    const distance = Math.abs(motion.to - motion.from);
    const frames = Math.floor(distance * time / motion.duration + Number.EPSILON * distance * 4);
    return {
      cursor: motion.from + Math.sign(motion.to - motion.from) * frames,
      motion: { ...motion, elapsed: time }
    };
  }
  function moved(program2, by) {
    const run = program2.run;
    if (run === null)
      return 0;
    if (program2.grain === "frame") {
      return Math.max(0, Math.min(run.count - 1, program2.cursor + by));
    }
    const step = drawingStep(run, program2.cursor) - (by > 0 && !settled(run, program2.cursor) ? 1 : 0);
    return stepDrawing(run, Math.max(0, Math.min(run.semantic.length - 1, step + by)));
  }
  function program(id, name, source, at) {
    return {
      id,
      name,
      source,
      at,
      view: "graph",
      grain: "step",
      visible: true,
      locked: false,
      playing: false,
      speed: 1,
      cursor: 0,
      run: null,
      error: null,
      diagnostics: [],
      stale: false
    };
  }

  // build/src/workspace/nudge.js
  var ON_IT = 0.5;
  function nudged(frame2, nudges) {
    if (nudges.size === 0)
      return frame2;
    const moved2 = [];
    const nodes = frame2.nodes.map((node) => {
      const nudge = nudges.get(node.key);
      if (nudge === void 0)
        return node;
      moved2.push({ x: node.x, y: node.y, dx: nudge.dx, dy: nudge.dy });
      return { ...node, x: node.x + nudge.dx, y: node.y + nudge.dy };
    });
    if (moved2.length === 0)
      return frame2;
    const shift = (x, y) => {
      for (const one2 of moved2) {
        if (Math.abs(x - one2.x) <= ON_IT && Math.abs(y - one2.y) <= ON_IT) {
          return [x + one2.dx, y + one2.dy];
        }
      }
      return [x, y];
    };
    const edges = frame2.edges.map((edge) => {
      const [x1, y1] = shift(edge.x1, edge.y1);
      const [x2, y2] = shift(edge.x2, edge.y2);
      if (x1 === edge.x1 && y1 === edge.y1 && x2 === edge.x2 && y2 === edge.y2)
        return edge;
      return { ...edge, x1, y1, x2, y2 };
    });
    const bag = frame2.bag?.map((one2) => ({ ...one2, shapes: one2.shapes.map((shape) => {
      const nudge = nudges.get(shape.key);
      if (nudge === void 0)
        return shape;
      const [left, top, right, bottom] = shape.bounds;
      return {
        ...shape,
        x: shape.x + nudge.dx,
        y: shape.y + nudge.dy,
        bounds: [left + nudge.dx, top + nudge.dy, right + nudge.dx, bottom + nudge.dy]
      };
    }) }));
    return { ...frame2, nodes, edges, ...bag === void 0 ? {} : { bag } };
  }

  // build/src/workspace/run.js
  var DEFAULT_WIDTH = 720;
  function pacesFor(demands, settings, maxFrames) {
    return stepPaces(demands, {
      morphMs: settings.morphMs,
      stepMs: settings.stepMs,
      maxFrames,
      explicit: settings.framesPerStep ?? void 0
    });
  }
  function restoreRun(data) {
    return {
      ...data,
      prepared: lazyMap(data.frames, framePreparer()),
      drawings: Array.from({ length: data.count }, () => null),
      blocks: null
    };
  }
  function drawnAt2(run, sample2, motion, progress, settle) {
    if (sample2 === null) {
      const opening = run.prepared[0];
      if (opening === void 0)
        throw new RangeError("a run with no opening frame");
      return interpolate2(opening, opening, 1, motion, 1);
    }
    const { index: step, amount } = sample2;
    const first = run.prepared[step - 1];
    const second = run.prepared[step];
    if (first === void 0 || second === void 0) {
      throw new RangeError(`transition ${step} is not one this run has`);
    }
    const drawings = run.paces[step - 1]?.drawings;
    const grid = drawings === void 0 ? void 0 : {
      earlier: Array.from({ length: GIVE_WAY_DRAWINGS - 1 }, (_, back) => progress.at(Math.max(0, amount - (back + 1) / drawings))),
      left: (1 - amount) * drawings
    };
    return interpolate2(first, second, progress.at(amount), motion, settle.at(amount), grid);
  }
  function frameAt(run, drawing, settings) {
    return frameAtSample(run, sampleAt(run, drawing), settings);
  }
  var lastFrames = /* @__PURE__ */ new WeakMap();
  function frameAtSample(run, sample2, settings) {
    const index = sample2?.index ?? -1, amount = sample2?.amount ?? 1;
    const held = lastFrames.get(run);
    if (held !== void 0 && held.index === index && held.amount === amount && held.settings === settings)
      return held.frame;
    const frame2 = drawnAt2(run, sample2, settings.substitutionMotion, settings.progressCurve, settings.settleCurve);
    lastFrames.set(run, { index, amount, settings, frame: frame2 });
    return frame2;
  }
  function drawingMarkupOf(run, drawing, settings, idPrefix, activation = DEFAULT_ACTIVATION_GLOW, background = "none", nudges = /* @__PURE__ */ new Map()) {
    const at = Math.max(0, Math.min(drawing, run.count - 1));
    const held = run.drawings[at];
    const plain2 = background === "none" && nudges.size === 0 && settled(run, at);
    if (held !== null && held !== void 0 && plain2)
      return held;
    const frame2 = frameAt(run, at, settings);
    const markup = graphFrameMarkup(nudged(frame2, nudges), run.width, run.height, background, settings.substitutionMotion, activation, idPrefix);
    if (plain2)
      run.drawings[at] = markup;
    return markup;
  }
  function blockPacing(run, settings, width = DEFAULT_WIDTH) {
    return pacing({
      width,
      paces: pacesFor(run.demands, settings, Math.max(settings.maxFrames, run.semantic.length)),
      holdMs: settings.holdMs,
      motion: settings.substitutionMotion,
      activation: settings.activationGlow,
      progressCurve: settings.progressCurve,
      settleCurve: settings.settleCurve,
      minScale: settings.minScale,
      maxGrowth: settings.maxStageGrowth
    });
  }
  function blocksOf(run, settings, width = run.layoutWidth) {
    if (run.blocks !== null)
      return run.blocks;
    if (run.placement !== void 0) {
      run.blocks = positionBlockSpaces(blocksOf(run.placement.base, settings, width), run.semantic, run.placement.positions, run.placement.cells);
      return run.blocks;
    }
    const plan = blockPlan(run.semantic, blockPacing(run, settings, width));
    run.blocks = plan;
    return plan;
  }
  var asked2 = /* @__PURE__ */ new WeakMap();
  function blocksMade(run, settings) {
    if (run.blocks !== null)
      return run.blocks;
    return run.placement !== void 0 && run.placement.base.blocks !== null ? blocksOf(run, settings) : null;
  }
  function askBlocks(run, settings, make) {
    const base = run.placement?.base ?? run;
    let request = asked2.get(base);
    if (request === void 0) {
      request = base.blocks !== null ? Promise.resolve(base.blocks) : make(base.semantic, blockPacing(base, settings, base.layoutWidth)).then((plan) => {
        base.blocks ??= plan;
        return base.blocks;
      });
      asked2.set(base, request);
      request.catch(() => {
        if (asked2.get(base) === request)
          asked2.delete(base);
      });
    }
    return request.then(() => blocksOf(run, settings));
  }
  function blockMarkupAt(run, drawing, settings, background = "none", onPrimitives, idPrefix = "") {
    return blockDrawingMarkupAt(blocksOf(run, settings), sampleAt(run, drawing), background, onPrimitives, idPrefix);
  }
  function blockSceneOf(run, drawing, settings) {
    return blockSceneAt(blocksOf(run, settings), sampleAt(run, drawing));
  }
  function drawingSize(run, view, settings) {
    const layout2 = view === "blocks" ? blocksOf(run, settings) : run;
    return { width: layout2.width, height: layout2.height };
  }
  function sideBySideLayout(graph, blocks2) {
    const aspect = Math.sqrt(graph.width / graph.height * (blocks2.width / blocks2.height));
    const at = (scale) => {
      const cell = Math.max(1, Math.round(340 * aspect * scale));
      const panel = Math.max(1, Math.round(340 * scale));
      const gap = Math.max(1, Math.round(28 * scale));
      const label = Math.max(1, Math.round(30 * scale));
      return {
        cell,
        panel,
        gap,
        label,
        fontSize: Math.max(8, Math.round(13 * scale)),
        width: cell * 2 + gap,
        height: label + panel
      };
    };
    const fits = (whole) => whole.width <= MAX_DIMENSION && whole.height <= MAX_DIMENSION;
    const drawn2 = Math.max(graph.width, blocks2.width) / (340 * aspect);
    if (fits(at(drawn2)))
      return at(drawn2);
    if (!fits(at(0)))
      return at(0);
    let fitting4 = 0;
    let over = drawn2;
    for (; ; ) {
      const middle = (fitting4 + over) / 2;
      if (middle <= fitting4 || middle >= over)
        return at(fitting4);
      if (fits(at(middle)))
        fitting4 = middle;
      else
        over = middle;
    }
  }
  function exportSize(run, view, settings) {
    if (view !== "side-by-side")
      return drawingSize(run, view, settings);
    const { width, height } = sideBySideLayout(drawingSize(run, "graph", settings), drawingSize(run, "blocks", settings));
    return { width, height };
  }
  function exportDrawing(run, drawing, view, settings, plate = {}) {
    return exportAt(run, sampleAt(run, drawing), view, settings, plate);
  }
  function exportFrame(run, sample2, view, settings, plate = {}) {
    return exportAt(run, sample2, view, settings, plate);
  }
  function exportAt(run, sample2, view, settings, plate) {
    const background = plate.background ?? CANVAS_BG;
    const graph = (size = exportSize(run, "graph", settings)) => graphFrameSvg(nudged(frameAtSample(run, sample2, settings), plate.nudges ?? /* @__PURE__ */ new Map()), size.width, size.height, background, settings.substitutionMotion, settings.activationGlow, plate.idPrefix ?? "");
    const blocks2 = (size = exportSize(run, "blocks", settings)) => blockDrawingAt({ ...blocksOf(run, settings), ...size }, sample2, background, void 0, plate.idPrefix ?? "");
    if (view === "graph")
      return graph();
    if (view === "blocks")
      return blocks2();
    const graphSize = exportSize(run, "graph", settings);
    const blocksSize = exportSize(run, "blocks", settings);
    const { cell, panel, gap, label, fontSize, width, height } = sideBySideLayout(drawingSize(run, "graph", settings), drawingSize(run, "blocks", settings));
    const caption = (x, said) => `<text x="${x}" y="${label / 2}" font-size="${fontSize}" fill="#8b949e" text-anchor="middle" dominant-baseline="central" ${faceAttributes(PLAIN_FACE)}>${escapeText(said)}</text>`;
    const lane = (x, size, drawn2) => `<svg x="${x}" y="${label}" width="${cell}" height="${panel}" viewBox="0 0 ${size.width} ${size.height}">${drawn2}</svg>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${background}"/>` + caption(cell / 2, "graph") + caption(cell + gap + cell / 2, "blocks") + lane(0, graphSize, graph(graphSize)) + lane(cell + gap, blocksSize, blocks2(blocksSize)) + `</svg>`;
  }
  function animationOf(run, view, settings, plate = {}) {
    const samples = [null, ...transitionSamples(animationPaces(run, settings), settings.holdMs)];
    return {
      frames: samples.map((sample2, index) => ({
        // Each frame names its ids apart from every other frame's, so any number
        // of them can share one document, as the canvas rasterizer stacks them.
        svg: exportAt(run, sample2, view, settings, { ...plate, idPrefix: `${plate.idPrefix ?? ""}${index}-` }),
        delay: sample2 === null ? Math.round(settings.holdMs) : sample2.duration
      })),
      ...exportSize(run, view, settings),
      background: plate.background ?? CANVAS_BG
    };
  }
  function animationPaces(run, settings) {
    return pacesFor(run.demands, settings, settings.maxFrames);
  }
  function animationTiming(run, settings) {
    let frames = 1;
    let durationMs = Math.round(settings.holdMs);
    for (const sample2 of transitionSamples(animationPaces(run, settings), settings.holdMs)) {
      frames += 1;
      durationMs += sample2.duration;
    }
    return { frames, durationMs };
  }
  function scaledAnimation(animation, scale) {
    const [width, height] = scaledSize(animation.width, animation.height, scale);
    if (width === animation.width && height === animation.height)
      return animation;
    return {
      ...animation,
      width,
      height,
      frames: animation.frames.map((frame2) => ({
        delay: frame2.delay,
        svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${animation.width} ${animation.height}">${frame2.svg}</svg>`
      }))
    };
  }
  function positionedRun(base, positions, settings, cells = /* @__PURE__ */ new Map()) {
    const snapshot = new Map(positions);
    const cellSnapshot = new Map(cells);
    const frames = positionGraphSpaces(base.frames, base.semantic, settings.substitutionMotion, snapshot, cellSnapshot);
    return {
      ...base,
      frames,
      prepared: lazyMap(frames, (frame2, index) => preparePositionedFrame(frame2, base.prepared[index])),
      drawings: Array.from({ length: base.count }, () => null),
      blocks: null,
      placement: { base, positions: snapshot, cells: cellSnapshot }
    };
  }

  // build/src/workspace/export-panel.js
  var EXPORT_PANEL = "ws-export";
  var KIND_NAMES = { picture: "Picture", gif: "GIF", video: "Video" };
  var LANES = [
    { value: "graph", label: "Graph", title: "The graph lane" },
    { value: "blocks", label: "Blocks", title: "The block lane" },
    { value: "side-by-side", label: "Both", title: "Both lanes, side by side" }
  ];
  var ENCODING_NAMES = {
    "mp4-h264": { label: "MP4 \xB7 H.264", title: "Plays almost everywhere: phones, slides, QuickTime and video sites" },
    "webm-vp9": { label: "WebM \xB7 VP9", title: "Keeps transparency; plays in Chrome, Edge and Firefox" },
    "mp4-av1": { label: "MP4 \xB7 AV1", title: "The smallest file, for recent players" }
  };
  var FILE_NAMES = { png: "PNG", svg: "SVG", gif: "GIF", mp4: "MP4", webm: "WebM" };
  function bytes(count) {
    if (count < 1024)
      return `${count} B`;
    if (count < 1024 * 1024)
      return `${Math.round(count / 1024)} KB`;
    return `${(count / (1024 * 1024)).toFixed(1)} MB`;
  }
  function clock(ms) {
    const seconds = Math.max(0, Math.round(ms / 1e3));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }
  function segmented(name, legend, options, pick) {
    const inputs = /* @__PURE__ */ new Map();
    const row = element("div", { class: "ws-seg-row" });
    for (const option of options) {
      const input = element("input", { type: "radio", name: `${EXPORT_PANEL}-${name}`, value: option.value });
      input.addEventListener("change", () => {
        if (input.checked)
          pick(option.value);
      });
      inputs.set(option.value, input);
      row.append(element("label", option.title === void 0 ? {} : { title: option.title }, [input, element("span", {}, [option.label])]));
    }
    return { field: element("fieldset", { class: "ws-seg" }, [element("legend", {}, [legend]), row]), inputs };
  }
  function show(row, on, unavailable = /* @__PURE__ */ new Map()) {
    for (const [value, input] of row.inputs) {
      input.checked = value === on;
      const why = unavailable.get(value);
      input.disabled = why !== void 0;
      const label = input.parentElement;
      if (why === void 0)
        label.removeAttribute("data-unavailable");
      else
        label.setAttribute("data-unavailable", why);
    }
  }
  function exportPanel(host2) {
    const law = host2.settings;
    const kept = preference("export", decodeChoices, DEFAULT_CHOICES, pageStorage(), (message) => host2.notice(message, "error"));
    let chosen = kept.read();
    let bound = null;
    let pending2 = null;
    let lane = "graph";
    const jobs = /* @__PURE__ */ new Map();
    const encodable = /* @__PURE__ */ new Map();
    const choose = (next) => {
      chosen = { ...chosen, ...next };
      if (chosen.backdrop === "transparent" && !keepsAlpha(chosen.encoding))
        chosen = { ...chosen, encoding: "webm-vp9" };
      kept.write(chosen);
      render();
    };
    const sized2 = (kind, size) => choose({ sizes: { ...chosen.sizes, [kind]: size } });
    const root2 = element("div", {
      id: EXPORT_PANEL,
      class: "ws-export",
      popover: "auto",
      role: "dialog",
      "aria-labelledby": `${EXPORT_PANEL}-title`
    });
    const form = element("form", { novalidate: "" });
    const title = element("h2", { id: `${EXPORT_PANEL}-title` }, ["Export"]);
    const closer = element("button", { type: "button", class: "ws-icon", title: "Close", "aria-label": "Close export" }, [icon("x", 16)]);
    closer.addEventListener("click", () => close());
    const preview = element("div", { class: "ws-export-preview", "aria-hidden": "true" });
    const kinds = segmented("kind", "Format", EXPORT_KINDS.map((kind) => ({ value: kind, label: KIND_NAMES[kind] })), (value) => choose({ kind: value }));
    const lanes = segmented("lane", "Lane", LANES, (value) => {
      lane = value;
      render();
    });
    const sizeSlot = element("div", { class: "ws-export-size" });
    let sizes = null;
    let sizesFor = null;
    const width = element("input", {
      type: "number",
      min: "2",
      max: String(MAX_CUSTOM_WIDTH),
      step: "1",
      inputmode: "numeric",
      "aria-label": "Width in pixels"
    });
    width.addEventListener("change", () => {
      const wanted = Math.round(Number(width.value));
      if (!Number.isFinite(wanted) || wanted < 2 || wanted > MAX_CUSTOM_WIDTH) {
        host2.notice(`A width is a whole number of pixels from 2 to ${MAX_CUSTOM_WIDTH}`, "error");
        render();
        return;
      }
      sized2(chosen.kind, { width: chosen.kind === "video" ? 2 * Math.round(wanted / 2) : wanted });
    });
    const custom = element("label", { class: "ws-export-custom" }, [width, element("span", {}, ["px wide"])]);
    const backdrops = segmented("backdrop", "Background", [
      { value: "canvas", label: "Canvas", title: "The canvas's own colour behind the drawing" },
      { value: "transparent", label: "Transparent", title: "Nothing behind the drawing" }
    ], (value) => choose({ backdrop: value }));
    const pictureTypes = segmented("picture-type", "File", PICTURE_TYPES.map((type) => ({
      value: type,
      label: type.toUpperCase(),
      title: type === "png" ? "Pixels, at the size chosen" : "The drawing itself, sharp at any size, carrying its faces"
    })), (value) => choose({ pictureType: value }));
    const encodings = segmented("encoding", "Encoding", VIDEO_ENCODINGS.map((encoding) => ({ value: encoding, ...ENCODING_NAMES[encoding] })), (value) => choose({ encoding: value }));
    const rates = segmented("fps", "Frame rate", FRAME_RATES.map((fps) => ({ value: String(fps), label: `${fps} fps` })), (value) => choose({ fps: Number(value) }));
    const qualities = segmented("quality", "Quality", QUALITIES.map((quality) => ({
      value: quality,
      label: quality.charAt(0).toUpperCase() + quality.slice(1)
    })), (value) => choose({ quality: value }));
    const speeds = segmented("speed", "Speed", SPEEDS.map((speed) => ({ value: String(speed), label: `${speed}\xD7` })), (value) => choose({ speed: Number(value) }));
    const holds = segmented("hold", "Hold the end", END_HOLDS.map((hold) => ({ value: String(hold), label: hold === 0 ? "None" : `${hold} s` })), (value) => choose({ endHold: Number(value) }));
    const advancedRows = element("div", { class: "ws-export-rows" });
    const advanced = element("details", { class: "ws-export-advanced" }, [element("summary", {}, ["Advanced"]), advancedRows]);
    const facts = element("p", { class: "ws-export-facts", role: "status" });
    const notes = element("ul", { class: "ws-export-notes" });
    const source = element("button", { type: "button", class: "ws-export-quiet", title: "Save the program's MeTTa source" }, [
      icon("file-plus", 14),
      element("span", {}, ["Save source"])
    ]);
    source.addEventListener("click", () => {
      const program2 = bound === null ? null : host2.program(bound);
      if (program2 !== null)
        save(new Blob([program2.source], { type: "text/plain;charset=utf-8" }), fileName(program2.name, "metta"));
    });
    const copy = element("button", { type: "button", class: "ws-export-quiet", title: "Copy the picture to the clipboard" }, [
      icon("copy", 14),
      element("span", {}, ["Copy"])
    ]);
    copy.addEventListener("click", () => {
      if (bound !== null)
        void copyPicture(bound);
    });
    const go = element("button", { type: "submit", class: "ws-export-go" });
    const progress = element("progress", { "aria-label": "Export progress" });
    const progressText = element("span", { class: "ws-export-progress-text" });
    const cancel = element("button", { type: "button", class: "ws-export-quiet" }, ["Cancel"]);
    cancel.addEventListener("click", () => {
      if (bound !== null)
        jobs.get(bound)?.stop.abort();
    });
    const idle = element("div", { class: "ws-export-actions" }, [source, copy, go]);
    const busy = element("div", { class: "ws-export-busy" }, [
      element("div", { class: "ws-export-progress" }, [progress, cancel]),
      progressText
    ]);
    form.append(element("header", {}, [title, closer]), preview, kinds.field, lanes.field, sizeSlot, backdrops.field, advanced, facts, notes, idle, busy);
    root2.append(form);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (bound !== null)
        void start2(bound);
    });
    root2.addEventListener("beforetoggle", (event) => {
      if (event.newState === "closed") {
        const hadFocus = root2.contains(document.activeElement);
        const was = release();
        if (was !== null && hadFocus)
          host2.share(was)?.focus();
        return;
      }
      const id = pending2;
      pending2 = null;
      const program2 = id === null ? null : host2.program(id);
      if (id === null || program2 === null) {
        event.preventDefault();
        return;
      }
      bound = id;
      lane = program2.view;
      delete preview.dataset["drawn"];
      const share = host2.share(id);
      share?.classList.add("ws-export-anchor");
      share?.setAttribute("aria-expanded", "true");
      render();
      for (const [value, input] of kinds.inputs)
        input.autofocus = value === chosen.kind;
    });
    function release() {
      const was = bound;
      bound = null;
      for (const anchor of document.querySelectorAll(".ws-export-anchor"))
        anchor.classList.remove("ws-export-anchor");
      if (was !== null)
        host2.share(was)?.setAttribute("aria-expanded", "false");
      return was;
    }
    function paced(run, choices) {
      return { paces: atSpeed(run.paces, choices.speed), holdMs: law.holdMs / choices.speed };
    }
    function planned2(id) {
      const run = host2.run(id);
      if (run === null || lane !== "graph" && !host2.blocksReady(id))
        return null;
      const kind = chosen.kind;
      const size = chosen.sizes[kind];
      const background = chosen.backdrop === "transparent" ? TRANSPARENT2 : CANVAS_BG;
      const drawing = exportSize(run, lane, law);
      const output = outputSize(kind, drawing, size);
      if (kind === "gif") {
        const { frames: frames2, durationMs: durationMs2 } = animationTiming(run, law);
        return { kind, view: lane, drawing, output, frames: frames2, durationMs: durationMs2, extension: "gif", background };
      }
      if (kind === "picture") {
        return { kind, view: lane, drawing, output, frames: 1, durationMs: 0, extension: chosen.pictureType, background };
      }
      const { paces, holdMs } = paced(run, chosen);
      const { durationMs, frames } = videoLength(paces, holdMs, chosen.endHold * 1e3, chosen.fps);
      return { kind, view: lane, drawing, output, frames, durationMs, extension: containerOf(chosen.encoding).extension, background };
    }
    function videoPlan(plan, choices, encoding = choices.encoding) {
      return {
        encoding,
        width: plan.output.width,
        height: plan.output.height,
        fps: choices.fps,
        quality: choices.quality,
        transparent: plan.background === TRANSPARENT2
      };
    }
    function refusedEncodings(plan) {
      const refused = /* @__PURE__ */ new Map();
      let asking = false;
      for (const encoding of VIDEO_ENCODINGS) {
        const asked3 = videoPlan(plan, chosen, encoding);
        if (asked3.transparent && !keepsAlpha(encoding)) {
          refused.set(encoding, `${containerOf(encoding).extension.toUpperCase()} cannot carry transparency`);
          continue;
        }
        const key2 = JSON.stringify(asked3);
        const known = encodable.get(key2);
        if (known === void 0) {
          encodable.set(key2, "asking");
          videoEncoder().then((video) => video.writable(asked3)).then((can) => encodable.set(key2, can), (error) => {
            encodable.delete(key2);
            host2.notice(error.message, "error");
          }).finally(() => render());
        }
        if (known === void 0 || known === "asking") {
          if (encoding === chosen.encoding)
            asking = true;
        } else if (!known) {
          refused.set(encoding, `This browser cannot encode ${ENCODING_NAMES[encoding].label} at ${asked3.width} \xD7 ${asked3.height}`);
        }
      }
      return { refused, asking };
    }
    function sizeRow(kind) {
      if (sizes !== null && sizesFor === kind)
        return sizes;
      sizesFor = kind;
      sizes = segmented("size", "Size", [
        ...presetsOf(kind).map((preset) => ({ value: String(preset), label: presetName(kind, preset) })),
        { value: "custom", label: "Custom" }
      ], (value) => {
        if (value !== "custom") {
          sized2(kind, { preset: Number(value) });
          return;
        }
        const plan = bound === null ? null : planned2(bound);
        sized2(kind, { width: plan === null ? 1280 : plan.output.width });
        width.focus();
        width.select();
      });
      sizes.field.append(custom);
      sizeSlot.replaceChildren(sizes.field);
      return sizes;
    }
    function render() {
      if (bound === null)
        return;
      const id = bound;
      const program2 = host2.program(id);
      if (program2 === null) {
        close();
        return;
      }
      title.replaceChildren("Export ", element("span", { class: "ws-export-name" }, [program2.name]));
      const job = jobs.get(id) ?? null;
      const plan = planned2(id);
      const kind = chosen.kind;
      show(kinds, kind);
      show(lanes, lane);
      const size = chosen.sizes[kind];
      show(sizeRow(kind), "preset" in size ? String(size.preset) : "custom");
      custom.hidden = !("width" in size);
      if ("width" in size && document.activeElement !== width)
        width.value = String(size.width);
      show(backdrops, chosen.backdrop);
      const rows = [];
      let ready = plan !== null;
      let refusal = null;
      if (kind === "picture") {
        show(pictureTypes, chosen.pictureType);
        rows.push(pictureTypes.field);
      } else if (kind === "video" && plan !== null) {
        const { refused, asking } = refusedEncodings(plan);
        show(encodings, chosen.encoding, refused);
        show(rates, String(chosen.fps));
        show(qualities, chosen.quality);
        show(speeds, String(chosen.speed));
        show(holds, String(chosen.endHold));
        rows.push(encodings.field, rates.field, qualities.field, speeds.field, holds.field);
        refusal = refused.get(chosen.encoding) ?? null;
        ready &&= refusal === null && !asking;
      }
      advancedRows.replaceChildren(...rows);
      advanced.hidden = rows.length === 0;
      const warned = [];
      if (plan === null) {
        facts.textContent = program2.error !== null ? "The program did not run, so there is nothing to export." : host2.run(id) !== null ? "Laying out the blocks\u2026" : "Nothing to export until the program has run.";
      } else {
        const said = kind === "picture" && chosen.pictureType === "svg" ? [`opens at ${plan.output.width} \xD7 ${plan.output.height}`, "sharp at any size"] : [`${plan.output.width} \xD7 ${plan.output.height} px`];
        if (kind !== "picture")
          said.push(`${(plan.durationMs / 1e3).toFixed(1)} s`, `${plan.frames} frames`);
        if (kind === "video")
          said.push(`${chosen.fps} fps`);
        facts.textContent = said.join(" \xB7 ");
        if (plan.background === TRANSPARENT2) {
          warned.push("The drawing is coloured for a dark page, so it needs something dark behind it wherever it goes.");
          if (kind === "gif")
            warned.push("A GIF has one level of transparency, so the drawing's soft edges come out hard.");
          if (kind === "video")
            warned.push("Transparent video is WebM with an alpha channel: Chrome, Edge and Firefox show it, and Safari plays it without the transparency.");
        }
        if (refusal !== null)
          warned.push(`${refusal}. Choose another encoding or a smaller size.`);
      }
      notes.replaceChildren(...warned.map((line2) => element("li", {}, [line2])));
      const run = host2.run(id);
      preview.classList.toggle("ws-export-clear", chosen.backdrop === "transparent");
      const drawn2 = `${lane} ${plan?.background} ${program2.cursor}`;
      if (run === null || plan === null) {
        preview.replaceChildren();
        delete preview.dataset["drawn"];
      } else if (preview.dataset["drawn"] !== drawn2) {
        preview.dataset["drawn"] = drawn2;
        draw(preview, exportDrawing(run, program2.cursor, lane, law, {
          ...host2.plate(id),
          background: plan?.background ?? CANVAS_BG,
          idPrefix: `${EXPORT_PANEL}-preview-`
        }));
      }
      const extension = kind === "video" ? containerOf(chosen.encoding).extension : kind === "gif" ? "gif" : chosen.pictureType;
      const noun = FILE_NAMES[extension] ?? extension.toUpperCase();
      go.replaceChildren(icon("download", 15), element("span", {}, [`Export ${noun}`]));
      go.disabled = !ready || job !== null;
      copy.hidden = !(kind === "picture" && chosen.pictureType === "png");
      copy.disabled = plan === null || job !== null;
      idle.hidden = job !== null;
      busy.hidden = job === null;
      root2.setAttribute("aria-busy", String(job !== null));
      if (job !== null)
        paintProgress(job);
    }
    function paintProgress(job) {
      progress.max = Math.max(1, job.total);
      progress.value = job.done;
      const spent2 = performance.now() - job.started;
      const left = job.done > 0 ? spent2 / job.done * (job.total - job.done) : Number.NaN;
      progressText.textContent = job.total <= 1 ? `Writing ${job.file}` : `Frame ${job.done} of ${job.total}${Number.isFinite(left) ? ` \xB7 about ${clock(left)} left` : ""}`;
    }
    function paintShare(id) {
      const share = host2.share(id);
      if (share === null)
        return;
      const job = jobs.get(id);
      share.classList.toggle("ws-exporting", job !== void 0);
      if (job === void 0)
        share.style.removeProperty("--done");
      else
        share.style.setProperty("--done", String(job.total === 0 ? 0 : job.done / job.total));
    }
    const painting = /* @__PURE__ */ new Map();
    function progressed(id) {
      if (painting.has(id))
        return;
      painting.set(id, requestAnimationFrame(() => {
        painting.delete(id);
        const job = jobs.get(id);
        if (job !== void 0 && bound === id)
          paintProgress(job);
        paintShare(id);
      }));
    }
    async function copyPicture(id) {
      const program2 = host2.program(id);
      const run = host2.run(id);
      const plan = planned2(id);
      if (program2 === null || run === null || plan === null)
        return;
      const svg2 = exportDrawing(run, program2.cursor, plan.view, law, { ...host2.plate(id), background: plan.background });
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": pictureOf(svg2, plan.drawing, plan.output, plan.background) })]);
        host2.notice(`Copied ${program2.name} as a ${plan.output.width} \xD7 ${plan.output.height} picture`, "word");
      } catch (error) {
        host2.notice(`${program2.name}: the picture could not be copied (${error.message})`, "error");
      }
    }
    async function start2(id) {
      const program2 = host2.program(id);
      const run = host2.run(id);
      const plan = planned2(id);
      if (program2 === null || run === null || plan === null || jobs.has(id))
        return;
      const choices = chosen;
      const plate = { ...host2.plate(id), background: plan.background };
      const file = fileName(program2.name, plan.extension);
      const job = { file, done: 0, total: plan.frames, started: performance.now(), stop: new AbortController() };
      jobs.set(id, job);
      render();
      paintShare(id);
      const heard = (done, total) => {
        job.done = done;
        job.total = total;
        progressed(id);
      };
      try {
        let blob;
        if (plan.kind === "picture") {
          const svg2 = exportDrawing(run, program2.cursor, plan.view, law, plate);
          blob = choices.pictureType === "svg" ? await vectorOf(svg2, plan.drawing, plan.output) : await pictureOf(svg2, plan.drawing, plan.output, plan.background);
          heard(1, 1);
        } else if (plan.kind === "gif") {
          const animation = scaledAnimation(animationOf(run, plan.view, law, plate), plan.output.width / plan.drawing.width);
          if (!canvasHolds(animation)) {
            throw new RangeError(`this browser cannot draw a ${animation.width} \xD7 ${animation.height} frame; choose a smaller size`);
          }
          blob = await gifOf(animation, heard, job.stop.signal);
        } else {
          const { paces, holdMs } = paced(run, choices);
          const frames = (function* drawn2() {
            let index = 0;
            for (const sample2 of videoSamples(paces, holdMs, choices.endHold * 1e3, choices.fps)) {
              yield exportFrame(run, sample2, plan.view, law, { ...plate, idPrefix: `${plate.idPrefix ?? ""}v${index}-` });
              index += 1;
            }
          })();
          blob = await videoOf({ count: plan.frames, drawing: plan.drawing, background: plan.background, frames }, videoPlan(plan, choices), heard, job.stop.signal);
        }
        save(blob, file);
        host2.notice(`Saved ${file} \xB7 ${bytes(blob.size)}`, "word");
      } catch (error) {
        if (error.name === "AbortError")
          host2.notice(`${program2.name}: export cancelled, nothing saved`, "word");
        else
          host2.notice(`${program2.name}: ${error.message}`, "error");
      } finally {
        jobs.delete(id);
        const frame2 = painting.get(id);
        if (frame2 !== void 0)
          cancelAnimationFrame(frame2);
        painting.delete(id);
        paintShare(id);
        if (bound === id)
          render();
      }
    }
    function close() {
      if (root2.matches(":popover-open"))
        root2.hidePopover();
    }
    function pressed(id) {
      if (bound !== null && bound !== id)
        close();
      pending2 = id;
    }
    return {
      element: root2,
      pressed,
      close,
      openFor: () => bound,
      job: (id) => jobs.get(id) ?? null,
      refresh: render
    };
  }

  // build/src/workspace/app/shell.js
  var GRID_FINE = "#242a33";
  var GRID_MAJOR = "#303945";
  function gridding() {
    const rule = (id, stroke) => {
      const line2 = svg("path", { d: "", fill: "none", stroke, "stroke-width": "1" });
      return [svg("pattern", { id, patternUnits: "userSpaceOnUse" }, [line2]), line2];
    };
    const [fine, fineLine] = rule("ws-grid-fine", GRID_FINE);
    const [major, majorLine] = rule("ws-grid-major", GRID_MAJOR);
    const fineFill = svg("rect", { width: "100%", height: "100%", fill: "url(#ws-grid-fine)" });
    const majorFill = svg("rect", { width: "100%", height: "100%", fill: "url(#ws-grid-major)" });
    const grid = svg("svg", { class: "ws-grid", "aria-hidden": "true" }, [
      svg("defs", {}, [fine, major]),
      fineFill,
      majorFill
    ]);
    return {
      grid,
      rule(scale, pan) {
        const ruled = gridOf(scale);
        const shift = `translate(${pan.x} ${pan.y})`;
        for (const [pattern, line2, spacing] of [
          [fine, fineLine, ruled.finePixels],
          [major, majorLine, ruled.majorPixels]
        ]) {
          const step = spacing.toFixed(3);
          pattern.setAttribute("width", step);
          pattern.setAttribute("height", step);
          pattern.setAttribute("patternTransform", shift);
          line2.setAttribute("d", `M${step} 0H0V${step}`);
        }
        fineFill.setAttribute("opacity", ruled.fineOpacity.toFixed(3));
      }
    };
  }
  var ZOOM_STEP = 1.3;
  var NOTICE_MS = 5200;
  function createShell(ctx) {
    const shell = element("div", { class: "ws" });
    const side = element("aside", { class: "ws-side", "aria-label": "Programs" });
    const notices = element("div", { class: "ws-notices", "aria-live": "polite" });
    const SIDE = { least: 190, most: 620, usual: 300 };
    function pressable(mark, says, press, extra = "", size = 16) {
      const button = element("button", {
        type: "button",
        class: `ws-icon${extra === "" ? "" : ` ${extra}`}`,
        title: says,
        "aria-label": says
      });
      button.append(icon(mark, size));
      button.addEventListener("click", press);
      return button;
    }
    function chooseExample(example) {
      const id = ctx.programs.add(example.title, example.source);
      ctx.sidebar.select(id);
      ctx.camera.visit(id);
    }
    function sidebarHead() {
      const examples = element("button", { type: "button", class: "ws-examples", title: "Browse MeTTa examples" }, ["Examples"]);
      examples.addEventListener("click", () => openExamples(shell, chooseExample));
      const open = element("input", { type: "file", accept: ".metta,text/plain", class: "ws-open" });
      open.addEventListener("change", () => {
        void importFiles(open.files);
        open.value = "";
      });
      const label = pressable("file-plus", "Import a .metta file", () => open.click());
      return element("header", { class: "ws-head" }, [
        pressable("plus", "New program", () => {
          const id = ctx.programs.add(`program ${ctx.workspace.programs.length + 1}`, "!(+ 1 2)");
          ctx.sidebar.select(id);
        }),
        label,
        open,
        examples,
        pressable("panel-left-close", "Hide the list", () => shelve(true), "ws-shelve")
      ]);
    }
    function canvasTools() {
      const show2 = pressable("panel-left-open", "Show the list", () => shelve(false), "ws-unshelve");
      const stack = (...buttons) => element("div", { class: "ws-stack" }, buttons);
      return [
        show2,
        element("div", { class: "ws-tools" }, [
          stack(pressable("layout-grid", "Lay the programs out in rows", () => {
            ctx.camera.take();
            ctx.camera.organise();
            ctx.camera.frameAll();
          }), pressable("maximize", "Frame everything", () => {
            ctx.camera.take();
            ctx.camera.frameAll();
          })),
          stack(pressable("plus", "Zoom in", () => ctx.camera.zoomBy(ZOOM_STEP)), pressable("minus", "Zoom out", () => ctx.camera.zoomBy(1 / ZOOM_STEP)))
        ])
      ];
    }
    function grip() {
      const bar = element("div", {
        class: "ws-grip",
        title: "Drag or use arrow keys to resize. Double-click to reset.",
        role: "separator",
        tabindex: "0",
        "aria-label": "Sidebar width",
        "aria-orientation": "vertical",
        "aria-valuemin": String(SIDE.least),
        "aria-valuemax": String(SIDE.most),
        "aria-valuenow": String(SIDE.usual)
      });
      let from = null;
      const widen = (width) => {
        const room = Math.max(SIDE.least, Math.min(SIDE.most, window.innerWidth - 320));
        const value = Math.max(SIDE.least, Math.min(room, width));
        shell.style.setProperty("--side", `${value}px`);
        bar.setAttribute("aria-valuenow", String(Math.round(value)));
        bar.setAttribute("aria-valuemax", String(room));
      };
      bar.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || from !== null)
          return;
        from = { x: event.clientX, width: side.getBoundingClientRect().width, pointer: event.pointerId };
        bar.classList.add("ws-resizing");
        ctx.input.capture(event, bar);
        event.preventDefault();
      });
      bar.addEventListener("pointermove", (event) => {
        if (from === null || from.pointer !== event.pointerId)
          return;
        widen(from.width + (event.clientX - from.x));
      });
      const release = () => {
        const pointer = from?.pointer;
        from = null;
        bar.classList.remove("ws-resizing");
        if (pointer !== void 0 && bar.hasPointerCapture(pointer))
          bar.releasePointerCapture(pointer);
      };
      ctx.cancelInputs.add(release);
      bar.addEventListener("pointerup", release);
      bar.addEventListener("pointercancel", release);
      bar.addEventListener("lostpointercapture", release);
      window.addEventListener("blur", release);
      bar.addEventListener("keydown", (event) => {
        const width = side.getBoundingClientRect().width;
        if (event.key === "ArrowLeft")
          widen(width - 16);
        else if (event.key === "ArrowRight")
          widen(width + 16);
        else if (event.key === "Home")
          widen(SIDE.least);
        else if (event.key === "End")
          widen(SIDE.most);
        else if (event.key === "Enter")
          widen(SIDE.usual);
        else if (event.key === "Escape" && from !== null) {
          widen(from.width);
          release();
        } else
          return;
        event.preventDefault();
      });
      bar.addEventListener("dblclick", () => widen(SIDE.usual));
      return bar;
    }
    function shelve(away) {
      shell.classList.toggle("ws-shelved", away);
      side.inert = away;
      if (away)
        shell.querySelector(".ws-unshelve")?.focus();
    }
    const resize = new ResizeObserver(() => {
      if (!ctx.active)
        return;
      ctx.room = ctx.canvas.getBoundingClientRect();
      for (const title of ctx.root.querySelectorAll("textarea.ws-name"))
        ctx.sidebar.fitTitle(title);
      const framedNow = ctx.camera.framesItself();
      if (framedNow !== null)
        ctx.camera.look(ctx.camera.framing(framedNow));
      else
        ctx.drawing.paintWorld();
    });
    function measure2() {
      ctx.room = ctx.canvas.getBoundingClientRect();
      resize.observe(ctx.canvas);
    }
    function stopMeasuring() {
      resize.disconnect();
    }
    function notice(message, kind) {
      const said = element("div", { class: `ws-notice ws-${kind}` }, [message]);
      notices.append(said);
      setTimeout(() => {
        said.classList.add("ws-leaving");
        setTimeout(() => said.remove(), 400);
      }, NOTICE_MS);
    }
    async function importFiles(files) {
      for (const file of [...files ?? []]) {
        const source = await file.text();
        const id = ctx.programs.add(file.name.replace(/\.metta$/i, ""), source);
        ctx.sidebar.select(id);
        ctx.camera.visit(id);
      }
    }
    function attach() {
      ctx.list = element("ol", { class: "ws-list" });
      ctx.canvas = element("main", { class: "ws-canvas", "aria-label": "Graph workspace" });
      const { grid, rule } = gridding();
      ctx.rule = rule;
      ctx.world = element("div", { class: "ws-world" });
      ctx.empty = element("section", { class: "ws-empty" }, [
        element("h2", {}, ["Start with a program"]),
        element("p", {}, ["Write MeTTa, or choose an example to explore its evaluation."])
      ]);
      const browse = element("button", { type: "button", class: "ws-primary" }, ["Browse examples"]);
      browse.addEventListener("click", () => openExamples(shell, chooseExample));
      ctx.empty.append(browse);
      side.append(sidebarHead(), ctx.list, element("footer", { class: "ws-hint" }, ["Drag a graph by its root. Drag a space by its label."]), grip());
      ctx.sidebar.reorderable(ctx.list);
      ctx.canvas.append(grid, ctx.world, ctx.empty, notices, ...canvasTools());
      shell.append(side, ctx.canvas);
      const help = pressable("circle-question-mark", "Help", () => openGuide(ctx.root, help, {
        target: (selector) => (ctx.workspace.selected === null ? null : ctx.cards.get(ctx.workspace.selected)?.node.querySelector(selector)) ?? ctx.root.querySelector(selector),
        reveal: ctx.camera.revealGuideTarget
      }), "ws-help", 23);
      ctx.root.append(element("header", { class: "ws-topbar" }, [
        element("h1", { class: "ws-brand" }, ["MeTTaGrapher"]),
        help,
        element("a", {
          class: "ws-icon ws-github",
          href: "https://github.com/MesTTo/MeTTa-Grapher",
          target: "_blank",
          rel: "noopener noreferrer",
          "aria-label": "MeTTaGrapher on GitHub",
          title: "MeTTaGrapher on GitHub"
        }, [icon("github", 23)])
      ]), shell);
      ctx.sharing = exportPanel({
        settings: ctx.law,
        program: (id) => ctx.cards.get(id)?.program ?? null,
        run: (id) => {
          const card = ctx.cards.get(id);
          return card === void 0 ? null : ctx.drawing.visibleRun(card);
        },
        blocksReady: (id) => {
          const card = ctx.cards.get(id);
          return card !== void 0 && ctx.drawing.blocksFor(card) !== null;
        },
        plate: (id) => ({ idPrefix: `${id}-`, nudges: ctx.cards.get(id)?.nudges ?? /* @__PURE__ */ new Map() }),
        share: (id) => ctx.root.querySelector(`.ws-share[data-share="${CSS.escape(id)}"]`),
        notice
      });
      ctx.root.append(ctx.sharing.element);
      ctx.room = ctx.canvas.getBoundingClientRect();
      resize.observe(ctx.canvas);
    }
    return { pressable, measure: measure2, stopMeasuring, notice, attach };
  }

  // build/src/workspace/app/sidebar.js
  function createSidebar(ctx) {
    const LIFTED = 4;
    function reorderable(rows) {
      let held = null;
      rows.addEventListener("pointerdown", (event) => {
        const target = event.target;
        if (target.closest("button, label, input, textarea") !== null)
          return;
        const row = target.closest(".ws-card");
        if (row === null)
          return;
        held = { row, startY: event.clientY, moved: false };
      });
      rows.addEventListener("pointermove", (event) => {
        if (held === null)
          return;
        const away = event.clientY - held.startY;
        if (!held.moved) {
          if (Math.abs(away) < LIFTED)
            return;
          held.moved = true;
          held.row.classList.add("ws-lifted");
          ctx.input.capture(event, rows);
        }
        held.row.style.transform = `translateY(${event.clientY - held.startY}px)`;
        const box3 = held.row.getBoundingClientRect();
        const middle = box3.top + box3.height / 2;
        const before = held.row.previousElementSibling;
        const after = held.row.nextElementSibling;
        if (before !== null && middle < before.getBoundingClientRect().top + before.offsetHeight / 2) {
          rows.insertBefore(held.row, before);
          held.startY -= before.offsetHeight;
        } else if (after !== null && middle > after.getBoundingClientRect().top + after.offsetHeight / 2) {
          rows.insertBefore(after, held.row);
          held.startY += after.offsetHeight;
        }
        held.row.style.transform = `translateY(${event.clientY - held.startY}px)`;
      });
      const drop = () => {
        if (held === null)
          return;
        const row = held.row;
        const moved2 = held.moved;
        held = null;
        row.style.transform = "";
        row.classList.remove("ws-lifted");
        if (moved2)
          ordered();
      };
      rows.addEventListener("pointerup", drop);
      rows.addEventListener("pointercancel", drop);
      ctx.cancelInputs.add(drop);
    }
    function ordered() {
      const places = /* @__PURE__ */ new Map();
      [...ctx.list.children].forEach((row, at) => {
        const id = row.dataset["id"];
        if (id !== void 0)
          places.set(id, at);
      });
      ctx.workspace.programs.sort((left, right) => (places.get(left.id) ?? 0) - (places.get(right.id) ?? 0));
      numberEntries();
    }
    function numberEntries() {
      ctx.workspace.programs.forEach((one2, index) => {
        ctx.programs.find(one2.id).entry.querySelector(".ws-index").textContent = String(index + 1);
      });
    }
    function paintEntry(id) {
      const card = ctx.programs.find(id);
      const one2 = card.program;
      const entry = card.entry;
      const open = ctx.workspace.selected === id;
      entry.replaceChildren();
      entry.classList.toggle("ws-selected", open);
      entry.classList.toggle("ws-failed", one2.error !== null);
      entry.classList.toggle("ws-hidden-program", !one2.visible);
      const gutter = element("button", {
        type: "button",
        class: "ws-gutter",
        title: one2.visible ? "Hide this program" : "Show this program",
        "aria-label": one2.visible ? "Hide this program" : "Show this program"
      });
      const at = ctx.workspace.programs.findIndex((each) => each.id === id) + 1;
      gutter.append(element("span", { class: "ws-index" }, [String(at)]));
      gutter.append(icon(one2.visible ? "eye" : "eye-off", 14));
      gutter.addEventListener("click", () => {
        if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id) {
          ctx.input.release(new PointerEvent("pointercancel", { pointerId: ctx.gesture.pointer }));
        }
        one2.visible = !one2.visible;
        paintEntry(id);
        ctx.drawing.paintProgram(id);
      });
      const name = open ? element("textarea", { class: "ws-name", rows: "1", spellcheck: "false", "aria-label": "Program title" }) : element("input", { class: "ws-name", spellcheck: "false", "aria-label": "Program title" });
      name.value = one2.name;
      name.addEventListener("input", () => {
        one2.name = name.value;
        if (name instanceof HTMLTextAreaElement)
          fitTitle(name);
      });
      const lock = ctx.shell.pressable(one2.locked ? "lock" : "lock-open", one2.locked ? "Stop following this program" : "Follow this program while it plays", () => {
        const wanted = !one2.locked;
        for (const other of ctx.workspace.programs)
          other.locked = false;
        one2.locked = wanted;
        for (const other of ctx.workspace.programs)
          paintEntry(other.id);
        for (const other of ctx.workspace.programs)
          ctx.drawing.paintProgram(other.id);
        if (wanted) {
          ctx.camera.take();
          ctx.camera.centre(id);
        }
      }, one2.locked ? "ws-on" : "", 15);
      const body = element("div", { class: "ws-body" }, [
        element("div", { class: "ws-line" }, [name, lock])
      ]);
      if (open) {
        body.append(ctx.source.sourceField(id, one2), ctx.transport.transport(id));
      } else {
        body.append(element("div", { class: "ws-peek" }, [
          one2.playing || one2.error !== null ? ctx.transport.reads(one2) : firstLine(one2.source)
        ]));
      }
      if (one2.diagnostics.length > 0) {
        body.append(element("details", { class: "ws-diagnostics" }, [
          element("summary", {}, [`${one2.diagnostics.length} evaluation note${one2.diagnostics.length === 1 ? "" : "s"}`]),
          ...one2.diagnostics.map((message) => element("p", {}, [message]))
        ]));
      }
      entry.append(gutter, body);
      if (name instanceof HTMLTextAreaElement)
        fitTitle(name);
    }
    function fitTitle(title) {
      title.style.height = "0";
      title.style.height = `${title.scrollHeight}px`;
    }
    function firstLine(source) {
      for (const line2 of source.split("\n")) {
        const said = line2.trim();
        if (said !== "")
          return said;
      }
      return "empty";
    }
    function select(id) {
      if (ctx.workspace.selected === id)
        return;
      const previous = ctx.workspace.selected;
      ctx.workspace.selected = id;
      if (ctx.sharing.openFor() !== null && ctx.sharing.openFor() !== id)
        ctx.sharing.close();
      if (previous !== null)
        paintEntry(previous);
      paintEntry(id);
      const card = ctx.cards.get(id);
      void ctx.programs.drain();
      card?.entry.scrollIntoView({ behavior: "smooth", block: "nearest" });
      if (!ctx.touched && ctx.active && ctx.gesture === null)
        ctx.camera.ease(() => ctx.camera.framed(id));
    }
    return { reorderable, numberEntries, paintEntry, fitTitle, select };
  }

  // build/src/vpsc.js
  var LAGRANGIAN_TOLERANCE = -1e-4;
  var ZERO_UPPERBOUND = -1e-10;
  var COST_TOLERANCE = 1e-4;
  var Variable = class {
    desired;
    weight;
    scale = 1;
    offset = 0;
    block = null;
    incoming = [];
    outgoing = [];
    /**
     * Position in the caller's list, and the tie break everywhere below, so two
     * rectangles that start at the same place resolve the same way on every run.
     */
    index;
    constructor(desired, weight = 1, index = 0) {
      if (weight <= 0) {
        throw new RangeError(`a variable's weight must be positive, got ${weight}`);
      }
      this.desired = desired;
      this.weight = weight;
      this.index = index;
    }
    gradient() {
      return 2 * this.weight * (this.position() - this.desired);
    }
    position() {
      const block = this.block;
      return (block.stats.scale * block.position + this.offset) / this.scale;
    }
    /** Along ACTIVE constraints only, which is the tree inside a block. */
    neighbours(previous) {
      const found = [];
      for (const constraint of this.outgoing) {
        if (constraint.active && previous !== constraint.right) {
          found.push([constraint, constraint.right]);
        }
      }
      for (const constraint of this.incoming) {
        if (constraint.active && previous !== constraint.left) {
          found.push([constraint, constraint.left]);
        }
      }
      return found;
    }
  };
  var Constraint = class {
    left;
    right;
    gap;
    equality;
    lm = 0;
    active = false;
    unsatisfiable = false;
    constructor(left, right, gap, equality = false) {
      this.left = left;
      this.right = right;
      this.gap = gap;
      this.equality = equality;
    }
    slack() {
      if (this.unsatisfiable)
        return Infinity;
      return this.right.scale * this.right.position() - this.gap - this.left.scale * this.left.position();
    }
  };
  var PositionStats = class {
    scale;
    ab = 0;
    ad = 0;
    a2 = 0;
    constructor(scale) {
      this.scale = scale;
    }
    add(variable2) {
      const a = this.scale / variable2.scale;
      const b = variable2.offset / variable2.scale;
      this.ab += variable2.weight * a * b;
      this.ad += variable2.weight * a * variable2.desired;
      this.a2 += variable2.weight * a * a;
    }
    position() {
      return this.a2 === 0 ? 0 : (this.ad - this.ab) / this.a2;
    }
  };
  var Block = class _Block {
    variables = [];
    position = 0;
    stats;
    index = 0;
    constructor(variable2) {
      variable2.offset = 0;
      this.stats = new PositionStats(variable2.scale);
      this.#add(variable2);
    }
    #add(variable2) {
      variable2.block = this;
      this.variables.push(variable2);
      this.stats.add(variable2);
      this.position = this.stats.position();
    }
    update() {
      this.stats.ab = 0;
      this.stats.ad = 0;
      this.stats.a2 = 0;
      for (const variable2 of this.variables)
        this.stats.add(variable2);
      this.position = this.stats.position();
    }
    /**
     * Lagrange multipliers over the active tree, leaves inward.
     *
     * Recursion here, as in WebCola, because the tree is inside ONE block: it is
     * as deep as the block has variables, and a drawing holds tens of forms
     * rather than the thousands of nodes a graph layout does. This is not a walk
     * over a term.
     */
    #computeLm(variable2, previous, after) {
      let gradient = variable2.gradient();
      for (const [constraint, following] of variable2.neighbours(previous)) {
        const inner = this.#computeLm(following, variable2, after);
        if (following === constraint.right) {
          gradient += inner * constraint.left.scale;
          constraint.lm = inner;
        } else {
          gradient += inner * constraint.right.scale;
          constraint.lm = -inner;
        }
        after(constraint);
      }
      return gradient / variable2.scale;
    }
    #populate(variable2, previous) {
      for (const [constraint, following] of variable2.neighbours(previous)) {
        following.offset = variable2.offset + (following === constraint.right ? constraint.gap : -constraint.gap);
        this.#add(following);
        this.#populate(following, variable2);
      }
    }
    /** The active constraint this block would split on, if any. */
    smallestLm() {
      let smallest = null;
      this.#computeLm(this.variables[0], null, (constraint) => {
        if (constraint.equality)
          return;
        if (smallest === null || constraint.lm < smallest.lm)
          smallest = constraint;
      });
      return smallest;
    }
    #smallestLmBetween(left, right) {
      this.#computeLm(left, null, () => void 0);
      let smallest = null;
      this.#findPath(left, null, right, (constraint, following) => {
        if (constraint.equality || constraint.right !== following)
          return;
        if (smallest === null || constraint.lm < smallest.lm)
          smallest = constraint;
      });
      return smallest;
    }
    #findPath(variable2, previous, target, visit) {
      let found = false;
      for (const [constraint, following] of variable2.neighbours(previous)) {
        if (!found && (following === target || this.#findPath(following, variable2, target, visit))) {
          found = true;
          visit(constraint, following);
        }
      }
      return found;
    }
    directedPath(start2, target) {
      if (start2 === target)
        return true;
      return start2.outgoing.some((constraint) => constraint.active && this.directedPath(constraint.right, target));
    }
    static split(constraint) {
      constraint.active = false;
      return [_Block.from(constraint.left), _Block.from(constraint.right)];
    }
    static from(start2) {
      const block = new _Block(start2);
      block.#populate(start2, null);
      return block;
    }
    splitBetween(left, right) {
      const constraint = this.#smallestLmBetween(left, right);
      if (constraint === null)
        return null;
      const [first, second] = _Block.split(constraint);
      return [constraint, first, second];
    }
    merge(other, constraint, distance) {
      constraint.active = true;
      for (const variable2 of other.variables) {
        variable2.offset += distance;
        this.#add(variable2);
      }
      this.position = this.stats.position();
    }
    cost() {
      let total = 0;
      for (const variable2 of this.variables) {
        const away = variable2.position() - variable2.desired;
        total += away * away * variable2.weight;
      }
      return total;
    }
  };
  var Blocks = class {
    variables;
    blocks = [];
    constructor(variables) {
      this.variables = variables;
      variables.forEach((variable2, index) => {
        const block = new Block(variable2);
        block.index = index;
        this.blocks.push(block);
      });
    }
    cost() {
      return this.blocks.reduce((total, block) => total + block.cost(), 0);
    }
    insert(block) {
      block.index = this.blocks.length;
      this.blocks.push(block);
    }
    remove(block) {
      const last = this.blocks.pop();
      if (block !== last) {
        this.blocks[block.index] = last;
        last.index = block.index;
      }
    }
    merge(constraint) {
      const left = constraint.left.block;
      const right = constraint.right.block;
      const distance = constraint.right.offset - constraint.left.offset - constraint.gap;
      if (left.variables.length < right.variables.length) {
        right.merge(left, constraint, distance);
        this.remove(left);
      } else {
        left.merge(right, constraint, -distance);
        this.remove(right);
      }
    }
    update() {
      for (const block of this.blocks)
        block.update();
    }
    split(inactive) {
      this.update();
      for (const block of [...this.blocks]) {
        const constraint = block.smallestLm();
        if (constraint === null || constraint.lm >= LAGRANGIAN_TOLERANCE)
          continue;
        const holding2 = constraint.left.block;
        for (const made of Block.split(constraint))
          this.insert(made);
        this.remove(holding2);
        inactive.push(constraint);
      }
    }
  };
  var Solver = class {
    variables;
    constraints;
    inactive;
    blocks = null;
    constructor(variables, constraints) {
      this.variables = [...variables];
      this.constraints = [...constraints];
      for (const variable2 of this.variables) {
        variable2.incoming = [];
        variable2.outgoing = [];
      }
      for (const constraint of this.constraints) {
        constraint.left.outgoing.push(constraint);
        constraint.right.incoming.push(constraint);
        constraint.active = false;
      }
      this.inactive = [...this.constraints];
    }
    #mostViolated() {
      let smallest = Infinity;
      let found = null;
      let at = this.inactive.length;
      for (let index = 0; index < this.inactive.length; index += 1) {
        const constraint = this.inactive[index];
        if (constraint.unsatisfiable)
          continue;
        const slack = constraint.slack();
        if (constraint.equality || slack < smallest) {
          smallest = slack;
          found = constraint;
          at = index;
          if (constraint.equality)
            break;
        }
      }
      if (found !== null && at !== this.inactive.length && (smallest < ZERO_UPPERBOUND && !found.active || found.equality)) {
        this.inactive[at] = this.inactive[this.inactive.length - 1];
        this.inactive.pop();
      }
      return found;
    }
    satisfy() {
      if (this.blocks === null)
        this.blocks = new Blocks(this.variables);
      const blocks2 = this.blocks;
      blocks2.split(this.inactive);
      for (; ; ) {
        const violated = this.#mostViolated();
        if (violated === null)
          break;
        if (!(violated.equality || violated.slack() < ZERO_UPPERBOUND && !violated.active)) {
          break;
        }
        const left = violated.left.block;
        const right = violated.right.block;
        if (left !== right) {
          blocks2.merge(violated);
          continue;
        }
        if (left.directedPath(violated.right, violated.left)) {
          violated.unsatisfiable = true;
          continue;
        }
        const split2 = left.splitBetween(violated.left, violated.right);
        if (split2 === null) {
          violated.unsatisfiable = true;
          continue;
        }
        const [constraint, first, second] = split2;
        blocks2.insert(first);
        blocks2.insert(second);
        blocks2.remove(left);
        this.inactive.push(constraint);
        if (violated.slack() >= 0)
          this.inactive.push(violated);
        else
          blocks2.merge(violated);
      }
    }
    solve() {
      this.satisfy();
      const blocks2 = this.blocks;
      let previous = Infinity;
      let cost = blocks2.cost();
      while (Math.abs(previous - cost) > COST_TOLERANCE) {
        this.satisfy();
        previous = cost;
        cost = blocks2.cost();
      }
      return cost;
    }
  };
  var weightOf = (rect) => rect.weight ?? 1;
  var overlapX = (left, right) => (left.width + right.width) / 2 - Math.abs(left.x - right.x);
  var overlapY = (left, right) => (left.height + right.height) / 2 - Math.abs(left.y - right.y);
  var EXTRA_GAP = 1e-3;
  function constraintsFor(rects, variables, axis, separation) {
    const made = [];
    for (let first = 0; first < rects.length; first += 1) {
      for (let second = first + 1; second < rects.length; second += 1) {
        const left = rects[first];
        const right = rects[second];
        const across = overlapX(left, right) + separation;
        const down = overlapY(left, right) + separation;
        let gap;
        let before;
        if (axis === "x") {
          if (down <= 0 || across > 0 && across > down)
            continue;
          gap = (left.width + right.width) / 2 + separation + EXTRA_GAP;
          before = left.x <= right.x;
        } else {
          if (across <= 0)
            continue;
          gap = (left.height + right.height) / 2 + separation + EXTRA_GAP;
          before = left.y <= right.y;
        }
        if (left.x === right.x && left.y === right.y) {
          before = true;
        }
        const [low, high] = before ? [first, second] : [second, first];
        made.push(new Constraint(variables[low], variables[high], gap));
      }
    }
    return made;
  }
  var ROUNDS = 8;
  function anyOverlapping(rects, separation) {
    for (let first = 0; first < rects.length; first += 1) {
      for (let second = first + 1; second < rects.length; second += 1) {
        const left = rects[first];
        const right = rects[second];
        if (overlapX(left, right) > -separation + 1e-6 && overlapY(left, right) > -separation + 1e-6) {
          return true;
        }
      }
    }
    return false;
  }
  function escape(rects, bounds) {
    let worst = 0;
    for (const rect of rects) {
      worst = Math.max(worst, bounds[0] - (rect.x - rect.width / 2), rect.x + rect.width / 2 - bounds[2], bounds[1] - (rect.y - rect.height / 2), rect.y + rect.height / 2 - bounds[3]);
    }
    return Math.max(0, worst);
  }
  var SEPARATION_SLACK = 1;
  var WALL_WEIGHT = 1e9;
  function walls(variables, rects, axis, low, high) {
    const left = new Variable(low, WALL_WEIGHT, -1);
    const right = new Variable(high, WALL_WEIGHT, variables.length);
    const made = [];
    variables.forEach((variable2, index) => {
      const rect = rects[index];
      const half = (axis === "x" ? rect.width : rect.height) / 2;
      made.push(new Constraint(left, variable2, half));
      made.push(new Constraint(variable2, right, half));
    });
    return { edges: [left, right], made };
  }
  function removeOverlaps(rects, separation = 0, bounds) {
    if (rects.length < 2) {
      if (bounds === void 0)
        return rects.map((rect) => [rect.x, rect.y]);
      return rects.map((rect) => [
        Math.min(Math.max(rect.x, bounds[0] + rect.width / 2), bounds[2] - rect.width / 2),
        Math.min(Math.max(rect.y, bounds[1] + rect.height / 2), bounds[3] - rect.height / 2)
      ]);
    }
    let current = [...rects];
    let escaped = Infinity;
    for (let round = 0; round < ROUNDS; round += 1) {
      const loose = anyOverlapping(current, Math.max(0, separation - SEPARATION_SLACK));
      const outside = bounds === void 0 ? 0 : escape(current, bounds);
      if (!loose && outside <= 1e-6)
        break;
      if (!loose && outside >= escaped - 1e-6) {
        break;
      }
      escaped = outside;
      const across = current.map((rect, index) => new Variable(rect.x, weightOf(rect), index));
      let pinned = constraintsFor(current, across, "x", separation);
      let edges = [];
      if (bounds !== void 0) {
        const walled = walls(across, current, "x", bounds[0], bounds[2]);
        edges = walled.edges;
        pinned = [...pinned, ...walled.made];
      }
      new Solver([...across, ...edges], pinned).solve();
      current = current.map((rect, index) => ({
        ...rect,
        x: across[index].position()
      }));
      const down = current.map((rect, index) => new Variable(rect.y, weightOf(rect), index));
      pinned = constraintsFor(current, down, "y", separation);
      edges = [];
      if (bounds !== void 0) {
        const walled = walls(down, current, "y", bounds[1], bounds[3]);
        edges = walled.edges;
        pinned = [...pinned, ...walled.made];
      }
      new Solver([...down, ...edges], pinned).solve();
      current = current.map((rect, index) => ({
        ...rect,
        y: down[index].position()
      }));
    }
    return current.map((rect) => [rect.x, rect.y]);
  }

  // build/src/workspace/pack.js
  var GAP2 = 48;
  var PINNED = 1e4;
  function rowWidth(count, box3, aspect) {
    const row = box3.width + GAP2;
    if (count <= 1 || !(box3.width > 0) || !(box3.height > 0) || !(aspect > 0))
      return row;
    let best = 1;
    let nearest = Infinity;
    for (let columns = 1; columns <= count; columns += 1) {
      const wide = columns * box3.width;
      const tall = Math.ceil(count / columns) * box3.height;
      const miss = Math.abs(Math.log(wide / tall / aspect));
      if (miss < nearest) {
        nearest = miss;
        best = columns;
      }
    }
    return best * row;
  }
  function organised(boxes, width) {
    if (boxes.length === 0)
      return [];
    const room = Math.max(width, Math.max(...boxes.map((box3) => box3.width)) + GAP2);
    const order = [...boxes].sort((left, right) => right.height - left.height);
    const placed = /* @__PURE__ */ new Map();
    let x = GAP2;
    let y = GAP2;
    let shelf = 0;
    for (const box3 of order) {
      if (x > GAP2 && x + box3.width > room) {
        x = GAP2;
        y += shelf + GAP2;
        shelf = 0;
      }
      placed.set(box3.id, { id: box3.id, x: x + box3.width / 2, y: y + box3.height / 2 });
      x += box3.width + GAP2;
      shelf = Math.max(shelf, box3.height);
    }
    return boxes.map((box3) => placed.get(box3.id));
  }
  function apart(boxes, pinned) {
    if (boxes.length < 2)
      return boxes.map(({ id, x, y }) => ({ id, x, y }));
    const rects = boxes.map((box3) => ({
      x: box3.x,
      y: box3.y,
      width: box3.width + GAP2,
      height: box3.height + GAP2,
      weight: box3.id === pinned ? PINNED : 1
    }));
    const placed = removeOverlaps(rects);
    return boxes.map((box3, index) => {
      const at = placed[index];
      return { id: box3.id, x: at[0], y: at[1] };
    });
  }

  // build/src/workspace/spring.js
  var CARD_LAW = { stiffness: 190, friction: 19 };
  var STEP = 1 / 240;
  var REST = 0.01;
  function spring(value) {
    return { value, velocity: 0 };
  }
  function follow(state, target, seconds, law) {
    if (!Number.isFinite(target))
      return false;
    let left = Math.max(0, Math.min(0.25, seconds));
    while (left > 0) {
      const step = Math.min(STEP, left);
      left -= step;
      const force = (target - state.value) * law.stiffness - state.velocity * law.friction;
      state.velocity += force * step;
      state.value += state.velocity * step;
    }
    if (Math.abs(target - state.value) < REST && Math.abs(state.velocity) < REST) {
      state.value = target;
      state.velocity = 0;
      return false;
    }
    return true;
  }
  function wobble(x, y) {
    return { x: spring(x), y: spring(y) };
  }
  function follows(state, x, y, seconds, law) {
    const movedX = follow(state.x, x, seconds, law);
    const movedY = follow(state.y, y, seconds, law);
    return movedX || movedY;
  }
  function centred(x, y) {
    return `translate(calc(${x.toFixed(2)}px - 50%), calc(${y.toFixed(2)}px - 50%))`;
  }

  // build/src/workspace/app/programs.js
  var NEARBY = 200;
  function createPrograms(ctx) {
    let booting = null;
    function engineReady() {
      booting ??= awaited(ctx.spent.booted, () => ctx.bench.call("ready")).then(({ heads: heads2, tokens }) => {
        learnHeads(heads2);
        learnTokens(tokens);
        for (const code of ctx.root.querySelectorAll(".ws-code"))
          ctx.painters.get(code)?.();
      }).catch((failure) => {
        booting = null;
        throw failure;
      });
      return booting;
    }
    let minted = 0;
    function find(id) {
      const card = ctx.cards.get(id);
      if (card === void 0)
        throw new RangeError(`no program ${id}`);
      return card;
    }
    function add(name, source) {
      minted += 1;
      const id = `p${minted}`;
      const at = free(reservedBox(source, "graph") ?? boxOf(null));
      const one2 = program(id, name, source, at);
      ctx.workspace.programs.push(one2);
      ctx.empty.hidden = true;
      const node = element("div", { class: "ws-graph", "data-id": id });
      const transform = centred(at.x, at.y);
      node.style.transform = transform;
      ctx.world.append(node);
      const entry = element("li", { class: "ws-card", "data-id": id });
      entry.addEventListener("pointerdown", (event) => {
        const working = event.target instanceof Element && event.target.closest("button, .ws-transport") !== null;
        ctx.sidebar.select(id);
        if (working)
          ctx.camera.reveal(id);
        else
          ctx.camera.visit(id);
      });
      entry.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || ctx.workspace.selected === id)
          return;
        ctx.sidebar.select(id);
        ctx.camera.visit(id);
        entry.querySelector(".ws-name")?.focus();
      });
      ctx.list.append(entry);
      ctx.cards.set(id, {
        fragments: [],
        program: one2,
        node,
        entry,
        lag: wobble(at.x, at.y),
        transform,
        painted: null,
        marks: [],
        shown: -1,
        appeared: false,
        drawn: "",
        moved: 0,
        held: 0,
        stepping: null,
        nudges: /* @__PURE__ */ new Map(),
        spaces: /* @__PURE__ */ new Map(),
        cells: /* @__PURE__ */ new Map(),
        returning: null,
        placed: null,
        edited: false
      });
      if (ctx.workspace.selected === null)
        ctx.workspace.selected = id;
      ensureRun(id);
      if (ctx.active && !ctx.touched)
        ctx.camera.organise();
      return id;
    }
    const START2 = { x: 100, y: 80 };
    function free(box3) {
      const placed = ctx.workspace.programs.map((one2) => ({ at: one2.at, ...boxOf(one2) }));
      if (placed.length === 0) {
        return { x: START2.x + box3.width / 2, y: START2.y + box3.height / 2 };
      }
      const room = ctx.camera.rowRoom(placed.length + 1);
      const bottom = Math.max(...placed.map((one2) => one2.at.y + one2.height / 2));
      const row = placed.filter((one2) => one2.at.y + one2.height / 2 > bottom - 1);
      const top = Math.min(...row.map((one2) => one2.at.y - one2.height / 2));
      const right = Math.max(...row.map((one2) => one2.at.x + one2.width / 2));
      if (right + GAP2 + box3.width <= START2.x + room) {
        return { x: right + GAP2 + box3.width / 2, y: top + box3.height / 2 };
      }
      return { x: START2.x + box3.width / 2, y: bottom + GAP2 + box3.height / 2 };
    }
    function boxOf(one2) {
      const run = one2?.run ?? null;
      if (run === null)
        return (one2 === null ? void 0 : reservedBox(one2.source, one2.view)) ?? { width: DEFAULT_WIDTH, height: DEFAULT_WIDTH / 2 };
      if (one2.view === "blocks" && blocksMade(run, ctx.law) === null)
        return reservedBox(one2.source, "blocks") ?? drawingSize(run, "graph", ctx.law);
      return drawingSize(run, one2.view, ctx.law);
    }
    function ensureRun(id) {
      const card = ctx.cards.get(id);
      if (card === void 0)
        return;
      const one2 = card.program;
      if (one2.run !== null && !one2.stale)
        return;
      one2.error = null;
      ctx.sidebar.paintEntry(id);
      if (!pending2.includes(id))
        pending2.push(id);
      void drain();
    }
    const pending2 = [];
    let draining = false;
    let recording = 0;
    async function drain() {
      if (draining || !ctx.active || pending2.length === 0)
        return;
      draining = true;
      try {
        try {
          await engineReady();
        } catch (error) {
          const said = error.message;
          for (const id of pending2.splice(0)) {
            const waiting = ctx.cards.get(id);
            if (waiting === void 0)
              continue;
            waiting.program.run = null;
            waiting.program.error = said;
            ctx.sidebar.paintEntry(id);
            ctx.drawing.paintProgram(id);
          }
          ctx.shell.notice(said, "error");
          return;
        }
        const capacity = ctx.workspace.programs.some((one2) => one2.run !== null) ? ctx.bench.capacity ?? 1 : 1;
        while (ctx.active && pending2.length > 0 && recording < capacity) {
          const selected = pending2.indexOf(ctx.workspace.selected ?? "");
          const seen = selected >= 0 ? selected : pending2.findIndex((id2) => ctx.cards.has(id2) && find(id2).program.visible && ctx.drawing.onScreenNow(find(id2), ctx.room, NEARBY));
          if (seen < 0)
            break;
          const id = pending2.splice(seen, 1)[0];
          if (!ctx.cards.has(id))
            continue;
          recording += 1;
          void runNow(id).finally(() => {
            recording -= 1;
            void drain();
          });
        }
      } finally {
        draining = false;
      }
    }
    async function runNow(id) {
      const card = find(id);
      const one2 = card.program;
      const source = one2.source;
      try {
        const { layout: layout2, diagnostics, fragments, ms } = await ctx.bench.call("reduce", source, ctx.law);
        ctx.spent.reduced.count++;
        ctx.spent.reduced.ms += ms;
        if (ctx.cards.get(id) !== card || one2.source !== source)
          return;
        one2.diagnostics = diagnostics;
        card.fragments = fragments;
        one2.run = restoreRun(layout2);
        card.nudges.clear();
        card.cells.clear();
        card.returning = null;
        card.placed = null;
        one2.stale = false;
        one2.error = null;
        if (card.edited) {
          card.edited = false;
          card.stepping = null;
          one2.playing = false;
          one2.cursor = one2.run.count - 1;
        } else {
          one2.cursor = Math.min(one2.cursor, one2.run.count - 1);
        }
        card.shown = -1;
        card.drawn = "";
        ctx.drawing.paintFragments(card);
      } catch (error) {
        if (ctx.cards.get(id) !== card || one2.source !== source)
          return;
        one2.run = null;
        one2.error = error.message;
        ctx.shell.notice(`${one2.name}: ${one2.error}`, "error");
      }
      if (card.stepping !== null) {
        card.stepping = null;
        one2.playing = false;
      }
      ctx.sidebar.paintEntry(id);
      ctx.drawing.paintProgram(id);
      if (ctx.active && !ctx.touched) {
        ctx.camera.organise();
        ctx.camera.resized(id);
      }
    }
    return { engineReady, find, add, boxOf, ensureRun, drain };
  }

  // build/src/workspace/paint.js
  var SEPARATOR = "mg-piece";
  function pageParse(document2) {
    const template = document2.createElement("template");
    return (pieces2) => {
      template.innerHTML = piecesMarkup(pieces2);
      return separated(template.content.firstChild, pieces2.length);
    };
  }
  function piecesMarkup(pieces2) {
    return `<svg xmlns="http://www.w3.org/2000/svg">${pieces2.map((piece) => `${piece}<${SEPARATOR}/>`).join("")}</svg>`;
  }
  function separated(wrapper, count) {
    const groups = [];
    let group = [];
    for (let node = wrapper.firstChild; node !== null; node = node.nextSibling) {
      if (node.nodeType === 1 && node.localName === SEPARATOR) {
        groups.push(group);
        group = [];
      } else
        group.push(node);
    }
    if (groups.length !== count)
      throw new RangeError(`parsed ${groups.length} pieces of markup, expected ${count}`);
    return groups;
  }
  function painter(parse) {
    const painted2 = /* @__PURE__ */ new WeakMap();
    return (host2, markup) => {
      const pending2 = [];
      const plan = planned([["", markup]], painted2.get(host2) ?? /* @__PURE__ */ new Map(), pending2);
      const parsed = pending2.length === 0 ? [] : parse(pending2);
      painted2.set(host2, applied(host2, plan, parsed));
    };
  }
  function planned(children, before, pending2) {
    return children.map(([key2, markup]) => {
      const was = before.get(key2);
      if (typeof markup === "string") {
        if (was !== void 0 && "markup" in was && was.markup === markup)
          return { key: key2, markup, kept: was.nodes, parsed: -1 };
        pending2.push(markup);
        return { key: key2, markup, kept: null, parsed: pending2.length - 1 };
      }
      const close = markup.close;
      const kept = was !== void 0 && "element" in was && `</${was.element.tagName}>` === close ? was : null;
      const parse = kept === null || kept.open !== markup.open;
      if (parse)
        pending2.push(markup.open + close);
      return {
        key: key2,
        open: markup.open,
        kept: kept?.element ?? null,
        parsed: parse ? pending2.length - 1 : -1,
        children: planned(markup.children, kept?.children ?? /* @__PURE__ */ new Map(), pending2)
      };
    });
  }
  function applied(parent, plan, parsed) {
    const future = [];
    const now = /* @__PURE__ */ new Map();
    for (const one2 of plan) {
      if ("markup" in one2) {
        const nodes = one2.kept ?? parsed[one2.parsed];
        future.push(...nodes);
        now.set(one2.key, { markup: one2.markup, nodes });
        continue;
      }
      const source = one2.parsed < 0 ? null : parsed[one2.parsed][0];
      const element2 = one2.kept ?? source;
      if (one2.kept !== null && source !== null)
        copyAttributes(element2, source);
      const children = applied(element2, one2.children, parsed);
      future.push(element2);
      now.set(one2.key, { open: one2.open, element: element2, children });
    }
    arrange(parent, Array.from(parent.childNodes), future);
    return now;
  }
  function copyAttributes(target, source) {
    for (const attribute of Array.from(target.attributes)) {
      if (!source.hasAttributeNS(attribute.namespaceURI, attribute.localName)) {
        target.removeAttributeNS(attribute.namespaceURI, attribute.localName);
      }
    }
    for (const attribute of Array.from(source.attributes)) {
      if (target.getAttributeNS(attribute.namespaceURI, attribute.localName) !== attribute.value) {
        target.setAttributeNS(attribute.namespaceURI, attribute.name, attribute.value);
      }
    }
  }
  function arrange(parent, a, b) {
    const bLength = b.length;
    let aEnd = a.length;
    let bEnd = bLength;
    let aStart = 0;
    let bStart = 0;
    let map = null;
    while (aStart < aEnd || bStart < bEnd) {
      if (aEnd === aStart) {
        const node = bEnd < bLength ? bStart ? b[bStart - 1].nextSibling : b[bEnd] : null;
        while (bStart < bEnd)
          parent.insertBefore(b[bStart++], node);
      } else if (bEnd === bStart) {
        while (aStart < aEnd) {
          if (!map || !map.has(a[aStart]))
            parent.removeChild(a[aStart]);
          aStart++;
        }
      } else if (a[aStart] === b[bStart]) {
        aStart++;
        bStart++;
      } else if (a[aEnd - 1] === b[bEnd - 1]) {
        aEnd--;
        bEnd--;
      } else if (a[aStart] === b[bEnd - 1] && b[bStart] === a[aEnd - 1]) {
        const node = a[--aEnd].nextSibling;
        parent.insertBefore(b[bStart++], a[aStart++].nextSibling);
        parent.insertBefore(b[--bEnd], node);
        a[aEnd] = b[bEnd];
      } else {
        if (!map) {
          map = /* @__PURE__ */ new Map();
          let i = bStart;
          while (i < bEnd)
            map.set(b[i], i++);
        }
        const index = map.get(a[aStart]);
        if (index !== void 0) {
          if (bStart < index && index < bEnd) {
            let i = aStart;
            let sequence = 1;
            while (++i < aEnd && i < bEnd && map.get(a[i]) === index + sequence)
              sequence++;
            if (sequence > index - bStart) {
              const node = a[aStart];
              while (bStart < index)
                parent.insertBefore(b[bStart++], node);
            } else {
              parent.replaceChild(b[bStart++], a[aStart++]);
            }
          } else
            aStart++;
        } else
          parent.removeChild(a[aStart++]);
      }
    }
  }

  // build/src/workspace/app/drawing.js
  function createDrawing(ctx) {
    const paintDrawing = painter(pageParse(document));
    function visibleRun(card) {
      const base = card.program.run;
      if (base === null || card.spaces.size === 0 && card.cells.size === 0)
        return base;
      if (card.placed?.placement?.base !== base)
        card.placed = positionedRun(base, card.spaces, ctx.law, card.cells);
      return card.placed;
    }
    const awaited2 = /* @__PURE__ */ new WeakMap();
    function layOutBlocks(card) {
      const base = card.program.run;
      if (base === null)
        return Promise.reject(new Error(`${card.program.name} has not run`));
      let waiting = awaited2.get(base);
      if (waiting === void 0) {
        waiting = askBlocks(visibleRun(card), ctx.law, (semantic, paced) => ctx.bench.call("blocks", semantic, paced)).then(() => {
          if (card.program.run !== base || ctx.cards.get(card.program.id) !== card)
            return;
          card.drawn = "";
          paintProgram(card.program.id);
          if (ctx.active && !ctx.touched)
            ctx.camera.organise();
          ctx.sharing.refresh();
        });
        awaited2.set(base, waiting);
        waiting.catch((error) => {
          awaited2.delete(base);
          ctx.shell.notice(`${card.program.name}: its blocks could not be laid out (${error.message})`, "error");
        });
      }
      return waiting;
    }
    function blocksFor(card) {
      const run = visibleRun(card);
      if (run === null)
        return null;
      const made = blocksMade(run, ctx.law);
      if (made === null)
        layOutBlocks(card).catch(() => {
        });
      return made;
    }
    function sceneOf2(card) {
      const run = visibleRun(card);
      if (run === null || card.program.view === "blocks" && blocksFor(card) === null)
        return null;
      return withHome(card, laneScene(card, run));
    }
    function laneScene(card, run) {
      if (card.program.view === "blocks")
        return blockSceneOf(run, card.program.cursor, ctx.law);
      const frame2 = frameAt(run, card.program.cursor, ctx.law);
      return { regions: frame2.regions ?? [], camera: [frame2.viewport.scale, frame2.viewport.panX, frame2.viewport.panY] };
    }
    function withHome(card, scene) {
      if (scene.regions.some((region) => region.key === "space:&self"))
        return scene;
      const offset = card.spaces.get("space:&self") ?? { x: 0, y: 0 };
      const left = scene.regions.length === 0 ? 100 : Math.min(...scene.regions.map((region) => region.x));
      return { ...scene, regions: [...scene.regions, {
        key: "space:&self",
        label: "&self",
        style: "space",
        x: left - 230 + offset.x,
        y: offset.y,
        width: 200,
        height: 120
      }] };
    }
    function spaceHandles(card) {
      const root2 = card.node.querySelector("svg");
      const run = visibleRun(card);
      if (root2 === null || run === null)
        return;
      const drawnScene = laneScene(card, run);
      const scene = withHome(card, drawnScene);
      const [scale, x, y] = scene.camera;
      const handles = svg("g", { transform: `translate(${x} ${y}) scale(${scale})`, class: "ws-space-handles" });
      const drawn2 = drawnScene.regions;
      for (const region of scene.regions) {
        if (!isStore(region.style) || (region.opacity ?? 1) === 0)
          continue;
        const label = region.label ?? region.key.slice(6);
        if (!drawn2.some((one2) => one2.key === region.key))
          handles.append(svg("rect", {
            x: String(region.x),
            y: String(region.y),
            width: String(region.width),
            height: String(region.height),
            rx: "12",
            fill: "none",
            stroke: "#566172",
            "stroke-dasharray": "6 5"
          }));
        const title = svg("title");
        title.textContent = `Move ${label} and its contents`;
        const text2 = svg("text", {
          x: "27",
          y: "17",
          fill: "#c7cdd6",
          "font-size": String(NODE_FONT),
          ...faceProperties(PLAIN_FACE)
        });
        text2.textContent = label;
        const handle = svg("g", {
          class: "ws-space-handle",
          "data-space": region.key,
          role: "button",
          tabindex: "0",
          "aria-label": `Move ${label} ${region.style}`,
          transform: `translate(${region.x + 5} ${region.y + 3})`
        }, [
          title,
          svg("rect", { width: String(Math.max(90, textUnits(label) * CHAR_W + 38)), height: "26", rx: "5", fill: "#282f3a", stroke: "#566172" }),
          svg("path", { d: "M10 8h2m4 0h2M10 13h2m4 0h2M10 18h2m4 0h2", stroke: "#aab5c6", "stroke-width": "2" }),
          text2
        ]);
        handle.addEventListener("keydown", (event) => {
          const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
          const direction = directions[event.key];
          if (direction === void 0)
            return;
          event.preventDefault();
          const from = card.spaces.get(region.key) ?? { x: 0, y: 0 };
          ctx.camera.take();
          moveSpace(card, region.key, { x: from.x + direction[0] * 10, y: from.y + direction[1] * 10 });
          card.node.querySelectorAll(".ws-space-handle").forEach((next) => {
            if (next.dataset["space"] === region.key)
              next.focus();
          });
        });
        handles.append(handle);
      }
      root2.querySelector(":scope > .ws-space-handles")?.remove();
      root2.append(handles);
    }
    function moveSpace(card, key2, at) {
      const playing = card.program.playing;
      card.program.playing = false;
      card.spaces.set(key2, at);
      card.placed = null;
      card.moved += 1;
      paintProgram(card.program.id);
      if (playing)
        ctx.sidebar.paintEntry(card.program.id);
    }
    function graphRoots(card, primitives) {
      unmark(card);
      const root2 = card.node.querySelector("svg");
      const run = visibleRun(card);
      if (root2 === null || run === null || card.program.stale)
        return;
      const anchors = /* @__PURE__ */ new Map();
      const offer = (cell, at) => {
        mark(card, at.node, { "data-cell": cell, "data-path": JSON.stringify(at.path) }, ["ws-atom"], null);
        const previous = anchors.get(cell);
        if (previous === void 0 || at.path.length < previous.path.length)
          anchors.set(cell, at);
      };
      if (card.program.view === "graph") {
        const step = drawingStep(run, card.program.cursor);
        const metadata = new Map([...run.frames[Math.max(0, step - 1)]?.nodes ?? [], ...run.frames[step].nodes].map((node) => [node.key, node]));
        const drawn2 = /* @__PURE__ */ new Map();
        for (const element2 of root2.querySelectorAll(".mg-node")) {
          const ink = element2.getAttribute("data-ink");
          if (ink === null)
            continue;
          const key2 = JSON.parse(ink)[1];
          drawn2.set(key2, [...drawn2.get(key2) ?? [], element2]);
        }
        for (const node of nudged(frameAt(run, card.program.cursor, ctx.law), card.nudges).nodes) {
          const atom = metadata.get(node.key);
          const element2 = drawn2.get(node.key)?.shift();
          if (atom === void 0 || element2 === void 0 || node.opacity < 0.1)
            continue;
          offer(cellOf(atom), { x: node.x, y: node.y, path: atom.at ?? [], label: atom.text, node: element2 });
        }
      } else {
        const elements = root2.querySelectorAll(".blk-glyph, .blk-hole-text");
        let index = 0;
        for (const primitive of primitives) {
          if (primitive.kind !== "text")
            continue;
          const node = elements[index++];
          const path2 = primitive.at;
          if (path2 === null || primitive.opacity < 0.1)
            continue;
          offer(path2[0], { x: primitive.x, y: primitive.y, path: path2.slice(1).map(Number), label: primitive.text, node });
        }
      }
      for (const [cell, at] of anchors) {
        mark(card, at.node, {
          "data-cell": cell,
          "data-path": JSON.stringify(at.path),
          "data-x": String(at.x),
          "data-y": String(at.y),
          role: "button",
          tabindex: "0",
          "aria-label": `Move ${at.label} graph`
        }, ["ws-graph-root"], (event) => {
          const direction = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
          if (direction === void 0 || ctx.gesture !== null)
            return;
          event.preventDefault();
          card.program.playing = false;
          card.returning = null;
          const before = card.cells.get(cell) ?? { x: 0, y: 0 };
          card.cells.set(cell, { x: before.x + direction[0], y: before.y + direction[1] });
          card.placed = null;
          card.moved += 1;
          paintProgram(card.program.id);
          ctx.sidebar.paintEntry(card.program.id);
          for (const next of card.node.querySelectorAll(".ws-graph-root"))
            if (next.dataset["cell"] === cell)
              next.focus();
        });
      }
    }
    function mark(card, node, attributes, classes, keydown) {
      card.marks.push({
        node,
        attributes: Object.keys(attributes).map((name) => [name, node.getAttribute(name)]),
        classes: classes.filter((name) => !node.classList.contains(name)),
        keydown
      });
      for (const [name, value] of Object.entries(attributes))
        node.setAttribute(name, value);
      node.classList.add(...classes);
      if (keydown !== null)
        node.addEventListener("keydown", keydown);
    }
    function unmark(card) {
      for (const { node, attributes, classes, keydown } of card.marks.reverse()) {
        for (const [name, value] of attributes) {
          if (value === null)
            node.removeAttribute(name);
          else
            node.setAttribute(name, value);
        }
        node.classList.remove(...classes);
        if (keydown !== null)
          node.removeEventListener("keydown", keydown);
      }
      card.marks = [];
    }
    function paintFragments(card) {
      ctx.world.querySelectorAll(".ws-fragment").forEach((node) => {
        if (node.dataset["program"] === card.program.id)
          node.remove();
      });
      for (const { fragment, atom } of card.fragments) {
        const laid = prepareFrame(traceFrame([atom], { answer: false, active: false }));
        const node = element("div", {
          class: "ws-fragment",
          "data-program": card.program.id,
          "data-fragment": fragment.id,
          "aria-label": "Set aside, not running"
        });
        draw(node, graphFrameSvg(interpolate2(laid, laid, 1), 360, 200, "none"));
        const rootIndex = laid.nodes.findIndex((one2) => (one2.at ?? []).length === 0);
        const handle = node.querySelectorAll(".mg-node")[rootIndex];
        handle.classList.add("ws-fragment-root");
        handle.setAttribute("aria-label", "Move set-aside graph");
        node.append(element("span", { class: "ws-fragment-label" }, ["Set aside \xB7 not running"]));
        node.style.transform = centred(fragment.x, fragment.y);
        ctx.world.append(node);
      }
    }
    function paintProgram(id) {
      const card = ctx.programs.find(id);
      const one2 = card.program;
      card.node.classList.toggle("ws-hidden", !one2.visible);
      for (const fragment of ctx.world.querySelectorAll(".ws-fragment")) {
        if (fragment.dataset["program"] === id)
          fragment.hidden = !one2.visible;
      }
      card.node.classList.toggle("ws-live", one2.playing);
      const followed = ctx.workspace.programs.some((each) => each.locked);
      card.node.classList.toggle("ws-aside", followed && !one2.locked);
      card.node.classList.toggle("ws-editable", editable(one2));
      if (!one2.visible)
        return;
      const run = visibleRun(card);
      if (run === null) {
        if (card.shown !== -2) {
          draw(card.node, "");
          card.node.append(element("div", { class: "ws-placeholder" }, [
            one2.error === null ? "Evaluating\u2026" : one2.error
          ]));
          card.shown = -2;
        }
        return;
      }
      const wanted = `${one2.view}:${one2.cursor}:${card.moved}`;
      if (card.drawn === wanted) {
        ctx.spent.reused.count += 1;
        revealProgram(card);
        return;
      }
      if (one2.view === "blocks" && blocksFor(card) === null) {
        if (card.shown !== -3) {
          draw(card.node, "");
          card.node.append(element("div", { class: "ws-placeholder" }, ["Laying out the blocks\u2026"]));
          card.painted = null;
          card.shown = -3;
        }
        return;
      }
      let primitives = [];
      const markup = charge(ctx.spent.built, () => one2.view === "blocks" ? blockMarkupAt(run, one2.cursor, ctx.law, "none", (drawn2) => {
        primitives = drawn2;
      }, `${id}-`) : drawingMarkupOf(run, one2.cursor, ctx.law, `${id}-`, ctx.law.activationGlow, "none", card.nudges));
      charge(ctx.spent.painted, () => paintDrawing(card.node, markup));
      card.painted = markup;
      spaceHandles(card);
      graphRoots(card, primitives);
      card.drawn = wanted;
      card.shown = one2.cursor;
      revealProgram(card);
    }
    function revealProgram(card) {
      if (card.appeared || !ctx.active || !onScreenNow(card, ctx.room))
        return;
      card.appeared = true;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
        return;
      card.node.animate([{ opacity: 0 }, {}], { duration: ctx.law.morphMs, easing: "ease-out", id: "graph-entrance" });
    }
    function onScreenNow(card, room, margin = 0) {
      if (room.width <= 0 || room.height <= 0)
        return true;
      const box3 = ctx.programs.boxOf(card.program);
      const scale = ctx.workspace.scale;
      const left = ctx.workspace.pan.x + (card.lag.x.value - box3.width / 2) * scale;
      const top = ctx.workspace.pan.y + (card.lag.y.value - box3.height / 2) * scale;
      return left < room.width + margin && left + box3.width * scale > -margin && top < room.height + margin && top + box3.height * scale > -margin;
    }
    function place3(card, seconds) {
      if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === card.program.id)
        return false;
      const one2 = card.program;
      const target = one2.at;
      const moving = follows(card.lag, target.x, target.y, seconds, CARD_LAW);
      card.node.classList.toggle("ws-moving", moving);
      drawCardAt(card, card.lag.x.value, card.lag.y.value);
      return moving;
    }
    function drawCardAt(card, x, y) {
      const transform = centred(x, y);
      if (card.transform === transform)
        return;
      card.transform = transform;
      card.node.style.transform = transform;
    }
    function paintWorld() {
      ctx.world.style.transform = `translate(${ctx.workspace.pan.x}px, ${ctx.workspace.pan.y}px) scale(${ctx.workspace.scale})`;
      ctx.rule(ctx.workspace.scale, ctx.workspace.pan);
      for (const card of ctx.cards.values())
        if (card.program.visible && onScreenNow(card, ctx.room))
          paintProgram(card.program.id);
      void ctx.programs.drain();
    }
    return { visibleRun, blocksFor, layOutBlocks, sceneOf: sceneOf2, moveSpace, paintFragments, paintProgram, onScreenNow, place: place3, drawCardAt, paintWorld };
  }

  // build/src/source-tokens.js
  var TOKEN2 = /(?<comment>;[^\n]*)|(?<string>"(?:\\.|[^"\\])*"?)|(?<word>[^\s()[\]{}";]+)|(?<bracket>[()[\]{}])/gu;
  function* sourceTokens(source) {
    let last = 0;
    for (const match of source.matchAll(TOKEN2)) {
      if (match.index > last)
        yield { text: source.slice(last, match.index), kind: "space" };
      const groups = match.groups;
      const kind = groups["comment"] !== void 0 ? "comment" : groups["string"] !== void 0 ? "string" : groups["bracket"] !== void 0 ? "bracket" : "word";
      yield { text: match[0], kind };
      last = match.index + match[0].length;
    }
    if (last < source.length)
      yield { text: source.slice(last), kind: "space" };
  }

  // build/src/workspace/syntax.js
  function pieces(source, functions = /* @__PURE__ */ new Set()) {
    const found = [];
    let depth = 0;
    for (const token of sourceTokens(source)) {
      const { text: text2 } = token;
      const ink = inkOf3(token, functions);
      if (ink === "bracket" && ")]}".includes(text2))
        depth = Math.max(0, depth - 1);
      found.push({ text: text2, ink, depth });
      if (ink === "bracket" && "([{".includes(text2))
        depth += 1;
    }
    return found;
  }
  function inkOf3({ kind, text: text2 }, functions) {
    if (kind === "space")
      return "symbol";
    if (kind !== "word")
      return kind;
    const role = roleOf(text2);
    return role === "symbol" && functions.has(text2) ? "function" : role;
  }

  // build/src/workspace/transfer.js
  var ASIDE = "; @mettagrapher-aside ";
  function asides(source) {
    const found = [];
    const ids = /* @__PURE__ */ new Set();
    for (const piece of pieces(source)) {
      if (piece.ink !== "comment" || !piece.text.startsWith(ASIDE))
        continue;
      const value = JSON.parse(piece.text.slice(ASIDE.length));
      if (value === null || typeof value !== "object")
        throw new RangeError("invalid set-aside fragment");
      const one2 = value;
      if (typeof one2["id"] !== "string" || ids.has(one2["id"]) || typeof one2["atom"] !== "string" || typeof one2["space"] !== "string" || !["call", "stored"].includes(String(one2["kind"])) || typeof one2["x"] !== "number" || !Number.isFinite(one2["x"]) || typeof one2["y"] !== "number" || !Number.isFinite(one2["y"])) {
        throw new RangeError("invalid or duplicate set-aside fragment");
      }
      ids.add(one2["id"]);
      found.push(value);
    }
    return found;
  }
  function asideComment(one2) {
    return ASIDE + JSON.stringify(one2);
  }
  function changeAside(source, id, replacement) {
    let found = false;
    const changed = pieces(source).map((piece) => {
      if (piece.ink !== "comment" || !piece.text.startsWith(ASIDE))
        return piece.text;
      const one2 = JSON.parse(piece.text.slice(ASIDE.length));
      if (one2.id !== id)
        return piece.text;
      if (found)
        throw new RangeError(`duplicate set-aside fragment ${id}`);
      found = true;
      return replacement;
    }).join("");
    if (!found)
      throw new RangeError(`no set-aside fragment ${id}`);
    return changed;
  }

  // build/src/workspace/app/transfers.js
  function createTransfers(ctx) {
    function dropSpace(clientX, clientY) {
      let found = null;
      let area = Infinity;
      for (const card of ctx.cards.values()) {
        if (!card.program.visible)
          continue;
        const scene = ctx.drawing.sceneOf(card);
        const ctm = card.node.querySelector("svg")?.getScreenCTM();
        if (scene === null || ctm == null)
          continue;
        const point = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
        const [scale, x, y] = scene.camera;
        const at = { x: (point.x - x) / scale, y: (point.y - y) / scale };
        for (const region of scene.regions) {
          if (region.style !== "space" || (region.opacity ?? 1) === 0 || at.x < region.x || at.y < region.y || at.x > region.x + region.width || at.y > region.y + region.height)
            continue;
          const size = region.width * region.height;
          if (size < area) {
            area = size;
            found = { id: card.program.id, space: region.key.slice(6) };
          }
        }
      }
      return found;
    }
    function worldPoint(clientX, clientY) {
      const rect = ctx.canvas.getBoundingClientRect();
      return {
        x: (clientX - rect.left - ctx.workspace.pan.x) / ctx.workspace.scale,
        y: (clientY - rect.top - ctx.workspace.pan.y) / ctx.workspace.scale
      };
    }
    function dropAt(point) {
      const rect = ctx.canvas.getBoundingClientRect();
      return dropSpace(rect.left + ctx.workspace.pan.x + point.x * ctx.workspace.scale, rect.top + ctx.workspace.pan.y + point.y * ctx.workspace.scale);
    }
    function graphPositions(card, cell) {
      const positions = /* @__PURE__ */ new Map();
      for (const node of card.node.querySelectorAll(".ws-atom")) {
        if (node.dataset["cell"] !== cell)
          continue;
        const box3 = node.getBoundingClientRect();
        positions.set(JSON.parse(node.dataset["path"]).join(","), worldPoint(box3.x + box3.width / 2, box3.y + box3.height / 2));
      }
      return positions;
    }
    function settleDrop(card, inserted, at, path2, origins) {
      const run = ctx.drawing.visibleRun(card);
      const scene = ctx.drawing.sceneOf(card);
      const matrix = card.node.querySelector("svg").getScreenCTM().inverse();
      const room = ctx.canvas.getBoundingClientRect();
      const into = (point) => {
        const local = new DOMPoint(room.left + ctx.workspace.pan.x + point.x * ctx.workspace.scale, room.top + ctx.workspace.pan.y + point.y * ctx.workspace.scale).matrixTransform(matrix);
        return { x: (local.x - scene.camera[1]) / scene.camera[0], y: (local.y - scene.camera[2]) / scene.camera[0] };
      };
      const wanted = [...inserted.prefix, ...path2].join(",");
      const from = into(origins.get(path2.join(",")) ?? at);
      const drawn2 = graphPositions(card, inserted.cell);
      if (card.program.view === "graph") {
        const positions = new Map(frameAt(run, 0, ctx.law).nodes.map((node) => [node.key, node]));
        const nodes = run.frames[0].nodes.filter((node) => cellOf(node) === inserted.cell).map((node) => ({ ...node, ...positions.get(node.key) }));
        const anchor = nodes.find((node) => (node.at ?? []).join(",") === wanted) ?? nodes.find((node) => path2.at(-1) === 0 && (node.at ?? []).join(",") === [...inserted.prefix, ...path2.slice(0, -1)].join(",")) ?? nodes.find((node) => (node.at ?? []).join(",") === inserted.prefix.join(",")) ?? nodes[0];
        if (anchor === void 0)
          throw new RangeError("inserted graph has no drawn nodes");
        const anchorAt = into(drawn2.get((anchor.at ?? []).join(",")));
        for (const node of nodes) {
          const relative = (node.at ?? []).slice(inserted.prefix.length);
          const belongs = inserted.prefix.every((part, i) => node.at?.[i] === part);
          const origin = belongs ? origins.get(relative.join(",")) : void 0;
          const before = origin === void 0 ? null : into(origin);
          const current = drawn2.get((node.at ?? []).join(","));
          const position = current === void 0 ? node : into(current);
          card.nudges.set(node.key, {
            dx: before === null ? from.x - anchorAt.x : before.x - position.x,
            dy: before === null ? from.y - anchorAt.y : before.y - position.y
          });
        }
      } else {
        const glyphs = blocksOf(run, ctx.law).primitives[0].filter((one2) => one2.kind === "text" && one2.at?.[0] === inserted.cell);
        const atPath = (parts) => glyphs.find((one2) => one2.at.slice(1).join(",") === parts);
        const anchor = atPath(wanted) ?? atPath([wanted, "0"].filter(Boolean).join(",")) ?? glyphs[0];
        if (anchor === void 0)
          throw new RangeError("inserted graph has no drawn blocks");
        const anchorAt = into(drawn2.get(anchor.at.slice(1).join(",")));
        card.cells.set(inserted.cell, { x: from.x - anchorAt.x, y: from.y - anchorAt.y });
        card.placed = null;
      }
      card.returning = { elapsed: 0, automatic: true, nudges: new Map(card.nudges), cells: new Map(card.cells) };
      card.moved += 1;
      ctx.drawing.paintProgram(card.program.id);
      ctx.loop.wake();
    }
    async function transferGraph(id, cell, target, at, rollback = /* @__PURE__ */ new Map(), path2 = [], restore) {
      const revision = ctx.activation;
      const card = ctx.programs.find(id);
      const original = card.program.source;
      const destination = target === null ? null : ctx.programs.find(target.id);
      const targetSource = destination?.program.source;
      if (destination !== null) {
        destination.program.playing = false;
        destination.returning = null;
      }
      const step = card.program.run === null ? 0 : drawingStep(card.program.run, card.program.cursor);
      const origins = typeof cell === "string" ? graphPositions(card, cell) : /* @__PURE__ */ new Map();
      const rollbacks = [];
      try {
        await ctx.programs.engineReady();
        if (ctx.cards.get(id) !== card)
          return;
        if (revision !== ctx.activation)
          throw new Error("workspace changed during the drop; try again");
        if (destination !== null && ctx.cards.get(destination.program.id) !== destination)
          throw new Error("destination was removed during the drop");
        if (card.program.source !== original || destination?.program.source !== targetSource)
          throw new Error("source changed during the drop; try again");
        const snapshot = { source: original, run: card.program.run === null ? null : { semantic: card.program.run.semantic } };
        const taken = typeof cell === "string" ? await ctx.bench.call("take", snapshot, step, cell) : { fragment: cell, source: changeAside(original, cell.id, ""), at: original.indexOf(asideComment(cell)) };
        const changed = /* @__PURE__ */ new Map();
        let inserted = null;
        if (target === null) {
          const fragment = { ...taken.fragment, id: typeof cell === "string" ? crypto.randomUUID() : cell.id, ...at };
          const offset = Math.max(0, taken.at);
          changed.set(card, taken.source.slice(0, offset) + asideComment(fragment) + "\n" + taken.source.slice(offset));
        } else if (destination === card) {
          inserted = await ctx.bench.call("put", taken.source, taken.fragment, target.space, Math.max(0, taken.at));
          changed.set(card, inserted.source);
        } else {
          changed.set(card, taken.source);
          inserted = await ctx.bench.call("put", targetSource, taken.fragment, target.space);
          changed.set(destination, inserted.source);
        }
        const prepared = await Promise.all([...changed].map(async ([owner, source]) => {
          const result = await ctx.bench.call("reduce", source, ctx.law);
          const run = restoreRun(result.layout);
          if (owner.program.view === "blocks")
            await askBlocks(run, ctx.law, (semantic, paced) => ctx.bench.call("blocks", semantic, paced));
          return { owner, source, run, diagnostics: result.diagnostics, fragments: result.fragments };
        }));
        if (revision !== ctx.activation || ctx.cards.get(id) !== card || card.program.source !== original || destination !== null && (ctx.cards.get(destination.program.id) !== destination || destination.program.source !== targetSource)) {
          throw new Error("workspace or source changed during the drop; try again");
        }
        for (const { owner } of prepared) {
          const program2 = { ...owner.program };
          const nudges = new Map(owner.nudges), cells = new Map(owner.cells);
          const returning = owner.returning;
          const fragments = owner.fragments;
          rollbacks.push(() => {
            Object.assign(owner.program, program2);
            owner.nudges.clear();
            for (const [key2, value] of nudges)
              owner.nudges.set(key2, value);
            owner.cells.clear();
            for (const [key2, value] of cells)
              owner.cells.set(key2, value);
            owner.returning = returning;
            owner.fragments = fragments;
            owner.placed = null;
            owner.drawn = "";
          });
        }
        for (const { owner, source, run, diagnostics, fragments } of prepared) {
          owner.program.source = source;
          owner.program.run = run;
          owner.program.cursor = 0;
          owner.program.playing = false;
          owner.program.error = null;
          owner.program.diagnostics = diagnostics;
          owner.program.stale = false;
          owner.fragments = fragments;
          owner.nudges.clear();
          owner.cells.clear();
          owner.returning = null;
          owner.placed = null;
          owner.drawn = "";
          ctx.drawing.paintFragments(owner);
          ctx.sidebar.paintEntry(owner.program.id);
          ctx.drawing.paintProgram(owner.program.id);
        }
        if (inserted !== null)
          settleDrop(destination, inserted, at, path2, origins);
      } catch (error) {
        if (revision !== ctx.activation)
          ctx.shell.notice("Move cancelled after switching workspaces.", "word");
        else
          ctx.shell.notice(`Could not move graph: ${error.message}`, "error");
        for (const rollback2 of rollbacks)
          rollback2();
        if (ctx.cards.get(id) !== card)
          return;
        if (card.program.source !== original)
          return;
        restore?.();
        card.nudges.clear();
        for (const [key2, offset] of rollback)
          card.nudges.set(key2, offset);
        card.drawn = "";
        ctx.drawing.paintProgram(id);
        ctx.drawing.paintFragments(card);
        if (destination !== null && destination !== card && ctx.cards.get(destination.program.id) === destination) {
          ctx.sidebar.paintEntry(destination.program.id);
          ctx.drawing.paintProgram(destination.program.id);
          ctx.drawing.paintFragments(destination);
        }
        ctx.sidebar.paintEntry(id);
      }
    }
    return { worldPoint, dropAt, transferGraph };
  }

  // build/src/workspace/app/source.js
  function createSource(ctx) {
    const COMMENT = "#6e7681";
    const RAINBOW = ["#8b949e", "#7ee787", "#d2a8ff", "#f2cc60", "#39c5cf"];
    function sourceField(id, one2) {
      const mirror = element("pre", { class: "ws-ink", "aria-hidden": "true" });
      const field = element("textarea", { class: "ws-source", spellcheck: "false", "aria-label": "MeTTa source", autocapitalize: "off", autocomplete: "off" });
      field.value = one2.source;
      const paint = () => {
        const functions = definedNames(field.value);
        mirror.replaceChildren(
          ...pieces(field.value, functions).map((piece) => {
            const part = element("span", {}, [piece.text]);
            part.style.color = piece.ink === "comment" ? COMMENT : piece.ink === "bracket" ? RAINBOW[piece.depth % RAINBOW.length] : ROLE_STYLES[piece.ink].fill;
            setFace(part, faceOf(piece.ink));
            return part;
          }),
          // A trailing newline is not a line to the browser unless something
          // follows it, and the mirror would then be one line shorter than the
          // field it is standing behind.
          document.createTextNode("\n")
        );
      };
      paint();
      field.addEventListener("input", () => {
        paint();
        ctx.transport.halt(id);
      });
      field.addEventListener("scroll", () => {
        mirror.scrollTop = field.scrollTop;
        mirror.scrollLeft = field.scrollLeft;
      });
      const settle = async () => {
        const typed = field.value;
        if (typed !== one2.source) {
          one2.source = typed;
          one2.stale = true;
          ctx.programs.find(id).edited = true;
          ctx.transport.halt(id);
        }
        let formatted = typed;
        try {
          formatted = await ctx.bench.call("format", typed);
        } catch (error) {
          ctx.shell.notice(`The formatter could not run: ${error.message}`, "error");
        }
        if (ctx.cards.get(id)?.program !== one2 || one2.source !== typed)
          return;
        if (formatted !== typed) {
          one2.source = formatted;
          one2.stale = true;
          ctx.programs.find(id).edited = true;
          const shown = ctx.cards.get(id)?.entry.querySelector(".ws-source") ?? null;
          if (shown !== null && shown.value === typed) {
            const focused = document.activeElement === shown;
            const before = typed.slice(0, shown.selectionStart).replace(/\s/g, "").length;
            shown.value = formatted;
            let caret = 0;
            for (let seen = 0; caret < formatted.length && seen < before; caret += 1)
              if (!/\s/.test(formatted[caret]))
                seen += 1;
            if (focused)
              shown.setSelectionRange(caret, caret);
            ctx.painters.get(shown.parentElement)?.();
          }
        }
        if (one2.stale)
          ctx.programs.ensureRun(id);
      };
      field.addEventListener("keydown", (event) => {
        if (!(event.shiftKey && event.altKey && event.code === "KeyF"))
          return;
        event.preventDefault();
        void settle();
      });
      field.addEventListener("change", () => {
        void settle();
      });
      const code = element("div", { class: "ws-code" }, [mirror, field]);
      ctx.painters.set(code, paint);
      return code;
    }
    const DEFINES = /\(\s*=\s*\(?\s*([^\s()[\]{}";]+)/g;
    function definedNames(source) {
      const found = /* @__PURE__ */ new Set();
      DEFINES.lastIndex = 0;
      let match;
      while ((match = DEFINES.exec(source)) !== null)
        found.add(match[1]);
      return found;
    }
    return { sourceField };
  }

  // build/src/workspace/app/transport.js
  var SPEEDS2 = [0.1, 4];
  function createTransport(ctx) {
    function transport(id) {
      const card = ctx.programs.find(id);
      const one2 = card.program;
      const run = one2.run;
      const back = ctx.shell.pressable("step-back", "Back one", () => step(id, -1));
      const play = ctx.shell.pressable(one2.playing ? "pause" : "play", one2.playing ? "Pause" : "Play", () => toggle(id), "ws-play", 17);
      const forward = ctx.shell.pressable("step-forward", "On one", () => step(id, 1));
      const speed = element("input", {
        type: "range",
        class: "ws-speed",
        "aria-label": "Playback speed",
        min: String(SPEEDS2[0]),
        max: String(SPEEDS2[1]),
        step: "0.05",
        value: String(one2.speed)
      });
      const reading = element("span", { class: "ws-reading" }, [`${Math.round(one2.speed * 100)}%`]);
      speed.addEventListener("input", () => {
        one2.speed = Number(speed.value);
        reading.replaceChildren(`${Math.round(one2.speed * 100)}%`);
      });
      const lanes = element("div", { class: "ws-grains" });
      for (const lane of ["graph", "blocks"]) {
        const button = element("button", {
          type: "button",
          class: `ws-grain${one2.view === lane ? " ws-on" : ""}`,
          title: lane === "graph" ? "Draw it as a graph" : "Draw it as nested blocks",
          "aria-pressed": String(one2.view === lane)
        }, [lane === "graph" ? "Graph" : "Blocks"]);
        button.addEventListener("click", () => {
          if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id)
            return;
          one2.view = lane;
          ctx.sidebar.paintEntry(id);
          ctx.drawing.paintProgram(id);
          if (ctx.active && !ctx.touched) {
            ctx.camera.organise();
            ctx.camera.resized(id);
          }
        });
        lanes.append(button);
      }
      const grains = element("div", { class: "ws-grains" });
      for (const grain of ["step", "frame"]) {
        const button = element("button", {
          type: "button",
          class: `ws-grain${one2.grain === grain ? " ws-on" : ""}`,
          "aria-pressed": String(one2.grain === grain),
          title: grain === "step" ? "Play one transition at a time, forwards or backwards" : "One drawing at a time, including the ones in flight"
        }, [grain === "step" ? "Steps" : "Frames"]);
        button.addEventListener("click", () => {
          if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id)
            return;
          if (card.stepping !== null) {
            card.stepping = null;
            one2.playing = false;
          }
          one2.grain = grain;
          if (grain === "step" && one2.run !== null && !settled(one2.run, one2.cursor)) {
            one2.cursor = stepDrawing(one2.run, drawingStep(one2.run, one2.cursor));
          }
          ctx.sidebar.paintEntry(id);
          ctx.drawing.paintProgram(id);
        });
        grains.append(button);
      }
      const scrub = element("input", {
        type: "range",
        class: "ws-scrub",
        "aria-label": "Animation position",
        min: "0",
        max: String(run === null ? 0 : positions(one2) - 1),
        step: "1",
        value: String(run === null ? 0 : position(one2))
      });
      scrub.addEventListener("input", () => {
        if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id)
          return;
        if (one2.run === null)
          return;
        one2.playing = false;
        card.stepping = null;
        card.held = 0;
        one2.cursor = one2.grain === "frame" ? Number(scrub.value) : stepDrawing(one2.run, Number(scrub.value));
        ctx.drawing.paintProgram(id);
        paintWhere(id);
      });
      const where = element("span", { class: "ws-where" }, [reads(one2)]);
      const opened2 = ctx.sharing.openFor() === id;
      const share = element("button", {
        type: "button",
        class: `ws-share${opened2 ? " ws-export-anchor" : ""}`,
        title: "Export or save this program",
        "aria-label": "Share",
        "aria-haspopup": "dialog",
        "aria-expanded": String(opened2),
        popovertarget: EXPORT_PANEL,
        "data-share": id
      }, [icon("share-2", 18)]);
      const job = ctx.sharing.job(id);
      if (job !== null) {
        share.classList.add("ws-exporting");
        share.style.setProperty("--done", String(job.total === 0 ? 0 : job.done / job.total));
      }
      share.addEventListener("click", () => ctx.sharing.pressed(id));
      const discard = ctx.shell.pressable("trash", "Remove program", () => remove(id));
      return element("div", { class: "ws-transport" }, [
        element("div", { class: "ws-buttons" }, [back, play, forward, speed, reading]),
        element("div", { class: "ws-scrubline" }, [grains, scrub, where]),
        element("div", { class: "ws-scrubline" }, [lanes, share, discard])
      ]);
    }
    function positions(one2) {
      const run = one2.run;
      if (run === null)
        return 1;
      return one2.grain === "frame" ? run.count : run.semantic.length;
    }
    function position(one2) {
      const run = one2.run;
      if (run === null)
        return 0;
      return one2.grain === "frame" ? one2.cursor : drawingStep(run, one2.cursor);
    }
    function reads(one2) {
      if (one2.run === null)
        return one2.error === null ? "\u2026" : "error";
      return `${position(one2) + 1} / ${positions(one2)}`;
    }
    function paintWhere(id) {
      const card = ctx.programs.find(id);
      const play = card.entry.querySelector(".ws-play");
      const label = card.program.playing ? "Pause" : "Play";
      if (play !== null && play.getAttribute("aria-label") !== label) {
        play.title = label;
        play.setAttribute("aria-label", label);
        play.replaceChildren(icon(card.program.playing ? "pause" : "play", 17));
      }
      const said = reads(card.program);
      const where = card.entry.querySelector(".ws-where");
      if (where !== null && where.textContent !== said)
        where.textContent = said;
      const peek = card.entry.querySelector(".ws-peek");
      if (peek !== null && card.program.playing && peek.textContent !== said)
        peek.textContent = said;
      const scrub = card.entry.querySelector(".ws-scrub");
      if (scrub !== null) {
        const max = String(positions(card.program) - 1), value = String(position(card.program));
        if (scrub.max !== max)
          scrub.max = max;
        if (scrub.value !== value)
          scrub.value = value;
      }
    }
    function step(id, by) {
      if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id)
        return;
      const card = ctx.programs.find(id);
      const one2 = card.program;
      if (one2.run === null)
        return;
      card.returning = null;
      const next = beginStep(one2, by, card.stepping, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      one2.cursor = next.cursor;
      card.stepping = next.motion;
      card.held = 0;
      one2.playing = next.motion !== null;
      if (one2.playing)
        ctx.loop.wake();
      ctx.sidebar.paintEntry(id);
      ctx.drawing.paintProgram(id);
    }
    function toggle(id) {
      if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id)
        return;
      const card = ctx.programs.find(id);
      const one2 = card.program;
      if (one2.run === null) {
        ctx.programs.ensureRun(id);
        return;
      }
      one2.playing = !one2.playing;
      card.stepping = null;
      if (one2.playing) {
        card.returning = card.nudges.size === 0 && card.cells.size === 0 ? null : { elapsed: 0, automatic: false, nudges: new Map(card.nudges), cells: new Map(card.cells) };
        if (card.returning === null && one2.cursor >= one2.run.count - 1)
          one2.cursor = 0;
      }
      card.held = 0;
      if (one2.playing)
        ctx.loop.wake();
      ctx.sidebar.paintEntry(id);
      ctx.drawing.paintProgram(id);
    }
    function halt(id) {
      const card = ctx.cards.get(id);
      if (card === void 0)
        return;
      const one2 = card.program;
      if (!one2.playing && card.stepping === null)
        return;
      if (card.stepping !== null)
        one2.cursor = card.stepping.to;
      one2.playing = false;
      card.stepping = null;
      card.held = 0;
      ctx.drawing.paintProgram(id);
      paintWhere(id);
    }
    function remove(id) {
      const card = ctx.cards.get(id);
      if (card === void 0)
        return;
      if (ctx.sharing.openFor() === id)
        ctx.sharing.close();
      card.node.remove();
      card.entry.remove();
      for (const fragment of ctx.world.querySelectorAll(".ws-fragment")) {
        if (fragment.dataset["program"] === id)
          fragment.remove();
      }
      ctx.input.forget(id);
      ctx.cards.delete(id);
      ctx.workspace.programs = ctx.workspace.programs.filter((one2) => one2.id !== id);
      ctx.sidebar.numberEntries();
      ctx.empty.hidden = ctx.workspace.programs.length !== 0;
      if (ctx.workspace.selected === id)
        ctx.workspace.selected = null;
      ctx.camera.separate(null);
      ctx.loop.wake();
    }
    return { transport, reads, paintWhere, halt };
  }

  // build/src/analysis.js
  init_sources();

  // build/src/workspace/edit.js
  function fitting3(stage2, rect) {
    if (!(stage2.width > 0) || !(stage2.height > 0) || !(rect.width > 0) || !(rect.height > 0)) {
      return null;
    }
    const fit = Math.min(rect.width / stage2.width, rect.height / stage2.height);
    if (!(fit > 0))
      return null;
    return {
      fit,
      slackX: (rect.width - stage2.width * fit) / 2,
      slackY: (rect.height - stage2.height * fit) / 2
    };
  }
  function inDrawing(stage2, rect, clientX, clientY) {
    const fitted2 = fitting3(stage2, rect);
    if (fitted2 === null)
      return null;
    return {
      x: (clientX - rect.left - fitted2.slackX) / fitted2.fit,
      y: (clientY - rect.top - fitted2.slackY) / fitted2.fit
    };
  }
  function atFrame(drawn2, clientX, clientY) {
    const stage2 = inDrawing(drawn2.shown.stage ?? DEFAULT_STAGE, drawn2.rect, clientX, clientY);
    if (stage2 === null)
      return null;
    const viewport = drawn2.shown.viewport;
    return {
      x: (stage2.x - viewport.panX) / Math.max(1e-6, viewport.scale),
      y: (stage2.y - viewport.panY) / Math.max(1e-6, viewport.scale)
    };
  }
  function onScreen(drawn2, at) {
    const fitted2 = fitting3(drawn2.shown.stage ?? DEFAULT_STAGE, drawn2.rect);
    if (fitted2 === null)
      return null;
    const viewport = drawn2.shown.viewport;
    const zoom = Math.max(1e-6, viewport.scale);
    return {
      x: drawn2.rect.left + fitted2.slackX + (at.x * zoom + viewport.panX) * fitted2.fit,
      y: drawn2.rect.top + fitted2.slackY + (at.y * zoom + viewport.panY) * fitted2.fit,
      scale: fitted2.fit * zoom
    };
  }
  function drawnAt3(node, drawn2) {
    const placed = drawn2.shown.nodes.find((one2) => one2.key === node.key);
    if (placed === void 0)
      return null;
    const nudge = drawn2.nudges.get(node.key);
    if (nudge === void 0)
      return { x: placed.x, y: placed.y };
    return { x: placed.x + nudge.dx, y: placed.y + nudge.dy };
  }
  function pointable(drawn2) {
    const frame2 = drawn2.run.frames[drawn2.step];
    if (frame2 === void 0)
      return [];
    const where = new Map(drawn2.shown.nodes.map((one2) => [one2.key, one2]));
    const found = [];
    for (const node of frame2.nodes) {
      if (node.at === void 0)
        continue;
      const placed = where.get(node.key);
      if (placed === void 0)
        continue;
      const nudge = drawn2.nudges.get(node.key);
      found.push({
        node,
        x: placed.x + (nudge?.dx ?? 0),
        y: placed.y + (nudge?.dy ?? 0)
      });
    }
    return found;
  }
  function nodeAt(drawn2, clientX, clientY) {
    const at = atFrame(drawn2, clientX, clientY);
    if (at === null)
      return null;
    let best = null;
    let nearest = Infinity;
    for (const { node, x, y } of pointable(drawn2)) {
      const { halfWidth, halfHeight } = outlineHalves(node.width, node.scale ?? 1);
      const dx = Math.abs(at.x - x);
      const dy = Math.abs(at.y - y);
      if (dx > halfWidth || dy > halfHeight)
        continue;
      const distance = dx + dy;
      if (distance < nearest) {
        nearest = distance;
        best = node;
      }
    }
    return best;
  }
  function pressedAmong(drawings, clientX, clientY, reach2 = 90) {
    let best = null;
    let nearest = reach2;
    for (const { id, view } of drawings) {
      const found = nearestForm(view, clientX, clientY, nearest);
      if (found !== null) {
        nearest = found.away;
        best = id;
      }
    }
    return best;
  }
  function nearestForm(drawn2, clientX, clientY, reach2 = 90) {
    const at = atFrame(drawn2, clientX, clientY);
    if (at === null)
      return null;
    let best = null;
    let nearest = reach2;
    for (const { node, x, y } of pointable(drawn2)) {
      const away = Math.hypot(at.x - x, at.y - y);
      if (away < nearest) {
        nearest = away;
        best = node;
      }
    }
    return best === null ? null : { node: best, away: nearest };
  }

  // build/src/workspace/app/editing.js
  function createEditing(ctx) {
    let editor = null;
    let finishEditor = null;
    function closeEditor() {
      const open = editor;
      editor = null;
      finishEditor = null;
      open?.remove();
    }
    function typedRole(atom, functions) {
      if (atom === null)
        return null;
      const role = atomRole(atom);
      return role === "symbol" && functions.has(text(atom)) ? "function" : role;
    }
    function openEditor(id, view, node) {
      closeEditor();
      const at = drawnAt3(node, view);
      const where = at === null ? null : onScreen(view, at);
      if (where === null)
        return;
      const functions = functionNames(view.run.semantic);
      let parsed = null;
      let role = node.role ?? "symbol";
      const room = ctx.canvas.getBoundingClientRect();
      const scale = where.scale * (node.scale ?? 1);
      const outline2 = svg("polygon", { "stroke-width": "1.6" });
      const sheet = svg("svg", { class: "ws-node-shape", preserveAspectRatio: "none" }, [outline2]);
      const own = node.name !== void 0 && node.name !== "" ? node.name : node.text;
      const input = element("input", {
        class: "ws-node-input",
        value: own,
        spellcheck: "false"
      });
      const box3 = element("div", { class: "ws-node-editor" }, [sheet, input]);
      box3.style.left = `${where.x - room.left}px`;
      box3.style.top = `${where.y - room.top}px`;
      const dress = () => {
        const said = input.value;
        role = typedRole(parsed, functions) ?? role;
        const style2 = ROLE_STYLES[role];
        const width = Math.max(MIN_W, textUnits(said) * CHAR_W + PAD_X);
        box3.style.width = `${width * scale}px`;
        box3.style.height = `${NODE_H * scale}px`;
        sheet.setAttribute("viewBox", `${-width / 2} ${-NODE_H / 2} ${width} ${NODE_H}`);
        const points = sampleShape(role, width, SHAPE_POINTS);
        outline2.setAttribute("points", pointsAttr(points));
        input.style.transform = `translateX(${labelX(points) * scale}px)`;
        outline2.setAttribute("fill", style2.fill);
        outline2.setAttribute("stroke", style2.border);
        outline2.setAttribute("stroke-opacity", String(style2.borderOpacity));
        input.style.color = style2.text;
        input.style.fontSize = `${NODE_FONT * scale}px`;
        setFace(input, style2.face);
      };
      dress();
      ctx.canvas.append(box3);
      editor = box3;
      const finish = () => {
        if (editor !== box3)
          return;
        const said = input.value;
        closeEditor();
        if (said !== own)
          void commit(id, node, said);
      };
      finishEditor = finish;
      input.focus();
      input.select();
      const read = () => {
        const said = input.value;
        parsed = null;
        dress();
        void ctx.bench.call("forms", said).then((forms) => {
          if (editor !== box3 || input.value !== said)
            return;
          parsed = forms.length === 1 ? forms[0].atom : null;
          dress();
        }, () => {
        });
      };
      input.addEventListener("input", read);
      read();
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" && event.key !== "Enter")
          return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Escape")
          closeEditor();
        else
          finish();
      });
      input.addEventListener("blur", finish);
    }
    async function commit(id, node, said) {
      const card = ctx.programs.find(id);
      const one2 = card.program;
      closeEditor();
      if (one2.run === null)
        return;
      ctx.transport.halt(id);
      const original = one2.source, before = one2.run, revision = ctx.activation;
      const step = drawingStep(one2.run, one2.cursor);
      try {
        const change = await ctx.bench.call("edit", { source: original, run: { semantic: before.semantic } }, step, node, said);
        const { layout: layout2, diagnostics, fragments } = await ctx.bench.call("reduce", change.source, ctx.law);
        if (ctx.cards.get(id) !== card || one2.source !== original || one2.run !== before || ctx.activation !== revision)
          return;
        if (change.whole) {
          one2.source = change.source;
          one2.run = restoreRun(layout2);
          one2.cursor = one2.run.count - 1;
        } else {
          const kept = one2.run.semantic.slice(0, change.keep);
          const combined = await ctx.bench.call("layout", [...kept, ...layout2.semantic], ctx.law);
          if (ctx.cards.get(id) !== card || one2.source !== original || one2.run !== before || ctx.activation !== revision)
            return;
          one2.run = restoreRun(combined);
          one2.cursor = stepDrawing(one2.run, change.keep);
        }
        one2.error = null;
        one2.diagnostics = diagnostics;
        card.fragments = fragments;
        ctx.drawing.paintFragments(card);
        card.shown = -1;
        card.drawn = "";
      } catch (error) {
        if (ctx.cards.get(id) !== card || one2.source !== original || one2.run !== before || ctx.activation !== revision)
          return;
        one2.error = error.message;
        ctx.shell.notice(`${one2.name}: ${one2.error}`, "error");
      }
      ctx.sidebar.paintEntry(id);
      ctx.drawing.paintProgram(id);
    }
    function attach() {
      ctx.root.addEventListener("pointerdown", (event) => {
        if (editor !== null && !editor.contains(event.target))
          finishEditor?.();
      }, { capture: true });
    }
    return { closeEditor, openEditor, attach };
  }

  // build/src/workspace/zoom-path.js
  var RHO = Math.SQRT2;
  var RHO2 = RHO * RHO;
  var RHO4 = RHO2 * RHO2;
  function moveShare(elapsed, duration) {
    const t = Math.min(1, Math.max(0, elapsed) / Math.max(1, duration));
    return t * t * (3 - 2 * t);
  }
  function zoomPath(from, to, room) {
    for (const view2 of [from, to]) {
      if (!(view2.scale > 0 && Number.isFinite(view2.scale))) {
        throw new RangeError(`a camera view's zoom must be positive and finite, got ${view2.scale}`);
      }
    }
    const size = Math.max(room.width, room.height);
    if (!(size > 0 && Number.isFinite(size)))
      return (t) => t <= 0 ? from : to;
    const cx = room.width / 2;
    const cy = room.height / 2;
    const ux0 = (cx - from.x) / from.scale;
    const uy0 = (cy - from.y) / from.scale;
    const w0 = size / from.scale;
    const dx = (cx - to.x) / to.scale - ux0;
    const dy = (cy - to.y) / to.scale - uy0;
    const w1 = size / to.scale;
    const view = (u, w) => {
      const scale = size / w;
      return { x: cx - (ux0 + u * dx) * scale, y: cy - (uy0 + u * dy) * scale, scale };
    };
    const d2 = dx * dx + dy * dy;
    let along;
    if (d2 <= (Number.EPSILON * Math.min(w0, w1)) ** 2) {
      const S = Math.log(w1 / w0) / RHO;
      along = (t) => view(t, w0 * Math.exp(RHO * t * S));
    } else {
      const d = Math.sqrt(d2);
      const r0 = -Math.asinh((w1 * w1 - w0 * w0 + RHO4 * d2) / (2 * w0 * RHO2 * d));
      const r1 = -Math.asinh((w1 * w1 - w0 * w0 - RHO4 * d2) / (2 * w1 * RHO2 * d));
      const S = (r1 - r0) / RHO;
      const coshR0 = Math.cosh(r0);
      along = (t) => {
        const s = t * S;
        const spread = Math.cosh(RHO * s + r0);
        return view(w0 * Math.sinh(RHO * s) / (RHO2 * d * spread), w0 * coshR0 / spread);
      };
    }
    return (t) => t <= 0 ? from : t >= 1 ? to : along(t);
  }

  // build/src/workspace/app/camera.js
  var MIN_SCALE2 = 0.08;
  var MAX_SCALE = 4;
  function createCamera(ctx) {
    function zoomTo(wanted, at) {
      if (ctx.gesture !== null)
        return;
      const scale = Math.max(MIN_SCALE2, Math.min(MAX_SCALE, wanted));
      const ratio = scale / ctx.workspace.scale;
      ctx.workspace.pan = {
        x: at.x - (at.x - ctx.workspace.pan.x) * ratio,
        y: at.y - (at.y - ctx.workspace.pan.y) * ratio
      };
      ctx.workspace.scale = scale;
      ctx.drawing.paintWorld();
    }
    function zoomBy(factor) {
      take();
      const rect = ctx.canvas.getBoundingClientRect();
      zoomTo(ctx.workspace.scale * factor, { x: rect.width / 2, y: rect.height / 2 });
    }
    function centre(id) {
      if (ctx.gesture !== null)
        return;
      const one2 = ctx.programs.find(id).program;
      const rect = ctx.canvas.getBoundingClientRect();
      ctx.workspace.pan = {
        x: rect.width / 2 - one2.at.x * ctx.workspace.scale,
        y: rect.height / 2 - one2.at.y * ctx.workspace.scale
      };
      ctx.drawing.paintWorld();
    }
    function frameAll() {
      if (!ctx.active || ctx.gesture !== null)
        return;
      if (ctx.workspace.programs.length === 0)
        return;
      const boxes = ctx.workspace.programs.map((one2) => ({ one: one2, box: ctx.programs.boxOf(one2) }));
      const left = Math.min(...boxes.map(({ one: one2, box: box3 }) => one2.at.x - box3.width / 2));
      const right = Math.max(...boxes.map(({ one: one2, box: box3 }) => one2.at.x + box3.width / 2));
      const top = Math.min(...boxes.map(({ one: one2, box: box3 }) => one2.at.y - box3.height / 2));
      const bottom = Math.max(...boxes.map(({ one: one2, box: box3 }) => one2.at.y + box3.height / 2));
      const rect = ctx.canvas.getBoundingClientRect();
      const scale = Math.max(MIN_SCALE2, Math.min(MAX_SCALE, Math.min(rect.width / (right - left + GAP2 * 2), rect.height / (bottom - top + GAP2 * 2))));
      ctx.workspace.scale = scale;
      ctx.workspace.pan = {
        x: rect.width / 2 - (left + right) / 2 * scale,
        y: rect.height / 2 - (top + bottom) / 2 * scale
      };
      ctx.drawing.paintWorld();
    }
    let motion = null;
    function framesItself() {
      if (!ctx.active || ctx.touched || motion !== null || ctx.gesture !== null || ctx.workspace.selected === null)
        return null;
      return ctx.cards.get(ctx.workspace.selected) ?? null;
    }
    function take() {
      ctx.touched = true;
      motion = null;
    }
    function current() {
      return { x: ctx.workspace.pan.x, y: ctx.workspace.pan.y, scale: ctx.workspace.scale };
    }
    function look(view) {
      if (view.x === ctx.workspace.pan.x && view.y === ctx.workspace.pan.y && view.scale === ctx.workspace.scale)
        return;
      ctx.workspace.pan = { x: view.x, y: view.y };
      ctx.workspace.scale = view.scale;
      ctx.drawing.paintWorld();
    }
    function fitting4(box3) {
      return Math.max(MIN_SCALE2, Math.min(MAX_SCALE, Math.min(ctx.room.width / (box3.width + GAP2 * 2), ctx.room.height / (box3.height + GAP2 * 2))));
    }
    function framing(card) {
      const scale = fitting4(ctx.programs.boxOf(card.program));
      return { scale, x: ctx.room.width / 2 - card.lag.x.value * scale, y: ctx.room.height / 2 - card.lag.y.value * scale };
    }
    function framed(id) {
      const card = ctx.cards.get(id);
      return card === void 0 ? null : framing(card);
    }
    function nearest(card, from) {
      const box3 = ctx.programs.boxOf(card.program);
      if (fitting4(box3) < from.scale)
        return framing(card);
      const shift = (pan, centre2, size, extent) => {
        const low = pan + (centre2 - size / 2) * from.scale - GAP2 * from.scale;
        const high = pan + (centre2 + size / 2) * from.scale + GAP2 * from.scale;
        return low < 0 ? pan - low : high > extent ? pan - (high - extent) : pan;
      };
      return {
        scale: from.scale,
        x: shift(from.x, card.lag.x.value, box3.width, ctx.room.width),
        y: shift(from.y, card.lag.y.value, box3.height, ctx.room.height)
      };
    }
    function ease(to, holds = false) {
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const made = { from: current(), to, elapsed: reduced ? Infinity : 0, holds };
      motion = made;
      const there = reduced ? to() : null;
      if (there !== null)
        look(there);
      ctx.loop.wake();
      return made;
    }
    function letGo() {
      motion = null;
      const card = framesItself();
      if (card !== null)
        ease(() => framed(card.program.id));
      else
        ctx.loop.wake();
    }
    function stopMotion() {
      motion = null;
    }
    function moveCamera(elapsed) {
      let busy = false;
      if (motion !== null && ctx.gesture === null) {
        motion.elapsed += elapsed;
        const eased = moveShare(motion.elapsed, ctx.law.morphMs);
        const to = motion.to();
        if (to === null)
          motion = null;
        else {
          look(zoomPath(motion.from, to, ctx.room)(eased));
          if (eased < 1)
            busy = true;
          else if (!motion.holds)
            motion = null;
        }
      }
      const itself = framesItself();
      if (itself !== null)
        look(framing(itself));
      return busy;
    }
    function resized2(id) {
      if (framesItself()?.program.id === id)
        ease(() => framed(id));
    }
    function visit(id) {
      const card = ctx.cards.get(id);
      if (card === void 0 || !ctx.active || ctx.gesture !== null)
        return;
      const from = current();
      const to = framing(card);
      if (to.x === from.x && to.y === from.y && to.scale === from.scale)
        return;
      ease(() => framed(id));
    }
    function reveal(id) {
      const card = ctx.cards.get(id);
      if (card === void 0 || !ctx.touched || !ctx.active || ctx.gesture !== null)
        return;
      const from = current();
      const to = nearest(card, from);
      if (to.x === from.x && to.y === from.y && to.scale === from.scale)
        return;
      ease(() => {
        const now = ctx.cards.get(id);
        return now === void 0 ? null : nearest(now, from);
      });
    }
    function revealGuideTarget(target, avoid) {
      if (!ctx.world.contains(target)) {
        target.scrollIntoView({ block: "nearest", inline: "nearest" });
        return () => {
        };
      }
      const canvasBox = ctx.canvas.getBoundingClientRect(), box3 = target.getBoundingClientRect();
      const strips = [
        [canvasBox.left, canvasBox.top, Math.min(avoid.left, canvasBox.right), canvasBox.bottom],
        [canvasBox.left, canvasBox.top, canvasBox.right, Math.min(avoid.top, canvasBox.bottom)],
        [Math.max(avoid.right, canvasBox.left), canvasBox.top, canvasBox.right, canvasBox.bottom],
        [canvasBox.left, Math.max(avoid.bottom, canvasBox.top), canvasBox.right, canvasBox.bottom]
      ].filter(([l, t, r, b]) => r > l && b > t);
      const free = strips.sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))[0] ?? [canvasBox.left, canvasBox.top, canvasBox.right, canvasBox.bottom];
      const x = (box3.left + box3.right) / 2 - canvasBox.left, y = (box3.top + box3.bottom) / 2 - canvasBox.top;
      const factor = Math.min(Math.max(1, 26 / Math.max(1, box3.height)), (free[2] - free[0]) / Math.max(1, box3.width + 32), (free[3] - free[1]) / Math.max(1, box3.height + 32));
      const to = {
        scale: ctx.workspace.scale * factor,
        x: (free[0] + free[2]) / 2 - canvasBox.left - (x - ctx.workspace.pan.x) * factor,
        y: (free[1] + free[3]) / 2 - canvasBox.top - (y - ctx.workspace.pan.y) * factor
      };
      const held = ease(() => to, true);
      return () => {
        if (motion === held)
          letGo();
      };
    }
    const stopGuideCamera = (event) => {
      if (motion?.holds && !event.target.closest(".ws-guide"))
        letGo();
    };
    function rowRoom(count) {
      const aspect = ctx.room.height > 0 ? ctx.room.width / ctx.room.height : 16 / 9;
      return rowWidth(count, ctx.programs.boxOf(null), aspect);
    }
    function organise() {
      if (ctx.gesture !== null)
        return;
      const boxes = ctx.workspace.programs.map((one2) => ({ id: one2.id, ...ctx.programs.boxOf(one2) }));
      const room = rowRoom(boxes.length);
      for (const placed of organised(boxes, room)) {
        const card = ctx.cards.get(placed.id);
        if (card === void 0)
          continue;
        card.program.at = { x: placed.x, y: placed.y };
        if (card.shown === -1) {
          card.lag.x.value = placed.x;
          card.lag.x.velocity = 0;
          card.lag.y.value = placed.y;
          card.lag.y.velocity = 0;
          ctx.drawing.drawCardAt(card, placed.x, placed.y);
        }
      }
      ctx.loop.wake();
    }
    function separate(pinned) {
      if (ctx.gesture !== null && "id" in ctx.gesture)
        pinned = ctx.gesture.id;
      const boxes = ctx.workspace.programs.map((one2) => ({
        id: one2.id,
        ...ctx.programs.boxOf(one2),
        x: one2.at.x,
        y: one2.at.y
      }));
      for (const placed of apart(boxes, pinned)) {
        const one2 = ctx.workspace.programs.find((each) => each.id === placed.id);
        if (one2 !== void 0)
          one2.at = { x: placed.x, y: placed.y };
      }
    }
    function attach() {
      ctx.root.addEventListener("pointerdown", stopGuideCamera, { capture: true });
      ctx.root.addEventListener("wheel", stopGuideCamera, { capture: true, passive: true });
      ctx.root.addEventListener("keydown", stopGuideCamera, { capture: true });
    }
    return {
      zoomTo,
      zoomBy,
      centre,
      frameAll,
      framesItself,
      take,
      look,
      framing,
      framed,
      ease,
      stopMotion,
      moveCamera,
      resized: resized2,
      visit,
      reveal,
      revealGuideTarget,
      rowRoom,
      organise,
      separate,
      attach
    };
  }

  // build/src/workspace/app/input.js
  function createInput(ctx) {
    const PICKED_UP = 4;
    function viewOf(id, rect) {
      const card = ctx.programs.find(id);
      const one2 = card.program;
      if (one2.run === null)
        return null;
      return {
        run: one2.run,
        step: drawingStep(one2.run, one2.cursor),
        shown: frameAt(ctx.drawing.visibleRun(card), one2.cursor, ctx.law),
        rect,
        nudges: card.nudges
      };
    }
    function capture(event, on = ctx.canvas) {
      try {
        on.setPointerCapture(event.pointerId);
      } catch {
      }
    }
    const CHROME = ".ws-tools, .ws-unshelve, .ws-notices, .ws-node-editor, .ws-empty";
    function pressedOn(clientX, clientY) {
      const drawn2 = [];
      let blank = null;
      for (const holder of ctx.world.querySelectorAll(".ws-graph")) {
        const id = holder.dataset["id"];
        const card = id === void 0 ? void 0 : ctx.cards.get(id);
        if (id === void 0 || card === void 0 || !card.program.visible)
          continue;
        const rect = holder.getBoundingClientRect();
        const view = viewOf(id, rect);
        if (view !== null) {
          drawn2.push({ id: holder, view });
        } else if (blank === null && clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom) {
          blank = holder;
        }
      }
      return pressedAmong(drawn2, clientX, clientY) ?? blank;
    }
    function editAt(id, clientX, clientY) {
      const card = ctx.programs.find(id);
      const one2 = card.program;
      const view = editable(one2) && one2.view === "graph" ? viewOf(id, card.node.getBoundingClientRect()) : null;
      const node = view === null ? null : nodeAt(view, clientX, clientY);
      if (view === null || node === null)
        return;
      one2.playing = false;
      card.returning = null;
      ctx.sidebar.paintEntry(id);
      ctx.editing.openEditor(id, view, node);
    }
    function pressed(event, target) {
      const pointer = event.pointerId;
      const plane = (on) => ({ kind: "plane", pointer, from: { x: event.clientX, y: event.clientY }, pan: ctx.workspace.pan, moved: false, on });
      const aside = target.closest(".ws-fragment");
      if (aside !== null) {
        const id = aside.dataset["program"];
        const source = ctx.programs.find(id).program.source;
        const fragment = target.closest(".ws-fragment-root") === null ? void 0 : asides(source).find((one2) => one2.id === aside.dataset["fragment"]);
        if (fragment === void 0)
          return plane(null);
        ctx.sidebar.select(id);
        return {
          kind: "aside",
          pointer,
          id,
          source,
          fragment,
          node: aside,
          from: ctx.transfers.worldPoint(event.clientX, event.clientY),
          at: fragment,
          moved: false
        };
      }
      const handle = target.closest(".ws-space-handle, .ws-graph-root");
      if (handle !== null) {
        const id = handle.closest(".ws-graph").dataset["id"];
        const card = ctx.programs.find(id);
        const run = card.program.stale ? null : card.program.run;
        const matrix = run === null ? null : handle.parentElement.getScreenCTM();
        if (run === null || matrix === null)
          return plane(null);
        const inverse = matrix.inverse();
        const from = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse);
        ctx.sidebar.select(id);
        card.program.playing = false;
        card.returning = null;
        card.held = 0;
        ctx.sidebar.paintEntry(id);
        if (handle.classList.contains("ws-space-handle")) {
          const key2 = handle.dataset["space"];
          return {
            kind: "space",
            pointer,
            id,
            source: card.program.source,
            key: key2,
            inverse,
            from,
            offset: card.spaces.get(key2) ?? { x: 0, y: 0 }
          };
        }
        const cell = handle.dataset["cell"];
        const point = new DOMPoint(Number(handle.dataset["x"]), Number(handle.dataset["y"])).matrixTransform(matrix);
        return {
          kind: "graph",
          pointer,
          id,
          cell,
          path: JSON.parse(handle.dataset["path"]),
          source: card.program.source,
          run,
          inverse,
          from,
          anchor: ctx.transfers.worldPoint(point.x, point.y),
          start: ctx.transfers.worldPoint(event.clientX, event.clientY),
          moved: false,
          previous: new Map(card.cells),
          offset: card.cells.get(cell) ?? { x: 0, y: 0 }
        };
      }
      const holder = target.closest(".mg-node, .blk-glyph, .blk-hit")?.closest(".ws-graph") ?? pressedOn(event.clientX, event.clientY);
      return plane(holder?.dataset["id"] ?? null);
    }
    function release(event) {
      const held = ctx.gesture;
      if (held === null || held.pointer !== event.pointerId)
        return;
      ctx.gesture = null;
      ctx.canvas.style.cursor = "";
      const cancelled = event.type !== "pointerup";
      if (!cancelled)
        ctx.camera.take();
      else
        ctx.loop.wake();
      if (held.kind === "plane") {
        if (cancelled) {
          if (held.moved) {
            ctx.workspace.pan = held.pan;
            ctx.drawing.paintWorld();
          }
        } else if (!held.moved && held.on !== null && ctx.cards.has(held.on)) {
          ctx.sidebar.select(held.on);
          editAt(held.on, event.clientX, event.clientY);
        }
        return;
      }
      const card = ctx.cards.get(held.id);
      if (card === void 0)
        return;
      if (card.program.source !== held.source)
        return;
      if (held.kind === "aside") {
        if (!cancelled && held.moved)
          void ctx.transfers.transferGraph(held.id, held.fragment, ctx.transfers.dropAt(held.at), held.at);
        else
          held.node.style.transform = centred(held.fragment.x, held.fragment.y);
      } else if (held.kind === "space") {
        if (cancelled)
          ctx.drawing.moveSpace(card, held.key, held.offset);
      } else {
        if (card.program.run !== held.run)
          return;
        const restore = () => {
          card.cells.clear();
          for (const [key2, value] of held.previous)
            card.cells.set(key2, value);
          card.placed = null;
          card.moved += 1;
          ctx.drawing.paintProgram(held.id);
        };
        if (cancelled) {
          restore();
          return;
        }
        if (!held.moved) {
          editAt(held.id, event.clientX, event.clientY);
          return;
        }
        if (isStateCell(held.cell)) {
          restore();
          return;
        }
        const point = ctx.transfers.worldPoint(event.clientX, event.clientY);
        const anchor = { x: held.anchor.x + point.x - held.start.x, y: held.anchor.y + point.y - held.start.y };
        const target = ctx.transfers.dropAt(anchor);
        const semantic = held.run.semantic[drawingStep(held.run, card.program.cursor)];
        const owner = new Map(semantic.spaces).get(slotOf(held.cell)) ?? "&self";
        if (target === null || target.id !== held.id || target.space !== owner) {
          void ctx.transfers.transferGraph(held.id, held.cell, target, anchor, new Map(card.nudges), held.path, restore);
        }
      }
    }
    function forget(id) {
      if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id)
        ctx.gesture = null;
    }
    function attach() {
      ctx.gesture = null;
      ctx.canvas.addEventListener("pointerdown", (event) => {
        const target = event.target;
        if (target.closest(CHROME) !== null || event.button !== 0 || ctx.gesture !== null)
          return;
        event.preventDefault();
        ctx.gesture = pressed(event, target);
        capture(event);
      });
      ctx.canvas.addEventListener("pointermove", (event) => {
        const held = ctx.gesture;
        if (held === null || held.pointer !== event.pointerId)
          return;
        if (held.kind === "plane") {
          const x = event.clientX - held.from.x;
          const y = event.clientY - held.from.y;
          held.moved ||= Math.hypot(x, y) >= PICKED_UP;
          if (!held.moved)
            return;
          ctx.workspace.pan = { x: held.pan.x + x, y: held.pan.y + y };
          ctx.drawing.paintWorld();
        } else if (held.kind === "aside") {
          if (ctx.cards.get(held.id)?.program.source !== held.source) {
            ctx.gesture = null;
            return;
          }
          const at = ctx.transfers.worldPoint(event.clientX, event.clientY);
          held.at = { x: held.fragment.x + at.x - held.from.x, y: held.fragment.y + at.y - held.from.y };
          held.moved ||= Math.hypot(at.x - held.from.x, at.y - held.from.y) * ctx.workspace.scale >= PICKED_UP;
          held.node.style.transform = centred(held.at.x, held.at.y);
        } else {
          const card = ctx.cards.get(held.id);
          if (card === void 0) {
            ctx.gesture = null;
            return;
          }
          if (card.program.source !== held.source) {
            ctx.gesture = null;
            return;
          }
          const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(held.inverse);
          if (held.kind === "space") {
            ctx.drawing.moveSpace(card, held.key, { x: held.offset.x + at.x - held.from.x, y: held.offset.y + at.y - held.from.y });
          } else {
            if (card.program.run !== held.run) {
              ctx.gesture = null;
              return;
            }
            held.moved ||= Math.hypot(at.x - held.from.x, at.y - held.from.y) * ctx.workspace.scale >= PICKED_UP;
            if (!held.moved)
              return;
            card.cells.set(held.cell, { x: held.offset.x + at.x - held.from.x, y: held.offset.y + at.y - held.from.y });
            card.placed = null;
            card.moved += 1;
            ctx.drawing.paintProgram(held.id);
          }
        }
      });
      ctx.canvas.addEventListener("pointerup", release);
      ctx.canvas.addEventListener("pointercancel", release);
      ctx.canvas.addEventListener("lostpointercapture", release);
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && ctx.gesture !== null) {
          release(new PointerEvent("pointercancel", { pointerId: ctx.gesture.pointer }));
          event.preventDefault();
        }
      });
      window.addEventListener("blur", () => {
        if (ctx.gesture !== null)
          release(new PointerEvent("pointercancel", { pointerId: ctx.gesture.pointer }));
      });
      ctx.canvas.addEventListener("wheel", (event) => {
        event.preventDefault();
        if (ctx.gesture !== null)
          return;
        ctx.camera.take();
        const rect = ctx.canvas.getBoundingClientRect();
        ctx.camera.zoomTo(ctx.workspace.scale * Math.exp(-event.deltaY / 420), {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top
        });
      }, { passive: false });
    }
    return { capture, release, forget, attach };
  }

  // build/src/workspace/app/loop.js
  function createLoop(ctx) {
    let last;
    let running = false;
    let animation = 0;
    function setActive(wanted) {
      if (ctx.active === wanted)
        return;
      ctx.activation++;
      if (!wanted) {
        ctx.camera.stopMotion();
        if (ctx.gesture !== null) {
          const pointerId = ctx.gesture.pointer;
          ctx.input.release(new PointerEvent("pointercancel", { pointerId }));
          if (ctx.canvas.hasPointerCapture(pointerId))
            ctx.canvas.releasePointerCapture(pointerId);
        }
        for (const cancel of ctx.cancelInputs)
          cancel();
        ctx.editing.closeEditor();
        for (const dialog of ctx.root.querySelectorAll("dialog"))
          dialog.close();
        for (const card of ctx.cards.values()) {
          card.program.playing = false;
          ctx.sidebar.paintEntry(card.program.id);
          ctx.drawing.paintProgram(card.program.id);
        }
        ctx.shell.stopMeasuring();
        cancelAnimationFrame(animation);
        running = false;
      }
      ctx.active = wanted;
      if (ctx.active) {
        ctx.shell.measure();
        ctx.drawing.paintWorld();
        void ctx.programs.drain();
        wake();
      }
    }
    function wake() {
      if (running || !ctx.active)
        return;
      running = true;
      last = performance.now();
      animation = requestAnimationFrame(tick);
    }
    function tick(now) {
      const elapsed = Math.max(0, now - last);
      last = now;
      charge(ctx.spent.stepped, () => turn(elapsed));
    }
    function advance(ms) {
      const elapsed = Math.max(0, ms);
      last += elapsed;
      return charge(ctx.spent.stepped, () => turn(elapsed));
    }
    function turn(elapsed) {
      if (!ctx.active)
        return false;
      const seconds = elapsed / 1e3;
      let busy = false;
      for (const card of ctx.cards.values()) {
        const one2 = card.program;
        const returning = one2.playing || card.returning?.automatic ? card.returning : null;
        if (returning !== null) {
          returning.elapsed += elapsed * one2.speed;
          const t = Math.min(1, returning.elapsed / Math.max(1, ctx.law.morphMs));
          const remaining = 1 - t * t * (3 - 2 * t);
          card.nudges.clear();
          card.cells.clear();
          if (t < 1) {
            for (const [key2, offset] of returning.nudges)
              card.nudges.set(key2, { dx: offset.dx * remaining, dy: offset.dy * remaining });
            for (const [key2, offset] of returning.cells)
              card.cells.set(key2, { x: offset.x * remaining, y: offset.y * remaining });
          } else
            card.returning = null;
          card.placed = null;
          card.moved += 1;
          busy = true;
          if (ctx.drawing.onScreenNow(card, ctx.room))
            ctx.drawing.paintProgram(one2.id);
        } else if (one2.playing && one2.run !== null) {
          if (card.stepping === null) {
            const next = advancePlayback(one2.run, one2.cursor, card.held, elapsed, one2.speed);
            one2.cursor = next.cursor;
            card.held = next.held;
          } else {
            const next = advanceStep(card.stepping, elapsed, one2.speed, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
            one2.cursor = next.cursor;
            card.stepping = next.motion;
            one2.playing = next.motion !== null;
            if (!one2.playing)
              ctx.sidebar.paintEntry(one2.id);
          }
          if (one2.playing)
            busy = true;
          if (ctx.drawing.onScreenNow(card, ctx.room))
            ctx.drawing.paintProgram(one2.id);
          ctx.transport.paintWhere(one2.id);
          if (one2.locked)
            ctx.camera.centre(one2.id);
        }
        if (ctx.drawing.place(card, seconds))
          busy = true;
      }
      if (ctx.camera.moveCamera(elapsed))
        busy = true;
      running = busy;
      if (busy)
        animation = requestAnimationFrame(tick);
      return busy;
    }
    function attach() {
      last = performance.now();
      ctx.drawing.paintWorld();
    }
    return { setActive, wake, advance, attach };
  }

  // build/src/workspace/app.js
  function start(root2, bench, settings) {
    const ctx = {};
    ctx.root = root2;
    ctx.bench = bench;
    ctx.law = settings ?? DEFAULT_GRAPHER_SETTINGS;
    ctx.workspace = { programs: [], pan: { x: 0, y: 0 }, scale: 1, selected: null };
    ctx.cards = /* @__PURE__ */ new Map();
    ctx.active = true;
    ctx.activation = 0;
    ctx.cancelInputs = /* @__PURE__ */ new Set();
    ctx.spent = costs();
    ctx.painters = /* @__PURE__ */ new WeakMap();
    ctx.touched = false;
    ctx.shell = createShell(ctx);
    ctx.sidebar = createSidebar(ctx);
    ctx.programs = createPrograms(ctx);
    ctx.drawing = createDrawing(ctx);
    ctx.transfers = createTransfers(ctx);
    ctx.source = createSource(ctx);
    ctx.transport = createTransport(ctx);
    ctx.editing = createEditing(ctx);
    ctx.camera = createCamera(ctx);
    ctx.input = createInput(ctx);
    ctx.loop = createLoop(ctx);
    ctx.shell.attach();
    ctx.editing.attach();
    ctx.camera.attach();
    ctx.input.attach();
    ctx.loop.attach();
    const api = {
      setActive: ctx.loop.setActive,
      add: ctx.programs.add,
      workspace: ctx.workspace,
      costs: ctx.spent,
      clearCosts: () => clearCosts(ctx.spent),
      step: ctx.loop.advance,
      moved: (id) => ctx.programs.find(id).nudges,
      painted: (id) => {
        const drawn2 = ctx.programs.find(id).painted;
        return drawn2 === null ? null : serialize(drawn2);
      },
      blocksLaidOut: (id) => ctx.drawing.layOutBlocks(ctx.programs.find(id))
    };
    return api;
  }

  // build/src/workspace/examples.js
  var OPENING = CATALOG.filter(({ opening }) => opening).map(({ title, source }) => [title, source]);

  // build/src/workspace/workspaces.js
  function startWorkspaces(root2, bench) {
    const sessions = [];
    let selected = -1;
    const select = element("select", { class: "ws-workspace-select", "aria-label": "Workspace" });
    const create = element("button", { type: "button", class: "ws-icon", "aria-label": "New workspace", title: "New workspace" }, [icon("plus")]);
    const choice = element("div", { class: "ws-workspace-choice" }, [select, icon("chevron-down")]);
    const picker = element("div", { class: "ws-workspaces" }, [choice, create]);
    function switchTo(index) {
      if (selected === index)
        return;
      const previous = sessions[selected];
      previous?.app?.setActive(false);
      previous?.panel.remove();
      selected = index;
      const session = sessions[index];
      root2.append(session.panel);
      if (session.app === null)
        session.app = start(session.panel, bench);
      else
        session.app.setActive(true);
      session.panel.querySelector(".ws-topbar").prepend(picker);
      select.value = String(index);
    }
    function add(name) {
      const used = new Set(sessions.map((one2) => one2.name.toLocaleLowerCase()));
      let unique = name, suffix = 2;
      while (used.has(unique.toLocaleLowerCase()))
        unique = `${name} (${suffix++})`;
      const index = sessions.length;
      sessions.push({ name: unique, panel: element("section", { class: "ws-session", "aria-label": unique }), app: null });
      select.append(element("option", { value: String(index) }, [unique]));
      return index;
    }
    select.addEventListener("change", () => switchTo(Number(select.value)));
    create.addEventListener("click", () => {
      const dialog = element("dialog", { class: "ws-create-workspace", "aria-labelledby": "workspace-title" });
      const name = element("input", { id: "workspace-name", name: "name", required: "", autocomplete: "off", placeholder: "Workspace name" });
      const cancel = element("button", { type: "button", class: "ws-examples" }, ["Cancel"]);
      const form = element("form", {}, [
        element("h2", { id: "workspace-title" }, ["New workspace"]),
        element("label", { for: "workspace-name" }, ["Name"]),
        name,
        element("footer", {}, [cancel, element("button", { type: "submit", class: "ws-primary" }, ["Create workspace"])])
      ]);
      name.addEventListener("input", () => name.setCustomValidity(""));
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!name.value.trim()) {
          name.setCustomValidity("Enter a workspace name.");
          name.reportValidity();
          return;
        }
        const index = add(name.value.trim());
        dialog.close();
        switchTo(index);
        select.focus();
      });
      cancel.addEventListener("click", () => dialog.close());
      dialog.addEventListener("close", () => {
        dialog.remove();
        create.focus();
      }, { once: true });
      dialog.append(form);
      root2.append(dialog);
      dialog.showModal();
      name.focus();
    });
    add("Examples");
    add("Empty workspace");
    switchTo(0);
    for (const [name, source] of OPENING)
      sessions[0].app.add(name, source);
    return { get current() {
      return sessions[selected].app;
    } };
  }

  // build/src/workspace/main.js
  var root = document.getElementById("root");
  if (root === null)
    throw new Error("the workspace page has no #root to start in");
  try {
    const { deviceMemory } = navigator;
    const limit = poolLimit(navigator.hardwareConcurrency, deviceMemory);
    const bench = workerPool(() => new Worker(new URL("workspace-worker.js", document.baseURI)), limit);
    window.addEventListener("pagehide", (event) => {
      if (!event.persisted)
        bench.dispose();
    });
    const sessions = startWorkspaces(root, bench);
    Object.defineProperty(globalThis, "workspaceApp", { get: () => sessions.current });
    Object.defineProperty(globalThis, "workspaceCapacity", { value: bench.capacity });
  } catch (error) {
    root.append(element("div", { class: "ws-boot-failed" }, [
      `The workspace could not start: ${error.message}`
    ]));
    throw error;
  }
})();
