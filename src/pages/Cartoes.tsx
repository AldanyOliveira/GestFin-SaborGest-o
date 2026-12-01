import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, CreditCard, Undo2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { byScope, useScope } from "@/hooks/useScope";
import { fetchAll } from "@/lib/fetchAll";
import { addDays, addMonths, brl, fmtDate, fmtMonth, monthOf, todayBR } from "@/lib/br";
import { invoicesOf, type Invoice, type Tx } from "../../supabase/functions/_shared/chat-core";

type Cartao = { id: string; nome: string; bandeira: string | null; ultimos_digitos: string | null; limite: number | null; dia_fechamento: number | null; dia_vencimento: number | null; ativo: boolean };
type Pay = { id: string; cartao_id: string; fatura_ref: string; valor: number; pago_em: string };
type Cat = { id: string; name: string; icon: string };
type Adj = { tipo: "juros" | "tarifa" | "esquecida" | "outro"; desc: string; catId: string; valor: string; repete: boolean };
const empty = { nome: "", bandeira: "", ultimos_digitos: "", limite: "", dia_fechamento: "", dia_vencimento: "" };
const TIPOS: Record<Adj["tipo"], string> = { juros: "Juros e encargos", tarifa: "Anuidade e tarifas", esquecida: "Compra esquecida", outro: "Outro" };
const r2 = (n: number) => Math.round(n * 100) / 100;

