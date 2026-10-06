; Purpose: A state gets a box of its own and its first value, and takes the name of the token bound to it; a new value then replaces the old one, and a read copies it out.
!(bind! &counter (new-state 0))
!(change-state! &counter 5)
!(get-state &counter)
