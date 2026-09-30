/**
 * Purpose: record TSMeTTa's compiled expressions and native storage transitions.
 * Assumes: tsmetta@0.0.1-alpha.2 supplies the private predicates named in install
 * [tested 2026-09-29T11:04:43+10:00: test/record-run.test.ts and
 * test/block-carry-fit.test.ts, snapshot 8a5c189, 227 passing checks].
 * Guarantees: a row is written only at a call port, as a row is emitted or the
 *   run finishes, never from an undo/1 goal, so a garbage collection at any row
 *   leaves the program as the engine runs it [tested 2026-10-01T04:27:42+10:00:
 *   test/record-program.test.ts, "a garbage collection at every sweep of
 *   unwound calls leaves each form's answers as the engine gives them"].
 * Each form keeps at most as many rows of explanation as its budget, the
 *   max-events its analysis reads (budget/1), counts the rest into one
 *   elided row where the form ends, and keeps every row of effect or form
 *   boundary whatever the budget; a row past the budget is not encoded
 *   [tested 2026-10-01T06:06:45+10:00: test/record-program.test.ts, "each form keeps the rows
 *   of explanation its budget allows, counts the rest and keeps every effect"].
 * Owns resources: wrappers last for the engine's lifetime; begin/finish own one
 * event buffer, which rows/1 empties as it answers it. No record owns or
 * restores the program's spaces or state cells.
 * [source 2026-09-28T22:43:59+10:00: MeTTaAnimate@985073645d1e839540bfff76c2374336c4d9fc43,
 * src/observer.ts; tsmetta@0.0.1-alpha.2 engine/source_observation.pl]
 * Compilation temporarily retains native helper frames and restores the caller's
 * last_call_optimisation flag before executing the emitted goals.
 * [tested 2026-09-29T11:02:22+10:00: ai-battery-2/ai-tmp/ai-compiler-flag-128.log]
 */
import { RETURN_OBSERVER } from "./record-returns.js";
import { DISPATCH_OBSERVER } from "./record-dispatch.js";
import { RULE_OBSERVER } from "./record-rules.js";
import { COLLECTION_OBSERVER } from "./record-collections.js";
import { EQUATION_OBSERVER } from "./record-equations.js";
import { STORAGE_OBSERVER } from "./record-storage.js";

