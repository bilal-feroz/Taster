// GET /api/taste?in=<base64url>&as=<g1…>&send=<coins>
// Streams NDJSON: one meta line, then every finding as the engine yields it.
import { httpRpc, jsonReplacer, ONYX, taste } from "@taster/engine";
import { fromB64url } from "@/lib/b64";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A tasting takes 2–4 s on onyx-1; the limit leaves room for a slow RPC.
export const maxDuration = 30;

const MAX_INPUT = 16 * 1024;

export async function GET(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams;
  let input: string;
  try {
    input = fromB64url(q.get("in") ?? "");
  } catch {
    return Response.json({ error: "in must be base64url" }, { status: 400 });
  }
  if (input.length > MAX_INPUT) return Response.json({ error: `input is over ${MAX_INPUT} bytes` }, { status: 413 });

  const remote = process.env.TASTER_RPC ?? ONYX.remote;
  const chainId = process.env.TASTER_CHAIN_ID ?? ONYX.chainId;
  const gnoweb = process.env.TASTER_GNOWEB ?? ONYX.gnoweb;
  const rpc = httpRpc(remote, chainId);
  const enc = new TextEncoder();
  const line = (v: unknown) => enc.encode(JSON.stringify(v, jsonReplacer) + "\n");

  const body = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      ctrl.enqueue(line({ meta: { remote, chainId, gnoweb } }));
      try {
        for await (const f of taste(input, rpc, {
          caller: q.get("as") || undefined,
          send: q.get("send") || undefined,
          gnoweb,
          tastingroom: process.env.TASTER_TASTINGROOM || (chainId === ONYX.chainId ? ONYX.tastingroom : undefined),
        })) {
          ctrl.enqueue(line(f));
        }
      } catch (e) {
        ctrl.enqueue(line({ fatal: e instanceof Error ? e.message : String(e) }));
      }
      ctrl.close();
    },
  });

  return new Response(body, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
