// Regras puras do chat financeiro (sem rede, sem banco, sem IA): testáveis e iguais no servidor e na tela.
import { normalize, closingDate, invoiceMonth } from "./financial-rules.ts";
export { normalize };

export type Cat = { id: string; name: string; type: string; keywords?: string[] | null };
export type Card = { id: string; nome: string; ultimos_digitos?: string | null; dia_fechamento?: number | null; dia_vencimento?: number | null };
export type Fixa = { id: string; nome: string; palavras?: string[] | null; category_id?: string | null; cartao_id?: string | null; valor_previsto?: number | null };
export type Centro = { id: string; nome: string };
export type Ctx = { categories: Cat[]; cards: Card[]; fixas: Fixa[]; learned?: { keyword: string; categoria_id: string }[]; centros?: Centro[]; today: string };

// ---------- datas (sempre no fuso de São Paulo; nunca toISOString de data local) ----------
export const todayBR = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
const pad = (n: number) => String(n).padStart(2, "0");
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export function addMonths(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const yy = t.getUTCFullYear(), mm = t.getUTCMonth() + 1;
  return `${yy}-${pad(mm)}-${pad(Math.min(d, daysInMonth(yy, mm)))}`;
}
export const addDays = (date: string, n: number) => new Date(Date.parse(date + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const monthOf = (date: string) => date.slice(0, 7);
export const nextMonth = (month: string) => addMonths(month + "-01", 1).slice(0, 7);
export const fmtDate = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
export const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const fmtMonth = (m: string) => `${MESES[+m.slice(5, 7) - 1]}/${m.slice(0, 4)}`;
export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------- texto ----------
export const stem = (w: string) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w);
export const normStem = (t: string) => normalize(t).split(" ").filter(Boolean).map(stem).join(" ");
export const hasTerm = (text: string, term: string) => { const q = normStem(term); return q.length > 0 && ` ${normStem(text)} `.includes(` ${q} `); };

export function toNumber(raw: string) {
  const s = raw.replace(/[^\d.,]/g, "");
  if (s.includes(",")) return parseFloat(s.replace(/\./g, "").replace(",", "."));
  return /^\d{1,3}(\.\d{3})+$/.test(s) ? parseFloat(s.replace(/\./g, "")) : parseFloat(s);
}
const AMOUNT_RX = /(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/;

export function parseDate(text: string, today: string): string | null {
  const s = normalize(text);
  if (/\banteontem\b/.test(s)) return addDays(today, -2);
  if (/\bontem\b/.test(s)) return addDays(today, -1);
  if (/\bhoje\b/.test(s)) return today;
  let m = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (m) {
    let y = m[3] ? +m[3] : +today.slice(0, 4); if (y < 100) y += 2000;
    const mo = +m[2], d = +m[1]; if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
    return `${y}-${pad(mo)}-${pad(d)}`;
  }
  m = s.match(/\bdia (\d{1,2})\b/);
  if (m) {
    const y = +today.slice(0, 4), mo = +today.slice(5, 7), d = +m[1];
    let cand = `${y}-${pad(mo)}-${pad(Math.min(d, daysInMonth(y, mo)))}`;
    if (cand > today) { cand = addMonths(`${y}-${pad(mo)}-01`, -1); const [yy, mm] = cand.split("-").map(Number); cand = `${yy}-${pad(mm)}-${pad(Math.min(d, daysInMonth(yy, mm)))}`; }
    return cand;
  }
  return null;
}

export function parseInstallments(text: string): { n: number; per: number | null; rest: string } {
  let m = text.match(/\b(\d{1,2})\s*x\s*de\s*(?:r\$\s*)?(\d[\d.,]*)/i);
  if (m && +m[1] >= 2 && +m[1] <= 48) return { n: +m[1], per: toNumber(m[2]), rest: text.replace(m[0], " ") };
  m = text.match(/\b(?:em\s*)?(\d{1,2})\s*(?:x|parcelas?)\b/i) || text.match(/\bparcelad[oa]\s*(?:em\s*)?(\d{1,2})\b/i);
  if (m && +m[1] >= 2 && +m[1] <= 48) return { n: +m[1], per: null, rest: text.replace(m[0], " ") };
  return { n: 1, per: null, rest: text };
}

// ---------- categorias ----------
const BANK_CAT = "cartao de credito";
export function classify(text: string, cats: Cat[], learned: Ctx["learned"] = [], type?: string): { cat: Cat; kw: string } | null {
  let best: { cat: Cat; kw: string; len: number; bank: number } | null = null;
  const consider = (cat: Cat, kw: string) => {
    if (type && cat.type !== type) return;
    if (!hasTerm(text, kw)) return;
    const len = normStem(kw).length, bank = normalize(cat.name) === BANK_CAT ? 1 : 0;
    if (!best || bank < best.bank || (bank === best.bank && len > best.len)) best = { cat, kw, len, bank };
  };
  for (const c of cats) { consider(c, c.name); for (const k of c.keywords || []) consider(c, k); }
  for (const l of learned || []) { const c = cats.find(x => x.id === l.categoria_id); if (c) consider(c, l.keyword); }
  return best ? { cat: (best as any).cat, kw: (best as any).kw } : null;
}

export function editDistance(a: string, b: string) {
  const m = a.length, n = b.length, d: number[][] = [];
  for (let i = 0; i <= m; i++) { d[i] = [i]; for (let j = 1; j <= n; j++) d[i][j] = i ? 0 : j; }
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}
const STOP = new Set("de do da dos das no na nos nas em para pra por com um uma uns o a os as e ao aos paguei pago gastei despesa receita recebi pagamento pagar compra compras conta contas valor reais real pix cartao credito debito dinheiro boleto transferencia ontem hoje dia via fatura final parcelado parcelas parcela foi era seria sim nao".split(" "));
export type Suggestion = { word: string; categoryId?: string; categoryName?: string; fixaId?: string; fixaName?: string };
// palavra digitada errado (lux→luz, jodo→judô): sugere vincular a uma categoria/conta fixa existente; nunca aplica sozinho.
export function suggestTypo(text: string, ctx: Pick<Ctx, "categories" | "fixas">, type?: string): Suggestion | null {
  const toks = normalize(text).replace(/\d+/g, " ").split(" ").filter(w => w.length >= 3 && !STOP.has(w));
  const known = new Set<string>(); const terms: { q: string; cat?: Cat; fixa?: Fixa }[] = [];
  for (const c of ctx.categories) if (!type || c.type === type) for (const t of [c.name, ...(c.keywords || [])]) { const q = normalize(t); known.add(q); known.add(stem(q)); if (/^[a-z]{3,}$/.test(q)) terms.push({ q, cat: c }); }
  for (const f of ctx.fixas) for (const t of [f.nome, ...(f.palavras || [])]) { const q = normalize(t); known.add(q); known.add(stem(q)); if (/^[a-z]{3,}$/.test(q)) terms.push({ q, fixa: f }); }
  let best: { d: number; w: string; t: (typeof terms)[number] } | null = null;
  for (const w of toks) {
    if (known.has(w) || known.has(stem(w))) continue;
    for (const t of terms) {
      const max = w.length >= 8 ? 2 : 1, d = editDistance(w, t.q);
      if (d === 0 || d > max || Math.abs(w.length - t.q.length) > max || (w.length === 3 && w[0] !== t.q[0])) continue;
      if (!best || d < best.d || (d === best.d && t.fixa && !best.t.fixa)) best = { d, w, t };
    }
  }
  if (!best) return null;
  return best.t.fixa ? { word: best.w, fixaId: best.t.fixa.id, fixaName: best.t.fixa.nome } : { word: best.w, categoryId: best.t.cat!.id, categoryName: best.t.cat!.name };
}

// ---------- fatura do cartão ----------
export const invoiceRef = (date: string, closing: number | null | undefined) => invoiceMonth(date, closing ?? null);
export const invoiceClosing = (ref: string, closing: number | null | undefined) => closingDate(ref, closing ?? null);
export const isClosed = (ref: string, closing: number | null | undefined, today: string) => invoiceClosing(ref, closing) <= today;
export function invoiceDue(ref: string, closing: number | null | undefined, due: number | null | undefined) {
  const c = closing || 31, v = due || c; const m = v > c ? ref : nextMonth(ref);
  const [y, mo] = m.split("-").map(Number); return `${m}-${pad(Math.min(v, daysInMonth(y, mo)))}`;
}
export function installmentDates(first: string, n: number) { return Array.from({ length: n }, (_, i) => (i ? addMonths(first, i) : first)); }
export function splitAmount(total: number, n: number) {
  const base = Math.floor((total / n) * 100) / 100;
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? round2(total - base * (n - 1)) : base));
}

