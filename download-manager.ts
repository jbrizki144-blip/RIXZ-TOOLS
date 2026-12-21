import { requireUser, json, cors } from "./auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { user, sb } = await requireUser(req);
    const { order_id } = await req.json();
    const { data: order } = await sb.from("orders").select("*, products(*)").eq("id", order_id).eq("user_id", user.id).eq("status", "paid").single();
    if (!order) return json({ error: "Order tidak ditemukan" }, 404);
    const zipUrl = order.products?.zip_url || order.meta?.zip_url;
    let signed = null;
    if (zipUrl && zipUrl.includes("storage")) {
      const path = zipUrl.split("/").slice(-2).join("/");
      const { data } = await sb.storage.from("products").createSignedUrl(path, 300);
      signed = data?.signedUrl;
    } else {
      signed = zipUrl;
    }
    return json({ ok: true, url: signed });
  } catch (e: any) { return json({ error: e.message }, 400); }
});
