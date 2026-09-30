/**
 * Purpose: record the selected native equation after its head has matched.
 * Guarantees: a segment branch carries its own variables through the native
 * findall copy; instantiation reads those bindings without matching again.
 * [source 2026-09-29T01:21:35+10:00: tsmetta@0.0.1-alpha.2
 * engine/translator/analysis.pl:translate_segment_family_from_head/8,
 * translate_equation_body_result/4 and translate_segment_body_plan/4]
 */
export const EQUATION_OBSERVER = String.raw`
equation(call(Closure),Input,Clause,A,P) :-
    functor(Closure,Original,4),
    term_variables(Input,Variables),
    (nb_current('$grapher_names',Known)->true;Known=[]),
    names(Variables,0,Known,Names),
    wire(Input,Names,Template),
    ( nb_current('$grapher_rule',Before) -> true ; Before=none ),
    setup_call_cleanup(nb_linkval('$grapher_rule',rule(Template,Input,Names,none)),
                       call(Original,Input,OriginalClause,A,P),
                       nb_linkval('$grapher_rule',Before)),
    ( OriginalClause = (Head :- Body), Input=[=,Lhs,_],
      plain_goal(Head,Plain), Plain=..[_|Arguments], append(_,[Out],Arguments)
    -> flag('$grapher_site',Site,Site+1),
       Clause = (Head :- grapher_record:equation_enter(Site,Head,Lhs,Names,Id,Parent,Context),
                         Body, grapher_record:leave(Id,Parent,Context,Lhs,Out,Names))
    ; Clause = OriginalClause ).

segment_equation(Original,F,Pattern,Body) :-
    ( nb_current('$grapher_rule',Before), Before=rule(Template,_,Names,_)
    -> setup_call_cleanup(nb_linkval('$grapher_rule',rule(Template,[=,[F|Pattern],Body],Names,none)),
                          call(Original),nb_linkval('$grapher_rule',Before))
    ; call(Original) ).

equation_body(call(Closure),F,Body,Goals,Out) :-
    functor(Closure,Original,4), call(Original,F,Body,Native,Out),
    ( nb_current('$grapher_rule',Scope), Scope=rule(_,_,_,_)
    -> nb_linkarg(4,Scope,returned(Out)) ; true ),
    ( rule_goal(Rule) -> Goals=[Rule|Native] ; Goals=Native ).

segment_plan(call(Closure),F,Body,Prefix,Plan) :-
    functor(Closure,Original,4), call(Original,F,Body,Prefix,Native),
    ( Native=spliced(Goals,Template), rule_goal(Rule)
    -> Plan=spliced((Goals,Rule),Template)
    ; Plan=Native ).

rule_goal(grapher_record:instantiated_rule(Template,Plan,Names)) :-
    nb_current('$grapher_rule',rule(Template,Input,Names,_)),
    spaces:metta_seq_body_plan(Input,Plan).

instantiated_rule(Template,Plan,Names) :-
    ( active(_,_)
    -> ( explaining -> spaces:metta_seq_instantiate(Plan,Input), wire(Input,Names,Instance) ; Instance = [] ),
       completed([rule,Template,Instance],_)
    ; true ).

% analysis.pl's only dispatch_call_goal after equation-body translation is
% the eta-expansion dispatch. Its inputs are that body's closure prefix plus
% the extra parameters it appends to the equation head. Preserve those ports.
eta_dispatch(call(Wrapped),F,Inputs,Out,Native,Goal) :-
    functor(Wrapped,Original,5), call(Original,F,Inputs,Out,Native,Policy),
    ( nb_current('$grapher_rule',rule(_,_,Names,returned(Closure))),
      nonvar(Closure), Closure=partial(Base,Bound), Base==F
    -> length(Bound,Count), length(Prefix,Count), append(Prefix,Extra,Inputs),
       Source=[Closure|Extra], flag('$grapher_site',Site,Site+1),
       wire(Source,Names,Template),
       Goal=(grapher_record:eta_enter(Site,Template,Source,Names,Id,Parent,Context,Before),
             Policy, grapher_record:eta_leave(Id,Parent,Context,Source,Out,Names,Before))
    ; Goal=Policy ).
eta_enter(Site,Template,Input,Names,Id,Parent,Context,Before) :-
    enter(Site,[generated],false,Template,Input,Names,Id,Parent,Context),
    ( nb_current('$grapher_runtime',Before) -> true ; Before=none ),
    b_setval('$grapher_runtime',runtime(Id,Input)).
eta_leave(Id,Parent,Context,Input,Out,Names,Before) :-
    b_setval('$grapher_runtime',Before), leave(Id,Parent,Context,Input,Out,Names).
`;
