import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, useLocation, Outlet } from "react-router-dom";
import { MessageSquare, LayoutDashboard, FileText, Tags, LogOut, Menu, X, Shield, Building2, Users, Store, Landmark, CreditCard, PiggyBank, CalendarCheck } from "lucide-react";
import { useTermos } from "@/hooks/useTermos";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TermosTexto } from "@/lib/termos";
import { useUserRole } from "@/hooks/useUserRole";
import { useEmpresa } from "@/hooks/useEmpresa";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type NavItem = {
  path: string;
  label: string;
  icon: React.ElementType;
  adminOnly?: boolean;
  masterOnly?: boolean;
  diretorOnly?: boolean;
  hideForOperador?: boolean;
};

const allNavItems: NavItem[] = [
  { path: "/chat", label: "Chat", icon: MessageSquare },
  { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard, hideForOperador: true },
  { path: "/dre", label: "DRE", icon: FileText, hideForOperador: true },
  { path: "/categorias", label: "Categorias", icon: Tags, adminOnly: true },
  { path: "/centros-custo", label: "Centro de Custos", icon: Landmark, adminOnly: true },
  { path: "/contas-fixas", label: "Contas fixas", icon: CalendarCheck },
  { path: "/cartoes", label: "Cartões", icon: CreditCard, hideForOperador: true },
  { path: "/orcamentos", label: "Orçamentos", icon: PiggyBank, hideForOperador: true },
  { path: "/usuarios", label: "Usuários", icon: Users, diretorOnly: true },
  { path: "/empresas", label: "Empresas", icon: Store, masterOnly: true },
  { path: "/grupos", label: "Grupos", icon: Building2, masterOnly: true },
  { path: "/audit-logs", label: "Auditoria", icon: Shield, masterOnly: true },
];

const AppLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isAdmin, isMaster, isDiretor, isOperador, role } = useUserRole();
  const { empresas, empresaAtual, consolidado, selecionarEmpresa, canSwitchEmpresa } = useEmpresa();
  const { aceitou, loading: termosLoading } = useTermos();
  const [diasCredito, setDiasCredito] = useState<number | null>(null);
  const [verTermos, setVerTermos] = useState(false);

  const navItems = allNavItems.filter(item => {
    if (item.masterOnly) return isMaster;
    if (item.diretorOnly) return isMaster || isDiretor;
    if (item.adminOnly) return isAdmin;
    if (item.hideForOperador && isOperador) return false;
    return true;
  });

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }
      // Bloqueado ou sem dias de crédito => sai (o banco também recusa, mas a pessoa precisa ver o motivo). O MASTER nunca é bloqueado.
      const [{ data: profile }, { data: rs }] = await Promise.all([
        supabase.from("profiles").select("ativo, credito_expira_em").eq("user_id", session.user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", session.user.id),
      ]);
      const master = (rs || []).some((r) => r.role === "master");
      const exp = profile?.credito_expira_em ? new Date(profile.credito_expira_em).getTime() : null;
      if (!master && profile && (profile.ativo === false || (exp !== null && exp < Date.now()))) {
        await supabase.auth.signOut();
        navigate(`/auth?motivo=${profile.ativo === false ? "bloqueado" : "credito"}`);
        return;
      }
      setDiasCredito(master || exp === null ? null : Math.max(0, Math.ceil((exp - Date.now()) / 864e5)));
      supabase.rpc("gerar_contas_fixas").then(() => undefined, () => undefined);   // lança as contas fixas cobradas no cartão
    };
    checkAuth();

    if (aceitou === false && !termosLoading) {
      navigate("/termos");
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      if (!session) navigate("/auth");
    });
    return () => subscription.unsubscribe();
  }, [navigate, aceitou, termosLoading]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/auth");
  };

  const roleLabel = isMaster ? "MST" : isDiretor ? "DIR" : isAdmin ? "ADM" : isOperador ? "OPR" : "USR";
  const roleVariant = isMaster ? "destructive" : isDiretor ? "default" : isAdmin ? "default" : "secondary";

  const selectorValue = consolidado ? "consolidado" : (empresaAtual?.id || "");

  return (
    <div className="flex h-screen overflow-hidden">
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setMobileOpen(false)} />
      )}

      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-sidebar text-sidebar-foreground flex flex-col transition-transform md:relative md:translate-x-0",
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="flex items-center gap-2 p-4 border-b border-sidebar-border">
          <div className="h-8 w-8 rounded-lg bg-sidebar-primary flex items-center justify-center">
            <MessageSquare className="h-4 w-4 text-sidebar-primary-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold truncate">GESTFIN</h2>
          </div>
          <Badge variant={roleVariant as any} className="text-[10px] px-1.5 py-0">
            {roleLabel}
          </Badge>
          <Button variant="ghost" size="icon" className="md:hidden text-sidebar-foreground" onClick={() => setMobileOpen(false)}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Empresa Selector for MASTER and DIRETOR */}
        {canSwitchEmpresa && empresas.length > 0 && (
          <div className="px-3 pt-3">
            <Select value={selectorValue} onValueChange={selecionarEmpresa}>
              <SelectTrigger className="h-8 text-xs bg-sidebar-accent border-sidebar-border text-sidebar-foreground">
                <Building2 className="h-3 w-3 mr-1" />
                <SelectValue placeholder="Selecionar empresa" />
              </SelectTrigger>
              <SelectContent>
                {empresas.map(emp => (
                  <SelectItem key={emp.id} value={emp.id} className="text-xs">
                    🏪 {emp.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map(({ path, label, icon: Icon }) => (
            <button
              key={path}
              onClick={() => { navigate(path); setMobileOpen(false); }}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors",
                location.pathname === path
                  ? "bg-sidebar-accent text-sidebar-primary font-medium"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-sidebar-border">
          {diasCredito !== null && (
            <p className={cn("px-3 pb-2 text-xs", diasCredito <= 5 ? "text-amber-500 font-medium" : "text-sidebar-foreground/60")}>
              Crédito de acesso: {diasCredito} {diasCredito === 1 ? "dia" : "dias"}
            </p>
          )}
          <button onClick={() => setVerTermos(true)} className="w-full px-3 py-1.5 text-left text-xs text-sidebar-foreground/60 hover:text-sidebar-foreground">Termos de uso e privacidade</button>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Sair
          </button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="flex items-center gap-3 px-4 py-3 border-b bg-card md:hidden">
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)}>
            <Menu className="h-5 w-5" />
          </Button>
          <h1 className="font-semibold">GESTFIN</h1>
        </header>
        <div className="flex-1 overflow-auto">
          <Outlet />
        </div>
      </main>

      <Dialog open={verTermos} onOpenChange={setVerTermos}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Termos de Uso e Política de Privacidade</DialogTitle></DialogHeader>
          <ScrollArea className="h-[60vh] rounded-md border p-4"><TermosTexto /></ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AppLayout;
