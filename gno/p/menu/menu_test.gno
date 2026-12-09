package menu

import (
	"strings"
	"testing"

	"gno.land/p/nt/uassert/v0"
	"gno.land/p/nt/urequire/v0"
)

const (
	bar    = "gno.land/r/taster/specimens/honestbar"
	pantry = "gno.land/r/taster/specimens/pantry"
)

func barMenu() *Menu {
	return New(bar, "1").
		Dish("Pour").Spends(pantry, 1).Calls(pantry).Note("Takes one TAVERN and pours one drink.").Done().
		Dish("Drinks").Done().
		Build()
}

const barText = `menu v1
realm gno.land/r/taster/specimens/honestbar
version 1
dish Pour
  spend gno.land/r/taster/specimens/pantry 1
  call gno.land/r/taster/specimens/pantry
  note Takes one TAVERN and pours one drink.
dish Drinks
`

func TestStringIsCanonical(t *testing.T) {
	uassert.Equal(t, barText, barMenu().String())
}

func TestParseRoundTrip(t *testing.T) {
	m, err := Parse(barText)
	urequire.NoError(t, err)
	uassert.Equal(t, barText, m.String())
	uassert.Equal(t, bar, m.Realm)
	uassert.Equal(t, 2, len(m.Dishes))
	max, ok := m.Dish("Pour").Max(pantry)
	uassert.True(t, ok)
	uassert.Equal(t, int64(1), max)
	uassert.True(t, m.Dish("Pour").MayCall(pantry))
	uassert.False(t, m.Dish("Drinks").MayCall(pantry))
	uassert.True(t, m.Dish("Nope") == nil)
}

func TestParseWithoutTrailingNewline(t *testing.T) {
	m, err := Parse(strings.TrimRight(barText, "\n"))
	urequire.NoError(t, err)
	uassert.Equal(t, barText, m.String())
}

func TestEmptyMenu(t *testing.T) {
	m := New(bar, "0").Build()
	uassert.Equal(t, "menu v1\nrealm "+bar+"\nversion 0\n", m.String())
	back, err := Parse(m.String())
	urequire.NoError(t, err)
	uassert.Equal(t, 0, len(back.Dishes))
	uassert.True(t, strings.Contains(m.Render(), "declares no dishes"))
	// Every call on an empty menu is an unknown dish.
	got := Compare(m, Observed{Func: "Pour"})
	uassert.Equal(t, 1, len(got))
	uassert.Equal(t, UnknownDish, got[0].Kind)
}

func TestParseRejectsMalformedInput(t *testing.T) {
	cases := []struct{ name, text, want string }{
		{"empty", "", "must start with"},
		{"wrong header", "menu v2\nrealm " + bar + "\nversion 1\n", "must start with"},
		{"realm not a realm", "menu v1\nrealm gno.land/p/x/y\nversion 1\n", "must be a realm path"},
		{"realm out of place", "menu v1\nversion 1\nrealm " + bar + "\n", "version must be line 3"},
		{"missing value", "menu v1\nrealm " + bar + "\nversion 1\ndish\n", "expected"},
		{"unknown key", "menu v1\nrealm " + bar + "\nversion 1\nflavour sweet\n", "unknown key"},
		{"spend before dish", "menu v1\nrealm " + bar + "\nversion 1\n  spend ugnot 1\n", "before any dish"},
		{"unindented spend", "menu v1\nrealm " + bar + "\nversion 1\ndish Pour\nspend ugnot 1\n", "wrong indentation"},
		{"negative spend", "menu v1\nrealm " + bar + "\nversion 1\ndish Pour\n  spend ugnot -1\n", "non-negative"},
		{"spend no amount", "menu v1\nrealm " + bar + "\nversion 1\ndish Pour\n  spend ugnot\n", "non-negative"},
		{"duplicate dish", "menu v1\nrealm " + bar + "\nversion 1\ndish Pour\ndish Pour\n", "declared twice"},
		{"duplicate spend", "menu v1\nrealm " + bar + "\nversion 1\ndish Pour\n  spend ugnot 1\n  spend ugnot 2\n", "twice"},
		{"duplicate call", "menu v1\nrealm " + bar + "\nversion 1\ndish Pour\n  call " + pantry + "\n  call " + pantry + "\n", "twice"},
		{"two notes", "menu v1\nrealm " + bar + "\nversion 1\ndish Pour\n  note a\n  note b\n", "two notes"},
		{"bad func name", "menu v1\nrealm " + bar + "\nversion 1\ndish Po\tur\n", "must be a function name"},
	}
	for _, c := range cases {
		_, err := Parse(c.text)
		if err == nil {
			t.Errorf("%s: expected an error", c.name)
			continue
		}
		if !strings.Contains(err.Error(), c.want) {
			t.Errorf("%s: error %q does not contain %q", c.name, err.Error(), c.want)
		}
	}
}

