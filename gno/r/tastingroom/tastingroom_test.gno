package tastingroom

import (
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
	"gno.land/p/taster/menu"
)

func menuFor(realm, version string) string {
	return menu.New(realm, version).Dish("Pour").Spends("ugnot", 1).Done().Build().String()
}

func registerAs(cur realm, path, text string) {
	testing.SetRealm(testing.NewCodeRealm(path))
	Register(cross(cur), text)
}

func TestRejectsUsers(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("room-user")))
	uassert.AbortsContains(t, cur, "only a realm can register", func() {
		Register(cross(cur), menuFor("gno.land/r/x/a", "1"))
	})
}

func TestRejectsSomeoneElsesMenu(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/x/mallory"))
	uassert.AbortsContains(t, cur, "this menu is for gno.land/r/x/victim, but gno.land/r/x/mallory is registering it", func() {
		Register(cross(cur), menuFor("gno.land/r/x/victim", "1"))
	})
	uassert.Equal(t, "", MenuOf("gno.land/r/x/victim"))
}

func TestRejectsMalformedMenu(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/x/broken"))
	uassert.AbortsContains(t, cur, "tastingroom: menu must start with", func() {
		Register(cross(cur), "hello")
	})
}

func TestVersionHistory(cur realm, t *testing.T) {
	const r = "gno.land/r/x/history"
	registerAs(cur, r, menuFor(r, "1"))
	registerAs(cur, r, menuFor(r, "1")) // same text: no new version
	uassert.Equal(t, 1, VersionsOf(r))

	registerAs(cur, r, menuFor(r, "2"))
	uassert.Equal(t, 2, VersionsOf(r))
	uassert.Equal(t, menuFor(r, "2"), MenuOf(r))

	for i := 3; i <= MaxVersions+5; i++ {
		registerAs(cur, r, menuFor(r, itoa(i)))
	}
	uassert.Equal(t, MaxVersions, VersionsOf(r))
	uassert.Equal(t, menuFor(r, itoa(MaxVersions+5)), MenuOf(r))
}

func TestRenderRealmAndAbout(cur realm, t *testing.T) {
	const r = "gno.land/r/x/shown"
	registerAs(cur, r, menuFor(r, "7"))
	page := Render("realm/" + r)
	uassert.True(t, strings.HasPrefix(page, "# gno.land/r/x/shown\n\nMenu version `7` · 1 kept · registered at block "))
	uassert.True(t, strings.Contains(page, "| `Pour` | 1 ugnot | nothing | nothing |"))
	uassert.True(t, strings.Contains(page, "[Source](/r/x/shown$source)"))

	uassert.True(t, strings.Contains(Render("realm/gno.land/r/x/none"), "No menu published."))
	uassert.True(t, strings.Contains(Render("about"), "func Menu() string { return myMenu.String() }"))
	uassert.True(t, strings.HasPrefix(Render("nope"), "# Not found"))
	uassert.True(t, strings.HasPrefix(Render("page/0"), "# Not found"))
	uassert.True(t, strings.HasPrefix(Render("page/x"), "# Not found"))
}

func TestIndexPaginates(cur realm, t *testing.T) {
	before := Count()
	for i := 0; i < PageSize+3; i++ {
		r := "gno.land/r/y/p" + itoa(100+i)
		registerAs(cur, r, menuFor(r, "1"))
	}
	total := before + PageSize + 3
	uassert.Equal(t, total, Count())

	first := Render("")
	uassert.True(t, strings.HasPrefix(first, "# The Tasting Room"))
	uassert.Equal(t, PageSize, strings.Count(first, "](:realm/"))
	uassert.True(t, strings.Contains(first, itoa(total)+" realms · page 1 of 2 · [next](:page/2)"))

	second := Render("page/2")
	uassert.Equal(t, total-PageSize, strings.Count(second, "](:realm/"))
	uassert.True(t, strings.Contains(second, "page 2 of 2 · [previous](:page/1)"))
	uassert.True(t, strings.HasPrefix(Render("page/3"), "# Not found"))
}
