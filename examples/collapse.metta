; Purpose: Alternatives split, an empty branch disappears, and collapse collects the stream.
(= (upto $k $n)
   (if (< $k $n)
       (superpose ($k (upto (+ $k 1) $n)))
       (empty)))

!(upto 1 4)
!(collapse (upto 1 4))
