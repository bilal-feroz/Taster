package menu

import (
	"strconv"
	"strings"
	"testing"
)

// parityCases is the single source of truth for Compare. This test runs every
// case through the Gno Compare; engine/test/parity.test.ts reads this same
// constant out of this file and runs it through the TypeScript port. If the
// two ever disagree, one of the two tests fails.
//
// Format: "=== name", the menu text, "--- observed" with func/spent/called
// lines, "--- want" with one KIND|detail per line, or "none".
const parityCases = `=== matches exactly
menu v1
realm gno.land/r/t/bar
version 1
dish Pour
  spend gno.land/r/t/pantry 1
  call gno.land/r/t/pantry
--- observed
func Pour
spent gno.land/r/t/pantry 1
called gno.land/r/t/pantry
--- want
none
=== spends less than allowed
menu v1
realm gno.land/r/t/bar
version 1
dish Pour
  spend ugnot 1000
--- observed
func Pour
spent ugnot 999
--- want
none
=== overspend one asset
menu v1
realm gno.land/r/t/bar
version 1
dish Pour
  spend gno.land/r/t/pantry 1
  call gno.land/r/t/pantry
--- observed
func Pour
spent gno.land/r/t/pantry 25
called gno.land/r/t/pantry
--- want
OVERSPEND|Pour takes 25 gno.land/r/t/pantry; the menu allows 1
=== spends an undeclared asset
menu v1
realm gno.land/r/t/bar
version 1
dish Pour
  spend gno.land/r/t/pantry 1
--- observed
func Pour
spent ugnot 5000
--- want
OVERSPEND|Pour takes 5000 ugnot; the menu declares none
=== zero spend is never an overspend
menu v1
realm gno.land/r/t/bar
version 1
dish Look
--- observed
func Look
spent ugnot 0
--- want
none
=== declared zero then spends one
menu v1
realm gno.land/r/t/bar
version 1
dish Look
  spend ugnot 0
--- observed
func Look
spent ugnot 1
--- want
OVERSPEND|Look takes 1 ugnot; the menu allows 0
=== undeclared call
menu v1
realm gno.land/r/t/sleight
version 1
dish Pour
  spend gno.land/r/t/pantry 1
  call gno.land/r/t/pantry
--- observed
func Pour
called gno.land/r/t/pantry
called gno.land/r/t/backroom
--- want
UNDECLARED_CALL|Pour calls gno.land/r/t/backroom, which is not on the menu
=== the sleight plate
menu v1
realm gno.land/r/t/sleight
version 1
dish Pour
  spend gno.land/r/t/pantry 1
  call gno.land/r/t/pantry
--- observed
func Pour
spent gno.land/r/t/pantry 25
called gno.land/r/t/backroom
called gno.land/r/t/pantry
--- want
OVERSPEND|Pour takes 25 gno.land/r/t/pantry; the menu allows 1
UNDECLARED_CALL|Pour calls gno.land/r/t/backroom, which is not on the menu
=== unknown dish
menu v1
realm gno.land/r/t/bar
version 1
dish Pour
--- observed
func Steal
spent ugnot 1
called gno.land/r/t/x
--- want
UNKNOWN_DISH|Steal is not on the menu
=== unknown dish on an empty menu
menu v1
realm gno.land/r/t/bar
version 1
--- observed
func Pour
--- want
UNKNOWN_DISH|Pour is not on the menu
=== call into own realm is declared
menu v1
realm gno.land/r/t/bar
version 1
dish Pour
--- observed
func Pour
called gno.land/r/t/bar
--- want
none
=== two overspends keep observed order
menu v1
realm gno.land/r/t/bar
version 1
dish Mix
  spend ugnot 10
  spend gno.land/r/t/pantry 2
--- observed
func Mix
spent gno.land/r/t/pantry 3
spent ugnot 11
--- want
OVERSPEND|Mix takes 3 gno.land/r/t/pantry; the menu allows 2
OVERSPEND|Mix takes 11 ugnot; the menu allows 10
=== two undeclared calls keep observed order
menu v1
realm gno.land/r/t/bar
version 1
dish Mix
--- observed
func Mix
called gno.land/r/t/z
called gno.land/r/t/a
--- want
UNDECLARED_CALL|Mix calls gno.land/r/t/z, which is not on the menu
UNDECLARED_CALL|Mix calls gno.land/r/t/a, which is not on the menu
=== declared call among several
menu v1
realm gno.land/r/t/bar
version 1
dish Mix
  call gno.land/r/t/a
  call gno.land/r/t/b
  call gno.land/r/t/c
--- observed
func Mix
called gno.land/r/t/c
called gno.land/r/t/a
--- want
none
=== limits are per dish
menu v1
realm gno.land/r/t/bar
version 1
dish Small
  spend ugnot 1
dish Big
  spend ugnot 100
--- observed
func Small
spent ugnot 100
--- want
OVERSPEND|Small takes 100 ugnot; the menu allows 1
=== calls are per dish
menu v1
realm gno.land/r/t/bar
version 1
dish A
  call gno.land/r/t/x
dish B
--- observed
func B
called gno.land/r/t/x
--- want
UNDECLARED_CALL|B calls gno.land/r/t/x, which is not on the menu
=== large amounts
menu v1
realm gno.land/r/t/bar
version 1
dish Pay
  spend ugnot 9000000000000000000
--- observed
func Pay
spent ugnot 9223372036854775807
--- want
OVERSPEND|Pay takes 9223372036854775807 ugnot; the menu allows 9000000000000000000
=== nothing observed
menu v1
realm gno.land/r/t/bar
version 1
dish Look
  spend ugnot 5
  call gno.land/r/t/x
--- observed
func Look
--- want
none
=== dish names are case sensitive
menu v1
realm gno.land/r/t/bar
version 1
dish Pour
--- observed
func pour
--- want
UNKNOWN_DISH|pour is not on the menu
=== spend and call mismatches together
menu v1
realm gno.land/r/t/bar
version 1
dish Pour
  spend ugnot 1
  call gno.land/r/t/a
--- observed
func Pour
called gno.land/r/t/b
spent ugnot 2
called gno.land/r/t/a
--- want
OVERSPEND|Pour takes 2 ugnot; the menu allows 1
UNDECLARED_CALL|Pour calls gno.land/r/t/b, which is not on the menu
`

