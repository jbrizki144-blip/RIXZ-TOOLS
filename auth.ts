import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export function svc() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );
}

export async function requireUser(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
  if (!token) throw new Error("Unauthorized");
  const sb = svc();
  const { data: { user }, error } = await sb.auth.getUser(token);
  if (error || !user) throw new Error("Unauthorized");
  return { user, sb };
}

export async function requireRole(req: Request, allowed: string[]) {
  const { user, sb } = await requireUser(req);
  const { data } = await sb.from("admin_roles").select("role").eq("profile_id", user.id);
  const roles = (data || []).map((x: any) => x.role);
  if (!roles.some(r => allowed.includes(r))) throw new Error("Forbidden");
  return { user, sb, roles };
}

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-dipay-signature",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
export function json(body: any, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors } });
}
