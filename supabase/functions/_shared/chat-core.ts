// Núcleo do chat: recebe um "Store" (banco) e uma mensagem, devolve a resposta. Sem Deno, sem rede → testável.
import * as R from "./chat-rules.ts";

export type Tx = {
  id: string; amount: number; type: string; description: string; transaction_date: string; category_id: string | null; cartao_id: string | null;
  compra_id: string | null; conta_fixa_id: string | null; competencia: string | null; ajuste_tipo: string | null; forma_pagamento: string | null;
  parcela_atual?: number | null; total_parcelas?: number | null; centro_custo_id?: string | null;
};
export interface Store {
  ctx(): Promise<R.Ctx>;
  newId(): string;
  insertTx(rows: Omit<Tx, "id">[]): Promise<Tx[]>;
  lastTx(): Promise<Tx | null>;
  groupOf(tx: Tx): Promise<Tx[]>;
  updateTx(ids: string[], patch: Partial<Tx>): Promise<void>;
  fixaPaid(fixaId: string, competencia: string): Promise<boolean>;
  monthSpent(categoryId: string, month: string): Promise<number>;
  budgetOf(categoryId: string): Promise<number | null>;
  addKeyword(categoryId: string, kw: string): Promise<void>;
  addFixaWord(fixaId: string, kw: string): Promise<void>;
  cardTx(cardId: string): Promise<Tx[]>;
  cardPayments(cardId: string): Promise<{ fatura_ref: string; valor: number }[]>;
  addPayment(p: { cartao_id: string; fatura_ref: string; valor: number; pago_em: string }): Promise<void>;
  summary(month: string): Promise<{ rev: number; exp: number; top: { name: string; total: number }[] }>;
  dayTx(date: string): Promise<{ description: string; amount: number; type: string }[]>;
  lastAssistant(): Promise<string | null>;
}
export type Invoice = { ref: string; total: number; paid: number; rem: number; closed: boolean; closing: string; due: string };
const r2 = (n: number) => Math.round(n * 100) / 100;

export function invoicesOf(card: R.Card, txs: Tx[], pays: { fatura_ref: string; valor: number }[], today: string): Invoice[] {
  const m = new Map<string, number>();
  for (const t of txs) if (t.type === "expense") { const ref = R.invoiceRef(t.transaction_date, card.dia_fechamento); m.set(ref, r2((m.get(ref) || 0) + Number(t.amount))); }
  for (const p of pays) if (!m.has(p.fatura_ref)) m.set(p.fatura_ref, 0);
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([ref, total]) => {
    const paid = r2(pays.filter(p => p.fatura_ref === ref).reduce((a, p) => a + Number(p.valor), 0));
    return { ref, total, paid, rem: r2(total - paid), closed: R.isClosed(ref, card.dia_fechamento, today), closing: R.invoiceClosing(ref, card.dia_fechamento), due: R.invoiceDue(ref, card.dia_fechamento, card.dia_vencimento) };
  });
}
const MARK = /<!--link:(\{.*?\})-->/;
const cardLabel = (c: R.Card) => `${c.nome}${c.ultimos_digitos ? " final " + c.ultimos_digitos : ""}`;
const HELP = `Não entendi. Exemplos:\n• **despesa 14,97 mercado**\n• **recebi 1200 do cliente João**\n• **notebook 3000 em 10x no itaú**\n• **paguei a fatura do itaú** ou **paguei 1530 fatura itaú juros 30**\n• Para corrigir o último lançamento: **seria software**, **foi ontem**, **foi no itaú**\n• Consultas: **saldo do mês**, **quanto está a fatura do itaú**`;

export async function handleChat(store: Store, text: string): Promise<{ reply: string }> {
  const ctx = await store.ctx();
  const intent = R.parseIntent(text, ctx);
  switch (intent.kind) {
    case "register": return { reply: await register(store, ctx, intent.tx) };
    case "pay_invoice": return { reply: await payInvoice(store, ctx, intent) };
    case "correct": return { reply: await correct(store, ctx, intent) };
    case "confirm_link": return { reply: await confirmLink(store, ctx) };
    case "query": return { reply: await query(store, ctx, intent) };
    default: return { reply: HELP };
  }
}

