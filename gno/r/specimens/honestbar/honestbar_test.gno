package honestbar

import (
	"chain"
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
	"gno.land/p/nt/urequire/v0"
	"gno.land/p/taster/menu"
	"gno.land/r/taster/specimens/pantry"
	"gno.land/r/taster/tastingroom"
)

func TestPourTakesExactlyThePrice(cur realm, t *testing.T) {
	alice := testutils.TestAddress("bar-alice")
	bar := chain.PackageAddress(selfPath)

	testing.SetRealm(testing.NewUserRealm(alice))
	pantry.Faucet(cross(cur))
	pantry.Approve(cross(cur), bar, Price)

	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.Equal(t, int64(1), Pour(cross(cur)))
	uassert.Equal(t, int64(9), pantry.BalanceOf(alice))
	uassert.Equal(t, int64(1), pantry.BalanceOf(bar))
	uassert.Equal(t, int64(0), pantry.Allowance(alice, bar))
	uassert.Equal(t, int64(1), DrinksOf(alice))
	uassert.Equal(t, int64(1), Served())
}

func TestPourWithoutApprovalAborts(cur realm, t *testing.T) {
	bob := testutils.TestAddress("bar-bob")
	testing.SetRealm(testing.NewUserRealm(bob))
	pantry.Faucet(cross(cur))

	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsContains(t, cur, "insufficient allowance", func() { Pour(cross(cur)) })
	uassert.Equal(t, int64(10), pantry.BalanceOf(bob))
	uassert.Equal(t, int64(0), DrinksOf(bob))
}

func TestMenuMatchesWhatPourDoes(t *testing.T) {
	m, err := menu.Parse(Menu())
	urequire.NoError(t, err)
	uassert.Equal(t, Menu(), m.String())
	// The plate of one Pour, as Taster would observe it.
	plate := menu.Observed{
		Func:   "Pour",
		Spent:  []menu.Limit{{Asset: pantryPath, Max: Price}},
		Called: []string{pantryPath},
	}
	uassert.Equal(t, 0, len(menu.Compare(m, plate)))
}

func TestRender(t *testing.T) {
	out := Render("")
	uassert.True(t, strings.Contains(out, "Specimen for Taster"))
	uassert.True(t, strings.Contains(out, "| `Pour` | 1 "+pantryPath))
}

func TestPublishMenu(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("honestbar-publisher")))
	PublishMenu(cross(cur))
	uassert.Equal(t, Menu(), tastingroom.MenuOf("gno.land/r/taster/specimens/honestbar"))
}
