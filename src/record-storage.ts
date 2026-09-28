/**
 * Purpose: record native stored-occurrence lifetimes, including transaction undo.
 * Assumes: TSMeTTa alpha.2 routes native insertions through store_native_clause/3
 * [source 2026-09-29T07:59:02+10:00: tsmetta@0.0.1-alpha.2
 * engine/spaces/catalog.pl:store_native_clause/3].
 * Owns resources: listeners last for the engine; retained clause identities are
 * released by finish. The journal never changes a program clause.
 * [source 2026-09-29T02:45:21+10:00: engine/spaces/catalog.pl:store_native_clause/3;
 * engine/spaces/receipts.pl:metta_receipt_marker_changed/2]
 */
export const STORAGE_OBSERVER = String.raw`
:- dynamic observed_clause/2.
:- '$notransact'(observed_clause/2).

install_storage :-
    wrap_predicate(spaces:store_native_clause(M,T,R), grapher_record, Store,
                   grapher_record:store_clause(Store,M,T)),
    forall((spaces:native_storage_module_cache(Space,Module),
            spaces:native_storage_functor(Space,Functor),
            current_predicate(Module:Name/Arity),
            (Name == Functor ; Name == '$metta_native_scalar')),
           watch_storage(Module,Name,Arity)).

store_clause(Original,Module,Term) :-
    functor(Term,Name,Arity), watch_storage(Module,Name,Arity),
    context_names(Context),
    (nb_current('$grapher_names',Source)->true;Source=[]),
    append(Context,Source,Names),
    (nb_current('$grapher_storing',Prior)->true;Prior=none),
    setup_call_cleanup(nb_linkval('$grapher_storing',storing(Term,Names)),
                       call(Original),nb_linkval('$grapher_storing',Prior)).

watch_storage(Module,Name,Arity) :-
    metta_host_listeners:metta_listen(Module:Name/Arity,grapher_record:storage_changed).

% SWI invokes retract before removal, assert after insertion, and rollback with
% the original clause reference. A rolled-back insertion no longer decodes, so
% keep its wire image outside transactional storage until this recording ends.
% https://www.swi-prolog.org/pldoc/man?predicate=prolog_listen/2
storage_changed(Action,Reference) :-
    ( active(_,_), storage_action(Action,Kind)
    -> ( observed_clause(Reference,Wire) -> true
       ; (nb_current('$grapher_match',Prior)->true;Prior=none),
         setup_call_cleanup(b_setval('$grapher_match',none),
             (spaces:stored_atom_of_ref(Reference,Space,Atom,Token),
              stored_wire(Reference,Space,Atom,Token,Wire)),
             b_setval('$grapher_match',Prior)),
         assertz(observed_clause(Reference,Wire)) ),
       completed([Kind,Wire],_)
    ; true ).

% assertz copies exactly this native clause. Transfer names along that copy's
% argument paths, then retain its wire image under the returned clause reference.
% No value search chooses a stored occurrence, including repeated equal clauses.
% [source 2026-09-29T05:57:44+10:00: alpha.2 spaces/catalog.pl:store_native_clause/3;
% spaces/lifecycle.pl:native_atom_clause/4]
stored_wire(Reference,_,_,_,Wire) :- observed_clause(Reference,Wire), !.
stored_wire(_,Space,Atom,Token,Wire) :-
    ( nb_current('$grapher_storing',storing(Term,Names))
    -> spaces:native_atom_clause(Space,Atom,Token,Copy),
       copied_names(Term,Copy,Names,Copied)
    ; Copied=[] ),
    wire([Space,Atom,Token],Copied,Wire).

storage_action(asserta,added).
storage_action(assertz,added).
storage_action(retract,removed).
storage_action(rollback(asserta),removed).
storage_action(rollback(assertz),removed).
storage_action(rollback(retract),added).

native_rows(Wire,Rows) :-
    metta_node:metta_node_decode(Wire,[],_,Space),
    findall(Encoded,(spaces:metta_native_pair(Space,Atom,Token,_),
                    wire([Atom,Token],[],Encoded)),Rows).
`;
