% Purpose: ask the engine two questions about ITSELF that MeTTa cannot ask it,
%   so that a drawing of a program says what the program says and no more.
%
% Each predicate below is registered with `register_prolog` and called from
% MeTTa as an ordinary function. They are here rather than in `analysis.metta`
% because each reaches a Prolog-level surface: the reader's token classes,
% which the engine publishes as a service, and the relative-path base an
% `import!` resolves against.
%
% Assumes: SWI's compiled calling convention, inputs first and one output last,
%   so a question with nothing to ask is spelled
%   `(pettagrapher_reader_tokens)`.
% Guarantees: `pettagrapher_reader_tokens` answers exactly once, with the empty
%   list where the engine publishes no token classes, and the drawing then
%   classifies every literal by its own fallback
%   [source 2026-09-26T22:45:46+10:00: src/analysis.pl
%   `pettagrapher_reader_tokens`, whose if-then-else answers the sorted rows
%   or the empty list].
% Fails when: `working_dir/1` cannot be asserted. PeTTa v0.8.0 declares it
%   dynamic and exports it [source 2026-09-26T22:45:46+10:00:
%   https://github.com/MesTTo/MeTTa/blob/749f5864a9cd84863fb177e0c1e985b14ab3772e/engine/filereader.pl#L381],
%   but TSMeTTa 0.0.1-alpha.2 compiles it as a static context reader
%   [source 2026-09-26T22:45:46+10:00:
%   tsmetta@0.0.1-alpha.2 _runtime/engine/filereader.pl:521],
%   so there both working-directory predicates raise a permission error
%   [tested 2026-09-26T22:45:45+10:00:
%   ai-tmp/comments-proof/ai-comments-relative.mjs].
%   Nothing here reads an engine internal otherwise; a predicate that read the
%   specializer's generated-function table was retired once `lib_reflect`'s
%   `(origin-of ...)` answered `(specialization ...)`.

% The reader's own token classes, as full-token regular expressions paired with
% what each builds. Shipped rows and rows a program registered with
% `register-token!` come back together, so a program that teaches the reader a
% literal has that literal coloured as the literal it is.
%
% [source 2026-09-26T22:45:46+10:00:
% https://github.com/MesTTo/MeTTa/blob/749f5864a9cd84863fb177e0c1e985b14ab3772e/engine/parser.pl#L275-L278,
% the shipped rows; its llms.txt names metta_reader_token_class/3 in the
% service list, which is the surface an extension may call,
% https://github.com/MesTTo/MeTTa/blob/749f5864a9cd84863fb177e0c1e985b14ab3772e/llms.txt#L1012-L1020].
pettagrapher_reader_tokens(Rows) :-
    (   catch(findall([Pattern, Constructor],
                      metta_reader_token_class(Pattern, Constructor, _Origin),
                      Found),
              _,
              fail)
    ->  sort(Found, Rows)
    ;   Rows = []
    ).

% The relative-path base an `import!` resolves against, so a program that came
% from a FILE can import its neighbours. A program handed to pettagrapher as
% source text has no directory of its own, and the engine then falls back to
% the process's, which is wherever the editor or the renderer was started, so
% `04-fibsmartimport.metta` cannot reach its neighbour through
% `!(import! &self 03-fibsmart)`.
%
% PeTTa v0.8.0 exports `working_dir/1` for exactly this. Its export list calls
% it "the relative-path base a parity driver asserts from outside"
% [source 2026-09-26T22:45:46+10:00:
% https://github.com/MesTTo/MeTTa/blob/749f5864a9cd84863fb177e0c1e985b14ab3772e/engine/filereader.pl#L269-L273],
% and a tool drawing a file is one. `asserta` and a matching `retract` are how
% that engine's own `push_working_dir/1` and `pop_working_dir/0` nest
% [source 2026-09-26T22:45:46+10:00:
% https://github.com/MesTTo/MeTTa/blob/749f5864a9cd84863fb177e0c1e985b14ab3772e/engine/filereader.pl#L476-L483],
% so pushing a second base inside the first and popping it restores the first.
% TSMeTTa 0.0.1-alpha.2 scopes the base through `with_working_directory/2`
% instead, and both clauses below raise there; see `Fails when` above.
%
% The directory crosses as a string and `working_dir/1` holds an atom, which
% `import!` compares as an atom, so it is converted rather than stored as it
% arrives.
pettagrapher_push_working_dir(Directory, true) :-
    (   atom(Directory)
    ->  Dir = Directory
    ;   atom_string(Dir, Directory)
    ),
    asserta(filereader:working_dir(Dir)).

pettagrapher_pop_working_dir(true) :-
    (   retract(filereader:working_dir(_))
    ->  true
    ;   true
    ).
