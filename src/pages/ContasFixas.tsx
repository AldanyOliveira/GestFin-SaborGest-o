import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronLeft, ChevronRight, Pencil, Plus } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { byScope, useScope } from "@/hooks/useScope";
import { addMonths, brl, daysInMonth, fmtDate, MESES_LONGOS, monthOf, todayBR } from "@/lib/br";

type Fixa = { id: string; nome: string; valor_previsto: number; dia_vencimento: number; category_id: string | null; palavras: string[]; cartao_id: string | null; auto_cartao: boolean; ativo: boolean; pular: string[] };
type Pago = { id: string; conta_fixa_id: string; amount: number; transaction_date: string };
type Cat = { id: string; name: string; icon: string };
type Cartao = { id: string; nome: string; ultimos_digitos: string | null };
const FORMAS: Record<string, string> = { pix: "Pix", dinheiro: "Dinheiro", boleto: "Boleto", transferencia: "Transferência", debito: "Débito" };
const NONE = "__none";
const BASICAS = [["Aluguel", 5, "Aluguel", "aluguel, locação"], ["Energia", 10, "Energia", "luz, energia"], ["Água", 10, "Água", "agua, saneamento"], ["Internet/Telefone", 15, "Internet/Telefone", "internet, telefone, wifi"]] as const;

