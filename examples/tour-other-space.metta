; Purpose: An edge leaves &self, a second space gets a box of its own, named &other by the token bound to it, and the edge is carried into it.
(edge b c red)
(edge d d blue)

!(remove-atom &self (edge b c red))
!(bind! &other (new-space))
!(add-atom &other (edge b c red))
!(match &other (edge $x $y red) ($x $y))
