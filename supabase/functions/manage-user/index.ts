import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const json = (data: any, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Não autorizado" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller } } = await userClient.auth.getUser();
    if (!caller) return json({ error: "Não autorizado" }, 401);

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: callerRoles } = await admin.from("user_roles").select("role").eq("user_id", caller.id);
    const { data: callerProfile } = await admin.from("profiles").select("grupo_id, empresa_id, ativo, credito_expira_em").eq("user_id", caller.id).maybeSingle();

    const roles = (callerRoles || []).map((r: any) => r.role);
    const callerIsMaster = roles.includes("master");
    // Bloqueado ou sem dias de crédito (o MASTER nunca é bloqueado)
    if (!callerIsMaster && callerProfile && (!callerProfile.ativo || (callerProfile.credito_expira_em && new Date(callerProfile.credito_expira_em) < new Date()))) {
      return json({ error: "Usuário bloqueado ou sem crédito" }, 403);
    }
    const callerIsDiretor = roles.includes("diretor");
    const callerIsAdmin = roles.includes("admin");
    const callerGrupoId = callerProfile?.grupo_id;
    const callerEmpresaId = callerProfile?.empresa_id;

    const body = await req.json();
    const { action } = body;

    const logAudit = async (acao: string, detalhes: any, empresaId?: string) => {
      const { error } = await admin.rpc("log_audit", {
        _user_id: caller.id,
        _empresa_id: empresaId || callerEmpresaId || null,   // antes usava um uuid zerado que violava a chave estrangeira e a auditoria sumia
        _acao: acao,
        _detalhes: detalhes,
      });
      if (error) console.error("log_audit falhou:", error.message);
    };

    // Escopo do alvo: quem não é MASTER só mexe em usuários sem vínculo ou da própria loja/lojas.
    const targetInScope = async (targetUserId: string) => {
      if (callerIsMaster) return true;
      const { data: tp } = await admin.from("profiles").select("empresa_id, grupo_id").eq("user_id", targetUserId).maybeSingle();
      if (!tp) return false;
      if (!tp.empresa_id && !tp.grupo_id) return true;                       // usuário novo, ainda sem vínculo
      if (callerIsDiretor) {
        const { data: links } = await admin.from("diretor_lojas").select("empresa_id").eq("diretor_id", caller.id);
        return !!tp.empresa_id && (links || []).some((l: any) => l.empresa_id === tp.empresa_id);
      }
      return !!callerEmpresaId && tp.empresa_id === callerEmpresaId;
    };

    // ========== ACTION: assign_role ==========
    if (action === "assign_role") {
      const { targetUserId, newRole, empresaId, grupoId } = body;
      if (!targetUserId || !newRole) return json({ error: "Dados incompletos" }, 400);

      // Required linkage for company-bound roles (including MASTER)
      if ((newRole === "admin" || newRole === "operador") && !empresaId) {
        return json({ error: "empresa_id obrigatório para ADMIN/OPERADOR" }, 400);
      }

      const { data: tr } = await admin.from("user_roles").select("role").eq("user_id", targetUserId);
      const targetRoles0 = (tr || []).map((r: any) => r.role);
      if (targetRoles0.includes("master")) return json({ error: "O usuário MASTER não pode ser alterado" }, 403);
      if (targetUserId === caller.id && !callerIsMaster) return json({ error: "Você não pode alterar a própria função" }, 403);
      if (!(await targetInScope(targetUserId))) return json({ error: "Usuário fora do seu escopo" }, 403);
      if (!callerIsMaster && !callerIsDiretor && (targetRoles0.includes("admin") || targetRoles0.includes("diretor"))) return json({ error: "Permissão insuficiente" }, 403);

      // MASTER can assign any role, but still must provide empresa for admin/operador
      if (!callerIsMaster) {
        // Non-master hierarchy validation
        if (newRole === "master") return json({ error: "Apenas MASTER pode atribuir role MASTER" }, 403);
        if (newRole === "diretor") return json({ error: "Apenas MASTER pode atribuir DIRETOR" }, 403);
        if (newRole === "admin") {
          if (!callerIsDiretor) return json({ error: "Apenas MASTER ou DIRETOR podem criar ADMIN" }, 403);
          const { data: link } = await admin.from("diretor_lojas").select("id").eq("diretor_id", caller.id).eq("empresa_id", empresaId).single();
          if (!link) return json({ error: "Empresa não pertence ao seu escopo" }, 403);
        }
        if (newRole === "operador") {
          if (!callerIsDiretor && !callerIsAdmin) return json({ error: "Permissão insuficiente" }, 403);
          if (callerIsAdmin && !callerIsDiretor) {
            if (!callerEmpresaId || empresaId !== callerEmpresaId) return json({ error: "Empresa não pertence ao seu escopo" }, 403);
          }
          if (callerIsDiretor) {
            const { data: link } = await admin.from("diretor_lojas").select("id").eq("diretor_id", caller.id).eq("empresa_id", empresaId).single();
            if (!link) return json({ error: "Empresa não pertence ao seu escopo" }, 403);
          }
        }
      }

      // Delete existing roles and insert new one
      await admin.from("user_roles").delete().eq("user_id", targetUserId);
      const { error: roleErr } = await admin.from("user_roles").insert({ user_id: targetUserId, role: newRole });
      if (roleErr) return json({ error: roleErr.message }, 500);

      // Update profile
      const profileUpdate: any = {};
      if (empresaId) {
        profileUpdate.empresa_id = empresaId;
        // Auto-set grupo from empresa
        const { data: emp } = await admin.from("empresas").select("grupo_id").eq("id", empresaId).single();
        if (emp?.grupo_id) profileUpdate.grupo_id = emp.grupo_id;
      }
      if (grupoId) {
        profileUpdate.grupo_id = grupoId;
      }
      if (newRole === "diretor") {
        profileUpdate.empresa_id = null; // Directors don't have a single empresa
      }
      if (Object.keys(profileUpdate).length > 0) {
        await admin.from("profiles").update(profileUpdate).eq("user_id", targetUserId);
      }

      await logAudit("assign_role", { targetUserId, newRole, empresaId, grupoId }, empresaId);
      return json({ success: true, message: `Role ${newRole} atribuída com sucesso` });
    }

    // ========== ACTION: link_diretor_loja ==========
    if (action === "link_diretor_loja") {
      const { diretorId, empresaId } = body;
      if (!diretorId || !empresaId) return json({ error: "Dados incompletos" }, 400);
      if (!callerIsMaster) return json({ error: "Apenas MASTER pode vincular lojas a diretores" }, 403);

      // Verify target is actually a director
      const { data: targetRoles } = await admin.from("user_roles").select("role").eq("user_id", diretorId);
      if (!(targetRoles || []).some((r: any) => r.role === "diretor")) {
        return json({ error: "Usuário não é DIRETOR" }, 400);
      }

      const { error } = await admin.from("diretor_lojas").insert({ diretor_id: diretorId, empresa_id: empresaId });
      if (error) {
        if (error.code === "23505") return json({ error: "Vínculo já existe" }, 400);
        return json({ error: error.message }, 500);
      }

      await logAudit("link_diretor_loja", { diretorId, empresaId }, empresaId);
      return json({ success: true, message: "Loja vinculada ao diretor" });
    }

    // ========== ACTION: unlink_diretor_loja ==========
    if (action === "unlink_diretor_loja") {
      const { diretorId, empresaId } = body;
      if (!diretorId || !empresaId) return json({ error: "Dados incompletos" }, 400);
      if (!callerIsMaster) return json({ error: "Apenas MASTER pode desvincular lojas" }, 403);

      await admin.from("diretor_lojas").delete().eq("diretor_id", diretorId).eq("empresa_id", empresaId);
      await logAudit("unlink_diretor_loja", { diretorId, empresaId }, empresaId);
      return json({ success: true, message: "Loja desvinculada do diretor" });
    }

    // ========== ACTION: block_user / unblock_user ==========
    if (action === "block_user" || action === "unblock_user") {
      const { targetUserId } = body;
      if (!targetUserId) return json({ error: "targetUserId obrigatório" }, 400);

      const { data: targetRoles } = await admin.from("user_roles").select("role").eq("user_id", targetUserId);
      const tRoles = (targetRoles || []).map((r: any) => r.role);

      if (tRoles.includes("master")) return json({ error: "Não é possível bloquear MASTER" }, 403);
      if (tRoles.includes("diretor") && !callerIsMaster) return json({ error: "Apenas MASTER pode bloquear DIRETOR" }, 403);
      if (tRoles.includes("admin")) {
        if (!callerIsMaster && !callerIsDiretor) return json({ error: "Permissão insuficiente" }, 403);
        if (callerIsDiretor && !callerIsMaster) {
          const { data: link } = await admin.from("diretor_lojas").select("empresa_id").eq("diretor_id", caller.id);
          const { data: tp } = await admin.from("profiles").select("empresa_id").eq("user_id", targetUserId).single();
          const linkedIds = (link || []).map((l: any) => l.empresa_id);
          if (!tp || !linkedIds.includes(tp.empresa_id)) return json({ error: "ADMIN não pertence às suas lojas" }, 403);
        }
      }
      if (tRoles.includes("operador")) {
        if (!callerIsMaster && !callerIsDiretor && !callerIsAdmin) return json({ error: "Permissão insuficiente" }, 403);
        if (callerIsAdmin && !callerIsDiretor && !callerIsMaster) {
          const { data: tp } = await admin.from("profiles").select("empresa_id").eq("user_id", targetUserId).single();
          if (!tp || tp.empresa_id !== callerEmpresaId) return json({ error: "OPERADOR não pertence à sua loja" }, 403);
        }
      }

      // O bloqueio vale no banco (política "Somente usuarios ativos") e impede novo login.
      // A função (admin/operador/diretor) NÃO é trocada: antes, desbloquear rebaixava todo mundo para "operador".
      const blocking = action === "block_user";
      await admin.from("profiles").update({ ativo: !blocking }).eq("user_id", targetUserId);
      try { await admin.auth.admin.updateUserById(targetUserId, { ban_duration: blocking ? "876000h" : "none" }); } catch (e) { console.error("ban:", e); }

      await logAudit(action, { targetUserId, previousRoles: tRoles });
      return json({ success: true, message: action === "block_user" ? "Usuário bloqueado" : "Usuário desbloqueado" });
    }

    // ========== ACTION: transfer_user ==========
    if (action === "transfer_user") {
      const { targetUserId, newEmpresaId } = body;
      if (!targetUserId || !newEmpresaId) return json({ error: "Dados incompletos" }, 400);

      if (!callerIsMaster && !callerIsDiretor) return json({ error: "Apenas MASTER ou DIRETOR podem transferir" }, 403);

      const { data: targetProfile } = await admin.from("profiles").select("empresa_id, grupo_id").eq("user_id", targetUserId).single();
      const { data: newEmpresa } = await admin.from("empresas").select("grupo_id").eq("id", newEmpresaId).single();

      if (!newEmpresa) return json({ error: "Empresa destino não encontrada" }, 400);

      if (callerIsDiretor && !callerIsMaster) {
        // Check director has access to both source and destination empresas
        const { data: links } = await admin.from("diretor_lojas").select("empresa_id").eq("diretor_id", caller.id);
        const linkedIds = (links || []).map((l: any) => l.empresa_id);
        if (!linkedIds.includes(newEmpresaId)) return json({ error: "Empresa destino não pertence às suas lojas" }, 403);
        if (!targetProfile?.empresa_id || !linkedIds.includes(targetProfile.empresa_id)) {
          return json({ error: "Usuário não pertence às suas lojas" }, 403);
        }
      }

      await admin.from("profiles").update({ empresa_id: newEmpresaId, grupo_id: newEmpresa.grupo_id }).eq("user_id", targetUserId);

      await logAudit("transfer_user", {
        targetUserId,
        previousEmpresaId: targetProfile?.empresa_id,
        newEmpresaId,
      }, newEmpresaId);

      return json({ success: true, message: "Usuário transferido com sucesso" });
    }

    // ========== ACTION: set_credit (dias de crédito do login) — somente MASTER ==========
    if (action === "add_credit" || action === "set_credit") {
      const { targetUserId, days } = body;
      const n = Math.floor(Number(days));
      if (!callerIsMaster) return json({ error: "Apenas MASTER altera dias de crédito" }, 403);
      if (!targetUserId || !(n >= 0 && n <= 365)) return json({ error: "Informe de 0 a 365 dias" }, 400);
      const { data: p } = await admin.from("profiles").select("credito_expira_em").eq("user_id", targetUserId).maybeSingle();
      if (!p) return json({ error: "Usuário não encontrado" }, 404);
      const base = action === "add_credit" ? Math.max(Date.now(), p.credito_expira_em ? new Date(p.credito_expira_em).getTime() : 0) : Date.now();
      const novo = new Date(base + n * 864e5).toISOString();
      await admin.from("profiles").update({ credito_expira_em: novo, credito_avisos: {} }).eq("user_id", targetUserId);
      await logAudit(action, { targetUserId, days: n, expira: novo });
      return json({ success: true, message: `Crédito atualizado até ${novo.slice(0, 10)}`, credito_expira_em: novo });
    }

    return json({ error: "Ação não reconhecida" }, 400);
  } catch (err: any) {
    console.error("manage-user error:", err);
    return new Response(JSON.stringify({ error: err.message || "Erro interno" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
