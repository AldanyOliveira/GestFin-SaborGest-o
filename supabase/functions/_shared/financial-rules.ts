export const normalize = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export const keywordMatches = (text: string, keyword: string) => (` ${normalize(text)} `).includes(` ${normalize(keyword)} `);
export const defaultCategories = [
  { name: "Alimentação", type: "expense", icon: "🍔", keywords: "lanche, ifood, restaurante, padaria, almoço, janta, café, uber eats, pizzaria, mercado, lanchonete, marmita, coffee break, doces, salgados" },
  { name: "Aluguel", type: "expense", icon: "🏠", keywords: "aluguel, locação, condomínio, imobiliária, caução, galpão, sala comercial, escritório" },
  { name: "Água", type: "expense", icon: "💧", keywords: "agua, saneamento, sabesp, copasa, sanepar, caesb" },
  { name: "Cartão de crédito", type: "expense", icon: "💵", keywords: "fatura, visa, mastercard, amex, elo, itaucard, nubank, bradesco, parcelas" },
  { name: "Combustível", type: "expense", icon: "⛽", keywords: "gasolina, etanol, diesel, posto, shell, ipiranga, br, abastecimento, gnv" },
  { name: "Educação/Esportes", type: "expense", icon: "🎓", keywords: "curso, faculdade, udemy, hotmart, alura, mentoria, workshop, academia, crossfit, natação, futebol, treinamento, palestra, livros, judô, escola" },
  { name: "Encargos Trabalhistas", type: "expense", icon: "📑", keywords: "fgts, inss, irrf, rescisão, decimo terceiro, 13º, férias, vale transporte, vt, vale refeição, vr, plano de saúde, seguro desemprego" },
  { name: "Energia", type: "expense", icon: "⚡", keywords: "luz, energia, equatorial, enel, neoenergia, cemig, cpfl, eletropaulo" },
  { name: "Impostos", type: "expense", icon: "📋", keywords: "das, simples nacional, mei, pis, cofins, icms, iss, iptu, ipva, irpj, tributos, taxa prefeitura, darf" },
  { name: "Internet/Telefone", type: "expense", icon: "📱", keywords: "internet, wifi, claro, vivo, tim, oi, plano celular, telefone fixo, link dedicado" },
  { name: "Lazer", type: "expense", icon: "📁", keywords: "cinema, netflix, spotify, bar, balada, show, viagem, hotel, airbnb, jogos, psn, steam, entretenimento" },
  { name: "Manutenção", type: "expense", icon: "🔧", keywords: "reforma, conserto, pintura, encanador, eletricista, material de construção, ar condicionado, troca de lâmpada, reparo" },
  { name: "Marketing", type: "expense", icon: "📢", keywords: "facebook ads, google ads, instagram ads, tráfego pago, agência, panfleteiro, designer, logo, branding, anúncio, propaganda, gráfica, cartaz" },
  { name: "Material de Escritório", type: "expense", icon: "📎", keywords: "papel, caneta, caderno, grampeador, tinta impressora, folha sulfite, pasta, post-it, tesoura, impressões" },
  { name: "Outros Gastos", type: "expense", icon: "📦", keywords: "imprevisto, taxa bancaria, juros, multa, anuidade, despesa geral, lixo, cartório, xerox" },
  { name: "Salários", type: "expense", icon: "💰", keywords: "salário, folha de pagamento, adiantamento, comissão, pro-labore, pagamento funcionários, contracheque" },
  { name: "Serviços Terceirizados", type: "expense", icon: "🤝", keywords: "consultor externo, freelancer, freela, motoboy, contabilidade, contador, advogado, honorários, segurança, faxineira, diarista, limpeza" },
  { name: "Software", type: "expense", icon: "💻", keywords: "aws, cloud, chatgpt, canva, notion, asana, trello, rd station, crm, erp, hospedagem, domínio, go daddy, hostgator, slack, zoom" },
  { name: "Transporte", type: "expense", icon: "🚗", keywords: "uber, 99, táxi, metrô, ônibus, passagem, pedágio, estacionamento, rodoviária, aeroporto" },
  { name: "Consultoria", type: "revenue", icon: "💼", keywords: "consultoria, mentoria paga, assessoria, diagnóstico, auditoria, hora técnica, aconselhamento" },
  { name: "Outras Receitas", type: "revenue", icon: "💵", keywords: "rendimento, pix recebido, estorno, reembolso, venda de ativo, doação, patrocínio" },
  { name: "Serviços", type: "revenue", icon: "🔧", keywords: "prestação de serviço, mão de obra, contrato, mensalidade cliente, projeto, instalação, assistência técnica" },
  { name: "Vendas", type: "revenue", icon: "🛒", keywords: "venda, produto, e-commerce, loja, pedido, faturamento, recebimento maquininha, venda balcão" },
] as const;

export function classifyCategory<T extends { name: string; type: string; keywords?: string[] }>(text: string, type: string, categories: T[]): T | undefined {
  const matches = categories.filter(c => c.type === type).flatMap(category =>
    (category.keywords || []).filter(k => keywordMatches(text, k)).map(keyword => ({ category, keyword })),
  );
  // A bank/payment method never overrides a more specific description of the purchase.
  matches.sort((a, b) => Number(a.category.name === "Cartão de crédito") - Number(b.category.name === "Cartão de crédito") || normalize(b.keyword).length - normalize(a.keyword).length);
  return matches[0]?.category;
}
export function monthBounds(month: string) {
  const [year, m] = month.split("-").map(Number);
  return { start: `${month}-01`, end: new Date(Date.UTC(year, m, 1)).toISOString().slice(0, 10) };
}
export function invoiceMonth(date: string, closingDay: number | null, installment = 0) {
  const [year, month, day] = date.split("-").map(Number);
  const effectiveDay = Math.min(closingDay || 31, new Date(Date.UTC(year, month, 0)).getUTCDate());
  return new Date(Date.UTC(year, month - 1 + (closingDay && day >= effectiveDay ? 1 : 0) + installment, 1)).toISOString().slice(0, 7);
}
export function closingDate(month: string, day: number | null) {
  const [year, m] = month.split("-").map(Number);
  return `${month}-${String(Math.min(day || 31, new Date(Date.UTC(year, m, 0)).getUTCDate())).padStart(2, "0")}`;
}
export function paymentIntent(message: string): "query" | "pay" | null {
  const text = normalize(message);
  if (!keywordMatches(text, "cartao") && !keywordMatches(text, "fatura")) return null;
  if (/\b(consultar|consulta|saldo|aberto|aberta|quanto|mostrar)\b/.test(text)) return "query";
  if (/\b(paguei|pago|quitei|quitar|confirmo|confirmar)\b/.test(text)) return "pay";
  if (/\b(pagamento|pagar)\b/.test(text)) return /\d/.test(text.replace(/\bc\d+\b/g, "").replace(/\bfinal\s+\d{4}\b/g, "")) ? "pay" : "query";
  return null;
}