import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TrendingUp, TrendingDown, DollarSign, Volume2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { useEmpresa } from "@/hooks/useEmpresa";
import { useUserRole } from "@/hooks/useUserRole";
import { PeriodPicker } from "@/components/PeriodPicker";
import { currentPeriod, periodBounds, periodLabel, type Period } from "@/lib/br";
import { fetchAll } from "@/lib/fetchAll";

const COLORS = [
  "hsl(152, 60%, 36%)", "hsl(38, 92%, 50%)", "hsl(0, 72%, 51%)",
  "hsl(210, 60%, 50%)", "hsl(280, 60%, 50%)", "hsl(180, 50%, 40%)",
  "hsl(330, 60%, 50%)", "hsl(60, 70%, 45%)", "hsl(120, 40%, 45%)",
];

type Transaction = {
  id: string;
  amount: number;
  type: string;
  description: string;
  transaction_date: string;
  category_id: string | null;
  centro_custo_id: string | null;
};

type Category = {
  id: string;
  name: string;
  type: string;
  icon: string;
};

type CentroCusto = {
  id: string;
  nome: string;
};


type UserOption = {
  id: string;
  email: string;
};

const Dashboard = () => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [centrosCusto, setCentrosCusto] = useState<CentroCusto[]>([]);
  const [period, setPeriod] = useState<Period>(currentPeriod());
  const { empresaAtual, empresaIds, consolidado } = useEmpresa();
  const { isMaster, isDiretor, isOperador, loading: roleLoading } = useUserRole();
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");

  // Load users list for Master
  useEffect(() => {
    if (!isMaster || roleLoading) return;
    const fetchUsers = async () => {
      try {
        const { data } = await supabase.functions.invoke("list-users");
        if (data && Array.isArray(data)) {
          const options: UserOption[] = data.map((u: any) => ({ id: u.id, email: u.email || "—" }));
          setUserOptions(options);
          if (!selectedUserId && options.length > 0) {
            setSelectedUserId(options[0].id);
          }
        }
      } catch {}
    };
    fetchUsers();
  }, [isMaster, roleLoading]);

  useEffect(() => {
    loadData();
  }, [period, empresaAtual, consolidado, selectedUserId, isMaster, isDiretor, roleLoading]);

  const loadData = async () => {
    if (isMaster && !selectedUserId) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    // Período com início E fim (antes só havia o início: parcelas de meses futuros entravam no mês atual).
    const { start, end } = periodBounds(period);
    let txQuery = supabase.from("transactions").select("*")
      .gte("transaction_date", start)
      .lte("transaction_date", end)
      .order("transaction_date", { ascending: false })
      .order("id");

    let catQuery = supabase.from("categories").select("*");
    let ccQuery = supabase.from("centros_custo").select("*").eq("ativo", true);

    if (isMaster) {
      txQuery = txQuery.eq("user_id", selectedUserId);
      catQuery = catQuery.eq("user_id", selectedUserId);
      ccQuery = ccQuery.eq("user_id", selectedUserId);
    } else if (isDiretor) {
      if (consolidado && empresaIds.length > 0) {
        txQuery = txQuery.in("empresa_id", empresaIds);
        catQuery = catQuery.in("empresa_id", empresaIds);
        ccQuery = ccQuery.in("empresa_id", empresaIds);
      } else if (empresaAtual) {
        txQuery = txQuery.eq("empresa_id", empresaAtual.id);
        catQuery = catQuery.eq("empresa_id", empresaAtual.id);
        ccQuery = ccQuery.eq("empresa_id", empresaAtual.id);
      }
    } else {
      // For admin/operador: use empresa_id if available, fallback to user_id
      const { data: profile } = await supabase.from("profiles").select("empresa_id").eq("user_id", session.user.id).single();
      const userEmpId = profile?.empresa_id;
      if (userEmpId) {
        txQuery = txQuery.eq("empresa_id", userEmpId);
        catQuery = catQuery.eq("empresa_id", userEmpId);
        ccQuery = ccQuery.eq("empresa_id", userEmpId);
      } else {
        txQuery = txQuery.eq("user_id", session.user.id);
        catQuery = catQuery.eq("user_id", session.user.id);
        ccQuery = ccQuery.eq("user_id", session.user.id);
      }
    }

    const [txAll, catRes, ccRes] = await Promise.all([fetchAll<Transaction>(() => txQuery), catQuery, ccQuery]);   // pagina: o Supabase corta em 1000 linhas
    setTransactions(txAll);
    if (catRes.data) setCategories(catRes.data as Category[]);
    if (ccRes.data) setCentrosCusto(ccRes.data as CentroCusto[]);
  };

  const totalRevenue = transactions.filter(t => t.type === "revenue").reduce((s, t) => s + Number(t.amount), 0);
  const totalExpense = transactions.filter(t => t.type === "expense").reduce((s, t) => s + Number(t.amount), 0);
  const result = totalRevenue - totalExpense;

  const expenseByCategory = categories
    .filter(c => c.type === "expense")
    .map(cat => ({
      name: cat.name,
      value: transactions.filter(t => t.category_id === cat.id).reduce((s, t) => s + Number(t.amount), 0),
    }))
    .filter(d => d.value > 0)
    .sort((a, b) => b.value - a.value);

  const expenseByCentroCusto = centrosCusto
    .map(cc => ({
      name: cc.nome,
      value: transactions.filter(t => t.centro_custo_id === cc.id).reduce((s, t) => s + Number(t.amount), 0),
    }))
    .filter(d => d.value > 0)
    .sort((a, b) => b.value - a.value);

  const topExpenses = [...transactions]
    .filter(t => t.type === "expense")
    .sort((a, b) => Number(b.amount) - Number(a.amount))
    .slice(0, 5);

  const formatCurrency = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const speakReport = () => {
    const text = `Resumo financeiro: receita total de ${formatCurrency(totalRevenue)}, despesas de ${formatCurrency(totalExpense)}, ${result >= 0 ? "lucro" : "prejuízo"} de ${formatCurrency(Math.abs(result))}. ${
      expenseByCategory.length > 0
        ? `Os maiores gastos foram: ${expenseByCategory.slice(0, 3).map(e => `${e.name} com ${formatCurrency(e.value)}`).join(", ")}.`
        : "Não há gastos registrados no período."
    }`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "pt-BR";
    speechSynthesis.speak(utterance);
  };

  const selectedUserEmail = userOptions.find(u => u.id === selectedUserId)?.email;
  const contextLabel = isMaster && selectedUserEmail ? selectedUserEmail : consolidado ? "Consolidado" : empresaAtual?.nome || "Geral";

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-6xl mx-auto">
      {/* Master user selector */}
      {isMaster && userOptions.length > 0 && (
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-3 flex-wrap">
              <Users className="h-4 w-4 text-primary shrink-0" />
              <span className="text-sm font-medium">Selecionar usuário:</span>
              <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                <SelectTrigger className="w-80 h-8 text-xs">
                  <SelectValue placeholder="Selecionar usuário" />
                </SelectTrigger>
                <SelectContent>
                  {userOptions.map(user => (
                    <SelectItem key={user.id} value={user.id} className="text-xs">
                      📧 {user.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
      )}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Visão geral financeira — {contextLabel} · {periodLabel(period)}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={speakReport}>
            <Volume2 className="h-4 w-4 mr-1" /> Ouvir
          </Button>
          <PeriodPicker value={period} onChange={setPeriod} />
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Receita Total</p>
                <p className="text-2xl font-bold text-success">{formatCurrency(totalRevenue)}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-success/10 flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-success" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Despesa Total</p>
                <p className="text-2xl font-bold text-destructive">{formatCurrency(totalExpense)}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-destructive/10 flex items-center justify-center">
                <TrendingDown className="h-5 w-5 text-destructive" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Resultado</p>
                <p className={`text-2xl font-bold ${result >= 0 ? "text-success" : "text-destructive"}`}>
                  {formatCurrency(result)}
                </p>
              </div>
              <div className={`h-10 w-10 rounded-full flex items-center justify-center ${result >= 0 ? "bg-success/10" : "bg-destructive/10"}`}>
                <DollarSign className={`h-5 w-5 ${result >= 0 ? "text-success" : "text-destructive"}`} />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pie Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Gastos por Categoria</CardTitle>
          </CardHeader>
          <CardContent>
            {expenseByCategory.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={expenseByCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                    {expenseByCategory.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatCurrency(v)} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-center text-muted-foreground py-12">Nenhum gasto registrado</p>
            )}
          </CardContent>
        </Card>

        {/* Top Expenses */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Top 5 Maiores Despesas</CardTitle>
          </CardHeader>
          <CardContent>
            {topExpenses.length > 0 ? (
              <div className="space-y-3">
                {topExpenses.map((tx, i) => {
                  const cat = categories.find(c => c.id === tx.category_id);
                  return (
                    <div key={tx.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <div className="flex items-center gap-3">
                        <span className="text-lg font-bold text-muted-foreground/50">{i + 1}</span>
                        <div>
                          <p className="text-sm font-medium">{tx.description || "Sem descrição"}</p>
                          <p className="text-xs text-muted-foreground">{cat?.icon} {cat?.name || "Sem categoria"}</p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-destructive">{formatCurrency(Number(tx.amount))}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-12">Nenhuma despesa registrada</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Centro de Custos Chart */}
      {expenseByCentroCusto.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Gastos por Centro de Custo</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {expenseByCentroCusto.map((cc, i) => {
                const total = expenseByCentroCusto.reduce((s, c) => s + c.value, 0);
                const pct = total > 0 ? ((cc.value / total) * 100).toFixed(0) : "0";
                return (
                  <div key={cc.name} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                    <div className="flex items-center gap-3">
                      <div className="h-3 w-3 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                      <span className="text-sm font-medium">{cc.name}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold">{formatCurrency(cc.value)}</span>
                      <span className="text-xs text-muted-foreground">({pct}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Dashboard;
