import type { Metadata } from "next";
import Link from "next/link";
import { Tasting } from "@/components/Tasting";
import { fromB64url } from "@/lib/b64";

export const metadata: Metadata = { title: "Taster · tasting" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function TastingPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) || undefined;
  let input: string | undefined;
  try {
    input = one("in") ? fromB64url(one("in")!) : undefined;
  } catch {
    input = undefined;
  }
  if (!input) {
    return (
      <p>
        This link has nothing to taste. <Link href="/">Paste a transaction</Link>.
      </p>
    );
  }
  return <Tasting query={{ input, caller: one("as"), send: one("send") }} />;
}
