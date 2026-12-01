import { describe, expect, it } from "vitest";
import { defaultCategories } from "../../supabase/functions/_shared/financial-rules";
import { handleChat, invoicesOf, type Store, type Tx } from "../../supabase/functions/_shared/chat-core";

function makeStore(today = "2026-11-14") {
  const categories: any[] = (defaultCategories.map((c, i) => ({ id: "c" + i, name: c.name, type: c.type, keywords: c.keywords.split(", ") })) as any[]).concat([{ id: "pet", name: "Pet", type: "expense", keywords: ["veterinario"] }]);
  const cards = [{ id: "k1", nome: "Master", ultimos_digitos: "0001", dia_fechamento: 3, dia_vencimento: 10 }, { id: "k2", nome: "Itaú", ultimos_digitos: "5972", dia_fechamento: 8, dia_vencimento: 15 }];
  const fixas: any[] = [{ id: "f1", nome: "Provedor em nuvem", palavras: ["nuvem"], category_id: categories.find(c => c.name === "Software").id, cartao_id: "k1" }, { id: "f3", nome: "Energia", palavras: ["luz"], category_id: categories.find(c => c.name === "Energia").id, cartao_id: null }];
  const txs: Tx[] = []; const pays: any[] = []; const msgs: string[] = []; const budgets: Record<string, number> = {}; let n = 0;
  const s: Store & { txs: Tx[]; pays: any[]; categories: any[]; fixas: any[]; budgets: any; say(m: string): void } = {
    txs, pays, categories, fixas, budgets, say: (m: string) => msgs.push(m),
    ctx: async () => ({ categories, cards, fixas, learned: [], today }),
    newId: () => "id" + ++n,
    insertTx: async rows => rows.map(r => { const t = { ...r, id: "t" + ++n } as Tx; txs.push(t); return t; }),
    lastTx: async () => txs[txs.length - 1] ?? null,
    groupOf: async t => (t.compra_id ? txs.filter(x => x.compra_id === t.compra_id) : [t]),
    updateTx: async (ids, p) => { txs.filter(t => ids.includes(t.id)).forEach(t => Object.assign(t, p)); },
    fixaPaid: async (f, c) => txs.some(t => t.conta_fixa_id === f && t.competencia === c),
    monthSpent: async (cat, m) => txs.filter(t => t.category_id === cat && t.type === "expense" && t.transaction_date.startsWith(m)).reduce((a, t) => a + t.amount, 0),
    budgetOf: async c => budgets[c] ?? null,
    addKeyword: async (c, k) => { categories.find(x => x.id === c).keywords.push(k); },
    addFixaWord: async (f, k) => { fixas.find(x => x.id === f).palavras.push(k); },
    cardTx: async c => txs.filter(t => t.cartao_id === c && t.ajuste_tipo !== "x"),
    cardPayments: async c => pays.filter(p => p.cartao_id === c),
    addPayment: async p => { pays.push(p); },
    summary: async m => { const x = txs.filter(t => t.transaction_date.startsWith(m)); return { rev: x.filter(t => t.type === "revenue").reduce((a, t) => a + t.amount, 0), exp: x.filter(t => t.type === "expense").reduce((a, t) => a + t.amount, 0), top: [] }; },
    dayTx: async d => txs.filter(t => t.transaction_date === d),
    lastAssistant: async () => msgs[msgs.length - 1] ?? null,
  };
  return s;
}
const say = async (s: ReturnType<typeof makeStore>, t: string) => { const r = (await handleChat(s, t)).reply; s.say(r); return r; };

