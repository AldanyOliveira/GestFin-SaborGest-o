import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
import { z } from "npm:zod@3";
import { accountAccessError } from "../_shared/account-rules.ts";

const schema = z.object({
  email: z.string().trim().email().max(254).transform(v => v.toLowerCase()),
  role: z.enum(["diretor", "admin", "operador"]),
  grupoId: z.string().uuid(),
  empresaId: z.string().uuid().optional(),
});

Deno.serve(async req => {
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !key) return json({ error: "Serviço indisponível" }, 500);
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return json({ error: "Não autorizado" }, 401);
    const client = createClient(url, anon, { global: { headers: { Authorization: authorization } } });
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return json({ error: "Não autorizado" }, 401);
    const admin = createClient(url, key);
    const [{ data: master }, { data: profile }] = await Promise.all([
      admin.rpc("has_role", { _user_id: user.id, _role: "master" }),
      admin.from("profiles").select("ativo").eq("user_id", user.id).single(),
    ]);
    if (!master || !profile?.ativo) return json({ error: "Apenas MASTER pode criar contas" }, 403);
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Informe e-mail, perfil e grupo válidos" }, 400);
    const input = parsed.data;
    const { data: group } = await admin.from("grupos").select("id,ativo").eq("id", input.grupoId).maybeSingle();
    const { data: company } = input.empresaId
      ? await admin.from("empresas").select("id,grupo_id,ativo").eq("id", input.empresaId).maybeSingle()
      : { data: null };
    const denied = accountAccessError(Boolean(master), input, group, company);
    if (denied) return json({ error: denied }, 400);
    // The origin is fixed server-side; the caller cannot redirect invitation tokens.
    const site = (Deno.env.get("SITE_URL") || "").replace(/\/+$/, "");
    if (!site) return json({ error: "SITE_URL não configurada nas variáveis da função (ex.: https://seu-app.vercel.app)" }, 500);
    const { data, error } = await admin.auth.admin.inviteUserByEmail(input.email, { redirectTo: `${site}/reset-password` });
    if (error || !data.user) return json({ error: error?.message || "Não foi possível criar a conta" }, 400);
    const targetId = data.user.id;
    try {
      const { data: updated, error: profileError } = await admin.from("profiles").update({
        grupo_id: input.grupoId, empresa_id: input.role === "diretor" ? null : input.empresaId, ativo: true,
      }).eq("user_id", targetId).select("user_id").single();
      if (profileError || !updated) throw new Error("Não foi possível vincular a conta");
      const { error: deleteError } = await admin.from("user_roles").delete().eq("user_id", targetId);
      if (deleteError) throw deleteError;
      const { error: roleError } = await admin.from("user_roles").insert({ user_id: targetId, role: input.role });
      if (roleError) throw roleError;
      const { error: auditError } = await admin.from("audit_logs").insert({
        user_id: user.id, empresa_id: input.role === "diretor" ? null : input.empresaId,
        acao: "create_user", registro_id: targetId, tabela_afetada: "profiles",
        ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
        detalhes: { usuario_executor: user.id, perfil_executor: "master", usuario_afetado: targetId,
          grupo_id: input.grupoId, empresa_id: input.role === "diretor" ? null : input.empresaId, perfil: input.role },
      });
      if (auditError) throw auditError;
      return json({ success: true, userId: targetId });
    } catch {
      await admin.auth.admin.deleteUser(targetId);
      return json({ error: "A criação não foi concluída. Tente novamente." }, 500);
    }
  } catch {
    return json({ error: "Não foi possível criar a conta" }, 500);
  }
});