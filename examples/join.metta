; Purpose: Each match copies the stored fact it takes onto its pattern and fills its template from what the pattern binds, so the inner match asks about bob.
(parent tom bob)
(parent bob ann)
!(match &self (parent tom $x) (match &self (parent $x $y) $y))
