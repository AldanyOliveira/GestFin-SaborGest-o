import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "@/hooks/use-toast";
import { byScope, useScope } from "@/hooks/useScope";
import { fetchAll } from "@/lib/fetchAll";
import { brl, currentPeriod, periodBounds, periodLabel, type Period } from "@/lib/br";
import { PeriodPicker } from "@/components/PeriodPicker";

type Cat = { id: string; name: string; icon: string };
type Orc = { id: string; category_id: string; valor_limite: number };
const tone = (pct: number) => (pct >= 100 ? "destructive" : pct >= 80 ? "warn" : "ok");
const barCls = { destructive: "bg-destructive", warn: "bg-amber-500", ok: "bg-primary" } as const;
const txtCls = { destructive: "text-destructive", warn: "text-amber-500", ok: "text-primary" } as const;

const Orcamentos = () => {
  const scope = useScope();
  const [period, setPeriod] = useState<Period>(currentPeriod());
  const [cats, setCats] = useState<Cat[]>([]);
  const [orcs, setOrcs] = useState<Orc[]>([]);
  const [spent, setSpent] = useState<Record<string, number>>({});
  const [dlg, setDlg] = useState<{ catId: string; valor: string; edit: boolean } | null>(null);
  const mult = period.month ? 1 : 12; // no ano inteiro o limite mensal vale 12 vezes

  const load = useCallback(async () => {
    if (scope.loading || !scope.userId) return;
    const { start, end } = periodBounds(period);   // fim do mês correto (antes "-31" quebrava em abril, junho, setembro, novembro e fevereiro)
    try {
      const [c, o, t] = await Promise.all([
        fetchAll<Cat>(() => byScope(supabase.from("categories").select("id, name, icon").eq("type", "expense").eq("ativo", true), scope).order("name").order("id")),
        fetchAll<Orc>(() => byScope(supabase.from("orcamentos").select("id, category_id, valor_limite"), scope).order("id")),
        fetchAll<{ category_id: string | null; amount: number }>(() => byScope(supabase.from("transactions").select("category_id, amount").eq("type", "expense").gte("transaction_date", start).lte("transaction_date", end), scope).order("id")),
      ]);
      setCats(c); setOrcs(o);
      const s: Record<string, number> = {};
      t.forEach((x) => { if (x.category_id) s[x.category_id] = (s[x.category_id] || 0) + Number(x.amount); });
      setSpent(s);
    } catch (e: any) { toast({ title: "Erro ao carregar orçamentos", description: e.message, variant: "destructive" }); }
  }, [scope, period]);
  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => orcs.map((o) => {
    const cat = cats.find((c) => c.id === o.category_id), lim = Number(o.valor_limite) * mult, s = spent[o.category_id] || 0;
    return { o, cat, lim, s, pct: lim ? (s / lim) * 100 : 0 };
  }).sort((a, b) => b.pct - a.pct), [orcs, cats, spent, mult]);
  const totLim = rows.reduce((a, r) => a + r.lim, 0), totSpent = rows.reduce((a, r) => a + r.s, 0), totPct = totLim ? (totSpent / totLim) * 100 : 0;

  const save = async () => {
    if (!dlg) return;
    const v = Number(dlg.valor);
    if (!dlg.catId || !(v > 0)) return toast({ title: "Escolha a categoria e um valor maior que zero", variant: "destructive" });
    const existing = orcs.find((o) => o.category_id === dlg.catId);
    const { error } = existing
      ? await supabase.from("orcamentos").update({ valor_limite: v }).eq("id", existing.id)
      : await supabase.from("orcamentos").insert({ category_id: dlg.catId, valor_limite: v, user_id: scope.userId, empresa_id: scope.empresaId });
    if (error) return toast({ title: "Erro ao salvar", description: error.message, variant: "destructive" });
    setDlg(null); load();
  };
  const remove = async (id: string) => { const { error } = await supabase.from("orcamentos").delete().eq("id", id); if (error) toast({ title: "Erro", description: error.message, variant: "destructive" }); load(); };
  const chart = rows.map((r) => ({ name: r.cat?.name ?? "—", Limite: Math.round(r.lim * 100) / 100, Gasto: Math.round(r.s * 100) / 100 }));

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Orçamentos</h1>
          <p className="text-sm text-muted-foreground">Limite mensal por categoria · {periodLabel(period)}. O chat avisa ao chegar em 80% e ao passar de 100%.</p>
        </div>
        <Button onClick={() => setDlg({ catId: "", valor: "", edit: false })}><Plus className="h-4 w-4 mr-1" /> Definir limite</Button>
      </div>
      <PeriodPicker value={period} onChange={setPeriod} />

      <Card>
        <CardContent className="pt-6 space-y-2">
          <div className="flex items-end justify-between gap-3 flex-wrap">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Orçado x gasto</p>
              <p className={`text-4xl font-bold font-mono ${txtCls[tone(totPct)]}`}>{totPct.toFixed(0)}%</p>
            </div>
            <p className="text-sm text-muted-foreground">Gasto {brl(totSpent)} de {brl(totLim)} · {totLim >= totSpent ? `restam ${brl(totLim - totSpent)}` : `estourou ${brl(totSpent - totLim)}`}</p>
          </div>
          <div className="h-3 rounded-full bg-muted overflow-hidden"><div className={`h-full ${barCls[tone(totPct)]}`} style={{ width: `${Math.min(100, totPct)}%` }} /></div>
        </CardContent>
      </Card>

      {rows.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Limite x gasto por categoria</CardTitle></CardHeader>
          <CardContent style={{ height: Math.max(180, rows.length * 44) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => `R$ ${v}`} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v: number) => brl(v)} />
                <Legend />
                <Bar dataKey="Limite" fill="hsl(var(--muted-foreground))" radius={[0, 4, 4, 0]} />
                <Bar dataKey="Gasto" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.length === 0 && <p className="col-span-full text-center text-muted-foreground py-6">Nenhum orçamento definido. Toque em “Definir limite”.</p>}
        {rows.map(({ o, cat, lim, s, pct }) => (
          <Card key={o.id}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-base">{cat ? `${cat.icon} ${cat.name}` : "Categoria removida"}</CardTitle>
              <span className={`font-bold ${txtCls[tone(pct)]}`}>{pct.toFixed(0)}%</span>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="h-3 rounded-full bg-muted overflow-hidden"><div className={`h-full ${barCls[tone(pct)]}`} style={{ width: `${Math.min(100, pct)}%` }} /></div>
              <div className="flex justify-between text-sm"><span>Gasto <b className="font-mono">{brl(s)}</b></span><span className="text-muted-foreground">Limite {brl(lim)}</span></div>
              <p className={`text-xs ${s > lim ? "text-destructive" : "text-muted-foreground"}`}>{s > lim ? `Estourou em ${brl(s - lim)}` : `Restam ${brl(lim - s)}`}</p>
              <div className="flex gap-1 justify-end">
                <Button size="sm" variant="ghost" onClick={() => setDlg({ catId: o.category_id, valor: String(o.valor_limite), edit: true })}><Pencil className="h-3.5 w-3.5 mr-1" /> Editar</Button>
                <Button size="icon" variant="ghost" aria-label="Remover limite" onClick={() => remove(o.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={!!dlg} onOpenChange={(o) => !o && setDlg(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{dlg?.edit ? "Editar limite" : "Definir limite"}</DialogTitle></DialogHeader>
          {dlg && (
            <div className="space-y-3">
              <Select value={dlg.catId} onValueChange={(v) => setDlg({ ...dlg, catId: v })} disabled={dlg.edit}>
                <SelectTrigger><SelectValue placeholder="Categoria de despesa" /></SelectTrigger>
                <SelectContent>{cats.map((c) => <SelectItem key={c.id} value={c.id}>{c.icon} {c.name}</SelectItem>)}</SelectContent>
              </Select>
              <Input type="number" min="0" step="0.01" placeholder="Limite mensal (R$)" value={dlg.valor} onChange={(e) => setDlg({ ...dlg, valor: e.target.value })} />
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setDlg(null)}>Cancelar</Button><Button onClick={save}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Orcamentos;
