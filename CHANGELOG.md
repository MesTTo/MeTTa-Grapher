# Changelog

All notable user-facing changes to pettagrapher are recorded here. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Fixed

- The suite tests against the PeTTa workspace again. `tests/conftest.py`
  looked for `<checkout>/python/petta/__init__.py`, which stopped existing
  when the library moved to `bindings/python` and the package was renamed
  `metta`, and its candidate list then fell through to an unrelated checkout
  on disk. Every test failed with `cannot import name 'MeTTa' from 'petta'`,
  which named a symbol rather than the wrong tree it came from. Discovery now
  checks for `metta/__init__.py` beside the engine's `main.pl`, has no second
  candidate, and refuses with every path it checked plus the `PETTA_PYTHON`
  setting that fixes it.

- `graph_to_atoms` keeps the `False` atom. Composing a leaf read
  `parse_leaf(name) or Symbol(name)`, and `Grounded(False)` is the one atom
  Python reads as falsy, so a node named `False` came back as the SYMBOL
  `False` on every round trip through JSON or source.

- `term_svg` draws a space reference again. A `Handle` is a `Grounded`
  species now, and its value slot is deliberately unset because it carries
  identity rather than payload, so `&self` inside a term raised
  `AttributeError` on `.value`. The label reads a handle by name.

### Changed

- Every call site follows the library's current surface. `MeTTa` is an
  evaluation context rather than a space, so `run`, `eval`, `add`, `match`,
  `trace` and `parse` are reached through a `Space`: the `metta` fixture
  yields `MeTTa(petta_path=...).self`, the same value PeTTa's own suite uses,
  `metta.space()` mints an anonymous handle where `MeTTa().fresh_space()`
  used to, and `m.metta.space(name)` names one. `Expr`, `Sym`, `Gnd` and
  `Var` became `Expression`, `Symbol`, `Grounded` and `Variable`, `expr(head,
  ...)` became symbol application, `encode` moved to `metta.wire`, and
  `Space.space_name` became `Space.name`.

- `run(..., atomic=True)` became the `with space.atomic():` scope, which is
  how the library spells it now. Loading an edited program into the scratch
  space is still one committing transaction.

- The editor server's engine worker is `metta.parallel.pool(workers=1)`
  rather than a hand-rolled thread that called `janus.attach_engine()`
  itself. One worker holding its own engine for the server's lifetime is
  exactly what an `EnginePool` of one is, the attach door it used is no
  longer public, and a request is now a `submit(...).result(...)` whose
  errors propagate on their own.

### Added

- `pettagrapher.TraceEvent`, the four-field record `reduction_page` and
  `editor_page` accept. `trace_payload` always read the fields structurally,
  so whatever `m.trace(source)` answers still satisfies it; this is the
  record a caller synthesising events of its own builds, and it replaces an
  import of the engine's own trace record, which is not on the library's
  public surface.