// The compiler still emits every evaluation goal. Splicing observations into its
// conjunction preserves cut scope; wrapping that conjunction in call/1 would not.
// https://www.swi-prolog.org/pldoc/man?predicate=wrap_predicate/4
export const RECORD_OBSERVER = String.raw`
:- module(grapher_record, [install/0, begin/1, budget/1, pause/0, resume/0, finish/0, rows/1, arrow/2]).
:- metta_extension(grapher_record, []).
:- use_module(library(prolog_wrap)).
:- dynamic active/2, installed/0, closure_definition/2, spelling_definition/2.

install :- installed, !.
install :-
    wrap_predicate(filereader:process_form(S,F,A), grapher_record, Form,
                   grapher_record:form(Form,S,F,A)),
    wrap_predicate(filereader:run_source_runnable(M,G), grapher_record, Execute,
                   grapher_record:executing(Execute)),
    wrap_predicate(user:metta_node_decode(W,N0,N,T), grapher_record, Decode,
                   grapher_record:decoded(Decode,W,N0,N,T)),
    wrap_predicate(translator:translate_runnable_expr_cached(M,K,X,T,G,R), grapher_record, Cached,
                   grapher_record:cached(Cached,M,K,X,T,G,R)),
    wrap_predicate(translator:translate_runnable_expr(X,N,G,R), grapher_record, Runnable,
                   grapher_record:runnable(Runnable,X,N,G,R)),
    wrap_predicate(translator:translate_expr_dl(X,S,E,O), grapher_record, Compile,
                   grapher_record:compile(Compile,X,S,E,O)),
    wrap_predicate(translator:reduce(X,O,S), grapher_record, Runtime,
                   grapher_record:runtime(Runtime,X,O,S)),
    wrap_predicate(translator:letstar_to_rec_let(B,V,L), grapher_record, Lowering,
                   grapher_record:lowering(Lowering,B,V,L)),
    wrap_predicate(translator:translate_clause_impl(X,C,A,P), grapher_record, Equation,
                   grapher_record:equation(Equation,X,C,A,P)),
    wrap_predicate(translator:translate_segment_family_from_head(F,N,P,G,B,T,A,C), grapher_record, SegmentEquation,
                   grapher_record:segment_equation(SegmentEquation,F,P,B)),
    wrap_predicate(translator:translate_equation_body_result(F,B,G,O), grapher_record, EquationBody,
                   grapher_record:equation_body(EquationBody,F,B,G,O)),
    wrap_predicate(translator:dispatch_call_goal(F,I,O,G,P), grapher_record, EtaDispatch,
                   grapher_record:eta_dispatch(EtaDispatch,F,I,O,G,P)),
    wrap_predicate(translator:translate_segment_body_plan(F,B,G,P), grapher_record, SegmentPlan,
                   grapher_record:segment_plan(SegmentPlan,F,B,G,P)),
    wrap_predicate(translator:ensure_lambda_clause(M,F,Full,B,A), grapher_record, Lambda,
                   grapher_record:lambda(Lambda,M,F,Full,B,A)),
    wrap_predicate(specializer:specialization_name(F,K,N), grapher_record, Spelling,
                   grapher_record:spelling(Spelling,F,N)),
    wrap_predicate(translator:build_branch(Con,Val,Out,Branch), grapher_record, Branching,
                   grapher_record:branch(Branching,Con,Val,Out,Branch)),
    wrap_predicate(translator:build_superpose_branches(List,Out,Branches), grapher_record, Superpose,
                   grapher_record:alternatives(Superpose,List,Out,Branches)),
    wrap_predicate(spaces:match(S,P,T,V), grapher_record, Match,
                   grapher_record:matched(Match,S,P,T,V)),
    wrap_predicate(spaces:match_stored(S,P,T,V), grapher_record, Stored,
                   grapher_record:matched(Stored,S,P,T,V)),
    wrap_predicate(spaces:match_native(M,S,P,T,V), grapher_record, NativeMatch,
                   grapher_record:native_match(NativeMatch,S)),
    wrap_predicate(spaces:metta_storage_term(N,F,T,H), grapher_record, Storage,
                   grapher_record:storage(Storage,N,F,T,H)),
    install_storage,
    wrap_predicate(metta_engine:metta_set_state(S,V), grapher_record, State,
                   grapher_record:state_written(State,S,V)),
    wrap_predicate(metta_engine:'new-state'(V,S), grapher_record, MadeState,
                   grapher_record:state_operation(MadeState,1)),
    wrap_predicate(metta_engine:'change-state!'(S,V,O), grapher_record, ChangedState,
                   grapher_record:state_operation(ChangedState,2)),
    wrap_predicate(metta_engine:'get-state'(S,V), grapher_record, Read,
                   grapher_record:state_read(Read,S,V)),
    wrap_predicate(metta_engine:register_metta_token(N,V), grapher_record, Token,
                   grapher_record:token_bound(Token,N,V)),
    wrap_predicate(filereader:record_source_space(S), grapher_record, Created,
                   grapher_record:space_created(Created,S)),
    install_collections,
    assertz(installed).

begin(Limit) :-
    ( active(_,_) -> throw(error(permission_error(begin,recording,active),none));true ),
    clear_rows, flag('$grapher_event',_,0), flag('$grapher_form',_,0), flag('$grapher_group',_,0), nb_linkval('$grapher_names',[]),
    flag('$grapher_explained',_,0), flag('$grapher_elided',_,0), flag('$grapher_budget',_,0),
    flag('$grapher_run',Run,Run+1), assertz(active(Run,Limit)).

% How many rows of explanation the form now recording keeps: the event budget
% its analysis reads, a call's max-events. Set before each form and once for a
% lone call; a recording no budget was set for keeps every row. A flag, as the
% event counter is, since the form's callback sets it from a query of its own:
% set by nb_setval there, it never reached the recording's emit, and a
% depth-four backward chainer kept 155,018 rows [measured
% 2026-10-01T02:13:57+10:00: ai-tmp/bc/ai-probe-record.mjs, ai-bc-hard-5].
budget(Limit) :-
    must_be(positive_integer,Limit),
    flag('$grapher_budget',_,Limit), flag('$grapher_explained',_,0).

% The rows a form's budget left out, stored as one row where the form ends, so
% the analysis counts them as recorded and never takes a shortened record for
% a whole one. The calls the form unwound are swept first, since the form's
% own record ends after them: counted after the count was taken, they were
% charged to the next form, 314 of a counting call's to the match after it.
elision(Form) :-
    ( active(Run,_) -> unwound(Run) ; true ),
    ( flag('$grapher_elided',Elided,0), Elided > 0 -> row([elided,Form,Elided],_) ; true ).

% The native loader keeps its whole-source preparation and its own answer
% groups. Metadata callbacks run outside the recorded form's interval; nested
% host jobs cannot accidentally become that form's evaluation roots.
% [source 2026-09-29T03:57:16+10:00: MeTTaAnimate src/observer.ts:form;
% tsmetta bridge.pl:metta_node_provider_call/4]
form(Original,Space,Form,Answers) :-
    ( active(_,_), \+ recording_form(_), \+ inspecting_form
    -> arg(1,Form,Kind), arg(3,Form,Input),
       (arg(4,Form,Names)->true;Names=[]),
       % What the form before left unwound is swept under its budget, before
       % this form's budget replaces it: rows between two forms belong to
       % neither form's record.
       flag('$grapher_form',Position,Position+1), ( active(Run,_) -> unwound(Run) ; true ),
       form_callback(before,Position,Kind),
       (Kind == runnable -> flag('$grapher_group',Group,Group+1); Group = -1),
       wire(Input,Names,Term), wire(Space,[],Where),
       emit([form,Position,Kind,Where,Term,Group],Id),
       (nb_current('$grapher_names',PriorNames)->true;PriorNames=[]),
       setup_call_cleanup((assertz(recording_form(Id)),nb_linkval('$grapher_names',Names)),
           ( call(Original),
             findall(Wire,(member(Answer,Answers),
                           filereader:metta_answer_term(Answer,Value),
                           wire(Value,Names,Wire)),Values),
             elision(Id), emit([formed,Id,Values],_), retractall(recording_form(Id)) ),
           (retractall(recording_form(Id)),nb_linkval('$grapher_names',PriorNames),elision(Id))),
       form_callback(after,Position,Kind)
    ; call(Original) ).
:- dynamic recording_form/1, executing_form/1, inspecting_form/0, form_callbacks/0.
% Source rewriting can evaluate expressions before the runnable's own goals.
% Keep the loader's boundary so those roots never become query alternatives.
executing(Original) :-
    ( recording_form(Form), \+ executing_form(Form), \+ inspecting_form
    -> emit([executing,Form],_),
       setup_call_cleanup(assertz(executing_form(Form)),
           (call(Original),retractall(executing_form(Form))),
           retractall(executing_form(Form)))
    ; call(Original) ).
form_callback(Phase,Position,Kind) :-
    ( form_callbacks
    % Answered once, so the cleanup that resumes the recording runs as the
    % answer returns rather than whenever a choice point it left is cut.
    -> setup_call_cleanup((assertz(inspecting_form),pause),
           once((user:metta_node_ask('$grapher-form',[Phase,Position,Kind],Reply,Names),
                 user:metta_node_det_reply(Reply,Names,_))),
           (resume,retractall(inspecting_form)))
    ; true ).

% What the grapher asks the engine while a program runs, the settings it
% reads before each call and the snapshot it takes of each form, is not the
% program's. The recording pauses while such a question is answered, so its
% rows are neither kept nor counted against a form's budget, and its calls
% leave nothing pending for the next form to sweep. Recorded, a settings read
% before each call left three unwound calls charged to that call's own
% budget. A stack, so a pause inside a pause resumes to the pause around it.
pause :-
    ( retract(active(Run,Limit)) -> recorda('$grapher_paused',active(Run,Limit))
    ; recorda('$grapher_paused',none) ).
resume :-
    ( recorded('$grapher_paused',Paused,Ref)
    -> erase(Ref), ( Paused = active(Run,Limit) -> assertz(active(Run,Limit)) ; true )
    ; true ).

% The run is over, so every call still pending has unwound. The watermark and
% the epoch are global variables of the engine the program ran in, which is
% not the one finish runs in, and only the recorded database and the flags
% are shared: read from here they are absent, and a run's last calls, which
% unwind as its query ends, had no terminal event.
finish :-
    active(_,_), unwind_calls(-1), elision(-1),
    forall(closure_definition(_,Wire),emit([closure,Wire],_)),
    forall(spelling_definition(Name,Base),
           (wire([Name,Base],[],Wire),emit([spelling,Wire],_))),
    retractall(active(_,_)),
    retractall(observed_clause(_,_)), nb_linkval('$grapher_lowered',[]).

% The recorded rows, oldest first, a slice at a time, each slice taken out of
% the database as it is answered: as many rows as fit in half the stack room
% left, and one while any remain however large it is. Answered whole, as one
% list, the rows were copied into one findall bag, which the stack limit
% bounds [reported 2026-10-01: "Stack limit (2.0Gb) exceeded ...
% '$add_findall_bag' ... running grapher_record:finish(Rows)"]. A term's size
% counts its cells at eight bytes, which no word is larger than.
% Time: Theta(R) term-size cells over the R rows the slice reads.
rows(Rows) :-
    current_prolog_flag(stack_limit,Limit), statistics(stack,Used),
    Room is (Limit-Used)//2, fitting(Room,Count),
    findall(Row-Ref,limit(Count,recorded('$grapher_record',Row,Ref)),Pairs),
    pairs_keys_values(Pairs,Rows,Refs), maplist(erase,Refs).

fitting(Room,Count) :-
    State = fit(0,0),
    catch(forall(recorded('$grapher_record',Row,_),
                 ( term_size(Row,Cells), Size is Cells*8, State = fit(Taken,Taking),
                   ( Taking > 0, Taken+Size > Room -> throw(grapher_slice_full) ; true ),
                   Total is Taken+Size, More is Taking+1,
                   nb_setarg(1,State,Total), nb_setarg(2,State,More) )),
          grapher_slice_full, true),
    arg(2,State,Count).

% A program's transaction may roll its writes back. Observations survive that
% rollback: the recorded database is separate from transactional predicates.
% https://www.swi-prolog.org/pldoc/man?predicate=transaction/1
clear_rows :- forall(recorded('$grapher_record',_,Ref),erase(Ref)).

% E event headers and B wire cells cost Theta(E+B) time; storage is bounded
% by each form's budget, beside the rows kept whatever the budget: the
% program's effects on spaces and state cells and its form boundaries, which
% the forms after it read. A row past the budget keeps its identity, so every
% parent and predecessor it would have named stays consistent, and is counted
% instead of stored. Stored in full, the rows of a backward chainer over
% demo0.mm filled the engine's whole 4 GiB memory in 25 s [measured
% 2026-10-01T02:02:22+10:00: ai-tmp/bc/ai-probe-bc.mjs, peak resident
% 4,100,176 KiB].
% A completion holds one trailed predecessor, not a copied list of its history.
% Every row first records the calls backtracking has unwound since the last
% row (unwound/1), so the unwind rows keep the place and the identities they
% would have had when the calls unwound: nothing is recorded in between.
emit(Body,Id) :-
    ( active(Run,_) -> unwound(Run) ; true ),
    row(Body,Id).

% A row is stored before its identity is bound, since binding it can wake a
% frozen link (child_return/2) whose own row must name a row already there.
row(Body,Id) :-
    flag('$grapher_event',Next,Next+1),
    ( kept(Body) -> recordz('$grapher_record',[Next|Body],_)
    ; flag('$grapher_explained',Count,Count+1),
      ( flag('$grapher_budget',Limit,Limit), Limit > 0, Count >= Limit
      -> flag('$grapher_elided',Elided,Elided+1)
      ; recordz('$grapher_record',[Next|Body],_) ) ),
    Id = Next.

kept([Kind|_]) :- atom(Kind), !, memberchk(Kind,[form,formed,executing,elided,closure,spelling]).
kept([[Kind|_]|_]) :- memberchk(Kind,[added,removed,written,read,alias,created]).

% Whether the form now recording still has room for a row of explanation.
% Within a form the room only ever runs out; budget/1 gives it back at the
% next form. So a row encoded past it would be elided anyway, and an observer
% skips encoding it (explained_wire/3), while keeping every identity and
% chain the rows it does keep name. Encoded in full, rows the budget elided
% took a backward chainer's recording from the 28 s the engine needs natively
% to 272 s [measured 2026-10-01T02:20:04+10:00: ai-tmp/bc/ai-probe-bc.mjs,
% ai-probe-native.mjs].
explaining :-
    \+ ( flag('$grapher_budget',Limit,Limit), Limit > 0,
         flag('$grapher_explained',Count,Count), Count >= Limit ).

% A term as a row of explanation carries it, or nothing once no row of
% explanation will be kept.
explained_wire(Term,Names,Wire) :-
    ( explaining -> wire(Term,Names,Wire) ; Wire = [] ).

current(Parent,Previous) :-
    active(Run,_),
    ( nb_current('$grapher_epoch',Run) -> true
    ; nb_setval('$grapher_epoch',Run), nb_setval('$grapher_parent',-1),
      nb_setval('$grapher_previous',-1), nb_setval('$grapher_context',none),
      nb_setval('$grapher_live',-1), clear_pending ),
    ( nb_current('$grapher_parent',Parent) -> true ; Parent = -1 ),
    ( nb_current('$grapher_previous',Previous) -> true ; Previous = -1 ).

completed(Body,Id) :-
    current(Parent,Previous), emit([Body,Parent,Previous],Id),
    b_setval('$grapher_previous',Id).

% Static source identity follows the compiler's own same_term/2 convention.
% The template is frozen before translation can bind a pattern. The live term
% is kept in the generated code and is encoded again at its actual entry/exit.
compile(call(Closure),Input,Start,End,Out) :-
    prolog_current_frame(CompilerFrame),
    functor(Closure,Original,4),
    ( nb_current('$grapher_compile',Prior) -> true ; Prior = none ),
    ( nb_current('$grapher_lowered',Lowerings) -> true ; Lowerings=[] ),
    flag('$grapher_site',Site,Site+1),
    term_variables(Input,Variables),
    ( Prior = compiling(_,_,ParentNames,_,_,_) -> Known = ParentNames
    ; nb_current('$grapher_names',Known) -> true ; Known = [] ),
    names(Variables,0,Known,Names),
    ( Prior = compiling(_,_,_,_,ParentOut,_), var(Out), var(ParentOut), same_term(Out,ParentOut)
    -> Tail = true ; Tail = false ),
    ( Prior = compiling(ParentSite,_,_,_,_,_),
      nb_current('$grapher_argument',argument(ParentSite,Selected,Path)),
      same_term(Selected,Input)
    -> Relation0 = [child,ParentSite,Path]
    ; Prior = compiling(ParentSite,ParentTerm,_,_,_,_),
      compound(Input), source_path(ParentTerm,Input,Path)
    -> Relation0 = [child,ParentSite,Path]
    ; Prior = compiling(ParentSite,_,_,_,_,_),
      compiler_path(CompilerFrame,[2],[1|RawPath]), list_path(RawPath,Path)
    -> Relation0 = [child,ParentSite,Path]
    ; Relation0 = [generated] ),
    lowered_view(Input,Prior,Relation0,Relation,Source,Display,Rule),
    wire(Source,Names,Template),
    Compilation=compiling(Site,Input,Names,Id,Out,[]),
    current_prolog_flag(last_call_optimisation,Optimise),
    setup_call_cleanup(
        (nb_linkval('$grapher_compile',Compilation),set_prolog_flag(last_call_optimisation,false)),
        call(Original,Input,Inner,[],Out),
        (set_prolog_flag(last_call_optimisation,Optimise),
         nb_linkval('$grapher_compile',Prior),nb_linkval('$grapher_lowered',Lowerings))),
    translator:current_metta_module(Module),
    arg(6,Compilation,Children),
    maplist(observe_goal(Module,Input,Out,Children),Inner,Observed),
    append([grapher_record:enter_view(Site,Relation,Tail,Template,Source,Display,Names,Rule,Id,Parent,Context)|Observed],
           [grapher_record:leave(Id,Parent,Context,Source,Out,Names)|End],Start),
    ( Prior=compiling(_,_,_,_,_,Siblings)
    -> nb_linkarg(6,Prior,[result(Out,Id,Relation)|Siblings])
    ; true ).

source_path(Whole,Part,[]) :- same_term(Whole,Part), !.
source_path(Whole,Part,[I|Path]) :-
    is_list(Whole), nth0(I,Whole,Item), source_path(Item,Part,Path), !.

% A primitive has no physical occurrence identity. The native return PC names
% its compiler call site; fresh clause variables link that argument to the
% enclosing source argument without comparing values. SWI uses this same PC
% reader in library(prolog_breakpoints):clause_break/2, SWI-Prolog 10.1.13.
% Compilation retains its helper frames: otherwise translate_special_dl can
% tail-call translate_let_dl and leave a PC referring to a different signature.
% The flag is restored before the emitted program runs. A meta-call contributes
% the path inside its goal, so the same variable in a let pattern and body keeps
% distinct positions [1] and [3].
% [tested 2026-09-29T10:51:23+10:00: ai-tmp/ai-compiler-path-120.log]
compiler_path(Frame,Selector,Path) :-
    prolog_frame_attribute(Frame,parent,Parent),
    prolog_frame_attribute(Frame,pc,PC),
    prolog_frame_attribute(Parent,clause,Reference),
    '$clause_term_position'(Reference,PC,Position),
    clause(Head0,Body,Reference), plain_goal(Head0,Head),
    symbolic_arg(Position,(Head0:-Body),At), compiler_goal(At,Goal),
    symbolic_arg(Selector,Goal,Part), identity_path(Head,Part,Above),
    ( functor(Head,translate_expr_dl,4) -> Path = Above
    ; compiler_path(Parent,Above,Path) ).
plain_goal(_:Term,Plain) :- !, plain_goal(Term,Plain).
plain_goal(Term,Term).
compiler_goal(Term,Goal) :- nonvar(Term), Term=(_:Inner), !, compiler_goal(Inner,Goal).
compiler_goal(Term,Goal) :- nonvar(Term), Term=call(Inner), !, compiler_goal(Inner,Goal).
compiler_goal(Term,Term).
symbolic_arg([],Term,Term).
symbolic_arg([I|Rest],Term,Part) :-
    ( var(Term) -> Term = [_|_] ; true ),
    compound(Term), arg(I,Term,Child), symbolic_arg(Rest,Child,Part).
identity_path(Whole,Part,[]) :-
    (var(Part);compound(Part)), same_term(Whole,Part), !.
identity_path(Whole,Part,[I|Path]) :-
    nonvar(Whole), functor(Whole,_,Arity), between(1,Arity,I),
    arg(I,Whole,Child), identity_path(Child,Part,Path), !.
list_path([],[]).
list_path(Path,[Index|Rest]) :- list_index(Path,0,Index,Tail), list_path(Tail,Rest).
list_index([1|Tail],I,I,Tail).
list_index([2|Tail],I,J,Rest) :- Next is I+1, list_index(Tail,Next,J,Rest).

names([],_,_,[]).
names([V|Vs],I,Known,[Name-V|Names]) :-
    ( member(Existing-Held,Known), V == Held -> Name = Existing
    ; observation_name(Known,Name) ),
    J is I+1, names(Vs,J,Known,Names).

% Bridge encoding otherwise advances gensym('_'), changing the names in later
% native answers. Supplying every variable name keeps that host counter alone.
% The private counter lasts as long as this engine, so separate observations
% cannot accidentally intern unrelated anonymous variables as one host atom.
observation_name(Known,Name) :-
    flag('$grapher_variable',I,I+1), format(atom(Candidate),'_recorded~d',[I]),
    ( memberchk(Candidate-_,Known) -> observation_name(Known,Name) ; Name=Candidate ).

% The bridge and runnable reader already carry the original variable names.
% Keep those exact variable/name pairs, never align two evaluated terms.
decoded(Original,_,_,Names,_) :-
    call(Original),
    ( active(_,_), Names \== [] -> nb_linkval('$grapher_names',Names) ; true ).
runnable(Original,_,Names,_,_) :-
    ( nb_current('$grapher_names',Prior) -> true ; Prior = [] ),
    setup_call_cleanup(nb_linkval('$grapher_names',Names),
                       call(Original),nb_linkval('$grapher_names',Prior)).
cached(Original,_,_,Source,Template,_,_) :-
    ( nb_current('$grapher_names',Prior) -> true ; Prior = [] ),
    copied_names(Source,Template,Prior,Names),
    setup_call_cleanup(nb_linkval('$grapher_names',Names),
                       call(Original),nb_linkval('$grapher_names',Prior)).
% The compiler's translation_skeleton preserves source variable positions and
% abstracts numeric/string literals. Only original variables carry names into
% their copied positions; newly abstracted literals do not acquire a name.
copied_names(Source,Copy,Names,[Name-Copy]) :-
    var(Source), member(Name-Held,Names), Source == Held, !.
copied_names(Source,Copy,Names,Copied) :-
    compound(Source), compound(Copy),
    compound_name_arguments(Source,Functor,Arguments),
    compound_name_arguments(Copy,Functor,Copies), !,
    copied_list_names(Arguments,Copies,Names,Copied).
copied_names(_,_,_,[]).
copied_list_names([],[],_,[]).
copied_list_names([Source|Sources],[Copy|Copies],Names,All) :-
    copied_names(Source,Copy,Names,Here),
    copied_list_names(Sources,Copies,Names,Rest), append(Here,Rest,All).
context_names(Names) :-
    ( nb_current('$grapher_context',context(_,_,Names)) -> true ; Names = [] ).

wire(Term,Names,Wire) :-
    ( nb_current('$grapher_inspecting',Prior) -> true ; Prior=false ),
    setup_call_cleanup(b_setval('$grapher_inspecting',true),
    ( term_variables(Term,Variables), names(Variables,0,Names,Complete),
      ( acyclic_term(Term)
      -> metta_node:metta_node_encode(Term,Complete,_,Wire,[])
      ; metta_node:metta_node_encode_handle(Term,Complete,_,Wire,[]) ) ),
    b_setval('$grapher_inspecting',Prior)).

enter(Site,Relation,Tail,Template,Input,Names,Id,Parent,Context) :-
    ( active(_,_)
    -> current(Parent,Previous), explained_wire(Input,Names,Term),
       ( nb_current('$grapher_context',Context) -> true ; Context = none ),
       ( Context = context(_,ParentTerm,ParentNames)
       -> explained_wire(ParentTerm,ParentNames,BoundParent) ; BoundParent = [] ),
       ( explaining -> held_terms(Input,Held) ; Held = [] ),
       emit([call,Parent,Previous,Site,Relation,Template,Term,BoundParent,Tail,Held],Id),
       b_setval('$grapher_parent',Id),
       b_setval('$grapher_context',context(Site,Input,Names)),
       recorda('$grapher_pending',Id), b_setval('$grapher_live',Id)
    ; Id = -1, Parent = -1, Context = none ).

leave(Id,Parent,Context,Input,Out,Names) :-
    ( active(_,_), Id >= 0
    -> current(_,Previous), explained_wire(Input,Names,Term), explained_wire(Out,Names,Value),
       emit([exit,Id,Previous,Term,Value],Event),
       b_setval('$grapher_previous',Event), b_setval('$grapher_parent',Parent),
       b_setval('$grapher_context',Context), callback_returned(Parent,Id,Out)
    ; true ).

% The native trailed watermark '$grapher_live' names the last call entered
% that backtracking has not undone; each pending invocation above it has
% unwound [tested 2026-09-29T03:31:13+10:00: ai-tmp/ai-trailed-stack-33.jsonl].
% They are swept once each at the next row and when the run finishes, both
% call ports. Swept from an undo/1 goal instead, as they were, the sweep's rows
% and relinking could bring on a garbage collection while SWI runs undo goals
% after backtracking, and a collection there changed the program: with one
% forced in that goal the backward chainer over demo0.mm answered its Medium
% test with (>=)/2 not sufficiently instantiated, where the same collection
% at the next call's entry, and the engine alone collecting at every match,
% answered all 8 groups as the engine does [measured
% 2026-10-01T03:06:12+10:00: ai-tmp/bc/ai-probe-equiv.mjs on the 83dcaa7
% build with and without garbage_collect in the undo goal, and
% ai-probe-native-gc.mjs]. SWI documents undo goals as run in a batch on the
% first opportunity after backtracking, for reverting changes such as
% erase(Ref) [source: https://www.swi-prolog.org/pldoc/man?predicate=undo/1].
% The pending invocations are kept in the recorded database, newest first,
% not in a global linked to the program's stacks: a run's last calls unwind
% as its query ends, and the sweep at finish, a query of its own, found the
% linked list gone with that query's stacks, so they had no terminal event.
% Time: Theta(C) over C invocations; each is pushed and removed once.
unwound(Run) :-
    ( active(Run,_), nb_current('$grapher_epoch',Run)
    -> nb_getval('$grapher_live',Live), unwind_calls(Live)
    ; true ).
% Identities strictly increase on entry, so the newest pending call at or
% below the watermark ends the sweep.
unwind_calls(Live) :-
    ( recorded('$grapher_pending',Id,Ref)
    -> ( Id > Live -> erase(Ref), row([unwind,Id],_), unwind_calls(Live) ; true )
    ; true ).
clear_pending :- forall(recorded('$grapher_pending',_,Ref),erase(Ref)).

% Branch positions come from the exact suffix the compiler is consuming. Equal
% literals in a superpose therefore retain distinct written positions.
alternatives(Original,List,_,_) :-
    ( nb_current('$grapher_compile',compiling(Site,Input,_,_,_,_)),
      List = [Item|_], suffix_path(Input,List,Path)
    -> (nb_current('$grapher_argument',Prior)->true;Prior=none),
       setup_call_cleanup(nb_linkval('$grapher_argument',argument(Site,Item,Path)),
                          call(Original),nb_linkval('$grapher_argument',Prior))
    ; call(Original) ).

suffix_path(Input,Tail,[Index]) :- list_tail(Input,Tail,0,Index), !.
suffix_path(Input,Tail,[I|Path]) :-
    is_list(Input), nth0(I,Input,Child), suffix_path(Child,Tail,Path), !.
list_tail(Whole,Tail,Index,Index) :- same_term(Whole,Tail), !.
list_tail([_|Rest],Tail,I,Index) :- J is I+1, list_tail(Rest,Tail,J,Index).

branch(call(Closure),Con,Value,Out,Branch) :-
    functor(Closure,Original,4), call(Original,Con,Value,Out,Body),
    ( branch_site(Con,Site,Relation)
    -> Branch = (grapher_record:selected(Site,Relation),Body)
    ; Branch = Body ).
branch_site(grapher_record:enter_view(Site,Relation,_,_,_,_,_,_,_,_,_),Site,Relation) :- !.
branch_site((First,_),Site,Relation) :- branch_site(First,Site,Relation), !.
selected(Site,Relation) :-
    ( active(_,_) -> completed([selected,Site,Relation],_) ; true ).

% Only control positions are traversed. A findall template is program data.
% Its result and its event identity cross the SAME copy boundary as a pair;
% the analysis never pairs a bag with a separately enumerated evaluation.
observe_goal(_,_,_,_,Goal,Goal) :- var(Goal), !.
observe_goal(M,_,_,_,findall(T,G,B),grapher_record:collect(M,T,G,B)) :- !.
observe_goal(_,_,Out,Children,Goal,(Goal,grapher_record:child_return(Id,Path))) :-
    Goal=(A=B), var(Out),
    (same_term(A,Out)->Child=B;same_term(B,Out),Child=A), var(Child),
    member(result(Result,Id,[child,_,Path]),Children), var(Result), same_term(Result,Child), !.
observe_goal(_,I,O,C,M:G,M:H) :- M \== grapher_record, !, observe_goal(M,I,O,C,G,H).
observe_goal(M,I,O,C,G,H) :-
    predicate_property(M:G,meta_predicate(Meta)), !,
    G=..[Name|Args], Meta=..[_|Modes],
    maplist(observe_argument(M,I,O,C),Modes,Args,Changed), Made=..[Name|Changed],
    ( member(Extra,Modes), integer(Extra), Extra>0
    -> dispatch_goal(M,Made,H) ; H=Made ).
observe_goal(M,I,_,_,G,H) :- return_goal(M,I,G,Returned), !, dispatch_goal(M,Returned,H).
observe_goal(_,_,_,_,grapher_record:G,grapher_record:G) :- !.
observe_goal(M,_,_,_,G,H) :- collection_goal(M,G,Collected), !, dispatch_goal(M,Collected,H).
observe_goal(M,_,_,_,G,H) :- dispatch_goal(M,G,H).
observe_argument(M,I,O,C,0,Goal,Changed) :- !, observe_goal(M,I,O,C,Goal,Changed).
observe_argument(_,_,_,_,_,Argument,Argument).
child_return(Id,Path) :-
    ( active(_,_)
    -> ( var(Id) -> freeze(Id,grapher_record:child_returned(linked,Id,Path))
       ; child_returned(returned,Id,Path) )
    ; true ).
% A compiled output assignment can alias its child's result before the child
% enters. Only the observer's private ID is suspended; program variables and
% goals remain untouched. emit publishes the call before binding that ID, so
% the delayed link always names an existing occurrence. Linking an output
% before its producer runs does not hand control to that producer: later goals
% in the parent still execute before it returns.
% [source 2026-09-29T05:00:27+10:00: ai-tmp/ai-random-53.json, events 2740/2741;
% SWI-Prolog freeze/2 https://www.swi-prolog.org/pldoc/man?predicate=freeze/2]
child_returned(Kind,Id,Path) :- completed([Kind,Path,Id],_).

collect(Module,Template,Goal,Bag) :-
    ( active(_,_)
    -> current(Parent,Previous), collection_value(Template,Value), explained_wire(Value,[],Pattern),
       emit([gathering,Parent,Previous,Pattern],Collection),
       findall(Template-Id,
               (call(Module:Goal), yielded(Collection,Template,Id)),Pairs),
       pairs(Pairs,Bag,Ids), completed([gathered,Collection,Ids],_)
    ; findall(Template,Module:Goal,Bag) ).
yielded(Collection,Template,Id) :-
    collection_value(Template,Value), explained_wire(Value,[],Term), completed([yielded,Collection,Term],Id).
% The source loader carries variable names beside collapse's answers. Read the
% payload through its own projection, leaving the native findall template and
% bag untouched. A variable template must never be instantiated by that reader.
% alpha.2 filereader.pl:metta_answer_term/2, special_forms.pl:423-442.
collection_value(Template,Value) :-
    nonvar(Template),
    nb_current('$grapher_context',context(_,[collapse,_],_)), !,
    filereader:metta_answer_term(Template,Value).
collection_value(Template,Template).
pairs([],[],[]).
pairs([Value-Id|Pairs],[Value|Values],[Id|Ids]) :- pairs(Pairs,Values,Ids).

% Closure conversion already tells us the generated predicate's parameters
% and body. A partial value supplies a prefix of those parameters, in the
% exact layout translate_special_dl('|->',...) constructed, not an alignment
% between separate evaluations. Keep definitions compiled before begin too.
lambda(Original,_,Function,FullArgs,Body,_) :-
    ( closure_definition(Function,_) -> Wire = known
    ; term_variables(FullArgs-Body,Variables),
      ( nb_current('$grapher_compile',compiling(_,_,Known,_,_,_)) -> true ; Known=[] ),
      names(Variables,0,Known,Names), wire([Function,FullArgs,Body],Names,Wire) ),
    call(Original),
    ( Wire == known -> true
    ; closure_definition(Function,_) -> true
    ; assertz(closure_definition(Function,Wire)) ).

spelling(Original,Base,Name) :-
    call(Original),
    ( spelling_definition(Name,Base) -> true ; assertz(spelling_definition(Name,Base)) ).

matched(Original,Space,Pattern,Template,Value) :-
    ( active(_,_), \+ nb_current('$grapher_inspecting',true)
    -> ( nb_current('$grapher_match',Prior) -> true ; Prior = none ),
       current(Parent,Previous), context_names(Names), explained_wire([Space,Pattern,Template],Names,Before),
       emit([matching,Parent,Previous,Before],Id),
       candidates(Id,Parent,Space,Pattern),
       setup_call_cleanup(
           b_setval('$grapher_match',matching(Id,Space)),
           ( call(Original), b_setval('$grapher_match',Prior),
             explained_wire([Space,Pattern,Template,Value],Names,After),
             completed([matched,Id,After],_) ),
           b_setval('$grapher_match',Prior))
    ; call(Original) ).

% A read of the indexed native store, with copied variables: no MeTTa form is
% evaluated here. Verdict witnesses compare the candidates this lookup faced.
% Past the form's budget the row is counted without reading the store.
candidates(Id,Parent,Space,Pattern) :-
    ( Parent >= 0, nonvar(Space), spaces:native_storage_module_ready(Space,_)
    , \+ explaining
    -> current(_,Previous), emit([candidates,Parent,Previous,Id,[]],_)
    ; Parent >= 0, nonvar(Space), spaces:native_storage_module_ready(Space,_)
    -> ( nb_current('$grapher_match',Prior) -> true ; Prior = none ),
       setup_call_cleanup(b_setval('$grapher_match',none),
          ( candidate_shape(Pattern,Probe),
            findall(Row,(native_read_pair(Space,Owner,Probe,Token,Reference),
                         stored_wire(Reference,Owner,Probe,Token,Pair),
                         loose(Probe,A), loose(Pattern,B),
                         ( \+ \+ spaces:metta_match_atoms(A,B) -> Near = true ; Near = false ),
                         Row = [Pair,Near]),Rows),
            current(_,Previous), emit([candidates,Parent,Previous,Id,Rows],_) ),
          b_setval('$grapher_match',Prior))
    ; true ).

% An inherited read visits the child's store and then its ancestors. The
% occurrence belongs to that store, even when the requested space is a child.
% alpha.2 spaces/lifecycle.pl:space_read_chain/2 and bounded_matching.pl:
% match_inherited_space/5 use this same native chain, without evaluating a form.
native_read_pair(Space,Owner,Atom,Token,Reference) :-
    spaces:space_read_chain(Space,Owner),
    spaces:native_storage_module_ready(Owner,_),
    spaces:metta_native_pair(Owner,Atom,Token,Reference).

% The indexed predicate is still untouched. This caller supplies its actual
% storage owner, so even a token replicated into two spaces cannot be guessed
% from the requested space or paired by answer value.
native_match(Original,Space) :-
    (nb_current('$grapher_storage',Prior)->true;Prior=none),
    setup_call_cleanup(b_setval('$grapher_storage',Space),
                       call(Original),b_setval('$grapher_storage',Prior)).

candidate_shape(Pattern,Probe) :-
    ( is_list(Pattern), Pattern = [Head|Args]
    -> same_length(Args,Fields),
       ( atomic(Head) -> Probe = [Head|Fields] ; Probe = [_|Fields] )
    ; var(Pattern) -> true
    ; Probe = Pattern ).
loose(X,_) :- var(X), !.
loose(X,Y) :- is_list(X), !, maplist(loose,X,Y).
loose(X,X).

% The native fact's final argument is its occurrence token. Observing that
% variable's binding obtains the chosen occurrence from the actual indexed
% lookup. The indexed predicate stays untouched so clause reflection still works.
% [source 2026-09-28T22:43:59+10:00: tsmetta@0.0.1-alpha.2
% engine/spaces/tokens.pl:metta_storage_term_prolog/4]
storage(Original,_,_,Token,_) :-
    call(Original),
    ( active(_,_), nb_current('$grapher_match',matching(Id,_)),
      nb_current('$grapher_storage',Space), Space \== none, var(Token)
    -> put_attr(Token,grapher_record,occurrence(Id,Space))
    ; true ).

attr_unify_hook(occurrence(Id,Space),Token) :-
    ( nonvar(Token)
    -> nb_getval('$grapher_match',Prior), b_setval('$grapher_match',none),
       ( once(spaces:metta_native_pair(Space,Stored,Token,Reference)) -> true
       ; throw(error(existence_error(recorded_occurrence,Space-Token),none)) ),
       ( explaining -> stored_wire(Reference,Space,Stored,Token,Term) ; Term = [] ),
       completed([taken,Id,Term],_),
       b_setval('$grapher_match',Prior)
    ; put_attr(Token,grapher_record,occurrence(Id,Space)) ).

state_written(Original,State,Value) :-
    call(Original),
    ( active(_,_) -> wire([State,Value],[],Term),
      ( nb_current('$grapher_write_path',Path) -> true ; Path = [] ),
      completed([written,Term,Path],_) ; true ).

state_operation(Original,Index) :-
    ( nb_current('$grapher_write_path',Prior) -> true ; Prior = [] ),
    setup_call_cleanup(b_setval('$grapher_write_path',[Index]),
                       call(Original),b_setval('$grapher_write_path',Prior)).

state_read(Original,State,Value) :-
    call(Original),
    ( active(_,_) -> wire([State,Value],[],Term), completed([read,Term],_) ; true ).

token_bound(Original,Name,Value) :-
    call(Original),
    ( active(_,_) -> wire([Name,Value],[],Term), completed([alias,Term],_) ; true ).

space_created(Original,Space) :-
    call(Original),
    ( active(_,_) -> wire(Space,[],Term), completed([created,Term],_) ; true ).

arrow(Wire,Chain) :-
    metta_node:metta_node_decode(Wire,[],Names,Type),
    ( metta_engine:metta_arrow_type_chain(Type,Types)
    -> metta_node:metta_node_encode(Types,Names,_,Chain,[])
    ; Chain = [] ).

% These readers inspect native metadata; none invokes reduce/3.
% The source loader resolves local &self before global bound tokens. These
% two native metadata readers neither run a form nor invoke a source provider.
% [source 2026-09-29T06:21:43+10:00: alpha.2 metta/control.pl:rewrite_parsed_form/5]
tokens(SpaceWire,Wire,Changed) :-
    metta_node:metta_node_decode(SpaceWire,[],_,Space),
    metta_node:metta_node_decode(Wire,[],Names,Term),
    metta_engine:metta_substitute_self(Space,Term,Local),
    metta_engine:substitute_bound_tokens(Local,Resolved), wire(Resolved,Names,Changed).

held_in(Head,Held) :-
    ( once(( (metta_engine:type_declaration(Head,Type)
             ; seam:builtin_type_declaration(Head,Type)),
             metta_engine:metta_arrow_type_chain(Type,Chain)))
    -> append(Parameters,[_],Chain),
       findall(Index,(nth1(Index,Parameters,Parameter),
                      ( translator:non_evaluated_parameter_type(Parameter)
                      ; Parameter == 'Expression', metta_engine:metta_special_form_head(Head) )),Held0),
       sort(Held0,Held)
    ; Held = [] ).

% Capture the compiler's type reader while the call's declarations are live.
% Copying protects source variables from a declaration's unification.
held_terms(Term,Rows) :-
    (nb_current('$grapher_inspecting',Prior)->true;Prior=false),
    setup_call_cleanup(b_setval('$grapher_inspecting',true),
       (copy_term(Term,Copy),
        (acyclic_term(Copy)->term_heads(Copy,Heads0,[]);Heads0=[]), sort(Heads0,Heads),
        findall([Wire,Held],(member(Head,Heads),held_in(Head,Held),wire(Head,[],Wire)),Rows)),
       b_setval('$grapher_inspecting',Prior)).
% Difference lists visit each source cell once before sorting distinct heads.
% A cyclic value crosses the wire as one opaque native handle, with no paths.
term_heads(Term,Heads,Tail) :-
    (is_list(Term), Term=[Head|_]
    -> (nonvar(Head)->Heads=[Head|Children];Heads=Children),
       term_list_heads(Term,Children,Tail)
    ; Heads=Tail).
term_list_heads([],Tail,Tail).
term_list_heads([Term|Terms],Heads,Tail) :-
    term_heads(Term,Heads,Rest), term_list_heads(Terms,Rest,Tail).
held_terms_in(SpaceWire,TermWire,Rows) :-
    metta_node:metta_node_decode(SpaceWire,[],_,Space),
    metta_node:metta_node_decode(TermWire,[],_,Term),
    spaces:space_module(Space,Module),
    metta_engine:with_metta_module(Module,grapher_record:held_terms(Term,Rows)).

${RETURN_OBSERVER}
${DISPATCH_OBSERVER}
${RULE_OBSERVER}
${COLLECTION_OBSERVER}
${EQUATION_OBSERVER}
${STORAGE_OBSERVER}
`;
