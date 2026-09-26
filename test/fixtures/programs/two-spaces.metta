; A second space made, written to and read back.
!(bind! &store (new-space))
!(add-atom &store (kv key 7))
!(match &store (kv key $v) $v)
