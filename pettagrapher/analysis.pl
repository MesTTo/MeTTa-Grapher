% Purpose: name the equations the ENGINE wrote into the program's space, so a
%   drawing of the program does not present them as things the program says.
%
% Evaluating a higher-order call makes PeTTa's specializer compile a dedicated
% equation for it and store that equation in the space, under a generated name
% such as `map-flat_Spec_k5bz70z61...` or `twice_Spec_[inc]`. Those atoms are
% real space content -- they save and they digest -- but the program never
% wrote them and never calls them by name, and on `15-roman.metta` they are 40
% of the 85 atoms a reader would be shown.
%
% Assumes: `specializer:ho_specialization/3` is the engine's generated-function
%   table, `ho_specialization(Module, Original, Generated)`
%   [source: PeTTa engine/specializer.pl:412, the assertz that fills it].
% Guarantees: one answer, an ordered list of every generated name this engine
%   currently holds; the empty list where the specializer is absent or its
%   table cannot be read, which draws exactly what pettagrapher drew before
%   this file existed.
% Fails when: the specializer's table is not the whole of what the engine
%   generates. It is the only such table pettagrapher has found, and PeTTa
%   publishes no reflection over generated names -- `lib_reflect`'s
%   `(origin-of ...)` answers `(equation $metta_exec:&self)` for a
%   specialization exactly as it does for the function it specializes
%   [measured 2026-09-03, ai-tmp/probe_origin.py] -- so this reads the table
%   directly and is the one place in pettagrapher that does.

% Zero inputs and one output, which is the compiled calling convention, so
% MeTTa spells the call `(pettagrapher_generated)` and reads the list back.
% One crossing for the whole set rather than one per name.
pettagrapher_generated(Names) :-
    (   catch(findall(Name,
                      specializer:ho_specialization(_Module, _Original, Name),
                      Found),
              _,
              fail)
    ->  sort(Found, Names)
    ;   Names = []
    ).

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
