import { requireRole, json, cors } from "./auth.ts";
import { encrypt, decrypt } from "./crypto.ts";

async function doApi(token: string, path: string, method = "GET", body?: any) {
  const res = await fetch(`https://api.digitalocean.com/v2${path}`, {
    method, headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await res.json().catch(() => null);
  if (!res.ok) throw new Error(d?.message || `DO ${res.status}`);
  return d;
}
async function linodeApi(token: string, path: string, method = "GET", body?: any) {
  const res = await fetch(`https://api.linode.com/v4${path}`, {
    method, headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await res.json().catch(() => null);
  if (!res.ok) throw new Error(d?.errors?.[0]?.reason || `Linode ${res.status}`);
  return d;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { sb } = await requireRole(req, ["owner", "admin"]);
    const { action, provider, config, secret, instance_id, plan_id } = await req.json();

    if (action === "save_provider") {
      const row: any = { provider, ...(config || {}) };
      if (secret?.api_token) row.api_token_enc = await encrypt(secret.api_token);
      const { error } = await sb.from("vps_providers").upsert(row, { onConflict: "provider" });
      if (error) throw error;
      return json({ ok: true });
    }
    if (action === "test") {
      const { data: p } = await sb.from("vps_providers").select("*").eq("provider", provider).single();
      const token = await decrypt(p.api_token_enc);
      if (provider === "digitalocean") await doApi(token, "/account");
      else await linodeApi(token, "/account");
      return json({ ok: true });
    }
    if (action === "create_vps") {
      const { data: plan } = await sb.from("vps_plans").select("*").eq("id", plan_id).single();
      const { data: p } = await sb.from("vps_providers").select("*").eq("provider", plan.provider).single();
      const token = await decrypt(p.api_token_enc);
      let droplet: any;
      if (plan.provider === "digitalocean") {
        droplet = await doApi(token, "/droplets", "POST", { name: `rixz-${Date.now()}`, region: plan.region, size: plan.size, image: plan.os });
        await sb.from("vps_instances").insert({ user_id: instance_id, plan_id: plan.id, provider: "digitalocean", droplet_id: String(droplet.droplet.id), region: plan.region, os: plan.os, ram: plan.ram, cpu: plan.cpu, disk: plan.storage, status: "active" });
      } else {
        droplet = await linodeApi(token, "/linode/instances", "POST", { region: plan.region, type: plan.size, image: plan.os, label: `rixz-${Date.now()}`, root_pass: crypto.randomUUID() });
        await sb.from("vps_instances").insert({ user_id: instance_id, plan_id: plan.id, provider: "linode", droplet_id: String(droplet.id), region: plan.region, os: plan.os, ram: plan.ram, cpu: plan.cpu, disk: plan.storage, status: "active" });
      }
      return json({ ok: true, instance: droplet });
    }
    if (action === "get_ip") {
      const { data: inst } = await sb.from("vps_instances").select("*, provider_info:vps_providers(*)").eq("id", instance_id).single();
      const { data: p } = await sb.from("vps_providers").select("*").eq("provider", inst.provider).single();
      const token = await decrypt(p.api_token_enc);
      let ip = null;
      if (inst.provider === "digitalocean") {
        const d = await doApi(token, `/droplets/${inst.droplet_id}`);
        ip = d.droplet?.networks?.v4?.find((n: any) => n.type === "public")?.ip_address;
      } else {
        const d = await linodeApi(token, `/linode/instances/${inst.droplet_id}`);
        ip = d.ipv4?.[0];
      }
      await sb.from("vps_instances").update({ ip_address: ip }).eq("id", instance_id);
      return json({ ok: true, ip });
    }
    if (action === "restart_vps") {
      const { data: inst } = await sb.from("vps_instances").select("*").eq("id", instance_id).single();
      const { data: p } = await sb.from("vps_providers").select("*").eq("provider", inst.provider).single();
      const token = await decrypt(p.api_token_enc);
      if (inst.provider === "digitalocean") await doApi(token, `/droplets/${inst.droplet_id}/actions`, "POST", { type: "reboot" });
      else await linodeApi(token, `/linode/instances/${inst.droplet_id}/reboot`, "POST");
      return json({ ok: true });
    }
    if (action === "power_off") {
      const { data: inst } = await sb.from("vps_instances").select("*").eq("id", instance_id).single();
      const { data: p } = await sb.from("vps_providers").select("*").eq("provider", inst.provider).single();
      const token = await decrypt(p.api_token_enc);
      if (inst.provider === "digitalocean") await doApi(token, `/droplets/${inst.droplet_id}/actions`, "POST", { type: "power_off" });
      else await linodeApi(token, `/linode/instances/${inst.droplet_id}/shutdown`, "POST");
      await sb.from("vps_instances").update({ status: "off" }).eq("id", instance_id);
      return json({ ok: true });
    }
    if (action === "power_on") {
      const { data: inst } = await sb.from("vps_instances").select("*").eq("id", instance_id).single();
      const { data: p } = await sb.from("vps_providers").select("*").eq("provider", inst.provider).single();
      const token = await decrypt(p.api_token_enc);
      if (inst.provider === "digitalocean") await doApi(token, `/droplets/${inst.droplet_id}/actions`, "POST", { type: "power_on" });
      else await linodeApi(token, `/linode/instances/${inst.droplet_id}/boot`, "POST");
      await sb.from("vps_instances").update({ status: "active" }).eq("id", instance_id);
      return json({ ok: true });
    }
    if (action === "rebuild_vps") {
      const { data: inst } = await sb.from("vps_instances").select("*").eq("id", instance_id).single();
      const { data: p } = await sb.from("vps_providers").select("*").eq("provider", inst.provider).single();
      const token = await decrypt(p.api_token_enc);
      if (inst.provider === "digitalocean") await doApi(token, `/droplets/${inst.droplet_id}/actions`, "POST", { type: "rebuild", image: inst.os });
      else await linodeApi(token, `/linode/instances/${inst.droplet_id}/rebuild`, "POST", { image: inst.os, root_pass: crypto.randomUUID() });
      return json({ ok: true });
    }
    if (action === "delete_vps") {
      const { data: inst } = await sb.from("vps_instances").select("*").eq("id", instance_id).single();
      const { data: p } = await sb.from("vps_providers").select("*").eq("provider", inst.provider).single();
      const token = await decrypt(p.api_token_enc);
      if (inst.provider === "digitalocean") await doApi(token, `/droplets/${inst.droplet_id}`, "DELETE");
      else await linodeApi(token, `/linode/instances/${inst.droplet_id}`, "DELETE");
      await sb.from("vps_instances").update({ status: "deleted" }).eq("id", instance_id);
      return json({ ok: true });
    }
    return json({ error: "unknown action" }, 400);
  } catch (e: any) { return json({ error: e.message }, 400); }
});
