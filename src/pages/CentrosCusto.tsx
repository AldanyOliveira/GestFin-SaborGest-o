import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Pencil, Trash2, Eye, EyeOff, Building2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

type CentroCusto = {
  id: string;
  nome: string;
  descricao: string;
  ativo: boolean;
};

const CentrosCusto = () => {
  const [centros, setCentros] = useState<CentroCusto[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [showInactive, setShowInactive] = useState(false);

  const [empresaId, setEmpresaId] = useState<string | null>(null);

  useEffect(() => { loadCentros(); }, []);

  const loadCentros = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    const { data: profile } = await supabase
      .from("profiles")
      .select("empresa_id")
      .eq("user_id", session.user.id)
      .single();

    const empId = profile?.empresa_id || null;
    setEmpresaId(empId);

    let query = supabase
      .from("centros_custo")
      .select("*")
      .order("nome");

    if (empId) {
      query = query.eq("empresa_id", empId);
    } else {
      query = query.eq("user_id", session.user.id);
    }

    const { data } = await query;
    if (data) setCentros(data as CentroCusto[]);
  };

  const handleSave = async () => {
    if (!nome.trim()) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    if (editId) {
      await supabase.from("centros_custo").update({ nome, descricao }).eq("id", editId);
      toast({ title: "Centro de custo atualizado!" });
    } else {
      await supabase.from("centros_custo").insert({ user_id: session.user.id, empresa_id: empresaId, nome, descricao });
      toast({ title: "Centro de custo criado!" });
    }
    resetForm();
    loadCentros();
  };

  const handleToggleAtivo = async (id: string, currentAtivo: boolean) => {
    await supabase.from("centros_custo").update({ ativo: !currentAtivo }).eq("id", id);
    toast({ title: currentAtivo ? "Centro desativado" : "Centro ativado" });
    loadCentros();
  };

  const handleDelete = async (id: string) => {
    await supabase.from("centros_custo").delete().eq("id", id);
    toast({ title: "Centro de custo removido" });
    loadCentros();
  };

  const startEdit = (c: CentroCusto) => {
    setEditId(c.id);
    setNome(c.nome);
    setDescricao(c.descricao);
    setDialogOpen(true);
  };

  const resetForm = () => {
    setEditId(null);
    setNome("");
    setDescricao("");
    setDialogOpen(false);
  };

  const filtered = showInactive ? centros : centros.filter(c => c.ativo);
  const totalActive = centros.filter(c => c.ativo).length;
  const totalInactive = centros.filter(c => !c.ativo).length;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Building2 className="h-6 w-6 text-primary" /> Centro de Custos
          </h1>
          <p className="text-sm text-muted-foreground">Gerencie os centros de custo do seu negócio</p>
          <div className="flex gap-2 mt-1">
            <Badge variant="secondary" className="text-xs">{totalActive} ativos</Badge>
            {totalInactive > 0 && <Badge variant="outline" className="text-xs">{totalInactive} inativos</Badge>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {totalInactive > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setShowInactive(!showInactive)} className="text-xs">
              {showInactive ? <EyeOff className="h-3.5 w-3.5 mr-1" /> : <Eye className="h-3.5 w-3.5 mr-1" />}
              {showInactive ? "Ocultar inativos" : "Ver inativos"}
            </Button>
          )}
          <Dialog open={dialogOpen} onOpenChange={(open) => { if (!open) resetForm(); else setDialogOpen(true); }}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="h-4 w-4 mr-1" /> Novo Centro de Custo</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editId ? "Editar Centro de Custo" : "Novo Centro de Custo"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Nome</Label>
                  <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Marketing, Logística..." />
                </div>
                <div className="space-y-2">
                  <Label>Descrição</Label>
                  <Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Descrição do centro de custo..." rows={3} />
                </div>
                <Button onClick={handleSave} className="w-full">
                  {editId ? "Salvar Alterações" : "Criar Centro de Custo"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Centros de Custo <span className="text-xs font-normal text-muted-foreground ml-2">({filtered.length})</span></CardTitle>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">Nenhum centro de custo</p>
          ) : (
            <div className="space-y-1.5">
              {filtered.map(c => (
                <div key={c.id} className={`flex items-center justify-between p-3 rounded-lg transition-colors ${c.ativo ? "bg-muted/50" : "bg-muted/20 opacity-60"}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-medium ${!c.ativo ? "line-through" : ""}`}>{c.nome}</span>
                      {!c.ativo && <Badge variant="outline" className="text-[10px] px-1.5 py-0">inativo</Badge>}
                    </div>
                    {c.descricao && <p className="text-xs text-muted-foreground truncate">{c.descricao}</p>}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Switch checked={c.ativo} onCheckedChange={() => handleToggleAtivo(c.id, c.ativo)} className="scale-75" />
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => startEdit(c)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(c.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default CentrosCusto;