const Cartoes = () => {
  const scope = useScope();
  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  const [txs, setTxs] = useState<(Tx & { cartao_id: string })[]>([]);
  const [pays, setPays] = useState<Pay[]>([]);
  const [cats, setCats] = useState<Cat[]>([]);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [pay, setPay] = useState<{ card: Cartao; inv: Invoice; valor: string; adj: Adj[]; step: "valor" | "ajustes" } | null>(null);
  const today = todayBR();

  const load = useCallback(async () => {
    if (scope.loading || !scope.userId) return;
    try {
      const { data: cs, error } = await byScope(supabase.from("cartoes").select("*").order("nome"), scope);
      if (error) throw error;
      setCartoes((cs as Cartao[]) || []);
      const ids = (cs || []).map((c: any) => c.id);
      const catRes = await byScope(supabase.from("categories").select("id, name, icon").eq("type", "expense").eq("ativo", true).order("name"), scope);
      setCats((catRes.data as Cat[]) || []);
      if (ids.length) {
        setTxs(await fetchAll(() => supabase.from("transactions").select("id, amount, type, description, transaction_date, category_id, cartao_id, compra_id, conta_fixa_id, competencia, ajuste_tipo, forma_pagamento").in("cartao_id", ids).eq("type", "expense").order("transaction_date").order("id")));
        const { data: fp, error: e2 } = await supabase.from("fatura_pagamentos").select("id, cartao_id, fatura_ref, valor, pago_em").in("cartao_id", ids).order("pago_em");
        if (e2) throw e2;
        setPays(((fp as Pay[]) || []).map((p) => ({ ...p, valor: Number(p.valor) })));
      } else { setTxs([]); setPays([]); }
    } catch (e: any) { toast({ title: "Erro ao carregar cartões", description: e.message, variant: "destructive" }); }
  }, [scope]);
  useEffect(() => { load(); }, [load]);

  const openNew = () => { setEditId(null); setForm(empty); setOpen(true); };
  const openEdit = (c: Cartao) => {
    setEditId(c.id);
    setForm({ nome: c.nome, bandeira: c.bandeira || "", ultimos_digitos: c.ultimos_digitos || "", limite: c.limite ? String(c.limite) : "", dia_fechamento: c.dia_fechamento ? String(c.dia_fechamento) : "", dia_vencimento: c.dia_vencimento ? String(c.dia_vencimento) : "" });
    setOpen(true);
  };
  const save = async () => {
    if (!form.nome.trim()) return toast({ title: "Informe o nome do cartão", variant: "destructive" });
    if (form.ultimos_digitos && !/^\d{4}$/.test(form.ultimos_digitos)) return toast({ title: "O final deve ter 4 números", variant: "destructive" });
    const day = (v: string) => (v ? Math.min(31, Math.max(1, Number(v))) : null);
    const payload = { nome: form.nome.trim(), bandeira: form.bandeira.trim() || null, ultimos_digitos: form.ultimos_digitos || null, limite: Number(form.limite) || 0, dia_fechamento: day(form.dia_fechamento), dia_vencimento: day(form.dia_vencimento) };
    const { error } = editId
      ? await supabase.from("cartoes").update(payload).eq("id", editId)
      : await supabase.from("cartoes").insert({ ...payload, user_id: scope.userId, empresa_id: scope.empresaId });
    if (error) return toast({ title: "Erro ao salvar", description: error.message, variant: "destructive" });
    toast({ title: editId ? "Cartão atualizado (as faturas foram recalculadas)" : "Cartão cadastrado" });
    setOpen(false); load();
  };
  const toggle = async (c: Cartao) => { await supabase.from("cartoes").update({ ativo: !c.ativo }).eq("id", c.id); load(); };

  const data = useMemo(() => cartoes.map((c) => {
    const invs = invoicesOf(c, txs.filter((t) => t.cartao_id === c.id), pays.filter((p) => p.cartao_id === c.id), today);
    const aberta = invs.find((i) => !i.closed);
    const fechadas = invs.filter((i) => i.closed && i.rem > 0.005);
    const futuras = invs.filter((i) => !i.closed && i !== aberta);
    const usado = r2(invs.reduce((a, i) => a + Math.max(i.rem, 0), 0));
    return { c, invs, aberta, fechadas, futuras, usado };
  }), [cartoes, txs, pays, today]);

  const startPay = (card: Cartao, inv: Invoice) => setPay({ card, inv, valor: inv.rem.toFixed(2), adj: [], step: "valor" });
  const defaultCat = () => cats.find((c) => c.name === "Cartão de crédito")?.id || cats.find((c) => /^outr/i.test(c.name))?.id || cats[0]?.id || "";
  const confirmPay = async () => {
    if (!pay) return;
    const v = r2(Number(pay.valor));
    if (!(v > 0)) return toast({ title: "Informe o valor pago", variant: "destructive" });
    const { card, inv } = pay;
    if (v > inv.rem + 0.005) {
      const diff = r2(v - inv.rem);
      if (pay.step === "valor") {
        return setPay({ ...pay, step: "ajustes", adj: [{ tipo: "juros", desc: "", catId: defaultCat(), valor: diff.toFixed(2), repete: false }] });
      }
      const soma = r2(pay.adj.reduce((a, x) => a + (Number(x.valor) || 0), 0));
      if (pay.adj.some((x) => !(Number(x.valor) > 0))) return toast({ title: "Informe o valor de cada item", variant: "destructive" });
      if (pay.adj.some((x) => (x.tipo === "esquecida" || x.tipo === "outro") && !x.desc.trim())) return toast({ title: "Descreva as compras esquecidas e os outros itens", variant: "destructive" });
      if (Math.abs(soma - diff) > 0.01) return toast({ title: `A soma dos itens (${brl(soma)}) precisa ser ${brl(diff)}`, variant: "destructive" });
      const dia = addDays(inv.closing, -1);   // dentro da fatura que está sendo paga
      const rowsTx = pay.adj.map((x) => ({
        user_id: scope.userId, empresa_id: scope.empresaId, type: "expense", amount: Number(x.valor), transaction_date: dia, cartao_id: card.id, forma_pagamento: "credito",
        description: x.tipo === "juros" || x.tipo === "tarifa" ? `${TIPOS[x.tipo]}${x.desc.trim() ? " · " + x.desc.trim() : ""}` : x.desc.trim(),
        category_id: x.tipo === "juros" || x.tipo === "tarifa" ? defaultCat() : x.catId, ajuste_tipo: x.tipo,
      }));
      const { error } = await supabase.from("transactions").insert(rowsTx);
      if (error) return toast({ title: "Erro ao lançar os ajustes", description: error.message, variant: "destructive" });
      for (const x of pay.adj.filter((a) => a.repete && (a.tipo === "esquecida" || a.tipo === "outro"))) {
        const { error: e2 } = await supabase.from("contas_fixas").insert({
          user_id: scope.userId, empresa_id: scope.empresaId, nome: x.desc.trim(), valor_previsto: Number(x.valor), dia_vencimento: Math.max(1, (card.dia_fechamento || 2) - 1),
          category_id: x.catId, cartao_id: card.id, auto_cartao: true, desde: addMonths(monthOf(dia) + "-01", 1),
        });
        if (e2) toast({ title: `Não foi possível criar a conta fixa “${x.desc}”`, description: e2.message, variant: "destructive" });
      }
    }
    const { error } = await supabase.from("fatura_pagamentos").insert({ cartao_id: card.id, fatura_ref: inv.ref, valor: v, pago_em: today, user_id: scope.userId, empresa_id: scope.empresaId });
    if (error) return toast({ title: "Erro ao registrar o pagamento", description: error.message, variant: "destructive" });
    toast({ title: v >= inv.rem - 0.005 || pay.step === "ajustes" ? "Fatura paga" : "Pagamento parcial registrado" });
    setPay(null); load();
  };
  const undo = async (id: string) => { const { error } = await supabase.from("fatura_pagamentos").delete().eq("id", id); if (error) toast({ title: "Erro", description: error.message, variant: "destructive" }); load(); };

  const Fatura = ({ c, i }: { c: Cartao; i: Invoice }) => (
    <div className="rounded-md border border-border/60 p-2 space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span><b>Fatura {fmtMonth(i.ref)}</b> · {i.closed ? "fechada" : "aberta"} · vence {fmtDate(i.due)}{i.closed && i.due < today && i.rem > 0.005 && <Badge variant="destructive" className="ml-2">vencida</Badge>}</span>
        <span className="font-mono font-semibold">{brl(i.rem)}</span>
      </div>
      {i.paid > 0 && <p className="text-xs text-muted-foreground">Total {brl(i.total)} · pago {brl(i.paid)} · restante {brl(Math.max(i.rem, 0))}</p>}
      {pays.filter((p) => p.cartao_id === c.id && p.fatura_ref === i.ref).map((p) => (
        <p key={p.id} className="text-xs text-muted-foreground flex items-center justify-between">Pagamento em {fmtDate(p.pago_em)} · {brl(p.valor)}
          <Button size="sm" variant="ghost" onClick={() => undo(p.id)}><Undo2 className="h-3 w-3 mr-1" /> Desfazer</Button></p>
      ))}
      {i.closed && i.rem > 0.005 && <Button size="sm" onClick={() => startPay(c, i)}>Pagar fatura</Button>}
      {i.closed && i.rem <= 0.005 && i.total > 0 && <Badge variant="secondary">Paga</Badge>}
    </div>
  );

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Cartões</h1>
          <p className="text-sm text-muted-foreground">A compra feita a partir do dia da virada (fechamento) entra na fatura seguinte. No chat: “compra de material 600 no Nubank em 3x”.</p>
        </div>
        <Button onClick={openNew}><Plus className="h-4 w-4 mr-1" /> Novo cartão</Button>
      </div>
      {cartoes.length === 0 && <Card><CardContent className="py-10 text-center text-muted-foreground">Nenhum cartão cadastrado ainda.</CardContent></Card>}

      <div className="grid gap-4 lg:grid-cols-2">
        {data.map(({ c, aberta, fechadas, futuras, usado }) => {
          const pct = c.limite ? Math.min(100, (usado / Number(c.limite)) * 100) : 0;
          const itens = aberta ? txs.filter((t) => t.cartao_id === c.id && t.transaction_date >= "0" && invoicesOf(c, [t], [], today)[0]?.ref === aberta.ref).slice(-6).reverse() : [];
          return (
            <Card key={c.id} className={c.ativo ? "" : "opacity-60"}>
              <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                <CardTitle className="flex items-center gap-2 text-lg"><CreditCard className="h-5 w-5 text-primary" /> {c.nome}{c.ultimos_digitos && <span className="text-sm font-normal text-muted-foreground">final {c.ultimos_digitos}</span>}</CardTitle>
                <div className="flex items-center gap-2"><Switch checked={c.ativo} onCheckedChange={() => toggle(c)} /><Button size="icon" variant="ghost" aria-label="Editar cartão" onClick={() => openEdit(c)}><Pencil className="h-4 w-4" /></Button></div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  {c.bandeira && <Badge variant="secondary">{c.bandeira}</Badge>}
                  {c.dia_fechamento && <Badge variant="outline">virada dia {c.dia_fechamento}</Badge>}
                  {c.dia_vencimento && <Badge variant="outline">vence dia {c.dia_vencimento}</Badge>}
                </div>
                {fechadas.map((i) => <Fatura key={i.ref} c={c} i={i} />)}
                {aberta ? <Fatura c={c} i={aberta} /> : <p className="text-xs text-muted-foreground">Nenhuma fatura aberta.</p>}
                {itens.length > 0 && (
                  <ul className="space-y-1 text-xs">{itens.map((t) => (
                    <li key={t.id} className="flex justify-between gap-2 border-b border-border/50 pb-1 last:border-0"><span className="truncate">{t.description}</span><span className="shrink-0 text-muted-foreground">{fmtDate(t.transaction_date)} · <b className="text-foreground">{brl(Number(t.amount))}</b></span></li>
                  ))}</ul>
                )}
                {futuras.length > 0 && <p className="text-xs text-muted-foreground">Próximas faturas: {futuras.map((i) => `${fmtMonth(i.ref)} ${brl(i.total)}`).join(" · ")}</p>}
                {!!c.limite && (
                  <div>
                    <div className="flex justify-between text-xs text-muted-foreground mb-1"><span>Limite comprometido</span><span>{brl(usado)} de {brl(Number(c.limite))}</span></div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden"><div className={pct >= 90 ? "h-full bg-destructive" : "h-full bg-primary"} style={{ width: `${pct}%` }} /></div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editId ? "Editar cartão" : "Novo cartão"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div><Label>Nome / banco *</Label><Input placeholder="Ex.: Nubank Empresa" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Bandeira</Label><Input placeholder="Visa, Master..." value={form.bandeira} onChange={(e) => setForm({ ...form, bandeira: e.target.value })} /></div>
              <div><Label>Final (4 números)</Label><Input maxLength={4} inputMode="numeric" value={form.ultimos_digitos} onChange={(e) => setForm({ ...form, ultimos_digitos: e.target.value.replace(/\D/g, "") })} /></div>
            </div>
            <div><Label>Limite (R$)</Label><Input type="number" min="0" value={form.limite} onChange={(e) => setForm({ ...form, limite: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Dia da virada (fecha a fatura)</Label><Input type="number" min="1" max="31" value={form.dia_fechamento} onChange={(e) => setForm({ ...form, dia_fechamento: e.target.value })} /></div>
              <div><Label>Dia do vencimento</Label><Input type="number" min="1" max="31" value={form.dia_vencimento} onChange={(e) => setForm({ ...form, dia_vencimento: e.target.value })} /></div>
            </div>
            <Button onClick={save}>Salvar</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pay} onOpenChange={(o) => !o && setPay(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          {pay && (<>
            <DialogHeader><DialogTitle>Pagar fatura {fmtMonth(pay.inv.ref)} · {pay.card.nome}</DialogTitle></DialogHeader>
            <p className="text-sm text-muted-foreground">Total {brl(pay.inv.total)} · já pago {brl(pay.inv.paid)} · restante {brl(Math.max(pay.inv.rem, 0))}</p>
            <div className="space-y-2">
              <Label>Valor pago (R$)</Label>
              <div className="flex gap-2"><Input type="number" min="0" step="0.01" value={pay.valor} onChange={(e) => setPay({ ...pay, valor: e.target.value, step: "valor" })} /><Button variant="outline" onClick={() => setPay({ ...pay, valor: pay.inv.rem.toFixed(2), step: "valor" })}>Valor total</Button></div>
              <p className="text-xs text-muted-foreground">Menos que o restante = pagamento parcial. Mais que o restante = o sistema pergunta o que foi acrescentado.</p>
            </div>
            {pay.step === "ajustes" && (
              <div className="space-y-3 rounded-md border border-amber-500/50 p-3">
                <p className="text-sm font-medium text-amber-500">O valor pago é {brl(r2(Number(pay.valor) - pay.inv.rem))} maior que os lançamentos. O que foi acrescentado? A soma dos itens deve fechar com essa diferença.</p>
                {pay.adj.map((x, idx) => {
                  const set = (p: Partial<Adj>) => setPay({ ...pay, adj: pay.adj.map((y, j) => (j === idx ? { ...y, ...p } : y)) });
                  const livre = x.tipo === "esquecida" || x.tipo === "outro";
                  return (
                    <div key={idx} className="grid gap-2 border-t pt-2 first:border-0 first:pt-0">
                      <Select value={x.tipo} onValueChange={(v) => set({ tipo: v as Adj["tipo"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(TIPOS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
                      <Input placeholder={livre ? "Descrição (ex.: provedor em nuvem)" : "Observação (opcional)"} value={x.desc} onChange={(e) => set({ desc: e.target.value })} />
                      {livre && <Select value={x.catId} onValueChange={(v) => set({ catId: v })}><SelectTrigger><SelectValue placeholder="Categoria" /></SelectTrigger><SelectContent>{cats.map((c) => <SelectItem key={c.id} value={c.id}>{c.icon} {c.name}</SelectItem>)}</SelectContent></Select>}
                      <Input type="number" min="0" step="0.01" value={x.valor} onChange={(e) => set({ valor: e.target.value })} aria-label="Valor do item" />
                      {livre && <label className="flex items-center gap-2 text-sm"><Checkbox checked={x.repete} onCheckedChange={(v) => set({ repete: !!v })} /> Repete todo mês (cria conta fixa no cartão)</label>}
                    </div>
                  );
                })}
                <Button variant="outline" size="sm" onClick={() => setPay({ ...pay, adj: [...pay.adj, { tipo: "esquecida", desc: "", catId: defaultCat(), valor: "", repete: false }] })}>+ Adicionar outro item</Button>
              </div>
            )}
            <DialogFooter><Button variant="outline" onClick={() => setPay(null)}>Cancelar</Button><Button onClick={confirmPay}>Confirmar pagamento</Button></DialogFooter>
          </>)}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Cartoes;
