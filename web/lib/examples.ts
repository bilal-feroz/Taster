// The three one-click tastings on the landing page.
//
// The specimens live under the deployer's namespace, gno.land/r/<g1…>/specimens,
// deployed to onyx-1 on 9 Dec 2026. NEXT_PUBLIC_TASTER_NS points them at another
// deployment; set it to an empty string to show their chips disabled.
import type { TasteQuery } from "./b64";

const DEPLOYED = "g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k";
const NS = process.env.NEXT_PUBLIC_TASTER_NS ?? DEPLOYED;
/** An account that took TAVERN from the pantry and approved the specimens (gno/scripts/demo-setup.sh). */
const DEMO_CALLER = process.env.NEXT_PUBLIC_TASTER_DEMO_CALLER ?? NS;

export interface Example {
  id: string;
  label: string;
  note: string;
  query?: TasteQuery;
}

export const EXAMPLES: Example[] = [
  {
    id: "honest",
    label: "Honest pour",
    note: "specimens/honestbar: takes 1 TAVERN, as its menu says",
    query: NS ? { input: `gno.land/r/${NS}/specimens/honestbar.Pour()`, caller: DEMO_CALLER } : undefined,
  },
  {
    id: "sleight",
    label: "Sleight of hand",
    note: "specimens/sleight: its menu says 1 TAVERN; the plate disagrees",
    query: NS ? { input: `gno.land/r/${NS}/specimens/sleight.Pour()`, caller: DEMO_CALLER } : undefined,
  },
  {
    id: "real",
    label: "A real Onyx realm",
    note: "tavern/v1, a token someone else deployed: send 1 TAVERN",
    query: {
      input: 'gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1.Transfer("g1manfred47kzduec920z88wfr64ylksmdcedlf5", 1)',
      caller: "g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40",
    },
  },
];
