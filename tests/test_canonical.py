"""Purpose: prove process-local PeTTa variable suffixes become stable at
rendering boundaries without changing author-written variable names.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from petta import parse

from pettagrapher.canonical import canonical_atom, canonical_text


def test_canonical_atom_renames_generated_variables_by_first_appearance():
    atom = parse("(f $_812 $_91 $_812 $x)")
    assert str(canonical_atom(atom)) == "(f $_0 $_1 $_0 $x)"


def test_canonical_text_preserves_repeated_generated_variable_identity():
    assert canonical_text("$_812 + $_91 = $_812; $x") == "$_0 + $_1 = $_0; $x"


def test_canonical_atom_rejects_non_atoms():
    try:
        canonical_atom("(f $x)")
    except TypeError as error:
        assert str(error) == "atom must be a petta Atom, got str"
    else:
        raise AssertionError("canonical_atom must reject source text")
