import { requireRole, json, cors } from "./auth.ts";
import { encrypt, decrypt } from "./crypto.ts";

async function ptero(panelUrl: string, key: string, path: string, method = "GET", body?: any) {
  const res = await fetch(`${panelUrl.replace(/\/$/, "")}/api/application${path}`, {
    method,
    headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json", "Accept": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: any = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(data?.errors?.[0]?.detail || `Ptero ${res.status}`);
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { sb } = await requireRole(req, ["owner", "admin"]);
    const { action, panel, secret, panel_id, status } = await req.json();

    if (action === "save_panel") {
      const row: any = { ...panel };
      if (secret?.ptla_key) row.ptla_key_enc = await encrypt(secret.ptla_key);
      if (secret?.ptlc_key) row.ptlc_key_enc = await encrypt(secret.ptlc_key);
      if (panel_id) {
        const { error } = await sb.from("pterodactyl_panels").update(row).eq("id", panel_id);
        if (error) throw error;
      } else {
        const { error } = await sb.from("pterodactyl_panels").insert(row);
        if (error) throw error;
      }
      return json({ ok: true });
    }
    if (action === "test") {
      const { data: p } = await sb.from("pterodactyl_panels").select("*").eq("id", panel_id).single();
      const key = await decrypt(p.ptla_key_enc);
      const r = await ptero(p.panel_url, key, "/nodes");
      return json({ ok: true, node: r?.data?.[0]?.attributes });
    }
    if (action === "set_status") {
      await sb.from("pterodactyl_panels").update({ status }).eq("id", panel_id);
      return json({ ok: true });
    }
    if (action === "delete") {
      await sb.from("pterodactyl_panels").delete().eq("id", panel_id);
      return json({ ok: true });
    }
    if (action === "create_server") {
      const { data: p } = await sb.from("pterodactyl_panels").select("*").eq("id", panel.panel_id).single();
      const key = await decrypt(p.ptla_key_enc);
      const body = {
        name: panel.name, user: panel.user_id,
        ram: panel.ram, cpu: panel.cpu, disk: panel.disk,
        nest: p.nest_id, egg: p.egg_id,
        environment: panel.env || {},
        allocation: p.allocation_id,
      };
      const srv = await ptero(p.panel_url, key, "/servers", "POST", body);
      await sb.from("pterodactyl_servers").insert({
        user_id: panel.user_id, panel_id: p.id,
        server_id: srv.attributes?.id, identifier: srv.attributes?.identifier,
        username: panel.username, password_enc: await encrypt(panel.password || ""),
      });
      return json({ ok: true, server: srv.attributes });
    }
    if (action === "suspend_server") {
      const { data: s } = await sb.from("pterodactyl_servers").select("*, panel:pterodactyl_panels(*)").eq("id", panel_id).single();
      const key = await decrypt(s.panel.ptla_key_enc);
      await ptero(s.panel.panel_url, key, `/servers/${s.server_id}/suspend`, "POST");
      await sb.from("pterodactyl_servers").update({ status: "suspended" }).eq("id", panel_id);
      return json({ ok: true });
    }
    if (action === "unsuspend_server") {
      const { data: s } = await sb.from("pterodactyl_servers").select("*, panel:pterodactyl_panels(*)").eq("id", panel_id).single();
      const key = await decrypt(s.panel.ptla_key_enc);
      await ptero(s.panel.panel_url, key, `/servers/${s.server_id}/unsuspend`, "POST");
      await sb.from("pterodactyl_servers").update({ status: "active" }).eq("id", panel_id);
      return json({ ok: true });
    }
    if (action === "delete_server") {
      const { data: s } = await sb.from("pterodactyl_servers").select("*, panel:pterodactyl_panels(*)").eq("id", panel_id).single();
      const key = await decrypt(s.panel.ptla_key_enc);
      await ptero(s.panel.panel_url, key, `/servers/${s.server_id}`, "DELETE");
      await sb.from("pterodactyl_servers").delete().eq("id", panel_id);
      return json({ ok: true });
    }
    return json({ error: "unknown" }, 400);
  } catch (e: any) { return json({ error: e.message }, 400); }
});
