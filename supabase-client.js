// ✅ SUDAH DIISI dengan kredensial project Anda
export const SUPABASE_URL = "https://poaqmhhjnkhqllzsnvat.supabase.co";
export const SUPABASE_ANON = "sb_publishable_48GT1WONeTI_I6i4XDaQZg_nbv3E2z8";

export async function supa(path, { method = "GET", body = null, token = null, headers = {} } = {}) {
  const auth = token || localStorage.getItem("sb_token");
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    method,
    headers: {
      "apikey": SUPABASE_ANON,
      "Content-Type": "application/json",
      ...(auth ? { "Authorization": `Bearer ${auth}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    console.error("[supa error]", res.status, data);
    throw new Error(data?.message || data?.error_description || data?.msg || `HTTP ${res.status}`);
  }
  return data;
}

export async function edge(name, { body = null, token = null } = {}) {
  const auth = token || localStorage.getItem("sb_token");
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      "apikey": SUPABASE_ANON,
      "Content-Type": "application/json",
      ...(auth ? { "Authorization": `Bearer ${auth}` } : {}),
    },
    body: body ? JSON.stringify(body) : "{}",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    console.error("[edge error]", name, res.status, data);
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}