// ---------- mensagem ----------
const REV_RX = /\b(recebi|receita|entrada|vendi|recebimento|caiu|depositaram|faturei)\b/;
const FIXA_FLAG = /\b(conta fixa|mensal)\b/;
export type ParsedTx = {
  amount: number; type: "expense" | "revenue"; description: string; date: string; parcelas: number; perInstallment: number | null;
  cardId: string | null; forma: string | null; centroId: string | null; category: Cat | null; matchedKeyword: string | null; fixa: Fixa | null; suggestion: Suggestion | null;
};
export function findCard(text: string, cards: Card[]): Card | null {
  const s = ` ${normalize(text)} `;
  return cards.find(c => s.includes(` ${normalize(c.nome)} `) || (c.ultimos_digitos && s.includes(` ${c.ultimos_digitos} `))) || null;
}
export function findFixa(text: string, fixas: Fixa[]): Fixa | null {
  let best: { f: Fixa; len: number } | null = null;
  for (const f of fixas) for (const t of [f.nome, ...(f.palavras || [])]) { if (hasTerm(text, t)) { const len = normStem(t).length; if (!best || len > best.len) best = { f, len }; } }
  return best?.f ?? null;
}
export function parseTransaction(text: string, ctx: Ctx): ParsedTx | null {
  const date = parseDate(text, ctx.today) ?? ctx.today;
  let clean = text.replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, " ").replace(/\bdia \d{1,2}\b/gi, " ").replace(/\bfinal \d{3,4}\b/gi, " ").replace(/\b(hoje|ontem|anteontem)\b/gi, " ");
  const inst = parseInstallments(clean); clean = inst.rest;
  if (inst.per !== null) clean += ` ${String(inst.per).replace(".", ",")}`;
  const m = clean.match(AMOUNT_RX); if (!m) return null;
  let amount = toNumber(m[1]); if (!(amount > 0)) return null;
  if (inst.per !== null) amount = round2(inst.per * inst.n);
  const card = findCard(clean, ctx.cards);
  const inc = REV_RX.test(normalize(text));
  let hit = classify(clean, ctx.categories, ctx.learned);
  if (inc && (!hit || hit.cat.type === "expense")) hit = classify(clean, ctx.categories, ctx.learned, "revenue") ?? hit;
  const type: "expense" | "revenue" = hit ? (hit.cat.type as any) : inc ? "revenue" : "expense";
  const fixa = type === "expense" && inst.n === 1 ? findFixa(clean, ctx.fixas) : null;
  let category = hit?.cat ?? null;
  if (fixa?.category_id) category = ctx.categories.find(c => c.id === fixa.category_id) ?? category;
  if (!category) category = ctx.categories.find(c => c.type === type && /^outr/.test(normalize(c.name))) ?? null;
  const matched = !!hit || !!fixa;
  const n = normalize(text);
  let forma: string | null = /\bpix\b/.test(n) ? "pix" : /\bdinheiro\b/.test(n) ? "dinheiro" : /\bboleto\b/.test(n) ? "boleto" : /\bdebito\b/.test(n) ? "debito" : /\b(credito|cartao)\b/.test(n) ? "credito" : null;
  let cardId = type === "expense" ? card?.id ?? null : null;
  if (type === "expense" && !cardId && fixa?.cartao_id) cardId = fixa.cartao_id;
  if (cardId || inst.n > 1) forma = "credito";
  if (!cardId && forma === "credito" && ctx.cards.length === 1) cardId = ctx.cards[0].id;
  if (type === "revenue") { cardId = null; if (forma === "credito") forma = null; }
  // descrição limpa
  const noise = new Set("despesa receita recebi paguei pago gastei compra de do da dos das no na em via com por reais real cartao credito debito pix dinheiro boleto r um uma".split(" "));
  const cname = card ? normalize(card.nome) : "";
  const desc = normalize(clean.replace(m[0], " ")).split(" ").filter(w => w && !noise.has(w) && w !== cname && !/^\d+$/.test(w)).join(" ");
  const original = clean.replace(m[0], " ").replace(/[^\p{L}\p{N}\s/.-]/gu, " ").split(/\s+/).filter(w => w && !noise.has(normalize(w)) && normalize(w) !== cname && !/^\d+$/.test(w)).join(" ");
  const description = fixa ? fixa.nome : (original || (type === "revenue" ? "Receita" : "Despesa")).replace(/^./, c => c.toUpperCase());
  void desc;
  return {
    amount, type, description, date, parcelas: inst.n, perInstallment: inst.per, cardId, forma, centroId: (ctx.centros || []).find(c => hasTerm(clean, c.nome))?.id ?? null, category, matchedKeyword: hit?.kw ?? null, fixa,
    suggestion: matched ? null : suggestTypo(clean, ctx, type),
  };
}