async function register(store: Store, ctx: R.Ctx, t: R.ParsedTx) {
  const card = ctx.cards.find(c => c.id === t.cardId) || null;
  const competencia = t.fixa ? R.monthOf(t.date) : null;
  const dup = t.fixa && competencia ? await store.fixaPaid(t.fixa.id, competencia) : false;
  const link = t.fixa && !dup;
  const dates = R.installmentDates(t.date, t.parcelas), parts = R.splitAmount(t.amount, t.parcelas), compra = t.parcelas > 1 ? store.newId() : null;
  const base = { type: t.type, category_id: t.category?.id ?? null, cartao_id: t.cardId, forma_pagamento: t.forma, compra_id: compra, ajuste_tipo: null, centro_custo_id: t.centroId };
  const rows = dates.map((d, i) => ({
    ...base, amount: parts[i], transaction_date: d, parcela_atual: t.parcelas > 1 ? i + 1 : null, total_parcelas: t.parcelas > 1 ? t.parcelas : null,
    description: t.parcelas > 1 ? `${t.description} (${i + 1}/${t.parcelas})` : t.description,
    conta_fixa_id: link ? t.fixa!.id : null, competencia: link ? competencia : null,
  }));
  const saved = await store.insertTx(rows);
  const L: string[] = [];
  L.push(`✅ **${t.type === "revenue" ? "Receita" : "Despesa"} registrada** — ${R.brl(t.amount)}`);
  L.push(`📂 ${t.category?.name ?? "Sem categoria"} · 🗓 ${R.fmtDate(t.date)}${t.forma ? " · " + ({ pix: "Pix", dinheiro: "Dinheiro", boleto: "Boleto", debito: "Débito", credito: "Crédito" } as any)[t.forma] : ""}`);
  if (card) {
    const ref = R.invoiceRef(t.date, card.dia_fechamento);
    L.push(`💳 ${cardLabel(card)} · fatura ${R.fmtMonth(ref)} (vence ${R.fmtDate(R.invoiceDue(ref, card.dia_fechamento, card.dia_vencimento))})${card.dia_fechamento && +t.date.slice(8) >= card.dia_fechamento ? ` — compra a partir da virada (dia ${card.dia_fechamento}): entrou na fatura seguinte` : ""}`);
    if (t.parcelas > 1) { const last = R.invoiceRef(dates[dates.length - 1], card.dia_fechamento); L.push(`🔢 ${t.parcelas}x de ${R.brl(parts[0])} · faturas ${R.fmtMonth(ref)} a ${R.fmtMonth(last)}`); }
  } else if (t.parcelas > 1) L.push(`🔢 ${t.parcelas}x de ${R.brl(parts[0])} · ${R.fmtMonth(R.monthOf(dates[0]))} a ${R.fmtMonth(R.monthOf(dates[dates.length - 1]))}`);
  if (link) L.push(`📌 Conta fixa **${t.fixa!.nome}** marcada como paga em ${R.fmtMonth(competencia!)}`);
  if (dup) L.push(`⚠️ **${t.fixa!.nome}** já estava paga em ${R.fmtMonth(competencia!)}; lancei como despesa avulsa.`);
  if (t.type === "expense" && t.category) {
    const lim = await store.budgetOf(t.category.id);
    if (lim) { const spent = await store.monthSpent(t.category.id, R.monthOf(t.date)), pct = Math.round((spent / lim) * 100);
      if (pct >= 100) L.push(`🔴 **${t.category.name}** passou do orçamento: ${R.brl(spent)} de ${R.brl(lim)} (${pct}%)`);
      else if (pct >= 80) L.push(`🟡 **${t.category.name}** chegou a ${pct}% do orçamento (${R.brl(spent)} de ${R.brl(lim)})`); }
  }
  if (!t.category || !t.matchedKeyword && !t.fixa) {
    if (t.suggestion) {
      const alvo = t.suggestion.fixaName ? `a conta fixa **${t.suggestion.fixaName}**` : `a categoria **${t.suggestion.categoryName}**`;
      const mark = JSON.stringify({ w: t.suggestion.word, c: t.suggestion.categoryId ?? null, f: t.suggestion.fixaId ?? null, t: saved.map(s => s.id) });
      L.push(`❓ Não reconheci “${t.suggestion.word}”. Quer vincular ${alvo}? Responda **sim**.\n<!--link:${mark}-->`);
    } else L.push(`ℹ️ Não identifiquei a categoria e lancei em **${t.category?.name ?? "sem categoria"}**. Corrija com **seria <categoria>**.`);
  }
  return L.join("\n");
}

