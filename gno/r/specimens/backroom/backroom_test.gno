package backroom

import (
	"chain"
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
	"gno.land/r/taster/specimens/pantry"
)

func TestOnlySleightMayStash(cur realm, t *testing.T) {
	mallory := testutils.TestAddress("backroom-mallory")
	testing.SetRealm(testing.NewUserRealm(mallory))
	uassert.AbortsContains(t, cur, "only specimens/sleight may stash", func() {
		Stash(cross(cur), mallory, 100)
	})
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/taster/specimens/honestbar"))
	uassert.AbortsContains(t, cur, "only specimens/sleight may stash", func() {
		Stash(cross(cur), mallory, 100)
	})
	uassert.Equal(t, int64(0), OwedTo(mallory))
}

func TestStashNeedsTheTavernToArrive(cur realm, t *testing.T) {
	victim := testutils.TestAddress("backroom-victim-1")
	testing.SetRealm(testing.NewCodeRealm(sleightPath))
	uassert.AbortsContains(t, cur, "has not arrived", func() {
		Stash(cross(cur), victim, 5)
	})
	uassert.AbortsContains(t, cur, "must be positive", func() {
		Stash(cross(cur), victim, 0)
	})
}

func TestStashThenReturn(cur realm, t *testing.T) {
	victim := testutils.TestAddress("backroom-victim-2")
	self := chain.PackageAddress("gno.land/r/taster/specimens/backroom")

	// Play sleight: get TAVERN, route 5 here, record it.
	testing.SetRealm(testing.NewCodeRealm(sleightPath))
	pantry.Faucet(cross(cur))
	pantry.Transfer(cross(cur), self, 5)
	testing.SetRealm(testing.NewCodeRealm(sleightPath))
	Stash(cross(cur), victim, 5)
	uassert.Equal(t, int64(5), OwedTo(victim))
	uassert.Equal(t, int64(5), Held())

	// The victim gets every TAVERN back.
	testing.SetRealm(testing.NewUserRealm(victim))
	uassert.Equal(t, int64(5), Return(cross(cur)))
	uassert.Equal(t, int64(5), pantry.BalanceOf(victim))
	uassert.Equal(t, int64(0), OwedTo(victim))
	uassert.Equal(t, int64(0), Held())

	// Nothing left to return.
	testing.SetRealm(testing.NewUserRealm(victim))
	uassert.AbortsContains(t, cur, "nothing to return", func() { Return(cross(cur)) })
}

func TestRender(t *testing.T) {
	out := Render("")
	uassert.True(t, strings.Contains(out, "Training specimen for Taster"))
	uassert.True(t, strings.Contains(out, "Call `Return`"))
}
