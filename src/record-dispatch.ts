/**
 * Purpose: retain invocation ownership across native runtime and callback calls.
 * Assumes: compiler observations surround native goals without a call/1 barrier
 * [source 2026-09-29T07:59:02+10:00: src/record-observer.ts:compile/5].
 * Guarantees: a callback owns its equation; direct dispatch keeps its caller.
 * [source 2026-09-29T01:21:35+10:00: tsmetta@0.0.1-alpha.2
 * engine/translator/lowering.pl:reduce/3; engine/translator/runtime.pl:collection_closure/3]
 */
export const DISPATCH_OBSERVER = String.raw`
% The marker brackets the goal in its existing conjunction. Failure trails the
% marker back; a successful return restores it explicitly. No program argument
% is replaced by an observer closure, including arguments of meta predicates.
dispatch_goal(M,G,(grapher_record:dispatching(M,G,Before),G,
                   grapher_record:dispatched(Before))).
dispatching(M,G,Before) :-
    ( nb_current('$grapher_dispatch',Before) -> true ; Before=none ),
    ( current(Parent,_) -> b_setval('$grapher_dispatch',dispatch(Parent,M,G)) ; true ).
dispatched(Before) :- b_setval('$grapher_dispatch',Before).

runtime(Original,Input,Out,_) :-
    ( \+ nb_current('$grapher_inspecting',true), active(_,_), current(Owner,_)
    -> ( nb_current('$grapher_runtime',Before) -> true ; Before=none ),
       ( Before=runtime(Owner,_)
       -> setup_call_cleanup(b_setval('$grapher_runtime',runtime(Owner,Input)),
                             call(Original),b_setval('$grapher_runtime',Before))
       ; flag('$grapher_site',Site,Site+1), context_names(Names),
         ( callback_view(Owner,Source,Relation,_)
         -> Callback=true
         ; Source=Input, Callback=false,
         ( nb_current('$grapher_dispatch',dispatch(Owner,_,Goal)),
           nonvar(Goal), functor(Goal,reduce,3),
           nb_current('$grapher_context',context(ParentSite,_,_))
         -> Relation=[child,ParentSite,[]] ; Relation=[generated] ) ),
         explained_wire(Source,Names,Template),
         enter(Site,Relation,false,Template,Source,Names,Id,Parent,Context),
         (Callback==true->callback_started(Parent,Id);true),
         setup_call_cleanup(b_setval('$grapher_runtime',runtime(Id,Input)),
                            call(Original),b_setval('$grapher_runtime',Before)),
         leave(Id,Parent,Context,Source,Out,Names) )
    ; call(Original) ).

equation_enter(Site,Head,Lhs,Names,Id,Parent,Context) :-
    ( active(_,_), current(Owner,_), \+ equation_owned(Owner,Head)
    -> (callback_view(Owner,Input,Relation,_)->Callback=true
        ;invocation(Lhs,Head,Input),Relation=[generated],Callback=false),
       explained_wire(Input,Names,Template),
       enter(Site,Relation,false,Template,Input,Names,Id,Parent,Context),
       (Callback==true->callback_started(Parent,Id);true)
    ; Id = -1, Parent = -1, Context = none ).

equation_owned(Owner,Head) :-
    nb_current('$grapher_dispatch',dispatch(Owner,Module,Goal)),
    plain_goal(Head,Plain), functor(Plain,Name,Arity),
    callable_goal(Module,Goal,_,Name,Arguments), length(Arguments,Arity), !.
equation_owned(Owner,Head) :-
    nb_current('$grapher_runtime',runtime(Owner,Input)),
    Input=[F|Args], closure_parts(F,Name,Bound),
    length(Bound,Prefix), length(Args,Count), Arity is Prefix+Count+1,
    plain_goal(Head,Plain), functor(Plain,Name,Arity).

% A positive meta argument supplies an exact closure and its captured prefix.
% Only a unique declared callback with this predicate indicator is usable.
% Ambiguous callback positions remain explicit full native applications.
invocation(Lhs,Head,Input) :-
    current(Owner,_), nb_current('$grapher_dispatch',dispatch(Owner,Module,Goal)),
    plain_goal(Head,Plain), Plain=..[Name|Arguments], length(Arguments,Arity),
    findall(Prefix,(callback(Module,Goal,Closure,Extra),
                    closure_parts(Closure,Name,Bound), length(Bound,Prefix),
                    Arity is Prefix+Extra),[Count]),
    Lhs=[Name|Inputs], length(Captured,Count), append(Captured,Passed,Inputs),
    ( Captured=[] -> Function=Name ; Function=partial(Name,Captured) ),
    Input=[Function|Passed], !.
invocation(Lhs,_,Lhs).

callback(Module,Goal,Closure,Extra) :-
    nonvar(Goal), predicate_property(Module:Goal,meta_predicate(Meta)),
    functor(Meta,_,Arity), between(1,Arity,Index),
    arg(Index,Meta,Extra), integer(Extra), Extra>0, arg(Index,Goal,Closure).
closure_parts(M:F,Name,Bound) :- atom(M), !, closure_parts(F,Name,Bound).
closure_parts(partial(F,Bound),Name,All) :- !,
    closure_parts(F,Name,Prefix), append(Prefix,Bound,All).
closure_parts(F,Name,Bound) :- nonvar(F), F=..[Name|Bound], atom(Name).
callable_goal(_,M:G,Home,Name,Args) :- atom(M), !, callable_goal(M,G,Home,Name,Args).
callable_goal(M,Goal,Home,Name,Args) :-
    nonvar(Goal), Goal=..[call,F|Extra], !,
    closure_parts(F,Name,Bound), append(Bound,Extra,Args),
    ( F=Home:_ -> true ; Home=M ).
callable_goal(M,Goal,M,Name,Args) :- nonvar(Goal), Goal=..[Name|Args].
`;
