import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  // corsHeaders defined at top level
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const token = authHeader.replace("Bearer ", "");
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: gu, error: claimsError } = await userClient.auth.getUser(token);
    const claimsData = { claims: gu?.user ? { sub: gu.user.id } : null };
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = claimsData.claims.sub;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: isMaster } = await adminClient.rpc("has_role", {
      _user_id: userId,
      _role: "master",
    });

    if (!isMaster) {
      return new Response(JSON.stringify({ error: "Acesso negado" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: { users }, error } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
    if (error) throw error;

    const [{ data: profs }, { data: termos }] = await Promise.all([
      adminClient.from("profiles").select("user_id, ativo, credito_expira_em, empresa_id"),
      adminClient.from("termos_aceitos").select("user_id, versao_termo, data_aceite").order("data_aceite", { ascending: false }),
    ]);
    const prof = new Map((profs || []).map((p: any) => [p.user_id, p]));
    const term = new Map<string, any>();
    for (const t of termos || []) if (!term.has(t.user_id)) term.set(t.user_id, t);
    const now = Date.now();
    const userMap = users.map((u) => {
      const p: any = prof.get(u.id), t = term.get(u.id);
      const exp = p?.credito_expira_em ? new Date(p.credito_expira_em).getTime() : null;
      return {
        id: u.id,
        email: u.email,
        created_at: u.created_at,
        confirmed_at: u.email_confirmed_at,
        last_sign_in_at: u.last_sign_in_at,
        ativo: p?.ativo ?? true,
        credito_expira_em: p?.credito_expira_em ?? null,
        dias_credito: exp === null ? null : Math.max(0, Math.ceil((exp - now) / 864e5)),
        termos_versao: t?.versao_termo ?? null,
        termos_aceitos_em: t?.data_aceite ?? null,
      };
    });

    return new Response(JSON.stringify(userMap), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Error:", err);
    return new Response(JSON.stringify({ error: "Erro interno do servidor" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
