import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Pencil, Eye, EyeOff, RefreshCw } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { byScope, useScope } from "@/hooks/useScope";
import { fetchAll } from "@/lib/fetchAll";
import { classify, normalize } from "@/lib/br";
import { defaultCategories } from "../../supabase/functions/_shared/financial-rules";

type Category = { id: string; name: string; type: string; icon: string; ativo: boolean; keywords: string[] };
const ICONS = ["📁", "🍔", "🚗", "💰", "🏠", "⚡", "📱", "📎", "📋", "📦", "🛒", "🔧", "💼", "💵", "🎯", "💻", "🏥", "🎓", "⛽", "📢", "📑", "🤝", "🚚", "🎬", "🏋️", "🎵", "✈️", "🛍️", "🧾", "📊", "💧"];
const isFallback = (n: string) => /^outr/.test(normalize(n));
const parseKw = (s: string) => Array.from(new Set(s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)));

const Categorias = () => {
  const scope = useScope();
  const [categories, setCategories] = useState<Category[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<"expense" | "revenue">("expense");
  const [icon, setIcon] = useState("📁");
  const [kw, setKw] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (scope.loading || !scope.userId) return;
    const { data, error } = await byScope(supabase.from("categories").select("*").order("type").order("name"), scope);
    if (error) return toast({ title: "Erro ao carregar categorias", description: error.message, variant: "destructive" });
    setCategories(((data as any[]) || []).map((c) => ({ ...c, keywords: c.keywords || [] })));
  }, [scope]);
  useEffect(() => { load(); }, [load]);

  /** Depois de editar uma categoria, lançamentos que estavam em "Outros" e combinam com as palavras-chave são movidos sozinhos. */
  const reclassify = async (cats: Category[]) => {
    const fallbackIds = new Set(cats.filter((c) => isFallback(c.name)).map((c) => c.id));
    const cand = await fetchAll<{ id: string; description: string; type: string; category_id: string | null }>(() =>
      byScope(supabase.from("transactions").select("id, description, type, category_id"), scope).order("id"));
    const moves = new Map<string, string[]>();
    for (const t of cand) {
      if (t.category_id && !fallbackIds.has(t.category_id)) continue;
      const hit = classify(t.description, cats.filter((c) => c.ativo), [], t.type);
      if (hit && !isFallback(hit.cat.name) && hit.cat.id !== t.category_id) moves.set(hit.cat.id, [...(moves.get(hit.cat.id) || []), t.id]);
    }
    let n = 0;
    for (const [catId, ids] of moves) for (let i = 0; i < ids.length; i += 200) {
      const { error } = await supabase.from("transactions").update({ category_id: catId }).in("id", ids.slice(i, i + 200));
      if (!error) n += Math.min(200, ids.length - i);
    }
    return n;
  };

  const handleSave = async () => {
    const nm = name.trim();
    if (!nm) return toast({ title: "Informe o nome da categoria", variant: "destructive" });
    if (categories.some((c) => c.id !== editId && c.type === type && normalize(c.name) === normalize(nm)))
      return toast({ title: "Já existe uma categoria com esse nome", description: "Edite a existente em vez de criar outra.", variant: "destructive" });
    setBusy(true);
    const payload = { name: nm, type, icon, keywords: parseKw(kw) };
    const { error } = editId
      ? await supabase.from("categories").update(payload).eq("id", editId)
      : await supabase.from("categories").insert({ ...payload, user_id: scope.userId, empresa_id: scope.empresaId });
    if (error) { setBusy(false); return toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }); }
    const { data } = await byScope(supabase.from("categories").select("*"), scope);
    const fresh = ((data as any[]) || []).map((c) => ({ ...c, keywords: c.keywords || [] })) as Category[];
    let moved = 0; try { moved = await reclassify(fresh); } catch (e: any) { console.error(e); }
    setBusy(false);
    toast({ title: editId ? "Categoria atualizada" : "Categoria criada", description: moved ? `${moved} lançamento(s) reclassificado(s) automaticamente.` : "O chat já usa as novas palavras-chave." });
    resetForm(); load();
  };

  const restoreDefaults = async () => {
    setBusy(true);
    const have = new Set(categories.map((c) => `${c.type}|${normalize(c.name)}`));
    const rows = defaultCategories.filter((d) => !have.has(`${d.type}|${normalize(d.name)}`)).map((d) => ({ name: d.name, type: d.type, icon: d.icon, keywords: d.keywords.split(", "), user_id: scope.userId, empresa_id: scope.empresaId }));
    if (rows.length) { const { error } = await supabase.from("categories").insert(rows); if (error) { setBusy(false); return toast({ title: "Erro", description: error.message, variant: "destructive" }); } }
    // preenche palavras-chave vazias das categorias oficiais já existentes
    for (const c of categories.filter((x) => !x.keywords.length)) {
      const d = defaultCategories.find((x) => x.type === c.type && normalize(x.name) === normalize(c.name));
      if (d) await supabase.from("categories").update({ keywords: d.keywords.split(", ") }).eq("id", c.id);
    }
    setBusy(false); toast({ title: rows.length ? `${rows.length} categoria(s) padrão adicionada(s)` : "Você já tem todas as categorias padrão" }); load();
  };

  const handleToggleAtivo = async (id: string, ativo: boolean) => { await supabase.from("categories").update({ ativo: !ativo }).eq("id", id); load(); };
  const handleDelete = async (c: Category) => {
    if (!window.confirm(`Remover “${c.name}”? Os lançamentos dela ficarão sem categoria. Prefira desativar.`)) return;
    const { error } = await supabase.from("categories").delete().eq("id", c.id);
    if (error) toast({ title: "Erro ao remover", description: error.message, variant: "destructive" }); else toast({ title: "Categoria removida" });
    load();
  };
  const startEdit = (c: Category) => { setEditId(c.id); setName(c.name); setType(c.type as "expense" | "revenue"); setIcon(c.icon); setKw(c.keywords.join(", ")); setDialogOpen(true); };
  const resetForm = () => { setEditId(null); setName(""); setType("expense"); setIcon("📁"); setKw(""); setDialogOpen(false); };

  const vis = (l: Category[]) => (showInactive ? l : l.filter((c) => c.ativo));
  const groups = useMemo(() => [
    { title: "Despesas", list: vis(categories.filter((c) => c.type === "expense")) },
    { title: "Receitas", list: vis(categories.filter((c) => c.type === "revenue")) },
  ], [categories, showInactive]);
  const ativas = categories.filter((c) => c.ativo).length;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Categorias</h1>
          <p className="text-sm text-muted-foreground">As palavras-chave ensinam o chat a classificar sozinho. Ao editar, os lançamentos antigos em “Outros” são reclassificados.</p>
          <div className="flex gap-2 mt-1"><Badge variant="secondary" className="text-xs">{ativas} ativas</Badge>{categories.length - ativas > 0 && <Badge variant="outline" className="text-xs">{categories.length - ativas} inativas</Badge>}</div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => setShowInactive(!showInactive)}>{showInactive ? <EyeOff className="h-4 w-4 mr-1" /> : <Eye className="h-4 w-4 mr-1" />}{showInactive ? "Ocultar inativas" : "Mostrar inativas"}</Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={restoreDefaults}><RefreshCw className="h-4 w-4 mr-1" /> Restaurar padrão</Button>
          <Button size="sm" onClick={() => { resetForm(); setDialogOpen(true); }}><Plus className="h-4 w-4 mr-1" /> Nova categoria</Button>
        </div>
      </div>

      {groups.map((g) => (
        <Card key={g.title}>
          <CardHeader className="pb-2"><CardTitle className="text-base">{g.title} <span className="text-muted-foreground font-normal">({g.list.length})</span></CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {g.list.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma categoria.</p>}
            {g.list.map((c) => (
              <div key={c.id} className={`flex items-start gap-3 py-2 border-b border-border/50 last:border-0 ${c.ativo ? "" : "opacity-50"}`}>
                <span className="text-xl leading-none mt-0.5">{c.icon}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium">{c.name}</p>
                  {c.keywords.length > 0 && <div className="flex flex-wrap gap-1 mt-1">{c.keywords.slice(0, 12).map((k) => <Badge key={k} variant="secondary" className="text-[11px] font-normal">{k}</Badge>)}{c.keywords.length > 12 && <span className="text-xs text-muted-foreground">+{c.keywords.length - 12}</span>}</div>}
                </div>
                <Switch checked={c.ativo} onCheckedChange={() => handleToggleAtivo(c.id, c.ativo)} aria-label="Ativar categoria" />
                <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => startEdit(c)}><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" aria-label="Remover" onClick={() => handleDelete(c)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            ))}
          </CardContent>
        </Card>
      ))}

      <Dialog open={dialogOpen} onOpenChange={(o) => (o ? setDialogOpen(true) : resetForm())}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editId ? "Editar categoria" : "Nova categoria"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Pet" /></div>
            <div><Label>Tipo</Label>
              <Select value={type} onValueChange={(v) => setType(v as "expense" | "revenue")}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="expense">Despesa</SelectItem><SelectItem value="revenue">Receita</SelectItem></SelectContent></Select></div>
            <div><Label>Ícone</Label><div className="flex flex-wrap gap-1 mt-1">{ICONS.map((i) => <button key={i} type="button" onClick={() => setIcon(i)} className={`text-xl p-1 rounded ${icon === i ? "bg-primary/20 ring-1 ring-primary" : ""}`}>{i}</button>)}</div></div>
            <div><Label>Palavras-chave (separadas por vírgula)</Label><Textarea rows={3} value={kw} onChange={(e) => setKw(e.target.value)} placeholder="Ex.: veterinário, ração, banho e tosa" />
              <p className="text-xs text-muted-foreground mt-1">Plural e singular valem igual (exames = exame). Erros de digitação o chat sugere vincular.</p></div>
            <Button className="w-full" onClick={handleSave} disabled={busy}>{busy ? "Salvando…" : "Salvar"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Categorias;
