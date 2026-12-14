import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { db, reply, corsHeaders, requireStudioAdmin, authenticatedUser } from "../_shared/aviator-studio.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "INVALID_JSON" }, 400);
  const action = String(body.action ?? "");
  if (action === "bootstrap") {
    const user = await authenticatedUser(req);
    const bootstrapId = Deno.env.get("AVIATOR_STUDIO_BOOTSTRAP_ADMIN_USER_ID") ?? "";
    if (!user || user.id !== bootstrapId) return reply({ error: "BOOTSTRAP_NOT_AUTHORIZED" }, 403);
    const { count, error } = await db.from("aviator_studio_admins").select("user_id", { count: "exact", head: true });
    if (error || (count ?? 0) > 0) return reply({ error: "BOOTSTRAP_ALREADY_USED" }, 409);
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 5 || reason.length > 500) return reply({ error: "REASON_REQUIRED" }, 400);
    const { error: insertError } = await db.from("aviator_studio_admins").insert({
      user_id: user.id, role: "studio_super_admin",
      permissions: { manage_settings: true, manage_game_state: true, view_operations: true, view_audit: true, manage_admins: true },
      created_by: user.id, note: reason,
    });
    if (insertError) return reply({ error: "BOOTSTRAP_FAILED" }, 503);
    await db.from("aviator_studio_admin_audit").insert({
      actor_user_id: user.id, target_user_id: user.id, action: "admin_grant",
      after_state: { role: "studio_super_admin" }, reason,
    });
    return reply({ authorized: true, bootstrapped: true });
  }
  const admin = await requireStudioAdmin(req, action === "list" ? "manage_admins" : "manage_admins");
  if (!admin) return reply({ error: "STUDIO_ADMIN_PERMISSION_REQUIRED" }, 403);
  if (action === "check") return reply({ authorized: true, user_id: admin.id, role: admin.role, permissions: admin.permissions });
  if (action === "list") {
    const { data, error } = await db.from("aviator_studio_admins")
      .select("user_id,role,status,permissions,created_by,created_at,updated_at,revoked_at,note,last_authorized_at")
      .order("created_at", { ascending: false }).limit(100);
    if (error) return reply({ error: "STUDIO_ADMIN_LIST_FAILED" }, 503);
    return reply({ admins: data ?? [] });
  }
  if (action !== "grant" && action !== "revoke") return reply({ error: "UNKNOWN_ACTION" }, 400);
  const target = String(body.user_id ?? "");
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(target) ||
      reason.length < 5 || reason.length > 500) return reply({ error: "INVALID_ADMIN_REQUEST" }, 400);
  if (target === admin.id && action === "revoke") return reply({ error: "CANNOT_REVOKE_SELF" }, 400);
  if (action === "grant") {
    const role = String(body.role ?? "studio_admin");
    const allowedRoles = ["studio_admin","studio_operator","studio_auditor"];
    if (!allowedRoles.includes(role)) return reply({ error: "INVALID_ROLE" }, 400);
    const permissions = body.permissions && typeof body.permissions === "object" ? body.permissions : {};
    const { data: before } = await db.from("aviator_studio_admins").select("*").eq("user_id", target).maybeSingle();
    const { error } = await db.from("aviator_studio_admins").upsert({
      user_id: target, role, status: "active", permissions,
      created_by: admin.id, updated_at: new Date().toISOString(), revoked_at: null, note: reason,
    });
    if (error) return reply({ error: "STUDIO_ADMIN_GRANT_FAILED" }, 503);
    await db.from("aviator_studio_admin_audit").insert({
      actor_user_id: admin.id, target_user_id: target, action: before ? "permission_update" : "admin_grant",
      before_state: before, after_state: { role, permissions, status: "active" }, reason,
    });
    return reply({ updated: true });
  }
  const { data: before } = await db.from("aviator_studio_admins").select("*").eq("user_id", target).maybeSingle();
  const { error } = await db.from("aviator_studio_admins").update({
    status: "revoked", revoked_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }).eq("user_id", target);
  if (error || !before) return reply({ error: "STUDIO_ADMIN_REVOKE_FAILED" }, 503);
  await db.from("aviator_studio_admin_audit").insert({
    actor_user_id: admin.id, target_user_id: target, action: "admin_revoke",
    before_state: before, after_state: { status: "revoked" }, reason,
  });
  return reply({ updated: true });
});
