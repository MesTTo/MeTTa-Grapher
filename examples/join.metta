; Purpose: Stored facts answer successive matches through a shared variable.
(parent tom bob)
(parent bob ann)
!(match &self (parent tom $x) (match &self (parent $x $y) $y))