describe("chat: registrar", () => {
  it("despesa simples com categoria", async () => { const s = makeStore(); const r = await say(s, "Pagamento dominio empresa 130,98"); expect(r).toContain("Despesa registrada"); expect(s.txs[0]).toMatchObject({ amount: 130.98, transaction_date: "2026-11-14" }); expect(r).toContain("Software"); });
  it("valor de 4 dígitos sem ponto", async () => { const s = makeStore(); await say(s, "recebi 1200 do cliente João"); expect(s.txs[0]).toMatchObject({ amount: 1200, type: "revenue" }); });
  it("parcelado: 10 lançamentos, datas mensais, soma exata", async () => {
    const s = makeStore(); const r = await say(s, "notebook 3000 em 10x no itaú");
    expect(s.txs).toHaveLength(10); expect(s.txs.reduce((a, t) => a + t.amount, 0)).toBeCloseTo(3000, 2);
    expect(s.txs[0].transaction_date).toBe("2026-11-14"); expect(s.txs[9].transaction_date).toBe("2027-08-14"); expect(new Set(s.txs.map(t => t.compra_id)).size).toBe(1); expect(r).toContain("10x de");
  });
  it("compra depois da virada vai para a fatura seguinte", async () => { const s = makeStore(); const r = await say(s, "mercado 80 no itaú"); expect(r).toContain("dez/2026"); expect(r).toContain("a partir da virada"); });
  it("alerta de orçamento (mês com 30 dias não quebra)", async () => {
    const s = makeStore("2026-04-30"); s.budgets["c0"] = 100; const r = await say(s, "restaurante 85"); expect(r).toContain("85%");
  });
});
describe("chat: conta fixa", () => {
  it("lança no cartão e marca a conta como paga; repetir avisa", async () => {
    const s = makeStore(); const r1 = await say(s, "nuvem 9,99"); expect(r1).toContain("marcada como paga"); expect(s.txs[0]).toMatchObject({ conta_fixa_id: "f1", competencia: "2026-11", cartao_id: "k1" });
    const r2 = await say(s, "nuvem 9,99"); expect(r2).toContain("já estava paga"); expect(s.txs[1].conta_fixa_id).toBeNull();
  });
});
describe("chat: erro de digitação → vincular", () => {
  it("lux → Energia (conta fixa) e aprende a palavra", async () => {
    const s = makeStore(); const r = await say(s, "lux 150"); expect(r).toContain("Quer vincular"); expect(s.txs[0].conta_fixa_id).toBeNull();
    const r2 = await say(s, "sim"); expect(r2).toContain("Vinculado"); expect(s.txs[0].conta_fixa_id).toBe("f3"); expect(s.fixas[1].palavras).toContain("lux");
    const r3 = await say(s, "lux 160"); expect(r3).not.toContain("Quer vincular");
  });
  it("veterinaro → categoria Pet", async () => { const s = makeStore(); await say(s, "veterinaro 90"); await say(s, "sim"); expect(s.txs[0].category_id).toBe("pet"); expect(s.categories.find(c => c.id === "pet").keywords).toContain("veterinaro"); });
  it("'sim' sem pendência não faz nada", async () => { const s = makeStore(); expect(await say(s, "sim")).toContain("nada pendente"); });
});
describe("chat: corrigir último lançamento", () => {
  it("seria software / foi ontem (todas as parcelas)", async () => {
    const s = makeStore(); await say(s, "algo 300 em 3x no itaú"); expect(await say(s, "seria software")).toContain("3 parcelas");
    expect(s.txs.every(t => t.category_id === s.categories.find(c => c.name === "Software").id)).toBe(true);
    await say(s, "foi dia 2"); expect(s.txs.map(t => t.transaction_date)).toEqual(["2026-11-02", "2026-12-02", "2027-01-02"]);
  });
});
describe("chat: fatura do cartão", () => {
  const prep = async () => { const s = makeStore("2026-11-14"); await say(s, "compra 100 no itaú 20/10"); await say(s, "outra 50 no itaú 25/10"); return s; };
  it("totais por fatura respeitam o fechamento", async () => {
    const s = await prep(); const inv = invoicesOf({ id: "k2", nome: "Itaú", dia_fechamento: 8, dia_vencimento: 15 }, s.txs, [], "2026-11-14");
    expect(inv).toHaveLength(1); expect(inv[0]).toMatchObject({ ref: "2026-11", total: 150, closed: true, due: "2026-11-15" });
  });
  it("quitar a fatura fechada", async () => { const s = await prep(); const r = await say(s, "paguei a fatura do itaú"); expect(r).toContain("Fatura paga"); expect(s.pays[0]).toMatchObject({ valor: 150, fatura_ref: "2026-11" }); });
  it("pagamento parcial e depois o restante", async () => {
    const s = await prep(); expect(await say(s, "paguei 100 fatura itaú")).toContain("parcial"); expect(await say(s, "paguei a fatura do itaú")).toContain("50,00"); expect(s.pays.map(p => p.valor)).toEqual([100, 50]);
  });
  it("valor maior que o lançado pergunta o que foi acrescentado", async () => { const s = await prep(); const r = await say(s, "paguei 180 fatura itaú"); expect(r).toContain("maior"); expect(s.pays).toHaveLength(0); });
  it("valor maior + juros: cria ajuste em 'Cartão de crédito' e quita", async () => {
    const s = await prep(); const r = await say(s, "paguei 180 fatura itaú juros 30"); expect(r).toContain("com ajustes");
    const aj = s.txs.find(t => t.ajuste_tipo === "juros")!; expect(aj).toMatchObject({ amount: 30, cartao_id: "k2", transaction_date: "2026-11-07" }); expect(s.categories.find(c => c.id === aj.category_id).name).toBe("Cartão de crédito");
    expect(s.pays[0].valor).toBe(180); const inv = invoicesOf({ id: "k2", nome: "Itaú", dia_fechamento: 8, dia_vencimento: 15 }, s.txs, s.pays, "2026-11-14"); expect(inv[0].rem).toBe(0);
  });
  it("soma dos ajustes diferente da diferença é recusada", async () => { const s = await prep(); expect(await say(s, "paguei 180 fatura itaú juros 10")).toContain("precisa ser igual"); expect(s.pays).toHaveLength(0); });
  it("fatura aberta não pode ser paga", async () => { const s = makeStore("2026-11-05"); await say(s, "compra 100 no itaú 02/11"); expect(await say(s, "paguei a fatura do itaú")).toContain("fechada"); });
  it("consulta de fatura", async () => { const s = await prep(); expect(await say(s, "quanto está a fatura do itaú")).toContain("fechada"); });
});
describe("chat: saldo", () => { it("resumo do mês", async () => { const s = makeStore(); await say(s, "recebi 1000 venda"); await say(s, "mercado 300"); const r = await say(s, "saldo do mês"); expect(r).toContain("700,00"); }); });
