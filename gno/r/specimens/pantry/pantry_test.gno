package pantry

import (
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
	"gno.land/p/nt/urequire/v0"
	"gno.land/p/taster/menu"
	"gno.land/r/taster/tastingroom"
)

func TestFaucetCapsPerDay(cur realm, t *testing.T) {
	alice := testutils.TestAddress("pantry-alice")
	testing.SetRealm(testing.NewUserRealm(alice))
	for i := 0; i < 10; i++ {
		Faucet(cross(cur))
	}
	uassert.Equal(t, int64(100), BalanceOf(alice))
	uassert.Equal(t, int64(100), ClaimedToday(alice))

	uassert.AbortsContains(t, cur, "the cap is 100", func() { Faucet(cross(cur)) })
	uassert.Equal(t, int64(100), BalanceOf(alice))

	// A day later (17280 blocks of 5 s) the cap resets.
	testing.SkipHeights(17280)
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.Equal(t, int64(0), ClaimedToday(alice))
	Faucet(cross(cur))
	uassert.Equal(t, int64(110), BalanceOf(alice))
}

func TestTransferApproveTransferFrom(cur realm, t *testing.T) {
	bob := testutils.TestAddress("pantry-bob")
	carol := testutils.TestAddress("pantry-carol")
	spender := testutils.TestAddress("pantry-spender")

	testing.SetRealm(testing.NewUserRealm(bob))
	Faucet(cross(cur))
	Transfer(cross(cur), carol, 4)
	uassert.Equal(t, int64(6), BalanceOf(bob))
	uassert.Equal(t, int64(4), BalanceOf(carol))

	Approve(cross(cur), spender, 3)
	uassert.Equal(t, int64(3), Allowance(bob, spender))

	testing.SetRealm(testing.NewUserRealm(spender))
	TransferFrom(cross(cur), bob, carol, 2)
	uassert.Equal(t, int64(4), BalanceOf(bob))
	uassert.Equal(t, int64(6), BalanceOf(carol))
	uassert.Equal(t, int64(1), Allowance(bob, spender))

	uassert.AbortsContains(t, cur, "insufficient allowance", func() {
		TransferFrom(cross(cur), bob, carol, 2)
	})
}

func TestMenuIsCanonical(t *testing.T) {
	m, err := menu.Parse(Menu())
	urequire.NoError(t, err)
	uassert.Equal(t, "gno.land/r/taster/specimens/pantry", m.Realm)
	uassert.Equal(t, 4, len(m.Dishes))
	uassert.Equal(t, Menu(), m.String())
}

func TestRender(t *testing.T) {
	home := Render("")
	uassert.True(t, strings.Contains(home, "Demo token for Taster. No value."))
	uassert.True(t, strings.Contains(home, "| `Faucet` |"))
	uassert.Equal(t, "0 TAVERN\n", Render("balance/"+testutils.TestAddress("nobody").String()))
}

func TestPublishMenu(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("pantry-publisher")))
	PublishMenu(cross(cur))
	uassert.Equal(t, Menu(), tastingroom.MenuOf("gno.land/r/taster/specimens/pantry"))
}
