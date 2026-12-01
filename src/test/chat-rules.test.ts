import { describe, expect, it } from "vitest";
import { defaultCategories } from "../../supabase/functions/_shared/financial-rules";
import * as R from "../../supabase/functions/_shared/chat-rules";

const categories = defaultCategories.map((c, i) => ({ id: "c" + i, name: c.name, type: c.type, keywords: c.keywords.split(", ") }))
  .concat([{ id: "agua", name: "Água", type: "expense", keywords: ["agua", "saneamento"] }, { id: "pet", name: "Pet", type: "expense", keywords: ["veterinario"] } as any]);
const cards = [{ id: "k1", nome: "Master", ultimos_digitos: "0001", dia_fechamento: 3, dia_vencimento: 10 }, { id: "k2", nome: "Itaú", ultimos_digitos: "5972", dia_fechamento: 8, dia_vencimento: 15 }];
const fixas = [{ id: "f1", nome: "Provedor em nuvem", palavras: ["nuvem", "hospedagem"], category_id: categories.find(c => c.name === "Software")!.id, cartao_id: "k1", valor_previsto: 9.99 },
  { id: "f2", nome: "Aluguel", palavras: ["locação"], category_id: categories.find(c => c.name === "Aluguel")!.id, cartao_id: null, valor_previsto: 0 },
  { id: "f3", nome: "Energia", palavras: ["luz"], category_id: categories.find(c => c.name === "Energia")!.id, cartao_id: null, valor_previsto: 0 }];
const ctx = { categories, cards, fixas, learned: [], today: "2026-11-14" };
const reg = (t: string, c = ctx) => { const i = R.parseIntent(t, c); if (i.kind !== "register") throw new Error("não registrou: " + t + " → " + i.kind); return i.tx; };

