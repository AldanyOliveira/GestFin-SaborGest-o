import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) throw new Error("Missing authorization");

    // Verify the caller is a master user
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) throw new Error("Serviço indisponível");

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user: caller } } = await callerClient.auth.getUser();
    if (!caller) throw new Error("Unauthorized");

    // Check caller is master
    const { data: callerRoles } = await callerClient.from("user_roles").select("role").eq("user_id", caller.id);
    const isMaster = callerRoles?.some((r: any) => r.role === "master");
    if (!isMaster) throw new Error("Only master users can delete users");

    const parsed = z.object({ userId: z.string().uuid() }).safeParse(await req.json());
    if (!parsed.success) throw new Error("Usuário inválido");
    const { userId } = parsed.data;
    if (userId === caller.id) throw new Error("Cannot delete yourself");

    // Use service role to delete all user data and auth record
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: profile } = await adminClient.from("profiles").select("ativo").eq("user_id", caller.id).single();
    if (!profile?.ativo) throw new Error("Usuário bloqueado");
    // Company structures survive deletion of the account that originally created them.
    for (const table of ["categories", "centros_custo"]) {
      const { error } = await adminClient.from(table).update({ user_id: caller.id }).eq("user_id", userId);
      if (error) throw error;
    }
    // Só apaga os dados PESSOAIS (sem empresa). Lançamentos, cartões, contas e limites da EMPRESA permanecem (ficam sem autor).
    const { data: tRoles } = await adminClient.from("user_roles").select("role").eq("user_id", userId);
    if ((tRoles || []).some((r: any) => r.role === "master")) throw new Error("Não é possível excluir o MASTER");
    for (const table of ["transactions", "orcamentos", "cartoes", "contas_fixas", "fatura_pagamentos"]) {
      const { error } = await adminClient.from(table).delete().eq("user_id", userId).is("empresa_id", null);
      if (error) throw error;
    }
    {
      const { error } = await adminClient.from("chat_messages").delete().eq("user_id", userId);
      if (error) throw error;
    }
    const { error: linkError } = await adminClient.from("diretor_lojas").delete().eq("diretor_id", userId);
    if (linkError) throw linkError;

    // Delete from auth
    const { error: authError } = await adminClient.auth.admin.deleteUser(userId);
    if (authError) throw authError;
    const { error: auditError } = await adminClient.from("audit_logs").insert({
      user_id: caller.id, acao: "delete_user", registro_id: userId,
      detalhes: { usuario_executor: caller.id, perfil_executor: "master", usuario_afetado: userId },
    });
    if (auditError) throw auditError;

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
