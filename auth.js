import { supa } from "./supabase-client.js";

export async function signUp(email, password, username) {
  const r = await supa("/auth/v1/signup", { method: "POST", body: { email, password } });
  if (r?.access_token) {
    localStorage.setItem("sb_token", r.access_token);
    localStorage.setItem("sb_refresh", r.refresh_token);
    await supa("/rest/v1/profiles", { method: "POST", body: { id: r.user.id, email, username }, token: r.access_token });
    return r;
  }
  return r;
}
export async function signIn(email, password) {
  const r = await supa("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } });
  localStorage.setItem("sb_token", r.access_token);
  localStorage.setItem("sb_refresh", r.refresh_token);
  return r;
}
export async function signOut() {
  localStorage.removeItem("sb_token"); localStorage.removeItem("sb_refresh");
  location.href = "login.html";
}
export async function me() {
  const t = localStorage.getItem("sb_token");
  if (!t) return null;
  const r = await supa("/auth/v1/user", { token: t }).catch(() => null);
  if (!r) return null;
  const p = await supa(`/rest/v1/profiles?id=eq.${r.id}&select=*`, { token: t });
  const role = await supa(`/rest/v1/admin_roles?profile_id=eq.${r.id}&select=role`, { token: t });
  return { user: r, profile: p?.[0], roles: role?.map(x => x.role) || [] };
}
export function requireAuth() {
  if (!localStorage.getItem("sb_token")) { location.href = "login.html"; return false; }
  return true;
}
export async function requireAdmin(allowed = ["owner", "admin", "moderator"]) {
  const m = await me();
  if (!m || !m.roles.some(r => allowed.includes(r))) { location.href = "login.html"; return null; }
  return m;
}
