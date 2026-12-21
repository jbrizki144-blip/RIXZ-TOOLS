import { requireRole, json, cors } from "./auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { sb } = await requireRole(req, ["owner", "admin"]);
    const { action, ...p } = await req.json();
    if (action === "create") {
      const { data, error } = await sb.from("products").insert(p).select().single();
      if (error) throw error; return json({ ok: true, product: data });
    }
    if (action === "update") {
      const { id, ...body } = p;
      const { error } = await sb.from("products").update(body).eq("id", id);
      if (error) throw error; return json({ ok: true });
    }
    if (action === "delete") {
      await sb.from("products").delete().eq("id", p.id); return json({ ok: true });
    }
    return json({ error: "unknown" }, 400);
  } catch (e: any) { return json({ error: e.message }, 400); }
});
