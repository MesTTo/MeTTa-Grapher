/**
 * Purpose: retain the written rule view of native lowering operations.
 * Guarantees: descriptions match copies; they never evaluate a rule body or
 * bind a program variable. Lowered objects keep the source that created them.
 * [source 2026-09-29T01:21:35+10:00: tsmetta@0.0.1-alpha.2
 * engine/translator/runtime.pl:letstar_to_rec_let/3;
 * engine/spaces/segment_matching.pl:metta_seq_head_plan/2]
 */
export const RULE_OBSERVER = String.raw`
:- dynamic rule_definition/2.

define_rule(Wire) :-
    metta_node:metta_node_decode(Wire,[],Names,Rule),
    assertz(rule_definition(Wire,Rule-Names)).

% Description matching copies the native subject and its variable list in one
% operation. Restoring those variable references in the result preserves the
% live bindings without allowing the descriptive matcher to constrain them.
describe(Input,Template,Instance,Body,RuleNames) :-
    describe(Input,Template,Instance,Body,RuleNames,_).
describe(Input,Template,Instance,Body,RuleNames,Slots) :-
    ( nb_current('$grapher_inspecting',Prior) -> true ; Prior=false ),
    setup_call_cleanup(b_setval('$grapher_inspecting',true),
        description(Input,Template,Instance,Body,RuleNames,Slots),
        b_setval('$grapher_inspecting',Prior)).
description(Input,Template,Instance,Body,RuleNames,Slots) :-
    term_variables(Input,Originals), copy_term(Input-Originals,Subject-Copies),
    rule_definition(Template,[=,Head,Rhs]-RuleNames),
    rule_slots(Head,Rhs,Slots),
    spaces:metta_seq_head_plan(Head,Plan), spaces:metta_seq_body_plan(Rhs,RhsPlan),
    spaces:metta_seq_head_match(Plan,Subject),
    spaces:metta_seq_instantiate(RhsPlan,Made),
    restore_variables(Made,Copies,Originals,Body),
    restore_variables(Subject,Copies,Originals,Matched),
    Instance=[=,Matched,Body], !.

restore_variables(X,Copies,Originals,Y) :-
    var(X), !, ( same_variable(Copies,Originals,X,Y) -> true ; Y=X ).
restore_variables(X,Copies,Originals,Y) :-
    compound(X), !, X=..[F|Args],
    maplist(restore_with(Copies,Originals),Args,Changed), Y=..[F|Changed].
restore_variables(X,_,_,X).
restore_with(Copies,Originals,X,Y) :- restore_variables(X,Copies,Originals,Y).
same_variable([Copy|_],[Original|_],X,Original) :- var(Copy), same_term(Copy,X), !.
same_variable([_|Copies],[_|Originals],X,Y) :- same_variable(Copies,Originals,X,Y).

lowering(Original,Pairs,Body,Out) :-
    call(Original),
    ( nb_current('$grapher_compile',compiling(Owner,_,_,_,_,_)) -> true
    ; nb_current('$grapher_context',context(Owner,_,_)) -> true
    ; Owner = -1 ),
    ( nb_current('$grapher_lowered',Before) -> true ; Before=[] ),
    nb_linkval('$grapher_lowered',[lowered(Owner,Out,['let*',Pairs,Body])|Before]).

lowered_view(Input,Prior,Relation0,Relation,Source,Display,Rule) :-
    nb_current('$grapher_lowered',Lowerings),
    member(lowered(Owner,Native,Source),Lowerings), same_term(Native,Input),
    ( Prior=compiling(Owner,_,_,_,_,_)
    -> Relation=[child,Owner,[]]
    ; Prior=compiling(_,Parent,_,_,_,_),
      member(lowered(Owner,NativeParent,_),Lowerings), same_term(NativeParent,Parent),
      Relation0=[child,_,[3]]
    -> Relation=Relation0
    ; Prior=none, nb_current('$grapher_context',context(Owner,_,_))
    -> Relation=[child,Owner,[]]
    ; fail ),
    describe(Source,Template,Instance,Display,Names),
    Rule=description(Template,Instance,Names), !.
lowered_view(Input,_,Relation,Relation,Input,Input,none).

enter_view(Site,Relation,Tail,Template,Source,Display,Names,Rule,Id,Parent,Context) :-
    enter(Site,Relation,Tail,Template,Source,Names,Id,Parent,Context),
    ( active(_,_)
    -> b_setval('$grapher_context',context(Site,Display,Names)),
       ( Rule=description(Frozen,Instance,RuleNames)
       -> append(Names,RuleNames,Known), explained_wire(Instance,Known,Bound),
          completed([expansion,Frozen,Bound],_)
       ; true )
    ; true ).
`;