async function confirmLink(store: Store, ctx: R.Ctx) {
  const last = await store.lastAssistant(); const m = last?.match(MARK);
  if (!m) return "Não há nada pendente para confirmar. " + "Lance uma despesa ou diga **ajuda**.";
  const p = JSON.parse(m[1]) as { w: string; c: string | null; f: string | null; t: string[] };
  if (p.f) {
    const f = ctx.fixas.find(x => x.id === p.f); if (!f) return "Essa conta fixa não existe mais.";
    await store.addFixaWord(f.id, p.w);
    const tx = (await store.lastTx());
    if (tx && p.t.includes(tx.id)) {
      const comp = R.monthOf(tx.transaction_date), paid = await store.fixaPaid(f.id, comp);
      await store.updateTx(p.t, { category_id: f.category_id ?? tx.category_id, ...(paid ? {} : { conta_fixa_id: f.id, competencia: comp, description: f.nome }) });
      return `🔗 Vinculado. A partir de agora **${p.w}** conta como a conta fixa **${f.nome}**${paid ? ". Ela já estava paga neste mês, então o lançamento ficou como despesa avulsa." : " e ela foi marcada como paga."}`;
    }
    return `🔗 Vinculado: **${p.w}** agora conta como **${f.nome}**.`;
  }
  const c = ctx.categories.find(x => x.id === p.c); if (!c) return "Essa categoria não existe mais.";
  await store.addKeyword(c.id, p.w); await store.updateTx(p.t, { category_id: c.id, type: c.type });
  return `🔗 Vinculado. A partir de agora **${p.w}** conta como **${c.name}**, e movi o lançamento.`;
}

async function correct(store: Store, ctx: R.Ctx, i: Extract<R.Intent, { kind: "correct" }>) {
  const last = await store.lastTx(); if (!last) return "Não há lançamento recente para corrigir.";
  const g = await store.groupOf(last); const ids = g.map(x => x.id); const msg: string[] = [];
  if (i.date) {
    const sorted = [...g].sort((a, b) => a.transaction_date.localeCompare(b.transaction_date));
    for (let k = 0; k < sorted.length; k++) await store.updateTx([sorted[k].id], { transaction_date: R.addMonths(i.date, k) });
    msg.push(`data ${R.fmtDate(i.date)}`);
  }
  if (i.card && last.type === "expense") { await store.updateTx(ids, { cartao_id: i.card.id, forma_pagamento: "credito" }); msg.push(`cartão ${i.card.nome}`); }
  if (i.category) { await store.updateTx(ids, { category_id: i.category.id, type: i.category.type }); msg.push(`categoria ${i.category.name}`); }
  return msg.length ? `✏️ Corrigido: ${msg.join(" e ")}${g.length > 1 ? ` (nas ${g.length} parcelas)` : ""}.` : "Não entendi o que corrigir.";
}

