import { requireUser, json, cors } from "./auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { user, sb } = await requireUser(req);
    const { product_id, qty = 1 } = await req.json();
    const { data: prod } = await sb.from("products").select("*").eq("id", product_id).single();
    if (!prod || prod.status !== "active") return json({ error: "Produk tidak tersedia" }, 400);
    if (prod.stock < qty) return json({ error: "Stok kurang" }, 400);
    const total = Number(prod.price) * Number(qty);
    const { data: prof } = await sb.from("profiles").select("saldo").eq("id", user.id).single();
    if (Number(prof.saldo || 0) < total) return json({ error: "Saldo tidak cukup" }, 400);
    await sb.from("profiles").update({ saldo: Number(prof.saldo) - total }).eq("id", user.id);
    await sb.from("products").update({ stock: prod.stock - qty }).eq("id", prod.id);
    const { data: order } = await sb.from("orders").insert({ user_id: user.id, product_id: prod.id, qty, total, status: "paid", meta: { auto_delivery: prod.auto_delivery, zip_url: prod.zip_url } }).select().single();
    await sb.from("order_items").insert({ order_id: order.id, product_id: prod.id, qty, price: prod.price });
    await sb.from("transactions").insert({ user_id: user.id, type: "purchase", amount: total, ref: order.id, note: prod.name });
    await sb.from("notifications").insert({ user_id: user.id, title: "Pembelian Berhasil", message: `${prod.name} — cek Downloads Anda.` });
    return json({ ok: true, order });
  } catch (e: any) { return json({ error: e.message }, 400); }
});
