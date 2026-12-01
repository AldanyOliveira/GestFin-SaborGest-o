import { describe, expect, it } from "vitest";
import { defaultCategories, classifyCategory, invoiceMonth, closingDate, keywordMatches, paymentIntent, monthBounds } from "../../supabase/functions/_shared/financial-rules";
const categories = defaultCategories.map(c => ({ ...c, keywords: c.keywords.split(", ") }));
describe("Categorias oficiais", () => {
  it.each(categories.flatMap(c => c.keywords.map(k => [k, c.type, c.name])))("%s é associado a %s / %s", (keyword, type, name) => {
    expect(classifyCategory(keyword, type, categories)?.name).toBe(name);
  });
  it("prioriza compra específica em vez do banco", () => expect(classifyCategory("natação no nubank", "expense", categories)?.name).toBe("Educação/Esportes"));
  it("não confunde palavras curtas com partes de outras palavras", () => expect(keywordMatches("compras", "br")).toBe(false));
  it("não usa palavra de despesa em receita", () => expect(classifyCategory("mentoria paga", "revenue", categories)?.name).toBe("Consultoria"));
});
describe("Faturas", () => {
  it("fecha mensalmente no dia definido, inclusive compras não parceladas", () => {
    expect(invoiceMonth("2026-10-09", 10)).toBe("2026-10");
    expect(invoiceMonth("2026-10-10", 10)).toBe("2026-11");
    expect(invoiceMonth("2026-12-11", 10, 1)).toBe("2027-02");
  });
  it("ajusta fechamento em meses curtos", () => expect(closingDate("2026-02", 31)).toBe("2026-02-28"));
  it("consulta sem pagar quando não há valor", () => {
    expect(paymentIntent("pagamento cartão C6")).toBe("query");
    expect(paymentIntent("pagamento fatura cartão C6")).toBe("query");
    expect(paymentIntent("paguei a fatura cartão C6")).toBe("pay");
    expect(paymentIntent("pagamento cartão C6 R$ 100")).toBe("pay");
    expect(paymentIntent("consulta fatura cartão C6")).toBe("query");
  });
  it("consulta limites reais do mês, nunca dia 31 inexistente", () => expect(monthBounds("2026-02")).toEqual({ start: "2026-02-01", end: "2026-03-01" }));
});