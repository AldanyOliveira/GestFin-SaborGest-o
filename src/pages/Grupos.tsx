import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Building2, Plus, Pencil, ToggleLeft, ToggleRight, ChevronDown, ChevronRight, Store, UserPlus, Users } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type Empresa = {
  id: string;
  nome: string;
  cnpj: string | null;
  documento: string | null;
  tipo_documento: string | null;
  ativo: boolean;
  grupo_id: string | null;
};

type Grupo = {
  id: string;
  nome: string;
  ativo: boolean;
  created_at: string;
  empresas: Empresa[];
};

type UserProfile = {
  user_id: string;
  email: string;
  roles: string[];
  empresa_id: string | null;
  grupo_id: string | null;
};

const Grupos = () => {
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedGrupo, setExpandedGrupo] = useState<string | null>(null);

  // Grupo dialog
  const [grupoDialogOpen, setGrupoDialogOpen] = useState(false);
  const [editingGrupo, setEditingGrupo] = useState<Grupo | null>(null);
  const [grupoNome, setGrupoNome] = useState("");

  // Empresa dialog
  const [empresaDialogOpen, setEmpresaDialogOpen] = useState(false);
  const [editingEmpresa, setEditingEmpresa] = useState<Empresa | null>(null);
  const [empresaNome, setEmpresaNome] = useState("");
  const [empresaDoc, setEmpresaDoc] = useState("");
  const [empresaTipoDoc, setEmpresaTipoDoc] = useState("cnpj");
  const [targetGrupoId, setTargetGrupoId] = useState("");

  // Vincular usuário dialog
  const [vincularDialogOpen, setVincularDialogOpen] = useState(false);
  const [vincularGrupoId, setVincularGrupoId] = useState("");
  const [vincularEmpresaId, setVincularEmpresaId] = useState("");
  const [vincularUserId, setVincularUserId] = useState("");
  const [vincularRole, setVincularRole] = useState("operador");
  const [vincularLoading, setVincularLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    const [gruposRes, empresasRes, profilesRes, rolesRes] = await Promise.all([
      supabase.from("grupos").select("*").order("nome"),
      supabase.from("empresas").select("*").order("nome"),
      supabase.from("profiles").select("*"),
      supabase.from("user_roles").select("*"),
    ]);

    // Load auth users for emails
    let authUsers: { id: string; email: string }[] = [];
    try {
      const { data } = await supabase.functions.invoke("list-users");
      if (data) authUsers = data;
    } catch {}

    const empresas = (empresasRes.data || []) as Empresa[];
    const profiles = profilesRes.data || [];
    const roles = rolesRes.data || [];
    const emailMap = new Map(authUsers.map(u => [u.id, u.email]));

    const gruposList: Grupo[] = (gruposRes.data || []).map((g: any) => ({
      ...g,
      empresas: empresas.filter(e => e.grupo_id === g.id),
    }));

    const usersList: UserProfile[] = profiles.map((p: any) => ({
      user_id: p.user_id,
      email: emailMap.get(p.user_id) || p.user_id.substring(0, 8) + "...",
      roles: roles.filter((r: any) => r.user_id === p.user_id).map((r: any) => r.role),
      empresa_id: p.empresa_id,
      grupo_id: p.grupo_id,
    }));

    setGrupos(gruposList);
    setUsers(usersList);
    setLoading(false);
  };

  useEffect(() => { loadData(); }, []);

  const getSession = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session;
  };

  // ============ GRUPO CRUD ============
  const handleSaveGrupo = async () => {
    if (!grupoNome.trim()) {
      toast({ title: "Erro", description: "Nome obrigatório", variant: "destructive" });
      return;
    }
    const session = await getSession();
    if (!session) return;

    if (editingGrupo) {
      const { error } = await supabase.from("grupos").update({ nome: grupoNome.trim() }).eq("id", editingGrupo.id);
      if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
      await supabase.rpc("log_audit", {
        _user_id: session.user.id,
        _empresa_id: "00000000-0000-0000-0000-000000000000",
        _acao: "update_grupo",
        _detalhes: { grupo_id: editingGrupo.id, nome: grupoNome.trim() },
      });
      toast({ title: "Grupo atualizado" });
    } else {
      const { data, error } = await supabase.from("grupos").insert({ nome: grupoNome.trim() }).select().single();
      if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
      await supabase.rpc("log_audit", {
        _user_id: session.user.id,
        _empresa_id: "00000000-0000-0000-0000-000000000000",
        _acao: "create_grupo",
        _detalhes: { grupo_id: data.id, nome: grupoNome.trim() },
      });
      toast({ title: "Grupo criado" });
    }
    setGrupoDialogOpen(false);
    setGrupoNome("");
    setEditingGrupo(null);
    loadData();
  };

  const handleToggleGrupo = async (grupo: Grupo) => {
    const { error } = await supabase.from("grupos").update({ ativo: !grupo.ativo }).eq("id", grupo.id);
    if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
    const session = await getSession();
    if (session) {
      await supabase.rpc("log_audit", {
        _user_id: session.user.id,
        _empresa_id: "00000000-0000-0000-0000-000000000000",
        _acao: grupo.ativo ? "deactivate_grupo" : "activate_grupo",
        _detalhes: { grupo_id: grupo.id },
      });
    }
    toast({ title: grupo.ativo ? "Grupo desativado" : "Grupo ativado" });
    loadData();
  };

  // ============ EMPRESA CRUD ============
  const handleSaveEmpresa = async () => {
    if (!empresaNome.trim()) {
      toast({ title: "Erro", description: "Nome obrigatório", variant: "destructive" });
      return;
    }
    const session = await getSession();
    if (!session) return;

    if (editingEmpresa) {
      const { error } = await supabase.from("empresas").update({
        nome: empresaNome.trim(),
        documento: empresaDoc.trim() || null,
        tipo_documento: empresaTipoDoc,
      }).eq("id", editingEmpresa.id);
      if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
      await supabase.rpc("log_audit", {
        _user_id: session.user.id,
        _empresa_id: editingEmpresa.id,
        _acao: "update_empresa",
        _detalhes: { empresa_id: editingEmpresa.id, nome: empresaNome.trim() },
      });
      toast({ title: "Empresa atualizada" });
    } else {
      const { data, error } = await supabase.from("empresas").insert({
        nome: empresaNome.trim(),
        grupo_id: targetGrupoId,
        documento: empresaDoc.trim() || null,
        tipo_documento: empresaTipoDoc,
      }).select().single();
      if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
      await supabase.rpc("log_audit", {
        _user_id: session.user.id,
        _empresa_id: data.id,
        _acao: "create_empresa",
        _detalhes: { empresa_id: data.id, grupo_id: targetGrupoId, nome: empresaNome.trim() },
      });
      toast({ title: "Empresa criada e vinculada ao grupo" });
    }
    setEmpresaDialogOpen(false);
    setEmpresaNome("");
    setEmpresaDoc("");
    setEditingEmpresa(null);
    loadData();
  };

  const handleToggleEmpresa = async (empresa: Empresa) => {
    const { error } = await supabase.from("empresas").update({ ativo: !empresa.ativo }).eq("id", empresa.id);
    if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
    toast({ title: empresa.ativo ? "Empresa desativada" : "Empresa ativada" });
    loadData();
  };

  // ============ VINCULAR USUÁRIO ============
  const handleVincular = async () => {
    if (!vincularUserId || !vincularRole) {
      toast({ title: "Erro", description: "Selecione usuário e role", variant: "destructive" });
      return;
    }
    if (vincularRole === "diretor" && !vincularGrupoId) {
      toast({ title: "Erro", description: "Grupo obrigatório para DIRETOR", variant: "destructive" });
      return;
    }
    if ((vincularRole === "admin" || vincularRole === "operador") && !vincularEmpresaId) {
      toast({ title: "Erro", description: "Empresa obrigatória para esta role", variant: "destructive" });
      return;
    }

    setVincularLoading(true);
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
            action: "assign_role",
            targetUserId: vincularUserId,
            newRole: vincularRole,
            grupoId: vincularGrupoId || undefined,
            empresaId: vincularEmpresaId || undefined,
          }),
        }
      );
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Erro");

      toast({ title: "Usuário vinculado com sucesso" });
      setVincularDialogOpen(false);
      setVincularUserId("");
      setVincularEmpresaId("");
      loadData();
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setVincularLoading(false);
    }
  };

  const openCreateEmpresa = (grupoId: string) => {
    setEditingEmpresa(null);
    setEmpresaNome("");
    setEmpresaDoc("");
    setEmpresaTipoDoc("cnpj");
    setTargetGrupoId(grupoId);
    setEmpresaDialogOpen(true);
  };

  const openEditEmpresa = (empresa: Empresa) => {
    setEditingEmpresa(empresa);
    setEmpresaNome(empresa.nome);
    setEmpresaDoc(empresa.documento || "");
    setEmpresaTipoDoc(empresa.tipo_documento || "cnpj");
    setTargetGrupoId(empresa.grupo_id || "");
    setEmpresaDialogOpen(true);
  };

  const openVincular = (grupoId: string, empresaId?: string) => {
    setVincularGrupoId(grupoId);
    setVincularEmpresaId(empresaId || "");
    setVincularUserId("");
    setVincularRole(empresaId ? "operador" : "diretor");
    setVincularDialogOpen(true);
  };

  const openEditGrupo = (grupo: Grupo) => {
    setEditingGrupo(grupo);
    setGrupoNome(grupo.nome);
    setGrupoDialogOpen(true);
  };

  const openCreateGrupo = () => {
    setEditingGrupo(null);
    setGrupoNome("");
    setGrupoDialogOpen(true);
  };

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });

  const getUsersForGrupo = (grupoId: string) => users.filter(u => u.grupo_id === grupoId);
  const getUsersForEmpresa = (empresaId: string) => users.filter(u => u.empresa_id === empresaId);

  // Users available for linking (not yet linked to this grupo or any)
  const availableUsers = users.filter(u =>
    !u.roles.includes("master") && (u.roles.includes("user") || !u.grupo_id)
  );

  const getRoleLabel = (r: string) => {
    const map: Record<string, string> = { master: "MST", diretor: "DIR", admin: "ADM", operador: "OPR", user: "USR" };
    return map[r] || r;
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Building2 className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-2xl font-bold">Grupos Empresariais</h1>
            <p className="text-sm text-muted-foreground">Gerencie grupos, empresas e vínculos de usuários</p>
          </div>
        </div>
        <Button size="sm" className="gap-1" onClick={openCreateGrupo}>
          <Plus className="h-4 w-4" />
          Novo Grupo
        </Button>
      </div>

      {loading ? (
        <p className="text-center text-muted-foreground py-8">Carregando...</p>
      ) : grupos.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Nenhum grupo cadastrado. Crie o primeiro grupo empresarial.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {grupos.map((grupo) => {
            const grupoUsers = getUsersForGrupo(grupo.id);
            const diretores = grupoUsers.filter(u => u.roles.includes("diretor"));
            const isExpanded = expandedGrupo === grupo.id;

            return (
              <Card key={grupo.id} className={!grupo.ativo ? "opacity-60" : ""}>
                <Collapsible open={isExpanded} onOpenChange={() => setExpandedGrupo(isExpanded ? null : grupo.id)}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CollapsibleTrigger asChild>
                        <button className="flex items-center gap-2 text-left hover:opacity-80 transition-opacity">
                          {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          <CardTitle className="text-lg">{grupo.nome}</CardTitle>
                          <Badge variant={grupo.ativo ? "default" : "secondary"} className="text-[10px] ml-2">
                            {grupo.ativo ? "Ativo" : "Inativo"}
                          </Badge>
                        </button>
                      </CollapsibleTrigger>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 mr-2 text-xs text-muted-foreground">
                          <Store className="h-3 w-3" />
                          <span>{grupo.empresas.length} empresa{grupo.empresas.length !== 1 ? "s" : ""}</span>
                          <span className="mx-1">·</span>
                          <Users className="h-3 w-3" />
                          <span>{grupoUsers.length} usuário{grupoUsers.length !== 1 ? "s" : ""}</span>
                        </div>
                        <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => openVincular(grupo.id)}>
                          <UserPlus className="h-3 w-3" />
                          Vincular Diretor
                        </Button>
                        <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => openCreateEmpresa(grupo.id)}>
                          <Plus className="h-3 w-3" />
                          Empresa
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditGrupo(grupo)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleToggleGrupo(grupo)}>
                          {grupo.ativo ? <ToggleRight className="h-3.5 w-3.5" /> : <ToggleLeft className="h-3.5 w-3.5" />}
                        </Button>
                      </div>
                    </div>

                    {/* Diretores do grupo */}
                    {diretores.length > 0 && (
                      <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                        <span>Diretores:</span>
                        {diretores.map(d => (
                          <Badge key={d.user_id} variant="outline" className="text-[10px]">
                            {d.email}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </CardHeader>

                  <CollapsibleContent>
                    <CardContent className="pt-0">
                      {grupo.empresas.length === 0 ? (
                        <p className="text-sm text-muted-foreground py-4 text-center">
                          Nenhuma empresa neste grupo. Clique em "+ Empresa" para adicionar.
                        </p>
                      ) : (
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Empresa</TableHead>
                              <TableHead>Documento</TableHead>
                              <TableHead className="text-center">Usuários</TableHead>
                              <TableHead className="text-center">Status</TableHead>
                              <TableHead className="text-center">Ações</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {grupo.empresas.map((emp) => {
                              const empUsers = getUsersForEmpresa(emp.id);
                              return (
                                <TableRow key={emp.id} className={!emp.ativo ? "opacity-50" : ""}>
                                  <TableCell className="font-medium">
                                    <div className="flex items-center gap-2">
                                      <Store className="h-3.5 w-3.5 text-muted-foreground" />
                                      {emp.nome}
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-sm text-muted-foreground">
                                    {emp.documento ? `${(emp.tipo_documento || "").toUpperCase()}: ${emp.documento}` : "—"}
                                  </TableCell>
                                  <TableCell className="text-center">
                                    <div className="flex flex-col items-center gap-0.5">
                                      <Badge variant="secondary" className="text-[10px]">{empUsers.length}</Badge>
                                      {empUsers.slice(0, 3).map(u => (
                                        <span key={u.user_id} className="text-[10px] text-muted-foreground">
                                          {u.email} ({u.roles.map(getRoleLabel).join(",")})
                                        </span>
                                      ))}
                                      {empUsers.length > 3 && (
                                        <span className="text-[10px] text-muted-foreground">+{empUsers.length - 3} mais</span>
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-center">
                                    <Badge variant={emp.ativo ? "default" : "secondary"} className="text-[10px]">
                                      {emp.ativo ? "Ativa" : "Inativa"}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="text-center">
                                    <div className="flex justify-center gap-1">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        className="h-6 text-[10px] gap-1"
                                        onClick={() => openVincular(grupo.id, emp.id)}
                                      >
                                        <UserPlus className="h-3 w-3" />
                                        Vincular
                                      </Button>
                                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditEmpresa(emp)}>
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleToggleEmpresa(emp)}>
                                        {emp.ativo ? <ToggleRight className="h-3.5 w-3.5" /> : <ToggleLeft className="h-3.5 w-3.5" />}
                                      </Button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      )}
                    </CardContent>
                  </CollapsibleContent>
                </Collapsible>
              </Card>
            );
          })}
        </div>
      )}

      {/* Grupo Dialog */}
      <Dialog open={grupoDialogOpen} onOpenChange={setGrupoDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingGrupo ? "Editar Grupo" : "Novo Grupo Empresarial"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label>Nome do Grupo</Label>
              <Input value={grupoNome} onChange={(e) => setGrupoNome(e.target.value)} placeholder="Ex: Grupo XYZ" />
            </div>
            <Button onClick={handleSaveGrupo} className="w-full">
              {editingGrupo ? "Salvar" : "Criar Grupo"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Empresa Dialog */}
      <Dialog open={empresaDialogOpen} onOpenChange={setEmpresaDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingEmpresa ? "Editar Empresa" : "Nova Empresa"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label>Nome da Empresa</Label>
              <Input value={empresaNome} onChange={(e) => setEmpresaNome(e.target.value)} placeholder="Ex: Loja Centro" />
            </div>
            <div>
              <Label>Tipo de Documento</Label>
              <Select value={empresaTipoDoc} onValueChange={setEmpresaTipoDoc}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cnpj">CNPJ</SelectItem>
                  <SelectItem value="cpf">CPF</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Documento</Label>
              <Input value={empresaDoc} onChange={(e) => setEmpresaDoc(e.target.value)} placeholder={empresaTipoDoc === "cnpj" ? "00.000.000/0000-00" : "000.000.000-00"} />
            </div>
            <Button onClick={handleSaveEmpresa} className="w-full">
              {editingEmpresa ? "Salvar" : "Criar Empresa"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Vincular Usuário Dialog */}
      <Dialog open={vincularDialogOpen} onOpenChange={setVincularDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {vincularEmpresaId ? "Vincular Usuário à Empresa" : "Vincular Diretor ao Grupo"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label>Usuário</Label>
              <Select value={vincularUserId} onValueChange={setVincularUserId}>
                <SelectTrigger><SelectValue placeholder="Selecionar usuário" /></SelectTrigger>
                <SelectContent>
                  {users
                    .filter(u => !u.roles.includes("master"))
                    .map(u => (
                      <SelectItem key={u.user_id} value={u.user_id}>
                        {u.email} ({u.roles.map(getRoleLabel).join(", ") || "USR"})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Role</Label>
              <Select value={vincularRole} onValueChange={setVincularRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {!vincularEmpresaId && <SelectItem value="diretor">Diretor</SelectItem>}
                  {vincularEmpresaId && (
                    <>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="operador">Operador</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>

            {vincularEmpresaId && (
              <div className="text-sm text-muted-foreground bg-muted p-3 rounded-lg">
                <strong>Empresa:</strong> {grupos.flatMap(g => g.empresas).find(e => e.id === vincularEmpresaId)?.nome || vincularEmpresaId}
              </div>
            )}

            <Button onClick={handleVincular} disabled={vincularLoading} className="w-full">
              {vincularLoading ? "Processando..." : "Confirmar Vínculo"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Grupos;
