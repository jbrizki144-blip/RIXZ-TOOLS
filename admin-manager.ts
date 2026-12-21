import { requireRole, json, cors } from "./auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { user, sb } = await requireRole(req, ["owner", "admin"]);
    const { action, ...p } = await req.json();

    if (action === "add_saldo") {
      const { data: prof } = await sb.from("profiles").select("saldo").eq("id", p.user_id).single();
      await sb.from("profiles").update({ saldo: Number(prof.saldo || 0) + Number(p.amount) }).eq("id", p.user_id);
      await sb.from("transactions").insert({ user_id: p.user_id, type: "topup", amount: p.amount, note: `admin:${user.id}` });
      return json({ ok: true });
    }
    if (action === "less_saldo") {
      const { data: prof } = await sb.from("profiles").select("saldo").eq("id", p.user_id).single();
      const cur = Number(prof?.saldo || 0);
      if (cur < Number(p.amount)) return json({ error: "Saldo kurang" }, 400);
      await sb.from("profiles").update({ saldo: cur - Number(p.amount) }).eq("id", p.user_id);
      await sb.from("transactions").insert({ user_id: p.user_id, type: "withdraw", amount: p.amount, note: `admin:${user.id}` });
      return json({ ok: true });
    }
    if (action === "ban_user") {
      await sb.from("profiles").update({ banned: !!p.banned }).eq("id", p.user_id);
      return json({ ok: true });
    }
    if (action === "set_role") {
      const { data: prof } = await sb.from("profiles").select("id").eq("email", p.email).single();
      if (!prof) return json({ error: "User tidak ditemukan" }, 404);
      await sb.from("admin_roles").upsert({ profile_id: prof.id, role: p.role });
      return json({ ok: true });
    }
    if (action === "revoke_role") {
      await sb.from("admin_roles").delete().eq("id", p.id);
      return json({ ok: true });
    }
    return json({ error: "unknown action" }, 400);
  } catch (e: any) { return json({ error: e.message }, 400); }
});
