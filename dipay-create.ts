import { requireRole, requireUser, json, cors } from "./auth.ts";
import { encrypt, decrypt } from "./crypto.ts";

const BASE = "https://www.dipayuk.com/api";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { action, api_key, callback_url, sandbox, amount, order_id } = await req.json();
    if (action === "save_settings") {
      const { sb } = await requireRole(req, ["owner", "admin"]);
      const row: any = { dipay_callback_url: callback_url, dipay_sandbox: !!sandbox };
      if (api_key) row.dipay_api_key = await encrypt(api_key);
      await sb.from("payment_settings").upsert(row, { onConflict: "id" });
      return json({ ok: true });
    }
    const { user, sb } = await requireUser(req);
    const { data: cfg } = await sb.from("payment_settings").select("*").limit(1).single();
    const key = await decrypt(cfg?.dipay_api_key || "");
    if (action === "profile") {
      const res = await fetch(`${BASE}/profile`, { headers: { "x-api-key": key } });
      return json(await res.json());
    }
    if (action === "create_invoice") {
      const res = await fetch(`${BASE}/create`, {
        method: "POST",
        headers: { "x-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({ amount, ref_id: order_id || `ORD-${Date.now()}`, callback_url: cfg.dipay_callback_url }),
      });
      const d = await res.json();
      if (!res.ok) return json({ error: d?.message || "dipay error" }, 400);
      await sb.from("payments").insert({ user_id: user.id, order_id: order_id || null, invoice_id: d.invoice_id || d.id, amount, status: "pending", raw: d });
      return json({ ok: true, invoice: d });
    }
    return json({ error: "unknown action" }, 400);
  } catch (e: any) { return json({ error: e.message }, 400); }
});
