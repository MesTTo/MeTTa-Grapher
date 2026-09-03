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
