// Utilitários compartilhados (mesmas regras do servidor): datas no fuso de São Paulo, moeda, períodos.
export * from "../../supabase/functions/_shared/chat-rules";
import { todayBR, daysInMonth } from "../../supabase/functions/_shared/chat-rules";

export type Period = { year: number; month: number }; // month 0 = ano inteiro
export const currentPeriod = (): Period => { const t = todayBR(); return { year: +t.slice(0, 4), month: +t.slice(5, 7) }; };
export function periodBounds(p: Period) {
  const y = String(p.year);
  if (!p.month) return { start: `${y}-01-01`, end: `${y}-12-31` };
  const m = String(p.month).padStart(2, "0");
  return { start: `${y}-${m}-01`, end: `${y}-${m}-${String(daysInMonth(p.year, p.month)).padStart(2, "0")}` };
}
export const MESES_LONGOS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const periodLabel = (p: Period) => (p.month ? `${MESES_LONGOS[p.month - 1].toLowerCase()} de ${p.year}` : `todo o ano de ${p.year}`);
export const stepPeriod = (p: Period, s: number): Period => {
  if (!p.month) return { year: p.year + s, month: 0 };
  let m = p.month + s, y = p.year; if (m > 12) { m = 1; y++; } if (m < 1) { m = 12; y--; }
  return { year: y, month: m };
};
