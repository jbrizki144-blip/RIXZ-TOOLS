import { supa } from "./supabase-client.js";

export const rupiah = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");
export const formatDate = (d) => new Date(d).toLocaleString("id-ID");

export async function loadAll(table, opts = {}) {
  const { order = "created_at.desc", limit = 100 } = opts;
  return await supa(`/rest/v1/${table}?select=*&order=${order}&limit=${limit}`);
}
export async function confirmDelete(msg = "Yakin ingin menghapus?") {
  return confirm(msg);
}