func TestBuildPanicsOnInvalidMenu(t *testing.T) {
	uassert.PanicsContains(t, nil, "must be a realm path", func() {
		New("not-a-realm", "1").Build()
	})
	uassert.PanicsContains(t, nil, "non-negative", func() {
		New(bar, "1").Dish("Pour").Spends("ugnot", -5).Done().Build()
	})
}

func TestMaxSizes(t *testing.T) {
	b := New(bar, "1")
	for i := 0; i < MaxDishes; i++ {
		db := b.Dish("F" + strings.Repeat("x", i))
		for j := 0; j < MaxLimits; j++ {
			db.Spends("asset"+string(rune('a'+j)), int64(j))
		}
		for j := 0; j < MaxCalls; j++ {
			db.Calls("gno.land/r/x/c" + string(rune('a'+j)))
		}
		db.Note(strings.Repeat("n", MaxNoteLen)).Done()
	}
	m := b.Build()
	back, err := Parse(m.String())
	urequire.NoError(t, err)
	uassert.Equal(t, MaxDishes, len(back.Dishes))

	// One more dish, limit, call or note byte is refused.
	uassert.PanicsContains(t, nil, "more than", func() { b.Dish("Extra").Done().Build() })
	uassert.PanicsContains(t, nil, "more than", func() {
		db := New(bar, "1").Dish("Pour")
		for j := 0; j <= MaxLimits; j++ {
			db.Spends("asset"+string(rune('a'+j)), 1)
		}
		db.Done().Build()
	})
	uassert.PanicsContains(t, nil, "more than", func() {
		db := New(bar, "1").Dish("Pour")
		for j := 0; j <= MaxCalls; j++ {
			db.Calls("gno.land/r/x/c" + string(rune('a'+j)))
		}
		db.Done().Build()
	})
	uassert.PanicsContains(t, nil, "one line of at most", func() {
		New(bar, "1").Dish("Pour").Note(strings.Repeat("n", MaxNoteLen+1)).Done().Build()
	})
	_, err = Parse(strings.Repeat("x", MaxTextLen+1))
	uassert.ErrorContains(t, err, "the limit is")
}

func TestCompareEachKind(t *testing.T) {
	m := barMenu()

	uassert.Equal(t, 0, len(Compare(m, Observed{Func: "Pour", Spent: []Limit{{pantry, 1}}, Called: []string{pantry}})))

	got := Compare(m, Observed{Func: "Pour", Spent: []Limit{{pantry, 25}}})
	urequire.Equal(t, 1, len(got))
	uassert.Equal(t, "OVERSPEND|Pour takes 25 "+pantry+"; the menu allows 1", got[0].String())

	got = Compare(m, Observed{Func: "Pour", Spent: []Limit{{"ugnot", 10}}})
	urequire.Equal(t, 1, len(got))
	uassert.Equal(t, "OVERSPEND|Pour takes 10 ugnot; the menu declares none", got[0].String())

	got = Compare(m, Observed{Func: "Pour", Called: []string{pantry, "gno.land/r/taster/specimens/backroom"}})
	urequire.Equal(t, 1, len(got))
	uassert.Equal(t, UndeclaredCall, got[0].Kind)

	got = Compare(m, Observed{Func: "Steal"})
	urequire.Equal(t, 1, len(got))
	uassert.Equal(t, "UNKNOWN_DISH|Steal is not on the menu", got[0].String())

	// Calling back into the menu's own realm is always declared.
	uassert.Equal(t, 0, len(Compare(m, Observed{Func: "Drinks", Called: []string{bar}})))
}

func TestRender(t *testing.T) {
	want := "| Dish | Most it can take | Realms it calls | Note |\n" +
		"| --- | --- | --- | --- |\n" +
		"| `Pour` | 1 " + pantry + " | " + pantry + " | Takes one TAVERN and pours one drink. |\n" +
		"| `Drinks` | nothing | nothing | nothing |\n"
	uassert.Equal(t, want, barMenu().Render())
	m := New(bar, "1").Dish("Pipe").Note("a | b `c`").Done().Build()
	uassert.True(t, strings.Contains(m.Render(), "a \\| b 'c'"))
}
