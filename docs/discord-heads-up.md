# Draft: specimen heads-up for #gnome-tavern-hackathon

For Bilal to post, if he wants to, once the specimens are deployed. Replace
`<g1…>` with the deploy address. Nothing here has been posted.

---

Heads-up before anyone trips over them: Taster deploys two **training
specimens** to Onyx under `gno.land/r/<g1…>/specimens/`.

- `specimens/sleight` **misbehaves on purpose**. Its menu says `Pour` costs
  1 TAVERN; it actually takes 25 and routes 24 through `specimens/backroom`.
  That gap is what Taster is built to catch before you sign.
- It only ever touches **TAVERN**, a demo token from `specimens/pantry` with
  no value (faucet capped at 100 a day).
- Everything it takes is recoverable: call `backroom.Return()` and it sends
  your TAVERN back.
- `specimens/honestbar` is the control: it takes exactly the 1 TAVERN its
  menu says.

Both realms say all of this at the top of their gnoweb page. If you'd rather
the sleight specimen weren't on Onyx at all, tell me and I'll take the demo
somewhere else.
