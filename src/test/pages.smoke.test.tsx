import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { fake } = vi.hoisted(() => {
  const tables: Record<string, any[]> = {};
  const mkq = (rows: any[], single = false): any => new Proxy(function () {}, {
    get(_t, k: string) {
      if (k === "then") return (res: any, rej?: any) => Promise.resolve({ data: single ? rows[0] ?? null : rows, error: null }).then(res, rej);
      if (k === "maybeSingle" || k === "single") return () => mkq(rows, true);
      return () => mkq(rows, single);
    },
    apply() { return mkq(rows, single); },
  });
  const fake = {
    tables, from: (t: string) => mkq(tables[t] || []), rpc: async () => ({ data: 0, error: null }),
    auth: { getSession: async () => ({ data: { session: { user: { id: "u1" } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  };
  return { fake };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: fake }));

import Orcamentos from "@/pages/Orcamentos";
import Cartoes from "@/pages/Cartoes";
import ContasFixas from "@/pages/ContasFixas";
import Categorias from "@/pages/Categorias";
import { todayBR } from "@/lib/br";

(globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
const hoje = todayBR();
fake.tables.profiles = [{ empresa_id: "E1" }];
fake.tables.categories = [
  { id: "c1", name: "Alimentação", icon: "🍔", type: "expense", ativo: true, keywords: ["mercado"] },
  { id: "c2", name: "Vendas", icon: "🛒", type: "revenue", ativo: true, keywords: [] },
];
fake.tables.orcamentos = [{ id: "o1", category_id: "c1", valor_limite: 500 }];
fake.tables.cartoes = [{ id: "k1", nome: "Itaú", ultimos_digitos: "5972", limite: 1500, dia_fechamento: 8, dia_vencimento: 15, ativo: true, bandeira: null }];
fake.tables.transactions = [{ id: "t1", amount: 450, type: "expense", description: "Mercado", transaction_date: hoje, category_id: "c1", cartao_id: "k1", compra_id: null, conta_fixa_id: null, competencia: null, ajuste_tipo: null, forma_pagamento: "credito" }];
fake.tables.fatura_pagamentos = [];
fake.tables.contas_fixas = [{ id: "f1", nome: "Aluguel", valor_previsto: 1500, dia_vencimento: 5, category_id: "c1", palavras: [], cartao_id: null, auto_cartao: false, ativo: true, pular: [] }];
const ui = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);

describe("telas novas renderizam sem erro (banco simulado)", () => {
  it("Orçamentos: 450 de 500 = 90% e categoria", async () => { ui(<Orcamentos />); expect((await screen.findAllByText("90%")).length).toBeGreaterThan(0); expect(screen.getAllByText(/Alimentação/).length).toBeGreaterThan(0); expect(screen.getByText(/Orçado x gasto/)).toBeTruthy(); });
  it("Cartões: cartão, virada e fatura", async () => { ui(<Cartoes />); expect(await screen.findByText("Itaú")).toBeTruthy(); expect(screen.getByText(/virada dia 8/)).toBeTruthy(); expect((await screen.findAllByText(/Fatura/)).length).toBeGreaterThan(0); });
  it("Contas fixas: lista e resumo do mês", async () => { ui(<ContasFixas />); expect(await screen.findByText("Aluguel")).toBeTruthy(); expect(screen.getByText(/Contas pagas em/)).toBeTruthy(); });
  it("Categorias: grupos e palavras-chave", async () => { ui(<Categorias />); expect(await screen.findByText(/Despesas/)).toBeTruthy(); expect(await screen.findByText("mercado")).toBeTruthy(); });
});
