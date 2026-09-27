% Purpose: ask the engine a question about ITSELF that MeTTa cannot ask it,
%   what its reader calls a literal, so that a drawing of a program classifies
%   a literal the way the engine reads it.
%
% The predicate below is registered from this file's text with
% `MeTTa.registerProlog({ source })`, in Node and in a browser alike, and called
% from MeTTa as an ordinary function. It is here rather than in
% `analysis.metta` because it reaches a Prolog-level surface, the reader's token
% classes, which the engine publishes as a service.
%
% Assumes: SWI's compiled calling convention, inputs first and one output last,
%   so a question with nothing to ask is spelled
%   `(mettagrapher_reader_tokens)` [tested 2026-09-27T12:10:05+10:00: test/analysis.test.ts
%   "the engine's reader classes come back in the order the reader tries
%   them", which asks it so].
% Guarantees: `mettagrapher_reader_tokens` answers exactly once, with every
%   class the reader resolves a token by, each as `[Pattern, Constructor,
%   Origin]`, in the order the reader tries them: the classes registered since
%   the engine started, newest first, then the ones it ships. If the service
%   raises, so does this, rather than answering no classes
%   [tested 2026-09-27T12:10:05+10:00: test/analysis.test.ts "the engine's
%   reader classes come back in the order the reader tries them"].

% The reader's own token classes, as the service reports them: a full-token
% regular expression, what it builds, and whether the engine shipped it
% (`shipped`) or something registered it since (`custom`). A program registers
% one with `register-token!`, and a host through `tsmetta/tokens`.
%
% Not sorted: the reader resolves a token by the FIRST class whose pattern
% matches, trying the custom classes newest first and then the shipped ones,
% and `metta_reader_token_class/3` enumerates them in that same order
% [source 2026-09-27T00:00:07+10:00: tsmetta@0.0.1-alpha.2
% _runtime/engine/parser.pl, metta_reader_token_resolution/3 at lines 1253-1257
% and metta_reader_token_class/3 at lines 304-308; register-token! reaches
% metta_register_reader_token/2, whose asserta at line 337 puts a class first].
% Sorting would lose which class wins.
%
% [source 2026-09-26T22:45:46+10:00:
% https://github.com/MesTTo/MeTTa/blob/749f5864a9cd84863fb177e0c1e985b14ab3772e/engine/parser.pl#L275-L278,
% the shipped rows; its llms.txt names metta_reader_token_class/3 in the
% service list, which is the surface an extension may call,
% https://github.com/MesTTo/MeTTa/blob/749f5864a9cd84863fb177e0c1e985b14ab3772e/llms.txt#L1012-L1020].
mettagrapher_reader_tokens(Rows) :-
    findall([Pattern, Constructor, Origin],
            metta_reader_token_class(Pattern, Constructor, Origin),
            Rows).
