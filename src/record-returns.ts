/**
 * Purpose: record return origins and collection boundaries inside native clauses.
 * Assumes: static, non-meta Prolog clauses expose their bodies through clause/3
 * [source 2026-09-29T07:59:02+10:00: src/record-returns.ts:return_predicate/6;
 * tsmetta@0.0.1-alpha.2 engine/translator/runtime.pl:collapse_runtime/2].
 * Guarantees: conditions, cuts and value-producing goals remain the native ones;
 * origins follow clause-variable identity, including through delegated returns;
 * each collected value crosses findall together with its own occurrence ID
 * [tested 2026-09-29T07:59:02+10:00: test/record-run.test.ts,
 * native helper collections and the independent-engine differential].
 * Owns resources: private annotated clauses, retained for the owning engine's life.
 * [source 2026-09-29T01:00:09+10:00: tsmetta@0.0.1-alpha.2 engine/prelude.pl;
 * /usr/lib/swi-prolog/library/prolog_wrap.pl; ai-tmp/ai-return-origin.mjs]
 */
export const RETURN_OBSERVER = String.raw`
:- dynamic return_copy/5.

% Copy only static clauses. A mutable equation keeps its own compiler events;
% copying it here would outlive a later add-atom or remove-atom of its definition.
return_goal(Module,Input,Goal,(grapher_record:Call,grapher_record:returned(Origin))) :-
    nonvar(Input), Input=[Name|Inputs], atom(Name),
    nonvar(Goal), Goal=..[Name|Arguments],
    append(Inputs0,[_],Arguments), same_length(Inputs,Inputs0),
    functor(Goal,Name,Arity), return_predicate(Module,Name,Arity,[],Copy,_),
    append(Arguments,[Origin],Extra), Call=..[Copy|Extra].

% A compiler helper need not have the written operator's name or arguments.
% Its collection is observable, but its private operands cannot be promoted
% into the written call. alpha.2 translator/runtime.pl:collapse_runtime/2.
collection_goal(Module,Goal,grapher_record:Call) :-
    nonvar(Goal), Goal=..[Name|Arguments], length(Arguments,Arity),
    return_predicate(Module,Name,Arity,[],Copy,Change), Change==collection,
    append(Arguments,[_],Extra), Call=..[Copy|Extra].

returned(origin(Path)) :-
    ( active(_,_), Path=[Index|Raw], list_path(Raw,Tail)
    -> completed([returned,[Index|Tail],-1],_)
    ; true ).

% C reflected clause cells and G reachable static callees cost O(C+G) once
% per native predicate. Runtime adds constant work at each return assignment.
return_predicate(Module,Name,Arity,Seen,Copy,Change) :-
    functor(Head,Name,Arity), current_predicate(Module:Name/Arity),
    predicate_property(Module:Head,implementation_module(Home)),
    ( return_copy(Home,Name,Arity,Copy,Change) -> Copy \== none
    ; \+ memberchk(Home:Name/Arity,Seen),
      \+ predicate_property(Home:Head,built_in),
      \+ predicate_property(Home:Head,dynamic),
      \+ predicate_property(Home:Head,meta_predicate(_)),
      \+ predicate_property(Home:Head,transparent),
      \+ current_predicate_wrapper(Home:Head,_,_,_),
      findall(clause(Head,Body),clause(Home:Head,Body),Clauses), Clauses\==[],
      flag('$grapher_return',Id,Id+1), atomic_list_concat(['$return',Id],'_',Copy),
      maplist(return_clause(Home,Copy,[Home:Name/Arity|Seen]),Clauses,Rewritten,Changes),
      ( memberchk(collection,Changes) -> Made=collection
      ; memberchk(yes,Changes) -> Made=yes ; Made=no ),
      ( Made \== no
      -> maplist(assertz,Rewritten), assertz(return_copy(Home,Name,Arity,Copy,Made)), Change=Made
      ; assertz(return_copy(Home,Name,Arity,none,no)), fail ) ).

return_clause(Module,Name,Seen,clause(Head,Body),(Copy:-Module:Changed),Change) :-
    Head=..[_|Args], append(Inputs,[Out],Args),
    append(Args,[Origin],Extra), Copy=..[Name|Extra],
    return_body(Module,Body,Inputs,Out,Origin,Seen,Observed,Change0),
    ( return_source(Inputs,Out,Path)
    -> Changed=(Origin=origin(none),Observed,setarg(1,Origin,Path)), return_either(yes,Change0,Change)
    ; Changed=(Origin=origin(none),Observed), Change=Change0 ).

% Only Prolog control positions are traversed. Arguments of an ordinary goal
% remain data; a variable goal and a meta predicate keep their original context.
return_body(_,Goal,_,_,_,_,Goal,no) :- var(Goal), !.
return_body(M,(A,B),I,O,R,S,(C,D),Changed) :- !,
    return_body(M,A,I,O,R,S,C,X), return_body(M,B,I,O,R,S,D,Y), return_either(X,Y,Changed).
return_body(M,(A;B),I,O,R,S,(C;D),Changed) :- !,
    return_body(M,A,I,O,R,S,C,X), return_body(M,B,I,O,R,S,D,Y), return_either(X,Y,Changed).
return_body(M,(A->B),I,O,R,S,(C->D),Changed) :- !,
    return_body(M,A,I,O,R,S,C,X), return_body(M,B,I,O,R,S,D,Y), return_either(X,Y,Changed).
return_body(M,(A*->B),I,O,R,S,(C*->D),Changed) :- !,
    return_body(M,A,I,O,R,S,C,X), return_body(M,B,I,O,R,S,D,Y), return_either(X,Y,Changed).
return_body(_,M:Goal,I,O,R,S,M:Changed,Change) :- atom(M), !,
    return_body(M,Goal,I,O,R,S,Changed,Change).
return_body(M,findall(T,G,B),_,_,_,_,grapher_record:collect(M,T,G,B),collection) :- !.
return_body(_,Goal,Inputs,Out,Origin,_,(Goal,setarg(1,Origin,Path)),yes) :-
    nonvar(Goal), Goal=(A=B), var(Out),
    (same_term(A,Out),return_source(Inputs,B,Path);same_term(B,Out),return_source(Inputs,A,Path)), !.
return_body(M,Goal,Inputs,Out,Origin,Seen,
            (grapher_record:Call,grapher_record:return_mapped(Found,Maps,Origin)),Change) :-
    nonvar(Goal), Goal=..[Name|Args], append(CallInputs,[Result],Args),
    var(Result), same_term(Result,Out), length(Args,Arity),
    return_predicate(M,Name,Arity,Seen,Copy,Change), !,
    maplist(return_map(Inputs),CallInputs,Maps),
    append(Args,[Found],Extra), Call=..[Copy|Extra].
return_body(_,Goal,_,_,_,_,Goal,no).
return_either(collection,_,collection) :- !.
return_either(_,collection,collection) :- !.
return_either(no,no,no) :- !.
return_either(_,_,yes).

% A repeated head variable has no unique source occurrence. It supplies no
% promotion, rather than choosing the first of several equal-looking inputs.
return_source(Inputs,Part,Path) :-
    findall([Index|Rest],(nth1(Index,Inputs,Input),return_identity(Input,Part,Rest)),[Path]).
return_identity(Whole,Part,[]) :- (var(Part);compound(Part)), same_term(Whole,Part).
return_identity(Whole,Part,[I|Rest]) :-
    compound(Whole), \+ same_term(Whole,Part), functor(Whole,_,Arity),
    between(1,Arity,I), arg(I,Whole,Child), return_identity(Child,Part,Rest).
return_map(Inputs,Term,at(Path)) :- return_source(Inputs,Term,Path), !.
return_map(Inputs,Term,tree(Maps)) :- compound(Term), !,
    Term=..[_|Args], maplist(return_map(Inputs),Args,Maps).
return_map(_,_,unknown).
return_mapped(origin(Found),Maps,Origin) :-
    ( Found=[Index|Rest], nth1(Index,Maps,Map), return_path(Map,Rest,Path)
    -> setarg(1,Origin,Path) ; true ).
return_path(at(Prefix),Rest,Path) :- append(Prefix,Rest,Path).
return_path(tree(Maps),[Index|Rest],Path) :- nth1(Index,Maps,Map),return_path(Map,Rest,Path).
`;