const ContasFixas = () => {
  const scope = useScope();
  const today = todayBR();
  const [mes, setMes] = useState(monthOf(today));
  const [fixas, setFixas] = useState<Fixa[]>([]);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [cats, setCats] = useState<Cat[]>([]);
  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  const [edit, setEdit] = useState<{ id: string | null; nome: string; valor: string; dia: string; cat: string; palavras: string; cartao: string } | null>(null);
  const [pay, setPay] = useState<{ f: Fixa; valor: string; data: string; forma: string; atualiza: boolean } | null>(null);

  const load = useCallback(async () => {
    if (scope.loading || !scope.userId) return;
    try {
      await supabase.rpc("gerar_contas_fixas");   // lança sozinhas as contas fixas cobradas no cartão (sem duplicar)
      const [f, c, k, p] = await Promise.all([
        byScope(supabase.from("contas_fixas").select("*").order("dia_vencimento").order("nome"), scope),
        byScope(supabase.from("categories").select("id, name, icon").eq("type", "expense").eq("ativo", true).order("name"), scope),
        byScope(supabase.from("cartoes").select("id, nome, ultimos_digitos").eq("ativo", true).order("nome"), scope),
        byScope(supabase.from("transactions").select("id, conta_fixa_id, amount, transaction_date").not("conta_fixa_id", "is", null).eq("competencia", mes).is("ajuste_tipo", null), scope),
      ]);
      if (f.error) throw f.error;
      setFixas(((f.data as any[]) || []).map((x) => ({ ...x, valor_previsto: Number(x.valor_previsto), palavras: x.palavras || [], pular: x.pular || [] })));
      setCats((c.data as Cat[]) || []); setCartoes((k.data as Cartao[]) || []);
      setPagos(((p.data as any[]) || []).map((x) => ({ ...x, amount: Number(x.amount) })));
    } catch (e: any) { toast({ title: "Erro ao carregar contas fixas", description: e.message, variant: "destructive" }); }
  }, [scope, mes]);
  useEffect(() => { load(); }, [load]);

  const ativas = fixas.filter((f) => f.ativo);
  const linhas = useMemo(() => ativas.map((f) => ({ f, p: pagos.find((x) => x.conta_fixa_id === f.id) })), [ativas, pagos]);
  const nPagas = linhas.filter((l) => l.p).length;
  const pago = linhas.reduce((a, l) => a + (l.p?.amount || 0), 0);
  const prev = linhas.reduce((a, l) => a + l.f.valor_previsto, 0);
  const falta = linhas.filter((l) => !l.p).reduce((a, l) => a + l.f.valor_previsto, 0);
  const atual = mes === monthOf(today);
  const status = (f: Fixa, p?: Pago) => {
    if (p) return <Badge className="bg-primary text-primary-foreground">Paga</Badge>;
    if (mes < monthOf(today)) return <Badge variant="destructive">Não paga</Badge>;
    if (atual && f.dia_vencimento < +today.slice(8)) return <Badge variant="destructive">Atrasada</Badge>;
    return <Badge variant="outline">{atual ? "Pendente" : "A vencer"}</Badge>;
  };
  const label = `${MESES_LONGOS[+mes.slice(5, 7) - 1]} de ${mes.slice(0, 4)}`;

  const openEdit = (f?: Fixa) => setEdit(f
    ? { id: f.id, nome: f.nome, valor: String(f.valor_previsto || ""), dia: String(f.dia_vencimento), cat: f.category_id || "", palavras: f.palavras.join(", "), cartao: f.cartao_id && f.auto_cartao ? f.cartao_id : NONE }
    : { id: null, nome: "", valor: "", dia: "", cat: "", palavras: "", cartao: NONE });
  const saveFixa = async () => {
    if (!edit) return;
    const dia = Number(edit.dia), nome = edit.nome.trim();
    if (!nome) return toast({ title: "Informe o nome da conta", variant: "destructive" });
    if (!(dia >= 1 && dia <= 31)) return toast({ title: "Dia do vencimento entre 1 e 31", variant: "destructive" });
    const auto = edit.cartao !== NONE;
    if (auto && !(Number(edit.valor) > 0)) return toast({ title: "Para lançar sozinha no cartão, informe o valor previsto", variant: "destructive" });
    const payload: any = { nome, valor_previsto: Number(edit.valor) || 0, dia_vencimento: dia, category_id: edit.cat || null, palavras: edit.palavras.split(/[,;]/).map((x) => x.trim()).filter(Boolean), cartao_id: auto ? edit.cartao : null, auto_cartao: auto };
    const { error } = edit.id
      ? await supabase.from("contas_fixas").update(payload).eq("id", edit.id)
      : await supabase.from("contas_fixas").insert({ ...payload, user_id: scope.userId, empresa_id: scope.empresaId });
    if (error) return toast({ title: error.code === "23505" ? "Já existe uma conta fixa com esse nome" : "Erro ao salvar", description: error.code === "23505" ? undefined : error.message, variant: "destructive" });
    setEdit(null); load();
  };
  const criarBasicas = async () => {
    const rows = BASICAS.map(([nome, dia, cat, kw]) => ({ nome, dia_vencimento: dia, category_id: cats.find((c) => c.name === cat)?.id ?? null, palavras: kw.split(", "), valor_previsto: 0, user_id: scope.userId, empresa_id: scope.empresaId }));
    const { error } = await supabase.from("contas_fixas").insert(rows);
    if (error) return toast({ title: "Erro", description: error.message, variant: "destructive" });
    load();
  };

  const confirmPay = async () => {
    if (!pay) return;
    const v = Math.round(Number(pay.valor) * 100) / 100;
    if (!(v > 0)) return toast({ title: "Informe o valor pago", variant: "destructive" });
    const f = pay.f, card = f.auto_cartao ? f.cartao_id : null;
    const { error } = await supabase.from("transactions").insert({
      user_id: scope.userId, empresa_id: scope.empresaId, type: "expense", amount: v, description: f.nome, transaction_date: pay.data, category_id: f.category_id,
      forma_pagamento: card ? "credito" : pay.forma, cartao_id: card, conta_fixa_id: f.id, competencia: mes,
    });
    if (error) return toast({ title: error.code === "23505" ? "Esta conta já está paga neste mês" : "Erro ao registrar", description: error.code === "23505" ? undefined : error.message, variant: "destructive" });
    if (pay.atualiza && v !== f.valor_previsto) await supabase.from("contas_fixas").update({ valor_previsto: v }).eq("id", f.id);
    setPay(null); load();
  };
  const desfazer = async (f: Fixa, p: Pago) => {
    const { error } = await supabase.from("transactions").delete().eq("id", p.id);
    if (error) return toast({ title: "Erro", description: error.message, variant: "destructive" });
    if (f.auto_cartao) await supabase.from("contas_fixas").update({ pular: Array.from(new Set([...f.pular, mes])) }).eq("id", f.id);   // não relança sozinha
    load();
  };
  const abrirPagar = (f: Fixa) => {
    const dia = Math.min(f.dia_vencimento, daysInMonth(+mes.slice(0, 4), +mes.slice(5, 7)));
    setPay({ f, valor: f.valor_previsto ? String(f.valor_previsto) : "", data: atual ? today : `${mes}-${String(dia).padStart(2, "0")}`, forma: "pix", atualiza: true });
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Contas fixas</h1>
          <p className="text-sm text-muted-foreground">Cadastre o que se repete todo mês. Quando o mês vira, todas voltam a ficar pendentes. No chat, “aluguel 1500” marca a conta como paga.</p>
        </div>
        <Button onClick={() => openEdit()}><Plus className="h-4 w-4 mr-1" /> Nova conta fixa</Button>
      </div>

      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Mês anterior" onClick={() => setMes(addMonths(mes + "-01", -1).slice(0, 7))}><ChevronLeft className="h-4 w-4" /></Button>
        <span className="min-w-[170px] text-center font-semibold capitalize">{label}</span>
        <Button variant="outline" size="icon" aria-label="Próximo mês" onClick={() => setMes(addMonths(mes + "-01", 1).slice(0, 7))}><ChevronRight className="h-4 w-4" /></Button>
      </div>

      <Card><CardContent className="pt-6">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Contas pagas em {label}</p>
        <p className="text-4xl font-bold font-mono text-primary">{nPagas} de {ativas.length}</p>
        <p className="text-sm text-muted-foreground">Pago {brl(pago)} · falta {brl(falta)} · previsto {brl(prev)}</p>
        <div className="h-2 rounded-full bg-muted overflow-hidden mt-2"><div className="h-full bg-primary" style={{ width: `${ativas.length ? (nPagas / ativas.length) * 100 : 0}%` }} /></div>
      </CardContent></Card>

      {ativas.length === 0 && (
        <Card><CardContent className="py-8 text-center space-y-3"><p className="text-muted-foreground">Nenhuma conta fixa cadastrada.</p><Button variant="outline" onClick={criarBasicas}>Criar contas básicas (aluguel, energia, água, internet)</Button></CardContent></Card>
      )}
      <div className="space-y-2">
        {linhas.map(({ f, p }) => {
          const cat = cats.find((c) => c.id === f.category_id), cart = cartoes.find((c) => c.id === f.cartao_id);
          return (
            <Card key={f.id}><CardContent className="py-3 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[180px]">
                <p className="font-medium">{f.nome}</p>
                <p className="text-xs text-muted-foreground">Vence dia {f.dia_vencimento}{cat ? ` · ${cat.icon} ${cat.name}` : ""}{f.valor_previsto ? ` · previsto ${brl(f.valor_previsto)}` : ""}{f.auto_cartao && cart ? ` · lança sozinha no ${cart.nome}` : ""}</p>
                {p && <p className="text-xs text-primary">Paga em {fmtDate(p.transaction_date)} · {brl(p.amount)}</p>}
              </div>
              {status(f, p)}
              {p ? <Button size="sm" variant="outline" onClick={() => desfazer(f, p)}>Desfazer</Button> : <Button size="sm" onClick={() => abrirPagar(f)}>Pagar</Button>}
              <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => openEdit(f)}><Pencil className="h-4 w-4" /></Button>
            </CardContent></Card>
          );
        })}
      </div>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit?.id ? "Editar conta fixa" : "Nova conta fixa"}</DialogTitle></DialogHeader>
          {edit && <div className="grid gap-3">
            <div><Label>Nome</Label><Input value={edit.nome} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} placeholder="Ex.: Provedor em nuvem" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Valor previsto (R$)</Label><Input type="number" min="0" step="0.01" value={edit.valor} onChange={(e) => setEdit({ ...edit, valor: e.target.value })} /></div>
              <div><Label>Dia do vencimento</Label><Input type="number" min="1" max="31" value={edit.dia} onChange={(e) => setEdit({ ...edit, dia: e.target.value })} /></div>
            </div>
            <div><Label>Categoria</Label><Select value={edit.cat || NONE} onValueChange={(v) => setEdit({ ...edit, cat: v === NONE ? "" : v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NONE}>Sem categoria</SelectItem>{cats.map((c) => <SelectItem key={c.id} value={c.id}>{c.icon} {c.name}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Palavras para o chat (vírgula)</Label><Input value={edit.palavras} onChange={(e) => setEdit({ ...edit, palavras: e.target.value })} placeholder="luz, energia" /></div>
            <div><Label>Cobrar no cartão (lança sozinha todo mês)</Label><Select value={edit.cartao} onValueChange={(v) => setEdit({ ...edit, cartao: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NONE}>Não, pago por outro meio</SelectItem>{cartoes.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}{c.ultimos_digitos ? ` final ${c.ultimos_digitos}` : ""}</SelectItem>)}</SelectContent></Select></div>
          </div>}
          <DialogFooter className="gap-2">
            {edit?.id && <Button variant="outline" className="mr-auto" onClick={async () => { await supabase.from("contas_fixas").update({ ativo: false }).eq("id", edit.id!); setEdit(null); load(); }}>Desativar</Button>}
            <Button variant="outline" onClick={() => setEdit(null)}>Cancelar</Button><Button onClick={saveFixa}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pay} onOpenChange={(o) => !o && setPay(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Pagar {pay?.f.nome} · {label}</DialogTitle></DialogHeader>
          {pay && <div className="grid gap-3">
            <div><Label>Valor pago (R$)</Label><Input type="number" min="0" step="0.01" value={pay.valor} onChange={(e) => setPay({ ...pay, valor: e.target.value })} />{pay.f.valor_previsto > 0 && <p className="text-xs text-muted-foreground mt-1">Previsto: {brl(pay.f.valor_previsto)} — corrija se veio diferente.</p>}</div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Data do pagamento</Label><Input type="date" value={pay.data} onChange={(e) => setPay({ ...pay, data: e.target.value })} /></div>
              {!pay.f.auto_cartao && <div><Label>Forma</Label><Select value={pay.forma} onValueChange={(v) => setPay({ ...pay, forma: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(FORMAS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></div>}
            </div>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={pay.atualiza} onCheckedChange={(v) => setPay({ ...pay, atualiza: !!v })} /> Usar este valor como previsto nos próximos meses</label>
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setPay(null)}>Cancelar</Button><Button onClick={confirmPay}>Confirmar pagamento</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ContasFixas;