// ---------- intenções ----------
export type Intent =
  | { kind: "register"; tx: ParsedTx }
  | { kind: "pay_invoice"; card: Card | null; amount: number | null; adjustments: { tipo: "juros" | "tarifa" | "outro"; valor: number }[] }
  | { kind: "correct"; date: string | null; card: Card | null; category: Cat | null }
  | { kind: "confirm_link" }
  | { kind: "query"; what: "saldo" | "hoje" | "top" | "fatura"; card?: Card | null }
  | { kind: "help" };

export function paymentIntent(message: string): "query" | "pay" | null {
  const t = normalize(message);
  if (!/\bcartao\b/.test(t) && !/\bfatura\b/.test(t)) return null;
  if (/\b(consultar|consulta|saldo|aberto|aberta|quanto|mostrar)\b/.test(t)) return "query";
  if (/\b(paguei|pago|quitei|quitar|confirmo|confirmar)\b/.test(t)) return "pay";
  if (/\b(pagamento|pagar)\b/.test(t)) return /\d/.test(t.replace(/\bc\d+\b/g, "").replace(/\bfinal\s+\d{4}\b/g, "")) ? "pay" : "query";
  return null;
}
export function parseAdjustments(text: string) {
  const out: { tipo: "juros" | "tarifa" | "outro"; valor: number }[] = [];
  for (const m of text.matchAll(/\b(juros|multa|iof|encargos?|tarifa|anuidade|esquecid[oa]s?|outros?)\s*(?:de\s*)?(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi)) {
    const k = normalize(m[1]); out.push({ tipo: /juros|multa|iof|encargo/.test(k) ? "juros" : /tarifa|anuidade/.test(k) ? "tarifa" : "outro", valor: toNumber(m[2]) });
  }
  return out;
}
export function parseIntent(text: string, ctx: Ctx): Intent {
  const t = normalize(text);
  if (/^(sim|s|ok|confirmo|confirmar|vincular|pode vincular|isso)$/.test(t)) return { kind: "confirm_link" };
  const card = findCard(text, ctx.cards);
  const pi = paymentIntent(text);
  if (/\bfatura\b/.test(t) && (pi === "pay" || (/\b(paguei|pago|quitei)\b/.test(t)))) {
    const adjustments = parseAdjustments(text);
    const stripped = text.replace(/\bfinal \d{3,4}\b/gi, " ").replace(/\b(juros|multa|iof|encargos?|tarifa|anuidade|esquecid[oa]s?|outros?)\s*(?:de\s*)?(?:r\$\s*)?[\d.,]+/gi, " ").replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, " ");
    const am = stripped.match(AMOUNT_RX);
    return { kind: "pay_invoice", card, amount: am ? toNumber(am[1]) : null, adjustments };
  }
  if (/\bfatura\b/.test(t) && /\b(consultar|consulta|saldo|aberto|aberta|quanto|mostrar|como esta)\b/.test(t)) return { kind: "query", what: "fatura", card };
  const hasAmount = AMOUNT_RX.test(text.replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, " ").replace(/\bdia \d{1,2}\b/gi, " ").replace(/\bfinal \d{3,4}\b/gi, " "));
  const cue = /\b(seria|era|foi|muda|mude|troca|troque|trocar|mover|move|corrige|corrija|categoria)\b/.test(t);
  if (!hasAmount && cue) {
    const date = parseDate(text, ctx.today);
    const hit = classify(text, ctx.categories, ctx.learned);
    if (date || card || hit) return { kind: "correct", date, card, category: hit?.cat ?? null };
  }
  if (!hasAmount) {
    if (/\b(saldo|resumo|resultado|dre|balanco|quanto (gastei|recebi|sobrou))\b/.test(t)) return { kind: "query", what: "saldo" };
    if (/\b(hoje)\b/.test(t) && /\b(gastei|gastos|despesas|lancamentos)\b/.test(t)) return { kind: "query", what: "hoje" };
    if (/\b(maiores|top)\b/.test(t)) return { kind: "query", what: "top" };
    return { kind: "help" };
  }
  const tx = parseTransaction(text, ctx);
  return tx ? { kind: "register", tx } : { kind: "help" };
}
export { FIXA_FLAG };
