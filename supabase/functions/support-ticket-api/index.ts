import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set(["https://rasedulinfinix100-afk.github.io", "http://localhost:3000", "http://localhost:3001"]);
const cors = (origin: string | null) => ({
  ...(origin && allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" } : {}),
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
});
const reply = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), { status, headers: cors(origin) });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const categories = ["account", "deposit", "withdrawal", "game", "bonus", "technical", "other"];
const statuses = ["submitted", "under_review", "waiting_for_user", "resolved", "closed"];
const priorities = ["low", "normal", "high", "urgent"];

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405, origin);
  const url = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return reply({ error: "Support service is not configured" }, 503, origin);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply({ error: "Sign in required" }, 401, origin);
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await auth.auth.getUser(authorization.slice(7));
  if (authError || !user) return reply({ error: "Your session is invalid. Please sign in again." }, 401, origin);
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    const adminRoles = async () => {
      const [{ data: d, error: de }, { data: w, error: we }] = await Promise.all([
        db.from("deposit_admin_roles").select("user_id").eq("user_id", user.id).eq("role", "main_admin").eq("is_active", true).maybeSingle(),
        db.from("withdrawal_admin_roles").select("user_id").eq("user_id", user.id).eq("role", "main_admin").eq("is_active", true).maybeSingle(),
      ]);
      if (de || we) throw new Error("Could not verify Main Admin permissions");
      return !!d && !!w;
    };
    const requireAdmin = async () => {
      if (!(await adminRoles())) throw new Error("FORBIDDEN: Main Admin access required");
    };
    const notify = async (recipient: string, title: string, message: string, sourceEventKey: string) => {
      const { error } = await db.from("notifications").insert({
        recipient_user_id: recipient, notification_type: "system", title, message,
        action_url: null, source_type: "support", source_event_key: sourceEventKey, created_by: user.id,
      });
      if (error) console.error("support notification insert failed:", error.message);
    };
    const notifyAdmins = async (title: string, message: string, key: string) => {
      const [{ data: d }, { data: w }] = await Promise.all([
        db.from("deposit_admin_roles").select("user_id").eq("role", "main_admin").eq("is_active", true),
        db.from("withdrawal_admin_roles").select("user_id").eq("role", "main_admin").eq("is_active", true),
      ]);
      const ids = [...new Set([...(d ?? []), ...(w ?? [])].map((x: any) => x.user_id))];
      for (const id of ids) await notify(id, title, message, key + ":" + id);
    };
    const ticketQuery = () => db.from("support_tickets").select("*");
    const loadTicket = async (id: string) => {
      if (!uuid.test(id)) throw new Error("Invalid ticket");
      const { data, error } = await ticketQuery().eq("id", id).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Ticket not found");
      return data;
    };

    if (action === "player_profile") {
      const { data: profile, error } = await db.from("profiles").select("game_id,phone,email").eq("id", user.id).maybeSingle();
      if (error || !profile) throw new Error("Your account profile could not be verified");
      return reply({ profile: { game_id: profile.game_id, phone: profile.phone, email: profile.email || user.email || null } }, 200, origin);
    }
    if (action === "player_list") {
      const { data, error } = await ticketQuery().eq("user_id", user.id).order("updated_at", { ascending: false }).limit(100);
      if (error) throw error;
      return reply({ tickets: data ?? [] }, 200, origin);
    }
    if (action === "player_create") {
      const category = String(body.category ?? ""), subject = String(body.subject ?? "").trim(), message = String(body.message ?? "").trim();
      if (!categories.includes(category) || subject.length < 4 || subject.length > 140 || message.length < 10 || message.length > 5000)
        return reply({ error: "Please check the category, subject and message. Message must be at least 10 characters." }, 400, origin);
      const { data: profile, error: profileError } = await db.from("profiles").select("game_id,phone,email").eq("id", user.id).maybeSingle();
      if (profileError || !profile?.game_id) throw new Error("Your account profile could not be verified");
      const ticketId = `SUP-${new Date().toISOString().slice(0,10).replaceAll("-","")}-${crypto.randomUUID().slice(0,6).toUpperCase()}`;
      const { data: ticket, error } = await db.from("support_tickets").insert({
        ticket_id: ticketId, user_id: user.id, game_id: profile.game_id,
        user_email: profile.email || user.email || null, user_phone: profile.phone || null,
        category, subject, status: "submitted", priority: "normal",
      }).select("*").single();
      if (error) throw error;
      const { error: messageError } = await db.from("support_messages").insert({ ticket_id: ticket.id, sender_user_id: user.id, sender_role: "user", message });
      if (messageError) { await db.from("support_tickets").delete().eq("id", ticket.id); throw messageError; }
      await db.from("support_ticket_events").insert({ ticket_id: ticket.id, actor_user_id: user.id, actor_role: "user", event_type: "ticket_created", new_value: "submitted" });
      await notifyAdmins("New Support Ticket", `${ticketId} · ${profile.game_id} · ${subject}`, `support:new:${ticket.id}`);
      return reply({ ticket }, 201, origin);
    }
    if (action === "player_messages" || action === "player_reply") {
      const ticket = await loadTicket(String(body.ticket_id ?? ""));
      if (ticket.user_id !== user.id) return reply({ error: "Ticket not found" }, 404, origin);
      if (action === "player_messages") {
        const { data, error } = await db.from("support_messages").select("id,sender_role,message,created_at").eq("ticket_id", ticket.id).order("created_at", { ascending: true });
        if (error) throw error;
        return reply({ ticket, messages: data ?? [] }, 200, origin);
      }
      const message = String(body.message ?? "").trim();
      if (ticket.status === "closed") return reply({ error: "This ticket is closed and cannot receive more replies." }, 409, origin);
      if (message.length < 1 || message.length > 5000) return reply({ error: "Message must be between 1 and 5000 characters." }, 400, origin);
      const { error } = await db.from("support_messages").insert({ ticket_id: ticket.id, sender_user_id: user.id, sender_role: "user", message });
      if (error) throw error;
      const nextStatus = ticket.status === "resolved" || ticket.status === "waiting_for_user" ? "under_review" : ticket.status;
      await db.from("support_tickets").update({ status: nextStatus, last_message_at: new Date().toISOString(), updated_at: new Date().toISOString(), resolved_at: nextStatus === "under_review" ? null : ticket.resolved_at }).eq("id", ticket.id);
      await db.from("support_ticket_events").insert({ ticket_id: ticket.id, actor_user_id: user.id, actor_role: "user", event_type: "user_reply", old_value: ticket.status, new_value: nextStatus });
      if (ticket.assigned_admin) await notify(ticket.assigned_admin, "User replied to Support Ticket", `${ticket.ticket_id} · ${ticket.game_id}`, `support:user-reply:${ticket.id}:${Date.now()}`);
      else await notifyAdmins("User replied to Support Ticket", `${ticket.ticket_id} · ${ticket.game_id}`, `support:user-reply:${ticket.id}:${Date.now()}`);
      return reply({ sent: true, status: nextStatus }, 200, origin);
    }

    if (action.startsWith("admin_")) {
      await requireAdmin();
      if (action === "admin_list") {
        let q = ticketQuery().order("updated_at", { ascending: false }).limit(250);
        if (statuses.includes(String(body.status ?? ""))) q = q.eq("status", String(body.status));
        if (categories.includes(String(body.category ?? ""))) q = q.eq("category", String(body.category));
        const search = String(body.search ?? "").trim().slice(0, 100);
        if (search) {
          const term = search.replace(/[,%()]/g, "");
          q = q.or(`ticket_id.ilike.%${term}%,game_id.ilike.%${term}%`);
        }
        const { data, error } = await q;
        if (error) throw error;
        return reply({ tickets: data ?? [] }, 200, origin);
      }
      if (action === "admin_detail") {
        const ticket = await loadTicket(String(body.ticket_id ?? ""));
        const [{ data: messages, error: me }, { data: events, error: ee }] = await Promise.all([
          db.from("support_messages").select("id,sender_user_id,sender_role,message,created_at").eq("ticket_id", ticket.id).order("created_at", { ascending: true }),
          db.from("support_ticket_events").select("id,actor_role,event_type,old_value,new_value,note,created_at").eq("ticket_id", ticket.id).order("created_at", { ascending: false }).limit(100),
        ]);
        if (me || ee) throw me || ee;
        return reply({ ticket, messages: messages ?? [], events: events ?? [] }, 200, origin);
      }
      if (action === "admin_reply") {
        const ticket = await loadTicket(String(body.ticket_id ?? ""));
        const message = String(body.message ?? "").trim();
        if (ticket.status === "closed") return reply({ error: "Closed tickets cannot receive replies." }, 409, origin);
        if (!message || message.length > 5000) return reply({ error: "Message must be between 1 and 5000 characters." }, 400, origin);
        const { error } = await db.from("support_messages").insert({ ticket_id: ticket.id, sender_user_id: user.id, sender_role: "admin", message });
        if (error) throw error;
        const { error: updateError } = await db.from("support_tickets").update({ status: "waiting_for_user", resolved_at: null, last_message_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", ticket.id);
        if (updateError) throw updateError;
        await db.from("support_ticket_events").insert({ ticket_id: ticket.id, actor_user_id: user.id, actor_role: "admin", event_type: "admin_reply", old_value: ticket.status, new_value: "waiting_for_user" });
        await notify(ticket.user_id, "Support replied to your ticket", `${ticket.ticket_id} · Please open your Support Ticket conversation.`, `support:admin-reply:${ticket.id}:${Date.now()}`);
        return reply({ sent: true }, 200, origin);
      }
      if (action === "admin_update") {
        const ticket = await loadTicket(String(body.ticket_id ?? ""));
        const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        const changes: Array<{ key: string; old: unknown; value: unknown }> = [];
        if (body.status !== undefined) {
          const status = String(body.status);
          if (!statuses.includes(status)) return reply({ error: "Invalid status" }, 400, origin);
          if (ticket.status === "closed" && status !== "closed") return reply({ error: "Closed tickets cannot be reopened." }, 409, origin);
          patch.status = status; patch.resolved_at = status === "resolved" ? new Date().toISOString() : null; patch.closed_at = status === "closed" ? new Date().toISOString() : null;
          changes.push({ key: "status", old: ticket.status, value: status });
        }
        if (body.priority !== undefined) {
          const priority = String(body.priority);
          if (!priorities.includes(priority)) return reply({ error: "Invalid priority" }, 400, origin);
          patch.priority = priority; changes.push({ key: "priority", old: ticket.priority, value: priority });
        }
        if (body.assigned_admin !== undefined) {
          const assigned = body.assigned_admin === null || body.assigned_admin === "" ? null : String(body.assigned_admin);
          if (assigned !== null && !uuid.test(assigned)) return reply({ error: "Invalid assigned admin" }, 400, origin);
          if (assigned !== null) {
            const [{ data: depositAdmin }, { data: withdrawalAdmin }] = await Promise.all([
              db.from("deposit_admin_roles").select("user_id").eq("user_id", assigned).eq("role", "main_admin").eq("is_active", true).maybeSingle(),
              db.from("withdrawal_admin_roles").select("user_id").eq("user_id", assigned).eq("role", "main_admin").eq("is_active", true).maybeSingle(),
            ]);
            if (!depositAdmin || !withdrawalAdmin) return reply({ error: "Only an active Main Admin can be assigned." }, 400, origin);
          }
          patch.assigned_admin = assigned; changes.push({ key: "assigned_admin", old: ticket.assigned_admin, value: assigned });
        }
        const { error } = await db.from("support_tickets").update(patch).eq("id", ticket.id);
        if (error) throw error;
        for (const change of changes) await db.from("support_ticket_events").insert({ ticket_id: ticket.id, actor_user_id: user.id, actor_role: "admin", event_type: change.key + "_changed", old_value: String(change.old ?? ""), new_value: String(change.value ?? "") });
        if (changes.some(x => x.key === "status")) await notify(ticket.user_id, "Support Ticket status updated", `${ticket.ticket_id} is now ${String(patch.status).replaceAll("_"," ")}.`, `support:status:${ticket.id}:${Date.now()}`);
        return reply({ updated: true }, 200, origin);
      }
    }
    return reply({ error: "Unknown Support action" }, 400, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Support request failed";
    const forbidden = message.startsWith("FORBIDDEN:");
    console.error("support-ticket-api:", message);
    return reply({ error: forbidden ? "Main Admin access required" : message }, forbidden ? 403 : 400, origin);
  }
});
