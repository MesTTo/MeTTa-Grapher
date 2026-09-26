% Purpose: ask the engine a question about ITSELF that MeTTa cannot ask it,
%   what its reader calls a literal, so that a drawing of a program classifies
%   a literal the way the engine reads it.
%
% The predicate below is registered with `register_prolog` and called from
% MeTTa as an ordinary function. It is here rather than in `analysis.metta`
% because it reaches a Prolog-level surface, the reader's token classes, which
% the engine publishes as a service.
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
