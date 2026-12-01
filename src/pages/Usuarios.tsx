import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Users, Mail, Building2, ShieldCheck, Trash2, ToggleLeft, ToggleRight, ArrowRightLeft, UserCog, UserPlus } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useUserRole } from "@/hooks/useUserRole";
import type { Empresa } from "@/hooks/useEmpresa";

type UserProfile = {
  user_id: string;
  email: string;
  company_name: string;
  empresa_id: string | null;
  grupo_id: string | null;
  created_at: string;
  confirmed_at: string | null;
  roles: string[];
  ativo: boolean;
  dias_credito: number | null;
  termos_versao: string | null;
  termos_aceitos_em: string | null;
};

type Grupo = {
  id: string;
  nome: string;
};

const Usuarios = () => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState("diretor");
  const [newGrupo, setNewGrupo] = useState("");
  const [newEmpresa, setNewEmpresa] = useState("");
  const { isMaster, isDiretor, isAdmin, role } = useUserRole();

  // Role assignment dialog
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [roleTarget, setRoleTarget] = useState<UserProfile | null>(null);
  const [selectedRole, setSelectedRole] = useState("");
  const [selectedEmpresa, setSelectedEmpresa] = useState("");
  const [selectedGrupo, setSelectedGrupo] = useState("");

  // Transfer dialog
  const [transferDialogOpen, setTransferDialogOpen] = useState(false);
  const [transferTarget, setTransferTarget] = useState<UserProfile | null>(null);
  const [transferEmpresa, setTransferEmpresa] = useState("");

  const invokeManageUser = async (body: any) => {
    const { data: { session } } = await supabase.auth.getSession();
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
        body: JSON.stringify(body),
      }
    );
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Erro");
    return result;
  };

  const loadData = async () => {
    setLoading(true);

    const [profilesRes, rolesRes, empresasRes, gruposRes] = await Promise.all([
      supabase.from("profiles").select("*"),
      supabase.from("user_roles").select("*"),
      supabase.from("empresas").select("*").eq("ativo", true).order("nome"),
      supabase.from("grupos").select("*").eq("ativo", true).order("nome"),
    ]);

    let authUsers: { id: string; email: string; confirmed_at: string | null; termos_versao?: string | null; termos_aceitos_em?: string | null }[] = [];
    if (isMaster) {
      try {
        const { data, error } = await supabase.functions.invoke("list-users");
        if (!error && data) authUsers = data;
      } catch (e) {
        console.error("Failed to fetch auth users", e);
      }
    }

    const profiles = profilesRes.data || [];
    const roles = rolesRes.data || [];
    const emps = empresasRes.data || [];
    const grps = gruposRes.data || [];

    setEmpresas(emps as Empresa[]);
    setGrupos(grps as Grupo[]);

    const emailMap = new Map(authUsers.map((u) => [u.id, u]));

    const merged: UserProfile[] = profiles.map((p: any) => {
      const authUser = emailMap.get(p.user_id);
      return {
        user_id: p.user_id,
        email: authUser?.email || "—",
        company_name: p.company_name,
        empresa_id: p.empresa_id,
        grupo_id: p.grupo_id,
        created_at: p.created_at,
        confirmed_at: authUser?.confirmed_at || null,
        ativo: p.ativo !== false,
        dias_credito: p.credito_expira_em ? Math.max(0, Math.ceil((new Date(p.credito_expira_em).getTime() - Date.now()) / 864e5)) : null,
        termos_versao: authUser?.termos_versao ?? null,
        termos_aceitos_em: authUser?.termos_aceitos_em ?? null,
        roles: roles.filter((r: any) => r.user_id === p.user_id).map((r: any) => r.role),
      };
    });

    setUsers(merged);
    setLoading(false);
  };

  useEffect(() => { loadData(); }, [isMaster]);

  const handleAssignRole = async () => {
    if (!roleTarget || !selectedRole) return;

    if (selectedRole === "diretor" && !selectedGrupo) {
      toast({ title: "Erro", description: "Selecione um grupo para o DIRETOR", variant: "destructive" });
      return;
    }

    if ((selectedRole === "admin" || selectedRole === "operador") && !selectedGrupo) {
      toast({ title: "Erro", description: "Selecione o grupo da empresa", variant: "destructive" });
      return;
    }

    if ((selectedRole === "admin" || selectedRole === "operador") && !selectedEmpresa) {
      toast({ title: "Erro", description: "Selecione a empresa para vincular o usuário", variant: "destructive" });
      return;
    }
    setActionLoading(true);
    try {
      await invokeManageUser({
        action: "assign_role",
        targetUserId: roleTarget.user_id,
        newRole: selectedRole,
        empresaId: selectedEmpresa || undefined,
        grupoId: selectedGrupo || undefined,
      });
      toast({ title: "Role atribuída com sucesso" });
      setRoleDialogOpen(false);
      loadData();
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateUser = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isMaster || !newGrupo || (newRole !== "diretor" && !newEmpresa)) return;
    setActionLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-user", {
        body: { email: newEmail, role: newRole, grupoId: newGrupo, empresaId: newRole === "diretor" ? undefined : newEmpresa },
      });
      if (error) {
        const context = (error as { context?: Response }).context;
        const result = context ? await context.clone().json().catch(() => null) : null;
        throw new Error(result?.error || error.message);
      }
      if (!data?.success) throw new Error(data?.error || "Não foi possível criar a conta");
      toast({ title: "Conta criada e vinculada ao grupo", description: "Convite enviado por e-mail para definir a senha." });
      setCreateOpen(false);
      setNewEmail(""); setNewGrupo(""); setNewEmpresa("");
      await loadData();
    } catch (error) {
      toast({ title: "Erro ao criar conta", description: error instanceof Error ? error.message : "Tente novamente", variant: "destructive" });
    } finally { setActionLoading(false); }
  };

  const handleBlockToggle = async (user: UserProfile) => {
    const isBlocked = !user.ativo;
    setActionLoading(true);
    try {
      await invokeManageUser({
        action: isBlocked ? "unblock_user" : "block_user",
        targetUserId: user.user_id,
      });
      toast({ title: isBlocked ? "Usuário desbloqueado" : "Usuário bloqueado" });
      loadData();
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleTransfer = async () => {
    if (!transferTarget || !transferEmpresa) return;
    setActionLoading(true);
    try {
      await invokeManageUser({
        action: "transfer_user",
        targetUserId: transferTarget.user_id,
        newEmpresaId: transferEmpresa,
      });
      toast({ title: "Usuário transferido" });
      setTransferDialogOpen(false);
      loadData();
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setDeletingId(userId);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Não autenticado");
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/delete-user`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({ userId }),
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Erro ao excluir");
      toast({ title: "Usuário excluído permanentemente" });
      loadData();
    } catch (error: any) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    } finally {
      setDeletingId(null);
    }
  };

  const openRoleDialog = (user: UserProfile) => {
    setRoleTarget(user);
    setSelectedRole(user.roles[0] || "user");
    setSelectedEmpresa(user.empresa_id || "");
    const empresaGrupo = user.empresa_id ? (empresas.find(e => e.id === user.empresa_id)?.grupo_id || "") : "";
    setSelectedGrupo(user.grupo_id || empresaGrupo);
    setRoleDialogOpen(true);
  };

  const openTransferDialog = (user: UserProfile) => {
    setTransferTarget(user);
    setTransferEmpresa("");
    setTransferDialogOpen(true);
  };

  const getRoleBadge = (r: string) => {
    const map: Record<string, { label: string; variant: string }> = {
      master: { label: "MST", variant: "destructive" },
      diretor: { label: "DIR", variant: "default" },
      admin: { label: "ADM", variant: "default" },
      operador: { label: "OPR", variant: "secondary" },
      user: { label: "USR", variant: "outline" },
    };
    const { label, variant } = map[r] || map.user;
    return <Badge variant={variant as any} className="text-[10px]">{label}</Badge>;
  };

  const getEmpresaNome = (id: string | null) => empresas.find(e => e.id === id)?.nome || "—";
  const getGrupoNome = (id: string | null) => grupos.find(g => g.id === id)?.nome || "—";

  // Bloqueado = login desativado (ativo=false). A função (admin/operador/diretor) fica preservada ao bloquear/desbloquear.
  const isUserBlocked = (u: UserProfile) => !u.ativo;
  const isPending = (u: UserProfile) => u.ativo && !u.roles.some(r => ["admin", "master", "diretor", "operador"].includes(r));
  const handleAddCredit = async (u: UserProfile, days: number) => {
    setActionLoading(true);
    try { const r = await invokeManageUser({ action: "add_credit", targetUserId: u.user_id, days }); toast({ title: r.message || "Crédito atualizado" }); loadData(); }
    catch (e: any) { toast({ title: "Erro", description: e.message, variant: "destructive" }); }
    finally { setActionLoading(false); }
  };

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });

  // Determine which roles the current user can assign
  const availableRoles = () => {
    if (isMaster) return ["user", "operador", "admin", "diretor", "master"];
    if (isDiretor) return ["user", "operador", "admin"];
    if (isAdmin) return ["user", "operador"];
    return [];
  };

  const empresasDoGrupo = selectedGrupo
    ? empresas.filter((e) => e.grupo_id === selectedGrupo)
    : empresas;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center gap-2">
        <Users className="h-6 w-6 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">Gerenciar Usuários</h1>
          <p className="text-sm text-muted-foreground">Hierarquia, roles, vínculos e permissões</p>
        </div>
        {isMaster && <Button className="ml-auto" onClick={() => setCreateOpen(true)}><UserPlus className="h-4 w-4 mr-2" />Nova conta</Button>}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {users.length} usuário{users.length !== 1 ? "s" : ""}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-center text-muted-foreground py-8">Carregando...</p>
          ) : users.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nenhum usuário encontrado</p>
          ) : (
            <ScrollArea className="h-[60vh]">
              <Table>
                <TableHeader>
                  <TableRow>
                     <TableHead><Mail className="h-4 w-4 inline mr-1" />E-mail</TableHead>
                     <TableHead><ShieldCheck className="h-4 w-4 inline mr-1" />Role</TableHead>
                     <TableHead>Grupo</TableHead>
                     {isMaster && <TableHead>Crédito</TableHead>}
                     {isMaster && <TableHead>Termos</TableHead>}
                     <TableHead className="text-center">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((user) => {
                    const isMasterUser = user.roles.includes("master");
                    const blocked = isUserBlocked(user);
                    return (
                      <TableRow key={user.user_id} className={blocked ? "opacity-60" : ""}>
                        <TableCell>
                          <div className="flex flex-col gap-0.5">
                            <span className="text-sm font-medium">{user.email}</span>
                            <span className="text-[10px] text-muted-foreground">Desde {formatDate(user.created_at)}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            {user.roles.map(r => <span key={r}>{getRoleBadge(r)}</span>)}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">{getGrupoNome(user.grupo_id)}</TableCell>
                        {isMaster && (
                          <TableCell>
                            {user.dias_credito === null ? <span className="text-xs text-muted-foreground">—</span> : (
                              <span className={`font-mono text-sm font-semibold ${user.dias_credito <= 0 ? "text-destructive" : user.dias_credito <= 5 ? "text-amber-500" : "text-primary"}`}>{user.dias_credito} {user.dias_credito === 1 ? "dia" : "dias"}</span>
                            )}
                            {blocked && <span className="block text-[10px] text-destructive">bloqueado</span>}
                            {isPending(user) && <span className="block text-[10px] text-amber-500">aguardando função</span>}
                          </TableCell>
                        )}
                        {isMaster && (
                          <TableCell className="text-xs">{user.termos_aceitos_em ? <span>v{user.termos_versao} · {formatDate(user.termos_aceitos_em)}</span> : <span className="text-muted-foreground">pendente</span>}</TableCell>
                        )}
                        <TableCell>
                          <div className="flex justify-center gap-1">
                            {/* Assign Role */}
                            {!isMasterUser && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                title="Atribuir Role"
                                onClick={() => openRoleDialog(user)}
                              >
                                <UserCog className="h-3.5 w-3.5" />
                              </Button>
                            )}

                            {/* +30 dias de crédito (MASTER) */}
                            {isMaster && !isMasterUser && (
                              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" title="Somar 30 dias de crédito" disabled={actionLoading} onClick={() => handleAddCredit(user, 30)}>+30d</Button>
                            )}

                            {/* Block/Unblock */}
                            {!isMasterUser && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                title={blocked ? "Desbloquear" : "Bloquear"}
                                disabled={actionLoading}
                                onClick={() => handleBlockToggle(user)}
                              >
                                {blocked ? <ToggleLeft className="h-3.5 w-3.5" /> : <ToggleRight className="h-3.5 w-3.5" />}
                              </Button>
                            )}

                            {/* Transfer */}
                            {!isMasterUser && (isMaster || isDiretor) && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                title="Transferir"
                                onClick={() => openTransferDialog(user)}
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5" />
                              </Button>
                            )}

                            {/* Delete (Master only) */}
                            {isMaster && !isMasterUser && (
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                                    disabled={deletingId === user.user_id}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Excluir Permanentemente</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      Ação <strong>irreversível</strong>. Todos os dados de <strong>{user.email}</strong> serão removidos.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                    <AlertDialogAction
                                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                      onClick={() => handleDeleteUser(user.user_id)}
                                    >
                                      Excluir
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      {isMaster && <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova conta</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateUser} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="new-account-email">E-mail</Label><Input id="new-account-email" type="email" required maxLength={254} value={newEmail} onChange={e => setNewEmail(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="new-account-role">Perfil</Label>
              <Select value={newRole} onValueChange={value => { setNewRole(value); setNewEmpresa(""); }}>
                <SelectTrigger id="new-account-role"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="diretor">Diretor</SelectItem><SelectItem value="admin">Admin</SelectItem><SelectItem value="operador">Operador</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label htmlFor="new-account-group">Grupo Empresarial</Label>
              <Select value={newGrupo} onValueChange={value => { setNewGrupo(value); setNewEmpresa(""); }}>
                <SelectTrigger id="new-account-group"><SelectValue placeholder="Selecionar grupo" /></SelectTrigger>
                <SelectContent>{grupos.map(g => <SelectItem key={g.id} value={g.id}>{g.nome}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {newRole !== "diretor" && <div className="space-y-2"><Label htmlFor="new-account-company">Empresa</Label>
              <Select value={newEmpresa} onValueChange={setNewEmpresa} disabled={!newGrupo}>
                <SelectTrigger id="new-account-company"><SelectValue placeholder="Selecionar empresa" /></SelectTrigger>
                <SelectContent>{empresas.filter(e => e.grupo_id === newGrupo).map(e => <SelectItem key={e.id} value={e.id}>{e.nome}</SelectItem>)}</SelectContent>
              </Select>
            </div>}
            <Button type="submit" className="w-full" disabled={actionLoading || !newEmail || !newGrupo || (newRole !== "diretor" && !newEmpresa)}>{actionLoading ? "Criando..." : "Criar conta e enviar convite"}</Button>
          </form>
        </DialogContent>
      </Dialog>}

      {/* Role Assignment Dialog */}
      <Dialog open={roleDialogOpen} onOpenChange={setRoleDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Atribuir Role — {roleTarget?.email}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label>Role</Label>
              <Select value={selectedRole} onValueChange={setSelectedRole}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {availableRoles().map(r => (
                    <SelectItem key={r} value={r}>
                      {r === "user" ? "Bloqueado (USR)" : r === "operador" ? "Operador" : r === "admin" ? "Admin" : r === "diretor" ? "Diretor" : "Master"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {(selectedRole === "diretor" || selectedRole === "admin" || selectedRole === "operador") && (
              <div>
                <Label>Grupo Empresarial</Label>
                <Select value={selectedGrupo} onValueChange={(val) => { setSelectedGrupo(val); setSelectedEmpresa(""); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecionar grupo" />
                  </SelectTrigger>
                  <SelectContent>
                    {grupos.map(g => (
                      <SelectItem key={g.id} value={g.id}>{g.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {(selectedRole === "admin" || selectedRole === "operador") && (
              <div>
                <Label>Empresa</Label>
                <Select value={selectedEmpresa} onValueChange={setSelectedEmpresa}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecionar empresa" />
                  </SelectTrigger>
                  <SelectContent>
                    {empresasDoGrupo.map((e) => (
                      <SelectItem key={e.id} value={e.id}>{e.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}



            <Button onClick={handleAssignRole} disabled={actionLoading} className="w-full">
              {actionLoading ? "Processando..." : "Confirmar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Transfer Dialog */}
      <Dialog open={transferDialogOpen} onOpenChange={setTransferDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transferir — {transferTarget?.email}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label>Empresa Destino</Label>
              <Select value={transferEmpresa} onValueChange={setTransferEmpresa}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar empresa" />
                </SelectTrigger>
                <SelectContent>
                  {empresas.map(e => (
                    <SelectItem key={e.id} value={e.id}>{e.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleTransfer} disabled={actionLoading || !transferEmpresa} className="w-full">
              {actionLoading ? "Transferindo..." : "Confirmar Transferência"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Usuarios;
