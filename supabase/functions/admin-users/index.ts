import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const defaultKey = (name: string) => {
  const raw = Deno.env.get(name);
  if (!raw) return "";
  try {
    const keys = JSON.parse(raw) as Record<string, string>;
    return keys.default || Object.values(keys)[0] || "";
  } catch {
    return raw;
  }
};

const validRole = (role: unknown): role is "admin" | "staff" =>
  role === "admin" || role === "staff";

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return response({ error: "Metodo non supportato." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = defaultKey("SUPABASE_PUBLISHABLE_KEYS") ||
    Deno.env.get("SUPABASE_ANON_KEY") || "";
  const secretKey = Deno.env.get("SUPABASE_SECRET_KEY") ||
    defaultKey("SUPABASE_SECRET_KEYS") ||
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !publishableKey || !secretKey) {
    return response({ error: "Configurazione Supabase incompleta nella funzione." }, 500);
  }

  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return response({ error: "Accesso richiesto." }, 401);

  const verifier = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await verifier.auth.getUser(token);
  if (authError || !userData.user) return response({ error: "Sessione non valida." }, 401);

  const admin = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: caller, error: callerError } = await admin
    .from("staff_profiles")
    .select("role, active")
    .eq("id", userData.user.id)
    .maybeSingle();
  if (callerError || caller?.role !== "admin" || caller.active !== true) {
    return response({ error: "Solo l'account admin può gestire gli account." }, 403);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return response({ error: "Richiesta non valida." }, 400);
  }

  if (payload.action === "list") {
    const { data: usersPage, error: usersError } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (usersError) return response({ error: usersError.message }, 400);
    const users = usersPage.users;
    const ids = users.map((user) => user.id);
    const { data: profiles, error: profilesError } = ids.length
      ? await admin.from("staff_profiles").select("id, full_name, role, active, can_manage_sponsors, created_at").in("id", ids)
      : { data: [], error: null };
    if (profilesError) return response({ error: profilesError.message }, 400);
    const profileById = new Map((profiles || []).map((profile) => [profile.id, profile]));
    return response({
      accounts: users.map((user) => ({
        id: user.id,
        email: user.email || "",
        ...(profileById.get(user.id) || { full_name: "", role: "staff", active: false, can_manage_sponsors: false }),
      })),
    });
  }

  if (payload.action === "create") {
    const email = String(payload.email || "").trim().toLowerCase();
    const fullName = String(payload.full_name || "").trim();
    const password = String(payload.password || "");
    const role = payload.role;
    if (!email.includes("@") || !fullName || password.length < 10 || !validRole(role)) {
      return response({ error: "Inserisci nome, email valida, ruolo e password di almeno 10 caratteri." }, 400);
    }
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createError || !created.user) return response({ error: createError?.message || "Account non creato." }, 400);
    const { error: profileError } = await admin.from("staff_profiles").upsert({
      id: created.user.id,
      full_name: fullName,
      role,
      active: true,
      can_manage_sponsors: payload.can_manage_sponsors === true,
    });
    if (profileError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return response({ error: "Profilo non creato: " + profileError.message }, 400);
    }
    return response({ ok: true, id: created.user.id });
  }

  if (payload.action === "update") {
    const id = String(payload.id || "");
    const email = String(payload.email || "").trim().toLowerCase();
    const fullName = String(payload.full_name || "").trim();
    const password = String(payload.password || "");
    const role = payload.role;
    const active = payload.active === true;
    if (!id || !email.includes("@") || !fullName || !validRole(role) || (password && password.length < 10)) {
      return response({ error: "Dati account non validi. La nuova password deve avere almeno 10 caratteri." }, 400);
    }
    const { data: target, error: targetError } = await admin
      .from("staff_profiles")
      .select("role, active")
      .eq("id", id)
      .maybeSingle();
    if (targetError || !target) return response({ error: "Account non trovato." }, 404);
    if (target.role === "admin" && target.active && (role !== "admin" || !active)) {
      const { count, error: countError } = await admin
        .from("staff_profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "admin")
        .eq("active", true);
      if (countError) return response({ error: countError.message }, 400);
      if ((count || 0) <= 1) return response({ error: "Deve restare almeno un account admin attivo." }, 400);
    }
    const { data: authTarget, error: authTargetError } = await admin.auth.admin.getUserById(id);
    if (authTargetError || !authTarget.user) return response({ error: "Account Auth non trovato." }, 404);
    const authUpdate = {
      email,
      email_confirm: true,
      user_metadata: { ...authTarget.user.user_metadata, full_name: fullName },
      password: password || undefined,
    };
    const { error: authUpdateError } = await admin.auth.admin.updateUserById(id, authUpdate);
    if (authUpdateError) return response({ error: authUpdateError.message }, 400);
    const { error: profileUpdateError } = await admin.from("staff_profiles")
      .update({
        full_name: fullName,
        role,
        active,
        can_manage_sponsors: payload.can_manage_sponsors === true,
      })
      .eq("id", id);
    if (profileUpdateError) return response({ error: profileUpdateError.message }, 400);
    return response({ ok: true });
  }

  return response({ error: "Azione non riconosciuta." }, 400);
});
