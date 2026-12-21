import { svc, json, cors } from "./auth.ts";
import { hmacSha256Hex, decrypt } from "./crypto.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const raw = await req.text();
    const sig = req.headers.get("x-dipay-signature") || "";
    const sb = svc();
    const { data: cfg } = await sb.from("payment_settings").select("*").limit(1).single();
    const secret = await decrypt(cfg.dipay_api_key);
    const expect = await hmacSha256Hex(secret, raw);
    if (sig.toLowerCase() !== expect.toLowerCase()) return json({ error: "invalid signature" }, 401);
    const evt = JSON.parse(raw);
    const event_id = evt.event_id || evt.id || crypto.randomUUID();
    const { data: exist } = await sb.from("webhook_events").select("*").eq("event_id", event_id).maybeSingle();
    if (exist?.processed) return json({ ok: true, duplicate: true });
    await sb.from("webhook_events").upsert({ event_id, provider: "dipay", raw: evt });
    const invoiceId = evt.invoice_id || evt.data?.invoice_id;
    const status = (evt.status || evt.data?.status || "").toLowerCase();
    const { data: pay } = await sb.from("payments").select("*").eq("invoice_id", invoiceId).single();
    if (!pay) return json({ ok: true });
    if (status === "paid" || status === "success" || status === "completed") {
      if (pay.status !== "paid") {
        await sb.from("payments").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", pay.id);
        const { data: prof } = await sb.from("profiles").select("saldo").eq("id", pay.user_id).single();
        await sb.from("profiles").update({ saldo: Number(prof.saldo || 0) + Number(pay.amount) }).eq("id", pay.user_id);
        await sb.from("transactions").insert({ user_id: pay.user_id, type: "deposit", amount: pay.amount, ref: invoiceId, note: "dipay webhook" });
        await sb.from("notifications").insert({ user_id: pay.user_id, title: "Pembayaran Sukses", message: `Invoice ${invoiceId} sebesar Rp ${pay.amount} berhasil.` });
      }
    } else if (["expired", "failed", "cancel"].includes(status)) {
      await sb.from("payments").update({ status }).eq("id", pay.id);
    }
    await sb.from("webhook_events").update({ processed: true }).eq("event_id", event_id);
    return json({ ok: true });
  } catch (e: any) { return json({ error: e.message }, 400); }
});
