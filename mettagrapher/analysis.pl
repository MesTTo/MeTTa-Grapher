% Purpose: ask the engine two questions about ITSELF that MeTTa cannot ask it,
%   so that a drawing of a program says what the program says and no more.
%
% Each predicate below is registered with `register_prolog` and called from
% MeTTa as an ordinary function. They are here rather than in `analysis.metta`
% because each reads a Prolog-level surface: two of them read doors the engine
% publishes, and one reads a table it does not.
%
% Assumes: SWI's compiled calling convention, inputs first and one output last,
%   so a question with nothing to ask is spelled
%   `(pettagrapher_reader_tokens)`.
% Guarantees: every predicate answers exactly once, with the empty list where
%   the surface it reads is absent, which draws exactly what pettagrapher drew
%   before this file existed.
% Fails when: neither door is published. Both are: llms.txt names
%   `metta_reader_token_class/3` in the service list, and filereader's export
%   list calls `working_dir/1` "the relative-path base a parity driver asserts
%   from outside". Nothing here reads an engine internal; the one predicate
%   that did, over the specializer's generated-function table, was retired when
%   pymetta 0.7.2 taught `(origin-of ...)` to answer `(specialization ...)`.

% The reader's own token classes, as full-token regular expressions paired with
% what each builds. Shipped rows and rows a program registered with
% `register-token!` come back together, so a program that teaches the reader a
% literal has that literal coloured as the literal it is.
%
% pettagrapher kept its own number pattern instead, and it disagreed with the
% engine on 13 of the corpus's 8,624 distinct tokens: `1.0e-9` and `1.0e-12`
% are numbers the engine reads and pettagrapher drew as plain symbols, and
% `42.` is a symbol the engine reads and pettagrapher drew as a number
% [measured 2026-09-03, ai-tmp/probe_token_drift.py].
%
% [source: PeTTa engine/parser.pl:275-278, the shipped rows; llms.txt names
% metta_reader_token_class/3 in the service list, which is the surface an
% extension may call].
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
% the process's, which is wherever the editor or the renderer was started:
% four of the corpus's programs refused on their own imports for that reason
% alone, `04-fibsmartimport.metta` on `!(import! &self 03-fibsmart)` among
% them.
%
% `working_dir/1` is exported for exactly this. The engine's own export list
% calls it "the relative-path base a parity driver asserts from outside"
% [source: PeTTa engine/filereader.pl:238-242], and a tool drawing a file is
% one. `asserta` and a matching `retract` are how the engine's own
% `push_working_dir/1` and `pop_working_dir/0` nest, so pushing a second base
% inside the first and popping it restores the first.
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
