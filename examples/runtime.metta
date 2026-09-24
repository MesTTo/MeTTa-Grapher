; Purpose: Grounded calls return type information, state values and a caught refusal.
(: apple Fruit)
!(get-type apple)
!(get-metatype (pair 1 2))
!(let $cell (new-state 1)
   (let $_ (change-state! $cell 2) (get-state $cell)))
!(let $result (catch (car-atom $unbound))
   (if-error $result refused answered))
