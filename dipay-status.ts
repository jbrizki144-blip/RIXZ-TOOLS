import { requireUser, json, cors } from "./auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { sb } = await requireUser(req);
    const { invoice_id } = await req.json();
    const { data: pay } = await sb.from("payments").select("*").eq("invoice_id", invoice_id).single();
    if (!pay) return json({ error: "not found" }, 404);
    return json({ ok: true, payment: pay });
  } catch (e: any) { return json({ error: e.message }, 400); }
});
