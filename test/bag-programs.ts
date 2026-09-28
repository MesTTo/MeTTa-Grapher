/** Purpose: share the bag scenes used by geometry tests and the Chrome check. */
export const BAG_PROGRAMS = {
  match: "(edge (tag a) a)\n(edge (tag b) b)\n(edge (tag a) b)\n(edge (other a) a)\n(other ignored)\n!(match &self (edge (tag $x) $x) (got $x))\n",
  superpose: "!(superpose ((tag a) (tag b)))",
  equations: "(= (pick) a)\n(= (pick) b)\n!(pick)",
  "get-atoms": "(thing a)\n(thing b)\n!(get-atoms &self)",
  "parallel-match": "(edge a a)\n(edge b b)\n!(let $v (superpose (a b)) (match &self (edge $v $x) $x))",
};
