// Chat financeiro (v3): SEM dependência de IA externa. Usa as regras de _shared/chat-rules.ts e o núcleo de _shared/chat-core.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { handleChat, type Store, type Tx } from "../_shared/chat-core.ts";
import { daysInMonth, todayBR, type Ctx } from "../_shared/chat-rules.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
const TX_COLS = "id, amount, type, description, transaction_date, category_id, cartao_id, compra_id, conta_fixa_id, competencia, ajuste_tipo, forma_pagamento, parcela_atual, total_parcelas, centro_custo_id";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!, serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    if (!token) return json({ error: "Não autenticado" }, 401);
    const sb = createClient(url, serviceKey);
    const { data: u, error: uerr } = await createClient(url, anon).auth.getUser(token);
    if (uerr || !u?.user) return json({ error: "Sessão inválida. Entre novamente." }, 401);
    const userId = u.user.id;

    const body = await req.json().catch(() => ({}));
    const message = String(body.message || "").trim();
    if (!message) return json({ error: "Mensagem vazia" }, 400);
    if (message.length > 1000) return json({ error: "Mensagem muito longa (máx. 1000 caracteres)" }, 400);

    // permissão verificada no SERVIDOR (antes só a tela escondia o chat)
    const [{ data: profile }, { data: roles }] = await Promise.all([
      sb.from("profiles").select("empresa_id, ativo, credito_expira_em").eq("user_id", userId).maybeSingle(),
      sb.from("user_roles").select("role").eq("user_id", userId),
    ]);
    const r = new Set((roles || []).map((x: { role: string }) => x.role));
    const isMaster = r.has("master");
    if (!isMaster && profile && (profile.ativo === false)) return json({ error: "Acesso bloqueado. Fale com o administrador." }, 403);
    if (!isMaster && profile?.credito_expira_em && new Date(profile.credito_expira_em) < new Date()) return json({ error: "Seus dias de crédito acabaram. Fale com o administrador." }, 403);
    if (!(isMaster || r.has("admin") || r.has("operador") || r.has("diretor"))) return json({ error: "Seu perfil não tem permissão para usar o chat." }, 403);

    const empresaId: string | null = profile?.empresa_id ?? null;   // sempre do perfil, nunca do corpo da requisição
    const scope = (q: any) => (empresaId ? q.eq("empresa_id", empresaId) : q.eq("user_id", userId).is("empresa_id", null));
    const all = async <T,>(mk: () => any): Promise<T[]> => {      // pagina (o Supabase corta em 1000 linhas)
      const out: T[] = [];
      for (let i = 0; ; i += 1000) { const { data, error } = await mk().range(i, i + 999); if (error) throw error; out.push(...(data || [])); if (!data || data.length < 1000) break; }
      return out;
    };
    const today = todayBR();

    const store: Store = {
      async ctx(): Promise<Ctx> {
        const [categories, cards, fixas, centros] = await Promise.all([
          scope(sb.from("categories").select("id, name, type, keywords").eq("ativo", true)),
          scope(sb.from("cartoes").select("id, nome, ultimos_digitos, dia_fechamento, dia_vencimento").eq("ativo", true)),
          scope(sb.from("contas_fixas").select("id, nome, palavras, category_id, cartao_id, valor_previsto").eq("ativo", true)),
          scope(sb.from("centros_custo").select("id, nome").eq("ativo", true)),
        ]);
        let learned: { keyword: string; categoria_id: string }[] = [];
        if (empresaId) { const { data } = await sb.from("categoria_aprendizado").select("keyword, categoria_id").eq("empresa_id", empresaId); learned = data || []; }
        return { categories: categories.data || [], cards: cards.data || [], fixas: fixas.data || [], centros: centros.data || [], learned, today };
      },
      newId: () => crypto.randomUUID(),
      async insertTx(rows) {
        const { data, error } = await sb.from("transactions").insert(rows.map(x => ({ ...x, user_id: userId, empresa_id: empresaId }))).select(TX_COLS);
        if (error) throw error; return (data || []) as Tx[];
      },
      async lastTx() { const { data } = await scope(sb.from("transactions").select(TX_COLS)).order("created_at", { ascending: false }).limit(1); return (data?.[0] as Tx) ?? null; },
      async groupOf(t) { if (!t.compra_id) return [t]; const { data } = await scope(sb.from("transactions").select(TX_COLS)).eq("compra_id", t.compra_id); return (data || []) as Tx[]; },
      async updateTx(ids, patch) { const { error } = await scope(sb.from("transactions").update(patch)).in("id", ids); if (error) throw error; },
      async fixaPaid(f, c) { const { data } = await scope(sb.from("transactions").select("id")).eq("conta_fixa_id", f).eq("competencia", c).is("ajuste_tipo", null).limit(1); return !!data?.length; },
      async monthSpent(categoryId, m) {
        const last = daysInMonth(+m.slice(0, 4), +m.slice(5, 7));    // fim do mês correto (28/29/30/31) — antes "-31" quebrava em meses curtos
        const rows = await all<{ amount: number }>(() => scope(sb.from("transactions").select("amount")).eq("type", "expense").eq("category_id", categoryId).gte("transaction_date", `${m}-01`).lte("transaction_date", `${m}-${String(last).padStart(2, "0")}`).order("id"));
        return rows.reduce((a, t) => a + Number(t.amount), 0);
      },
      async budgetOf(categoryId) { const { data } = await scope(sb.from("orcamentos").select("valor_limite")).eq("category_id", categoryId).maybeSingle(); return data ? Number(data.valor_limite) : null; },
      async addKeyword(id, kw) { const { data } = await sb.from("categories").select("keywords").eq("id", id).maybeSingle(); const k = new Set<string>(data?.keywords || []); k.add(kw); await sb.from("categories").update({ keywords: [...k] }).eq("id", id); },
      async addFixaWord(id, kw) { const { data } = await sb.from("contas_fixas").select("palavras").eq("id", id).maybeSingle(); const k = new Set<string>(data?.palavras || []); k.add(kw); await sb.from("contas_fixas").update({ palavras: [...k] }).eq("id", id); },
      cardTx: (c) => all<Tx>(() => scope(sb.from("transactions").select(TX_COLS)).eq("cartao_id", c).eq("type", "expense").order("id")),
      async cardPayments(c) { const { data } = await scope(sb.from("fatura_pagamentos").select("fatura_ref, valor")).eq("cartao_id", c); return (data || []).map((x: any) => ({ fatura_ref: x.fatura_ref, valor: Number(x.valor) })); },
      async addPayment(p) { const { error } = await sb.from("fatura_pagamentos").insert({ ...p, user_id: userId, empresa_id: empresaId }); if (error) throw error; },
      async summary(m) {
        const last = daysInMonth(+m.slice(0, 4), +m.slice(5, 7));
        const rows = await all<any>(() => scope(sb.from("transactions").select("amount, type, category_id")).gte("transaction_date", `${m}-01`).lte("transaction_date", `${m}-${String(last).padStart(2, "0")}`).order("id"));
        const { data: cats } = await scope(sb.from("categories").select("id, name"));
        const nm = new Map((cats || []).map((c: any) => [c.id, c.name])); const by = new Map<string, number>(); let rev = 0, exp = 0;
        for (const t of rows) { if (t.type === "revenue") rev += Number(t.amount); else { exp += Number(t.amount); const n = nm.get(t.category_id) || "Sem categoria"; by.set(n, (by.get(n) || 0) + Number(t.amount)); } }
        return { rev, exp, top: [...by.entries()].sort((a, b) => b[1] - a[1]).map(([name, total]) => ({ name, total })) };
      },
      async dayTx(d) { const { data } = await scope(sb.from("transactions").select("description, amount, type")).eq("transaction_date", d); return data || []; },
      async lastAssistant() { const { data } = await sb.from("chat_messages").select("content").eq("user_id", userId).eq("role", "assistant").order("created_at", { ascending: false }).limit(1); return data?.[0]?.content ?? null; },
    };

    const { reply } = await handleChat(store, message);
    return json({ reply });
  } catch (e) {
    console.error("chat-financial:", e);
    return json({ error: "Erro ao processar a mensagem. Tente novamente." }, 500);
  }
});
