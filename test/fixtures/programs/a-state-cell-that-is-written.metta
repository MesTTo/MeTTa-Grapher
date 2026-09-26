; A state cell made, written and read.
!(bind! &counter (new-state 0))
!(change-state! &counter 5)
!(get-state &counter)