describe("valores e datas", () => {
  it.each([["despesa 14,97 mercado", 14.97], ["recebi 1200 do cliente João", 1200], ["despesa 1.250,50 aluguel", 1250.5], ["notebook 3000 em 10x no itaú", 3000], ["gastei 15000 em equipamento", 15000], ["despesa 89 uber", 89]])("%s → %d", (t, v) => expect(reg(t).amount).toBe(v));
  it("10x de 300 = 3000 total", () => { const t = reg("notebook 10x de 300 no itaú"); expect(t.amount).toBe(3000); expect(t.parcelas).toBe(10); expect(t.perInstallment).toBe(300); });
  it("datas: ontem, dia N, dd/mm e fuso de São Paulo", () => {
    expect(reg("uber 20 ontem").date).toBe("2026-11-13"); expect(reg("uber 20 dia 2").date).toBe("2026-11-02"); expect(reg("uber 20 dia 30").date).toBe("2026-10-30");
    expect(reg("uber 20 05/11").date).toBe("2026-11-05"); expect(R.todayBR(new Date("2026-11-01T01:30:00Z"))).toBe("2026-10-31");
  });
  it("não confunde data/final do cartão com valor", () => { expect(reg("uber 50 dia 5").amount).toBe(50); expect(reg("mercado 80 itaú final 5972").amount).toBe(80); });
});
describe("categorias", () => {
  it("domínio → Software (e não 'Outros')", () => expect(reg("Pagamento dominio empresa 130,98").category?.name).toBe("Software"));
  it("plural/singular: exames → exame; jogos → jogo", () => { expect(R.hasTerm("exames 200", "exame")).toBe(true); expect(R.hasTerm("jogo 50", "jogos")).toBe(true); });
  it("receita identificada por verbo ou categoria", () => { expect(reg("recebi 1200 do cliente João").type).toBe("revenue"); expect(reg("venda balcão 300").category?.name).toBe("Vendas"); });
  it("banco não vence a compra específica", () => expect(reg("natação 120 no nubank").category?.name).toBe("Educação/Esportes"));
  it("sem pista cai em Outros Gastos", () => expect(reg("despesa 50 xyzabc").category?.name).toBe("Outros Gastos"));
});
describe("sugestão de vínculo (erro de digitação)", () => {
  it("lux → conta fixa Energia", () => expect(reg("lux 150").suggestion).toMatchObject({ word: "lux", fixaName: "Energia" }));
  it("jodo → palavra judô da categoria Educação/Esportes", () => expect(reg("jodo 80").suggestion).toMatchObject({ word: "jodo", categoryName: "Educação/Esportes" }));
  it("veterinaro → categoria Pet", () => expect(reg("veterinaro 90").suggestion).toMatchObject({ word: "veterinaro", categoryName: "Pet" }));
  it("palavra conhecida não gera sugestão", () => { expect(reg("luz 150").suggestion).toBeNull(); expect(reg("exames 200").suggestion).toBeNull(); });
  it("sem parecido não sugere", () => expect(reg("despesa 50 xyzabc").suggestion).toBeNull());
});
describe("cartão e parcelas", () => {
  it("parcelado no cartão citado", () => { const t = reg("notebook 3000 em 10x no itaú"); expect(t).toMatchObject({ parcelas: 10, cardId: "k2", forma: "credito" }); });
  it("sem citar cartão usa nenhum quando há vários", () => expect(reg("mercado 80 no cartão").cardId).toBeNull());
  it("com um único cartão usa ele", () => expect(reg("mercado 80 no cartão", { ...ctx, cards: [cards[0]] }).cardId).toBe("k1"));
  it("conta fixa no cartão herda o cartão e a categoria", () => { const t = reg("nuvem 9,99"); expect(t).toMatchObject({ cardId: "k1", description: "Provedor em nuvem" }); expect(t.category?.name).toBe("Software"); });
  it("divide parcelas fechando o total", () => { const p = R.splitAmount(100, 3); expect(p).toEqual([33.33, 33.33, 33.34]); });
  it("datas das parcelas mês a mês, respeitando meses curtos", () => expect(R.installmentDates("2026-01-31", 3)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]));
});
describe("faturas (virada no dia do fechamento)", () => {
  it("compra antes/depois da virada", () => { expect(R.invoiceRef("2026-11-02", 3)).toBe("2026-11"); expect(R.invoiceRef("2026-11-03", 3)).toBe("2026-12"); });
  it("fechada só depois do dia de fechamento", () => { expect(R.isClosed("2026-11", 3, "2026-11-02")).toBe(false); expect(R.isClosed("2026-11", 3, "2026-11-03")).toBe(true); });
  it("vencimento no mês do fechamento ou no seguinte", () => { expect(R.invoiceDue("2026-11", 3, 10)).toBe("2026-11-10"); expect(R.invoiceDue("2026-11", 25, 5)).toBe("2026-12-05"); });
});
describe("intenções", () => {
  it("pagar fatura com valor e ajustes", () => {
    const i = R.parseIntent("paguei 1530 fatura itaú juros 30 tarifa 12,5", ctx);
    expect(i).toMatchObject({ kind: "pay_invoice", amount: 1530 }); expect((i as any).card.id).toBe("k2"); expect((i as any).adjustments).toEqual([{ tipo: "juros", valor: 30 }, { tipo: "tarifa", valor: 12.5 }]);
  });
  it("paguei a fatura (sem valor) = quitar", () => expect(R.parseIntent("paguei a fatura do itaú", ctx)).toMatchObject({ kind: "pay_invoice", amount: null }));
  it("consulta de fatura não paga", () => expect(R.parseIntent("quanto está a fatura do itaú", ctx).kind).toBe("query"));
  it("correção: seria software / foi ontem / foi no itaú", () => {
    expect(R.parseIntent("seria software", ctx)).toMatchObject({ kind: "correct" }); expect((R.parseIntent("foi ontem", ctx) as any).date).toBe("2026-11-13"); expect((R.parseIntent("foi no itaú", ctx) as any).card.id).toBe("k2");
  });
  it("confirmação e ajuda", () => { expect(R.parseIntent("sim", ctx).kind).toBe("confirm_link"); expect(R.parseIntent("oi tudo bem", ctx).kind).toBe("help"); });
});