async function payInvoice(store: Store, ctx: R.Ctx, i: Extract<R.Intent, { kind: "pay_invoice" }>) {
  if (!ctx.cards.length) return "Você ainda não tem cartões cadastrados. Cadastre em **Cartões**.";
  const cands = i.card ? [i.card] : ctx.cards;
  let pick: { card: R.Card; inv: Invoice } | null = null;
  for (const c of cands) {
    const invs = invoicesOf(c, await store.cardTx(c.id), await store.cardPayments(c.id), ctx.today);
    const x = invs.find(v => v.closed && v.rem > 0.005); if (x) { pick = { card: c, inv: x }; break; }
  }
  if (!pick) return `Não há fatura **fechada** em aberto${i.card ? " no " + i.card.nome : ""}. A fatura aberta só pode ser paga depois da virada.`;
  const { card, inv } = pick; const v = i.amount ?? inv.rem;
  if (!(v > 0)) return "Informe um valor maior que zero.";
  if (v <= inv.rem + 0.005) {
    await store.addPayment({ cartao_id: card.id, fatura_ref: inv.ref, valor: r2(v), pago_em: ctx.today });
    const rest = r2(inv.rem - v);
    return `${rest > 0.005 ? "✅ **Pagamento parcial registrado**" : "✅ **Fatura paga**"}\n💳 ${cardLabel(card)} · fatura ${R.fmtMonth(inv.ref)} (total ${R.brl(inv.total)})\n💰 Pago agora ${R.brl(v)} · restante ${R.brl(Math.max(rest, 0))}\nℹ️ O pagamento não vira despesa de novo: o gasto já foi lançado nas compras.`;
  }
  const diff = r2(v - inv.rem), adj = i.adjustments, sum = r2(adj.reduce((a, x) => a + x.valor, 0));
  if (!adj.length) return `O valor informado (${R.brl(v)}) é **${R.brl(diff)} maior** que os lançamentos da fatura ${R.fmtMonth(inv.ref)} (${R.brl(inv.rem)}).\nO que foi acrescentado? Escreva, por exemplo: **paguei ${String(v).replace(".", ",")} fatura ${card.nome} juros ${String(diff).replace(".", ",")}** (também aceita *tarifa*, *anuidade*, *iof*, *esquecido*). Ou use **Cartões → Pagar**.`;
  if (Math.abs(sum - diff) > 0.01) return `A soma dos itens (${R.brl(sum)}) precisa ser igual à diferença: **${R.brl(diff)}**.`;
  const cat = ctx.categories.find(c => R.normalize(c.name) === "cartao de credito") ?? ctx.categories.find(c => /^outr/.test(R.normalize(c.name)) && c.type === "expense") ?? null;
  const d = R.addDays(inv.closing, -1);
  await store.insertTx(adj.map(a => ({ type: "expense", amount: a.valor, description: `${a.tipo === "juros" ? "Juros e encargos" : a.tipo === "tarifa" ? "Anuidade e tarifas" : "Outro (ajuste)"} · ${card.nome}`, transaction_date: d, category_id: cat?.id ?? null, cartao_id: card.id, forma_pagamento: "credito", compra_id: null, conta_fixa_id: null, competencia: null, ajuste_tipo: a.tipo === "outro" ? "outro" : a.tipo })));
  await store.addPayment({ cartao_id: card.id, fatura_ref: inv.ref, valor: r2(v), pago_em: ctx.today });
  return `✅ **Fatura paga com ajustes**\n💳 ${cardLabel(card)} · fatura ${R.fmtMonth(inv.ref)}\n➕ Acrescentado à fatura: ${adj.map(a => `${a.tipo} ${R.brl(a.valor)}`).join(", ")} (categoria **${cat?.name ?? "Outros"}**)\n💰 Pago ${R.brl(v)}`;
}

async function query(store: Store, ctx: R.Ctx, i: Extract<R.Intent, { kind: "query" }>) {
  if (i.what === "saldo" || i.what === "top") {
    const s = await store.summary(R.monthOf(ctx.today));
    return `📊 **Resultado de ${R.fmtMonth(R.monthOf(ctx.today))}**\n• Receitas: ${R.brl(s.rev)}\n• Despesas: ${R.brl(s.exp)}\n• **Resultado: ${R.brl(s.rev - s.exp)}**${s.top.length ? "\n\n**Maiores gastos:**\n" + s.top.slice(0, 5).map(t => `• ${t.name}: ${R.brl(t.total)}`).join("\n") : ""}`;
  }
  if (i.what === "hoje") {
    const l = await store.dayTx(ctx.today); if (!l.length) return "Nenhum lançamento hoje.";
    return `🗓 **Hoje (${R.fmtDate(ctx.today)})**\n` + l.map(t => `• ${t.description}: ${t.type === "revenue" ? "+" : "−"} ${R.brl(Number(t.amount))}`).join("\n");
  }
  const cs = i.card ? [i.card] : ctx.cards; if (!cs.length) return "Você ainda não tem cartões cadastrados.";
  const out: string[] = [];
  for (const c of cs) {
    const invs = invoicesOf(c, await store.cardTx(c.id), await store.cardPayments(c.id), ctx.today).filter(v => v.rem > 0.005 || !v.closed);
    out.push(`💳 **${cardLabel(c)}**\n` + (invs.length ? invs.map(v => `• ${R.fmtMonth(v.ref)} — ${v.closed ? "fechada" : "aberta"} · ${R.brl(v.rem)}${v.paid > 0 ? ` (pago ${R.brl(v.paid)})` : ""} · vence ${R.fmtDate(v.due)}`).join("\n") : "• Sem fatura em aberto."));
  }
  return out.join("\n\n");
}
