import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Store, Plus, Pencil, ToggleLeft, ToggleRight, UserPlus, Search, Link2, Unlink } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useUserRole } from "@/hooks/useUserRole";
import { useNavigate } from "react-router-dom";

type Empresa = {
  id: string;
  nome: string;
  cnpj: string | null;
  documento: string | null;
  tipo_documento: string | null;
  ativo: boolean;
  grupo_id: string | null;
  grupo_nome?: string;
};

type Grupo = { id: string; nome: string; ativo: boolean };

type UserProfile = {
  user_id: string;
  email: string;
  roles: string[];
  empresa_id: string | null;
};

type DiretorLink = {
  diretor_id: string;
  empresa_id: string;
};

const Empresas = () => {
  const { isMaster, loading: roleLoading } = useUserRole();
  const navigate = useNavigate();
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [diretorLinks, setDiretorLinks] = useState<DiretorLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Empresa | null>(null);
  const [nome, setNome] = useState("");
  const [doc, setDoc] = useState("");
  const [tipoDoc, setTipoDoc] = useState("cnpj");
  const [grupoId, setGrupoId] = useState("");

  // Vincular dialog
  const [vincDialogOpen, setVincDialogOpen] = useState(false);
  const [vincEmpresaId, setVincEmpresaId] = useState("");
  const [vincUserId, setVincUserId] = useState("");
  const [vincRole, setVincRole] = useState("operador");
  const [vincLoading, setVincLoading] = useState(false);

  // Link director dialog
  const [linkDirDialogOpen, setLinkDirDialogOpen] = useState(false);
  const [linkDirEmpresaId, setLinkDirEmpresaId] = useState("");
  const [linkDirUserId, setLinkDirUserId] = useState("");
  const [linkDirLoading, setLinkDirLoading] = useState(false);

  useEffect(() => {
    if (!roleLoading && !isMaster) navigate("/chat");
  }, [roleLoading, isMaster, navigate]);

  const loadData = async () => {
    setLoading(true);
    const [empresasRes, gruposRes, profilesRes, rolesRes, linksRes] = await Promise.all([
      supabase.from("empresas").select("*").order("nome"),
      supabase.from("grupos").select("*").eq("ativo", true).order("nome"),
      supabase.from("profiles").select("*"),
      supabase.from("user_roles").select("*"),
      supabase.from("diretor_lojas").select("*"),
    ]);

    let authUsers: { id: string; email: string }[] = [];
    try {
      const { data } = await supabase.functions.invoke("list-users");
      if (data) authUsers = data;
    } catch {}

    const gruposList = (gruposRes.data || []) as Grupo[];
    const grupoMap = new Map(gruposList.map(g => [g.id, g.nome]));
    const profiles = profilesRes.data || [];
    const roles = rolesRes.data || [];
    const emailMap = new Map(authUsers.map(u => [u.id, u.email]));

    const empresasList: Empresa[] = (empresasRes.data || []).map((e: any) => ({
      ...e,
      grupo_nome: e.grupo_id ? grupoMap.get(e.grupo_id) || "—" : "Sem grupo",
    }));

    const usersList: UserProfile[] = profiles.map((p: any) => ({
      user_id: p.user_id,
      email: emailMap.get(p.user_id) || p.user_id.substring(0, 8) + "...",
      roles: roles.filter((r: any) => r.user_id === p.user_id).map((r: any) => r.role),
      empresa_id: p.empresa_id,
    }));

    setEmpresas(empresasList);
    setGrupos(gruposList);
    setUsers(usersList);
    setDiretorLinks((linksRes.data || []) as DiretorLink[]);
    setLoading(false);
  };

  useEffect(() => { if (isMaster) loadData(); }, [isMaster]);

  const getSession = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session;
  };

  const handleSave = async () => {
    if (!nome.trim()) {
      toast({ title: "Erro", description: "Nome obrigatório", variant: "destructive" });
      return;
    }
    if (!grupoId && !editing) {
      toast({ title: "Erro", description: "Selecione um grupo", variant: "destructive" });
      return;
    }
    const session = await getSession();
    if (!session) return;

    if (editing) {
      const updateData: any = { nome: nome.trim(), documento: doc.trim() || null, tipo_documento: tipoDoc };
      if (grupoId) updateData.grupo_id = grupoId;
      const { error } = await supabase.from("empresas").update(updateData).eq("id", editing.id);
      if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
      await supabase.rpc("log_audit", {
        _user_id: session.user.id, _empresa_id: editing.id,
        _acao: "update_empresa", _detalhes: { empresa_id: editing.id, nome: nome.trim() },
      });
      toast({ title: "Empresa atualizada" });
    } else {
      const { data, error } = await supabase.from("empresas").insert({
        nome: nome.trim(), grupo_id: grupoId,
        documento: doc.trim() || null, tipo_documento: tipoDoc,
      }).select().single();
      if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
      await supabase.rpc("log_audit", {
        _user_id: session.user.id, _empresa_id: data.id,
        _acao: "create_empresa", _detalhes: { empresa_id: data.id, grupo_id: grupoId, nome: nome.trim() },
      });
      toast({ title: "Empresa criada com sucesso" });
    }
    setDialogOpen(false);
    resetForm();
    loadData();
  };

  const handleToggle = async (emp: Empresa) => {
    const { error } = await supabase.from("empresas").update({ ativo: !emp.ativo }).eq("id", emp.id);
    if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
    toast({ title: emp.ativo ? "Empresa desativada" : "Empresa ativada" });
    loadData();
  };

  const handleVincular = async () => {
    if (!vincUserId) {
      toast({ title: "Erro", description: "Selecione um usuário", variant: "destructive" });
      return;
    }
    setVincLoading(true);
    try {
      const session = await getSession();
      if (!session) throw new Error("Não autenticado");

      const empresa = empresas.find(e => e.id === vincEmpresaId);
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/manage-user`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({
            action: "assign_role",
            targetUserId: vincUserId,
            newRole: vincRole,
            grupoId: empresa?.grupo_id || undefined,
            empresaId: vincEmpresaId,
          }),
        }
      );
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Erro");
      toast({ title: "Usuário vinculado à empresa" });
      setVincDialogOpen(false);
      loadData();
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setVincLoading(false);
    }
  };

  const handleLinkDiretor = async () => {
    if (!linkDirUserId) {
      toast({ title: "Erro", description: "Selecione um diretor", variant: "destructive" });
      return;
    }
    setLinkDirLoading(true);
    try {
      const session = await getSession();
      if (!session) throw new Error("Não autenticado");
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/manage-user`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({
            action: "link_diretor_loja",
            diretorId: linkDirUserId,
            empresaId: linkDirEmpresaId,
          }),
        }
      );
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Erro");
      toast({ title: "Loja vinculada ao diretor" });
      setLinkDirDialogOpen(false);
      loadData();
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setLinkDirLoading(false);
    }
  };

  const handleUnlinkDiretor = async (diretorId: string, empresaId: string) => {
    try {
      const session = await getSession();
      if (!session) throw new Error("Não autenticado");
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/manage-user`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({
            action: "unlink_diretor_loja",
            diretorId,
            empresaId,
          }),
        }
      );
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Erro");
      toast({ title: "Loja desvinculada do diretor" });
      loadData();
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    }
  };

  const resetForm = () => {
    setNome(""); setDoc(""); setTipoDoc("cnpj"); setGrupoId(""); setEditing(null);
  };

  const openCreate = () => { resetForm(); setDialogOpen(true); };
  const openEdit = (emp: Empresa) => {
    setEditing(emp); setNome(emp.nome); setDoc(emp.documento || "");
    setTipoDoc(emp.tipo_documento || "cnpj"); setGrupoId(emp.grupo_id || "");
    setDialogOpen(true);
  };
  const openVinc = (empresaId: string) => {
    setVincEmpresaId(empresaId); setVincUserId(""); setVincRole("operador");
    setVincDialogOpen(true);
  };
  const openLinkDir = (empresaId: string) => {
    setLinkDirEmpresaId(empresaId); setLinkDirUserId("");
    setLinkDirDialogOpen(true);
  };

  const filtered = empresas.filter(e =>
    e.nome.toLowerCase().includes(search.toLowerCase()) ||
    (e.documento || "").includes(search) ||
    (e.grupo_nome || "").toLowerCase().includes(search.toLowerCase())
  );

  const availableUsers = users.filter(u =>
    !u.roles.includes("master") && (u.roles.includes("user") || !u.empresa_id)
  );

  const diretores = users.filter(u => u.roles.includes("diretor"));

  const getDiretoresForEmpresa = (empresaId: string) => {
    const linkedIds = diretorLinks.filter(l => l.empresa_id === empresaId).map(l => l.diretor_id);
    return users.filter(u => linkedIds.includes(u.user_id));
  };

  const getRoleLabel = (r: string) => {
    const map: Record<string, string> = { master: "MST", diretor: "DIR", admin: "ADM", operador: "OPR", user: "USR" };
    return map[r] || r;
  };

  if (roleLoading) return <p className="p-6 text-center text-muted-foreground">Carregando...</p>;
  if (!isMaster) return null;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Store className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-2xl font-bold">Empresas</h1>
            <p className="text-sm text-muted-foreground">Gerencie empresas, vincule usuários e diretores</p>
          </div>
        </div>
        <Button size="sm" className="gap-1" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Nova Empresa
        </Button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar empresa, documento ou grupo..."
          value={search} onChange={e => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {loading ? (
        <p className="text-center text-muted-foreground py-8">Carregando...</p>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {search ? "Nenhuma empresa encontrada." : "Nenhuma empresa cadastrada. Crie a primeira."}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Documento</TableHead>
                  <TableHead>Grupo</TableHead>
                  <TableHead>Diretores</TableHead>
                  <TableHead className="text-center">Usuários</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-center">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(emp => {
                  const empUsers = users.filter(u => u.empresa_id === emp.id);
                  const empDiretores = getDiretoresForEmpresa(emp.id);
                  return (
                    <TableRow key={emp.id} className={!emp.ativo ? "opacity-50" : ""}>
                      <TableCell className="font-medium">{emp.nome}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {emp.documento ? `${(emp.tipo_documento || "").toUpperCase()}: ${emp.documento}` : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px]">{emp.grupo_nome}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {empDiretores.map(d => (
                            <Badge key={d.user_id} variant="secondary" className="text-[10px] gap-1">
                              {d.email}
                              <button onClick={() => handleUnlinkDiretor(d.user_id, emp.id)} className="hover:text-destructive ml-1" title="Desvincular">
                                <Unlink className="h-2.5 w-2.5" />
                              </button>
                            </Badge>
                          ))}
                          {empDiretores.length === 0 && <span className="text-xs text-muted-foreground">—</span>}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="secondary" className="text-[10px]">{empUsers.length}</Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant={emp.ativo ? "default" : "secondary"} className="text-[10px]">
                          {emp.ativo ? "Ativo" : "Inativo"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => openLinkDir(emp.id)} title="Vincular Diretor">
                            <Link2 className="h-3 w-3" />
                            Diretor
                          </Button>
                          <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => openVinc(emp.id)}>
                            <UserPlus className="h-3 w-3" />
                            Vincular
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(emp)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleToggle(emp)}>
                            {emp.ativo ? <ToggleRight className="h-3.5 w-3.5" /> : <ToggleLeft className="h-3.5 w-3.5" />}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Dialog: Criar/Editar Empresa */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Editar Empresa" : "Nova Empresa"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome da Empresa</Label>
              <Input value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex: Loja Centro" />
            </div>
            <div>
              <Label>Grupo Empresarial</Label>
              <Select value={grupoId} onValueChange={setGrupoId}>
                <SelectTrigger><SelectValue placeholder="Selecione o grupo" /></SelectTrigger>
                <SelectContent>
                  {grupos.map(g => (
                    <SelectItem key={g.id} value={g.id}>{g.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Tipo Documento</Label>
                <Select value={tipoDoc} onValueChange={setTipoDoc}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cnpj">CNPJ</SelectItem>
                    <SelectItem value="cpf">CPF</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Documento</Label>
                <Input value={doc} onChange={e => setDoc(e.target.value)} placeholder={tipoDoc === "cnpj" ? "00.000.000/0000-00" : "000.000.000-00"} />
              </div>
            </div>
            <Button onClick={handleSave} className="w-full">{editing ? "Salvar" : "Criar Empresa"}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: Vincular Usuário */}
      <Dialog open={vincDialogOpen} onOpenChange={setVincDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vincular Usuário à Empresa</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Usuário</Label>
              <Select value={vincUserId} onValueChange={setVincUserId}>
                <SelectTrigger><SelectValue placeholder="Selecione o usuário" /></SelectTrigger>
                <SelectContent>
                  {availableUsers.map(u => (
                    <SelectItem key={u.user_id} value={u.user_id}>
                      {u.email} ({u.roles.map(getRoleLabel).join(", ")})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Role</Label>
              <Select value={vincRole} onValueChange={setVincRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin (Gerente)</SelectItem>
                  <SelectItem value="operador">Operador (Chat)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleVincular} disabled={vincLoading} className="w-full">
              {vincLoading ? "Vinculando..." : "Vincular"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: Vincular Diretor à Loja */}
      <Dialog open={linkDirDialogOpen} onOpenChange={setLinkDirDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vincular Diretor à Loja</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              O diretor terá acesso a visualizar dados desta loja.
            </p>
            <div>
              <Label>Diretor</Label>
              <Select value={linkDirUserId} onValueChange={setLinkDirUserId}>
                <SelectTrigger><SelectValue placeholder="Selecione o diretor" /></SelectTrigger>
                <SelectContent>
                  {diretores.filter(d => !diretorLinks.some(l => l.diretor_id === d.user_id && l.empresa_id === linkDirEmpresaId)).map(d => (
                    <SelectItem key={d.user_id} value={d.user_id}>
                      {d.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleLinkDiretor} disabled={linkDirLoading} className="w-full">
              {linkDirLoading ? "Vinculando..." : "Vincular Diretor"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Empresas;
