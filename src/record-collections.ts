/**
 * Purpose: relate native collection recursion to its written defining rules.
 * Assumes: alpha.2 uses control.pl's collection helpers and SWI apply predicates
 * [source 2026-09-29T07:59:02+10:00: tsmetta@0.0.1-alpha.2
 * engine/metta/control.pl:map_atom_/3, filter_atom_/3, foldl_atom_/4].
 * Guarantees: callbacks, suffixes and accumulator values come from that native
 * invocation. A rule supplies only drawing positions and never runs a body.
 * [source 2026-09-29T01:21:35+10:00: tsmetta@0.0.1-alpha.2
 * engine/metta/control.pl:map_atom_/3, filter_atom_/3, foldl_atom_/4;
 * ai-tmp/ai-native-collections.log]
 */
export const COLLECTION_OBSERVER = String.raw`
install_collections :-
    wrap_predicate(metta_engine:map_atom_(L,F,O),grapher_record,Map,
                   grapher_record:collection(Map,map_function,L,none,O)),
    wrap_predicate(metta_engine:filter_atom_(L,F,O),grapher_record,Filter,
                   grapher_record:collection(Filter,filter_function,L,none,O)),
    wrap_predicate(metta_engine:foldl_atom_(L,A,F,O),grapher_record,Fold,
                   grapher_record:collection(Fold,fold_function,L,seed(A),O)),
    wrap_predicate(apply:maplist(F,L,O),grapher_record,MapList,
                   grapher_record:collection(MapList,map_variable,L,none,O)),
    wrap_predicate(apply:include(F,L,O),grapher_record,Include,
                   grapher_record:collection(Include,filter_variable,L,none,O)),
    wrap_predicate(apply:foldl(F,L,A,O),grapher_record,FoldList,
                   grapher_record:collection(FoldList,fold_variable,L,seed(A),O)).

collection_form(map_function,'map-atom',3,'map-atom').
collection_form(filter_function,'filter-atom',3,'filter-atom').
collection_form(fold_function,'foldl-atom',4,'foldl-atom').
collection_form(map_variable,'map-atom',4,maplist).
collection_form(filter_variable,'filter-atom',4,include).
collection_form(fold_variable,'foldl-atom',6,foldl).

collection(Original,Helper,List,Seed,Out) :-
    ( \+ nb_current('$grapher_inspecting',true), current(Owner,_),
      collection_source(Owner,Helper,Written,Relation),
      Written=[Name,_|Args], collection_seed(Seed,Args,Rest), Source=[Name,List|Rest],
      describe(Source,Template,Instance,Display,RuleNames,Slots)
    -> context_names(Names), append(Names,RuleNames,Known),
       flag('$grapher_site',Site,Site+1), explained_wire(Source,Known,Frozen),
       ( Relation=[child,_,[3]], nb_current('$grapher_context',context(_,[let,_,_,_],_))
       -> Tail=true ; Tail=false ),
       enter_view(Site,Relation,Tail,Frozen,Source,Display,Known,
                  description(Template,Instance,RuleNames),Id,Parent,Context),
       ( nb_current('$grapher_collection',Prior) -> true ; Prior=none ),
       Scope=collection(Id,Site,Helper,Source,Display,Slots,Known,false,-1),
       setup_call_cleanup(b_setval('$grapher_collection',Scope),
                          call(Original),b_setval('$grapher_collection',Prior)),
       leave(Id,Parent,Context,Source,Out,Known)
    ; call(Original) ).

collection_seed(none,Args,Args).
collection_seed(seed(Seed),[_|Args],[Seed|Args]).

collection_source(Owner,Helper,Source,[child,Site,At]) :-
    nb_current('$grapher_collection',Scope),
    Scope=collection(Owner,Site,Helper,Source,Display,Slots,_,Passed,_), !,
    ( Slots=slots(_,[_]) -> Slots=slots(_,[At])
    ; Display=[if|_], Slots=slots(_,Choices),
      (Passed==true->Branch=2;Branch=3),
      member(At,Choices), At=[Branch|_],
      completed([decided,Branch,Passed],_) ).
collection_source(Owner,Helper,Source,[child,Site,[]]) :-
    nb_current('$grapher_context',context(Site,Source,_)),
    collection_form(Helper,Name,Arity,Predicate),
    nonvar(Source), Source=[Name|_], length(Source,Arity),
    nb_current('$grapher_dispatch',dispatch(Owner,_,Goal)),
    nonvar(Goal), functor(Goal,Predicate,_).

% Slots are derived from the rule before its variables are bound. The recursive
% form names itself; an application of its function variable or written lambda
% is the callback. This description covers both collection spellings.
rule_slots([Name|_],Body,slots(Callbacks,Tails)) :-
    findall(Path,(rule_subterm(Body,Path,Term),nonvar(Term),Term=[Head|_],
                  ( var(Head) ; nonvar(Head),Head=['|->'|_] )),Callbacks),
    findall(Path,(rule_subterm(Body,Path,Term),nonvar(Term),Term=[Head|_],
                  Head==Name),Tails).
rule_subterm(Term,[],Term).
rule_subterm(Term,[Index|Path],Part) :-
    is_list(Term), nth0(Index,Term,Child), rule_subterm(Child,Path,Part).

callback_view(Owner,Source,[child,Site,Path],Scope) :-
    nb_current('$grapher_collection',Scope),
    Scope=collection(Owner,Site,_,_,Display,slots([Path],_),_,_,_),
    rule_at(Path,Display,Source).
rule_at([],Term,Term).
rule_at([I|Rest],Term,Part) :- nth0(I,Term,Child),rule_at(Rest,Child,Part).
callback_started(Parent,Id) :-
    ( nb_current('$grapher_collection',Scope),
      Scope=collection(Parent,_,_,_,_,_,_,_,_)
    -> setarg(9,Scope,Id) ; true ).
callback_returned(Parent,Id,Out) :-
    ( nb_current('$grapher_collection',Scope),
      Scope=collection(Parent,_,_,_,Display,_,_,_,Id)
    -> setarg(8,Scope,true),
       ( Display=[let,Next,_,_], var(Next) -> Next=Out ; true )
    ; true ).
`;
