// Stage 6: read the called realm's menu (its Menu() function, or the Tasting
// Room's copy) and compare the plate against it.
import { compare, findDish, MenuError, parseMenu } from "./menu.js";
import { qeval } from "./qeval.js";
import type { Evidence, MenuData, Rpc } from "./types.js";

export interface ReadMenu {
  text?: string;
  source?: "Menu()" | "tastingroom";
  /** Set when a menu exists but does not parse. */
  invalid?: string;
  evidence: Evidence[];
}

export async function readMenu(rpc: Rpc, pkgPath: string, tastingroom?: string): Promise<ReadMenu> {
  const evidence: Evidence[] = [];
  const own = await qeval(rpc, pkgPath, "Menu()");
  evidence.push(own.evidence);
  if (own.ok && own.type === "string" && own.value !== "") return { text: own.value, source: "Menu()", evidence };
  if (tastingroom) {
    const listed = await qeval(rpc, tastingroom, `MenuOf(${JSON.stringify(pkgPath)})`);
    evidence.push(listed.evidence);
    if (listed.ok && listed.type === "string" && listed.value !== "") return { text: listed.value, source: "tastingroom", evidence };
  }
  return { evidence };
}

export function menuData(
  realm: string,
  read: ReadMenu,
  observed: { func: string; spent: { asset: string; max: bigint }[]; called: string[] },
): MenuData & { invalid?: string } {
  if (!read.text || !read.source) return { published: false, realm };
  let menu;
  try {
    menu = parseMenu(read.text);
  } catch (e) {
    if (e instanceof MenuError) return { published: false, realm, invalid: e.message };
    throw e;
  }
  if (menu.realm !== realm) {
    return { published: false, realm, invalid: `the menu is for ${menu.realm}, not ${realm}` };
  }
  const dish = findDish(menu, observed.func);
  return {
    published: true,
    realm,
    version: menu.version,
    text: read.text,
    source: read.source,
    ...(dish ? { dish: { func: dish.func, maxSpend: dish.maxSpend, calls: dish.calls, note: dish.note } } : {}),
    mismatches: compare(menu, observed),
  };
}
