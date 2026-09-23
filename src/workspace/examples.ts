/**
 * Purpose: runnable opening programs shared by the workspace and its tests.
 * Guarantees: upstream streaming source is embedded from the locked dependency.
 * [source: https://github.com/MesTTo/TSMeTTa/tree/ac05c48b0b3cadc27fb78994d32339eeb22b0d1a/examples]
 * The grandparent query expresses readme-snippet.ts's two matches in MeTTa;
 * dbl and quad are the equations from gallery.ts's proof example.
 */
import { STREAMING_METTA } from "../sources.js";

/**
 * What the plane opens with.
 *
 * A workspace with one program in it is a demonstration; a shelf of them is
 * somewhere to work. Each of these shows a different thing the drawing does --
 * a rule firing, a recursion, a run cut short, a fan and its collapse, a space
 * written and then read, a call that refuses while its neighbours carry on --
 * and `test/tsmetta.test.ts` reduces every opening program with the locked
 * engine. The original cases come from `test/fixtures/program-cases.json`;
 * the added upstream cases are cited in this file's header.
 */
export const OPENING: readonly (readonly [string, string])[] = [
  [
    "a recursive call",
    "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)",
  ],
  ["an equation firing", "(= (twice $x) (* 2 $x))\n!(twice 21)"],
  ["arithmetic", "!(+ 2 (* 2 20))"],
  [
    "a stored fact, then asked about",
    "(the-answer 42)\n!(match &self (the-answer $v) $v)",
  ],
  [
    "a fan and its collapse",
    "(= (colour red) warm)\n(= (colour blue) cool)\n" +
      "!(collapse (superpose ((colour red) (colour blue))))",
  ],
  [
    "one call writing for the next",
    "(base 1)\n!(add-atom &self (learned 7))\n!(match &self (learned $v) $v)",
  ],
  [
    "two spaces",
    "!(bind! &store (new-space))\n!(add-atom &store (kv key 7))\n" +
      "!(match &store (kv key $v) $v)",
  ],
  [
    "three calls in a row",
    "(the-answer 42)\n!(+ 1 2)\n!(+ 2 (* 2 20))\n!(match &self (the-answer $v) $v)",
  ],
  [
    "a branch that dies",
    "(= (choose) (superpose ((dead) live)))\n(= (dead) (empty))\n!(choose)",
  ],
  [
    "a call that refuses, and the rest carries on",
    "(the-answer 42)\n!(pick 5)\n!(+ 2 (* 2 20))",
  ],
  [
    "a longer recursion",
    "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 5)",
  ],
  [
    "a program that sets its own bounds",
    "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)\n" +
      "!(add-atom &pg-directives (= (setting evaluation max-steps) 3))\n!(fact 2)",
  ],
  ["a bounded stream from TSMeTTa", STREAMING_METTA],
  ["TSMeTTa: a grandparent query",
    "(parent tom bob)\n(parent bob ann)\n" +
    "(= (grandparent $x) (match &self (parent $x $y) (match &self (parent $y $z) $z)))\n" +
    "!(grandparent tom)"],
  ["TSMeTTa: nested equations",
    "(= (dbl $x) (* 2 $x))\n(= (quad $x) (dbl (dbl $x)))\n!(quad 3)"],
];
