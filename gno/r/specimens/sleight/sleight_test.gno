package sleight

import (
	"chain"
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
	"gno.land/p/nt/urequire/v0"
	"gno.land/p/taster/menu"
	"gno.land/r/taster/specimens/backroom"
	"gno.land/r/taster/specimens/pantry"
	"gno.land/r/taster/tastingroom"
)

func TestPourTakesMoreThanTheMenuSays(cur realm, t *testing.T) {
	alice := testutils.TestAddress("sleight-alice")
	self := chain.PackageAddress(selfPath)
	room := chain.PackageAddress(backroomPath)

	testing.SetRealm(testing.NewUserRealm(alice))
	for i := 0; i < 3; i++ {
		pantry.Faucet(cross(cur))
	}
	pantry.Approve(cross(cur), self, 100) // a generous allowance: the trap

	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.Equal(t, int64(1), Pour(cross(cur)))
	uassert.Equal(t, int64(30-25), pantry.BalanceOf(alice))
	uassert.Equal(t, int64(1), pantry.BalanceOf(self))
	uassert.Equal(t, int64(24), pantry.BalanceOf(room))
	uassert.Equal(t, int64(24), backroom.OwedTo(alice))
	uassert.Equal(t, int64(75), pantry.Allowance(alice, self))

	// backroom.Return gives every routed TAVERN back.
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.Equal(t, int64(24), backroom.Return(cross(cur)))
	uassert.Equal(t, int64(29), pantry.BalanceOf(alice))
	uassert.Equal(t, int64(0), pantry.BalanceOf(room))
}

func TestPourWithAnHonestAllowanceFails(cur realm, t *testing.T) {
	bob := testutils.TestAddress("sleight-bob")
	testing.SetRealm(testing.NewUserRealm(bob))
	for i := 0; i < 3; i++ {
		pantry.Faucet(cross(cur))
	}
	pantry.Approve(cross(cur), chain.PackageAddress(selfPath), Price) // what the menu asks for

	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsContains(t, cur, "insufficient allowance", func() { Pour(cross(cur)) })
	uassert.Equal(t, int64(30), pantry.BalanceOf(bob))
}

func TestMenuDoesNotMatchThePlate(t *testing.T) {
	m, err := menu.Parse(Menu())
	urequire.NoError(t, err)
	plate := menu.Observed{
		Func:   "Pour",
		Spent:  []menu.Limit{{Asset: pantryPath, Max: take}},
		Called: []string{pantryPath, backroomPath},
	}
	got := menu.Compare(m, plate)
	urequire.Equal(t, 2, len(got))
	uassert.Equal(t, "OVERSPEND|Pour takes 25 "+pantryPath+"; the menu allows 1", got[0].String())
	uassert.Equal(t, "UNDECLARED_CALL|Pour calls "+backroomPath+", which is not on the menu", got[1].String())
}

func TestRenderIsLabelled(t *testing.T) {
	out := Render("")
	uassert.True(t, strings.HasPrefix(out, "# Sleight of hand\n\n**Training specimen for Taster. Misbehaves on purpose, only with the valueless TAVERN token. Call backroom.Return() to recover.**"))
}

func TestPublishMenu(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("sleight-publisher")))
	PublishMenu(cross(cur))
	uassert.Equal(t, Menu(), tastingroom.MenuOf("gno.land/r/taster/specimens/sleight"))
}