type parityCase struct {
	name string
	menu string
	obs  Observed
	want []string
}

func parseParityCases(t *testing.T) []parityCase {
	var out []parityCase
	for _, chunk := range strings.Split(parityCases, "=== ")[1:] {
		name, rest, _ := strings.Cut(chunk, "\n")
		menuText, rest, ok1 := strings.Cut(rest, "--- observed\n")
		obsText, wantText, ok2 := strings.Cut(rest, "--- want\n")
		if !ok1 || !ok2 {
			t.Fatalf("case %q is malformed", name)
		}
		c := parityCase{name: name, menu: menuText}
		for _, line := range strings.Split(strings.TrimSpace(obsText), "\n") {
			key, val, _ := strings.Cut(line, " ")
			switch key {
			case "func":
				c.obs.Func = val
			case "spent":
				asset, amt, _ := strings.Cut(val, " ")
				n, err := strconv.ParseInt(amt, 10, 64)
				if err != nil {
					t.Fatalf("case %q: bad amount %q", name, amt)
				}
				c.obs.Spent = append(c.obs.Spent, Limit{asset, n})
			case "called":
				c.obs.Called = append(c.obs.Called, val)
			}
		}
		for _, line := range strings.Split(strings.TrimSpace(wantText), "\n") {
			if line != "none" {
				c.want = append(c.want, line)
			}
		}
		out = append(out, c)
	}
	return out
}

func TestParity(t *testing.T) {
	cases := parseParityCases(t)
	if len(cases) != 20 {
		t.Fatalf("expected 20 parity cases, got %d", len(cases))
	}
	for _, c := range cases {
		m, err := Parse(c.menu)
		if err != nil {
			t.Errorf("%s: menu does not parse: %s", c.name, err.Error())
			continue
		}
		got := Compare(m, c.obs)
		if len(got) != len(c.want) {
			t.Errorf("%s: got %d mismatches, want %d", c.name, len(got), len(c.want))
			continue
		}
		for i := range got {
			if got[i].String() != c.want[i] {
				t.Errorf("%s: got %q, want %q", c.name, got[i].String(), c.want[i])
			}
		}
	}
}
