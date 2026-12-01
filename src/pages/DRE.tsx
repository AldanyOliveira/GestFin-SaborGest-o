import { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "@/lib/fetchAll";
import { periodBounds } from "@/lib/br";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Volume2, AlertTriangle, TrendingUp, TrendingDown, Minus, ChevronLeft, ChevronRight, Users, FileDown, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, CartesianGrid } from "recharts";
import { Badge } from "@/components/ui/badge";
import { useUserRole } from "@/hooks/useUserRole";
import { useEmpresa } from "@/hooks/useEmpresa";
import { toast } from "@/hooks/use-toast";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

const COLORS = [
  "hsl(0, 72%, 51%)", "hsl(38, 92%, 50%)", "hsl(210, 60%, 50%)",
  "hsl(280, 60%, 50%)", "hsl(180, 50%, 40%)", "hsl(330, 60%, 50%)",
  "hsl(60, 70%, 45%)", "hsl(120, 40%, 45%)", "hsl(152, 60%, 36%)",
];

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

type Transaction = {
  id: string;
  amount: number;
  type: string;
  category_id: string | null;
  transaction_date: string;
  description: string;
};

type Category = {
  id: string;
  name: string;
  type: string;
  icon: string;
};

type UserOption = {
  id: string;
  email: string;
};

const DRE = () => {
  const now = new Date();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [prevTransactions, setPrevTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth());
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const { isMaster, isDiretor, loading: roleLoading } = useUserRole();
  const { empresaAtual, empresaIds, empresas, consolidado, selecionarEmpresa } = useEmpresa();
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [isExporting, setIsExporting] = useState(false);
  const [cards, setCards] = useState<{ id: string; nome: string; ultimos_digitos: string | null }[]>([]);
  const dreRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => { loadData(); }, [selectedMonth, selectedYear, selectedUserId, isMaster, isDiretor, roleLoading, empresaAtual, consolidado]);

  const loadData = async () => {
    if (isMaster && !selectedUserId) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    const cur = periodBounds({ year: selectedYear, month: selectedMonth + 1 });
    const prevMonth = selectedMonth === 0 ? { year: selectedYear - 1, month: 12 } : { year: selectedYear, month: selectedMonth };
    const prev = periodBounds(prevMonth);

    let txQuery = supabase.from("transactions").select("*")
      .gte("transaction_date", cur.start)
      .lte("transaction_date", cur.end)
      .order("transaction_date", { ascending: true }).order("id");

    let prevTxQuery = supabase.from("transactions").select("*")
      .gte("transaction_date", prev.start)
      .lte("transaction_date", prev.end).order("id");

    let catQuery = supabase.from("categories").select("*");

    if (isMaster) {
      // Master always filters by selected user to see individual DRE
      txQuery = txQuery.eq("user_id", selectedUserId);
      prevTxQuery = prevTxQuery.eq("user_id", selectedUserId);
      catQuery = catQuery.eq("user_id", selectedUserId);
    } else if (isDiretor) {
      if (consolidado && empresaIds.length > 0) {
        txQuery = txQuery.in("empresa_id", empresaIds);
        prevTxQuery = prevTxQuery.in("empresa_id", empresaIds);
        catQuery = catQuery.in("empresa_id", empresaIds);
      } else if (empresaAtual) {
        txQuery = txQuery.eq("empresa_id", empresaAtual.id);
        prevTxQuery = prevTxQuery.eq("empresa_id", empresaAtual.id);
        catQuery = catQuery.eq("empresa_id", empresaAtual.id);
      }
    } else {
      const { data: profile } = await supabase.from("profiles").select("empresa_id").eq("user_id", session.user.id).single();
      const userEmpId = profile?.empresa_id;
      if (userEmpId) {
        txQuery = txQuery.eq("empresa_id", userEmpId);
        prevTxQuery = prevTxQuery.eq("empresa_id", userEmpId);
        catQuery = catQuery.eq("empresa_id", userEmpId);
      } else {
        txQuery = txQuery.eq("user_id", session.user.id);
        prevTxQuery = prevTxQuery.eq("user_id", session.user.id);
        catQuery = catQuery.eq("user_id", session.user.id);
      }
    }

    // paginado: o Supabase corta em 1000 linhas e o DRE somaria só uma parte
    const [txAll, prevAll, catRes] = await Promise.all([fetchAll<Transaction>(() => txQuery), fetchAll<Transaction>(() => prevTxQuery), catQuery]);
    setTransactions(txAll);
    setPrevTransactions(prevAll);
    if (catRes.data) setCategories(catRes.data as Category[]);
    const cardIds = Array.from(new Set(txAll.map((t: any) => t.cartao_id).filter(Boolean)));
    if (cardIds.length) { const { data: cs } = await supabase.from("cartoes").select("id, nome, ultimos_digitos").in("id", cardIds as string[]); setCards((cs as any[]) || []); } else setCards([]);
  };
  const formatCurrency = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const formatDate = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

  const expenseCategories = categories.filter(c => c.type === "expense");

  const getTotal = (catId: string) => transactions.filter(t => t.category_id === catId).reduce((s, t) => s + Number(t.amount), 0);
  const totalRevenue = transactions.filter(t => t.type === "revenue").reduce((s, t) => s + Number(t.amount), 0);
  const totalExpense = transactions.filter(t => t.type === "expense").reduce((s, t) => s + Number(t.amount), 0);
  const result = totalRevenue - totalExpense;
  const marginReal = totalRevenue > 0 ? (result / totalRevenue) * 100 : 0;

  // Previous month totals for comparison
  const prevRevenue = prevTransactions.filter(t => t.type === "revenue").reduce((s, t) => s + Number(t.amount), 0);
  const prevExpense = prevTransactions.filter(t => t.type === "expense").reduce((s, t) => s + Number(t.amount), 0);
  const prevResult = prevRevenue - prevExpense;
  const prevMargin = prevRevenue > 0 ? (prevResult / prevRevenue) * 100 : 0;

  const expenseByCategory = useMemo(() => {
    const list = expenseCategories
      .map(cat => ({ name: cat.name, icon: cat.icon, value: getTotal(cat.id) }))
      .filter(d => d.value > 0);
    const known = new Set(expenseCategories.map(c => c.id));
    const semCat = transactions.filter(t => t.type === "expense" && (!t.category_id || !known.has(t.category_id))).reduce((s, t) => s + Number(t.amount), 0);
    if (semCat > 0) list.push({ name: "Sem categoria", icon: "❔", value: semCat });   // o gráfico agora fecha com o total de despesas
    return list.sort((a, b) => b.value - a.value);
  }, [transactions, categories]);

  const cardSum = useMemo(() => cards.map(c => {
    const l = transactions.filter(t => t.type === "expense" && (t as any).cartao_id === c.id);
    return { id: c.id, nome: c.nome, final: c.ultimos_digitos, pur: l.filter(t => !(t as any).ajuste_tipo).reduce((a, t) => a + Number(t.amount), 0), enc: l.filter(t => (t as any).ajuste_tipo).reduce((a, t) => a + Number(t.amount), 0) };
  }).filter(c => c.pur || c.enc), [cards, transactions]);

  const barData = useMemo(() => {
    const dateMap: Record<string, { date: string; receita: number; despesa: number }> = {};
    transactions.forEach(t => {
      const d = t.transaction_date;
      if (!dateMap[d]) dateMap[d] = { date: d, receita: 0, despesa: 0 };
      if (t.type === "revenue") dateMap[d].receita += Number(t.amount);
      else dateMap[d].despesa += Number(t.amount);
    });
    return Object.values(dateMap).sort((a, b) => a.date.localeCompare(b.date));
  }, [transactions]);

  // Strategic alerts
  const analysis = useMemo(() => {
    const alerts: string[] = [];
    const insights: string[] = [];

    if (totalRevenue === 0 && totalExpense === 0) return { alerts, insights };

    if (marginReal < 12 && totalRevenue > 0) alerts.push("⚠️ Margem abaixo de 12% — atenção ao controle de custos.");
    if (totalExpense > totalRevenue) alerts.push("🔴 Despesas superam receitas — operação no prejuízo.");
    if (result > 0 && marginReal >= 12) insights.push("✅ Margem saudável acima de 12%.");

    // Payroll alert (>25% of revenue)
    const salaryCategory = expenseByCategory.find(e => e.name.toLowerCase().includes("salário") || e.name.toLowerCase().includes("encargo"));
    if (salaryCategory && totalRevenue > 0 && (salaryCategory.value / totalRevenue) * 100 > 25) {
      alerts.push(`📋 Folha de pagamento representa ${((salaryCategory.value / totalRevenue) * 100).toFixed(0)}% da receita (acima de 25%).`);
    }

    // Growing expenses vs revenue
    if (prevRevenue > 0 && prevExpense > 0) {
      const expenseGrowth = ((totalExpense - prevExpense) / prevExpense) * 100;
      const revenueGrowth = ((totalRevenue - prevRevenue) / prevRevenue) * 100;
      if (expenseGrowth > revenueGrowth && expenseGrowth > 5) {
        alerts.push(`📈 Despesas cresceram ${expenseGrowth.toFixed(0)}% vs receita ${revenueGrowth.toFixed(0)}% em relação ao mês anterior.`);
      }
      if (totalRevenue < prevRevenue) {
        alerts.push(`📉 Receita caiu ${((1 - totalRevenue / prevRevenue) * 100).toFixed(0)}% comparado ao mês anterior.`);
      }
      if (marginReal < prevMargin && prevMargin > 0) {
        alerts.push(`📊 Queda de margem: ${prevMargin.toFixed(1)}% → ${marginReal.toFixed(1)}%.`);
      }
    }

    // Expense spike detection
    const dailyExpenses: Record<string, number> = {};
    transactions.filter(t => t.type === "expense").forEach(t => {
      dailyExpenses[t.transaction_date] = (dailyExpenses[t.transaction_date] || 0) + Number(t.amount);
    });
    const days = Object.keys(dailyExpenses).length;
    const dailyAvg = days > 0 ? totalExpense / days : 0;
    const spikeDays = Object.entries(dailyExpenses).filter(([, v]) => v > dailyAvg * 1.5);
    if (spikeDays.length > 0) {
      alerts.push(`💥 ${spikeDays.length} dia(s) com pico de gasto acima de 50% da média diária.`);
    }

    // Concentration
    if (expenseByCategory.length >= 2) {
      const top2Total = expenseByCategory.slice(0, 2).reduce((s, e) => s + e.value, 0);
      const pct = totalExpense > 0 ? (top2Total / totalExpense) * 100 : 0;
      if (pct > 70) {
        insights.push(`📊 ${pct.toFixed(0)}% dos gastos concentrados em ${expenseByCategory[0].name} e ${expenseByCategory[1].name}.`);
      }
    }

    return { alerts, insights };
  }, [transactions, prevTransactions, categories, totalRevenue, totalExpense, marginReal, expenseByCategory]);

  const goToPrevMonth = () => {
    if (selectedMonth === 0) { setSelectedMonth(11); setSelectedYear(y => y - 1); }
    else setSelectedMonth(m => m - 1);
  };

  const goToNextMonth = () => {
    if (selectedMonth === 11) { setSelectedMonth(0); setSelectedYear(y => y + 1); }
    else setSelectedMonth(m => m + 1);
  };

  const monthLabel = `${MONTHS[selectedMonth]} ${selectedYear}`;

  const speakDRE = () => {
    const text = `DRE de ${monthLabel}. Receita: ${formatCurrency(totalRevenue)}. Despesas: ${formatCurrency(totalExpense)}. Resultado: ${result >= 0 ? "lucro" : "prejuízo"} de ${formatCurrency(Math.abs(result))}. Margem: ${marginReal.toFixed(1)}%. ${analysis.alerts.join(" ")}`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "pt-BR";
    speechSynthesis.speak(utterance);
  };

  const exportPDF = async () => {
    if (!dreRef.current) return;
    setIsExporting(true);
    try {
      const canvas = await html2canvas(dreRef.current, { scale: 2, useCORS: true });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      
      let heightLeft = pdfHeight;
      let position = 0;
      
      pdf.addImage(imgData, "PNG", 0, position, pdfWidth, pdfHeight);
      heightLeft -= pdf.internal.pageSize.getHeight();
      
      while (heightLeft > 0) {
        position = heightLeft - pdfHeight;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, pdfWidth, pdfHeight);
        heightLeft -= pdf.internal.pageSize.getHeight();
      }
      
      const selectedUser = userOptions.find(u => u.id === selectedUserId);
      const fileName = `DRE_${selectedUser?.email || "usuario"}_${MONTHS[selectedMonth]}_${selectedYear}.pdf`;
      pdf.save(fileName);
      toast({ title: "PDF exportado!", description: fileName });
    } catch (err) {
      toast({ title: "Erro ao exportar", description: "Tente novamente.", variant: "destructive" });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl mx-auto">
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


      <div ref={dreRef}>
      {/* Header with month navigation */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold">📊 DRE — {isMaster && selectedUserId ? userOptions.find(u => u.id === selectedUserId)?.email : "Minha Empresa"}</h1>
          <p className="text-xs text-muted-foreground">
            {monthLabel}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportPDF} disabled={isExporting}>
            <FileDown className="h-4 w-4 mr-1" /> {isExporting ? "Exportando..." : "PDF"}
          </Button>
          <Button variant="outline" size="sm" onClick={speakDRE}>
            <Volume2 className="h-4 w-4 mr-1" /> Ouvir
          </Button>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={goToPrevMonth}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Select value={String(selectedMonth)} onValueChange={(v) => setSelectedMonth(Number(v))}>
              <SelectTrigger className="w-32 h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {MONTHS.map((m, i) => (
                  <SelectItem key={i} value={String(i)} className="text-xs">{m}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={String(selectedYear)} onValueChange={(v) => setSelectedYear(Number(v))}>
              <SelectTrigger className="w-20 h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[2024, 2025, 2026, 2027].map(y => (
                  <SelectItem key={y} value={String(y)} className="text-xs">{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={goToNextMonth}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Summary Cards with comparison */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card><CardContent className="pt-4 pb-3 text-center">
          <p className="text-xs text-muted-foreground">Receita</p>
          <p className="text-lg font-bold text-success">{formatCurrency(totalRevenue)}</p>
          {prevRevenue > 0 && (
            <p className={`text-[10px] ${totalRevenue >= prevRevenue ? "text-success" : "text-destructive"}`}>
              {totalRevenue >= prevRevenue ? "▲" : "▼"} {Math.abs(((totalRevenue - prevRevenue) / prevRevenue) * 100).toFixed(0)}% vs anterior
            </p>
          )}
        </CardContent></Card>
        <Card><CardContent className="pt-4 pb-3 text-center">
          <p className="text-xs text-muted-foreground">Despesas</p>
          <p className="text-lg font-bold text-destructive">{formatCurrency(totalExpense)}</p>
          {prevExpense > 0 && (
            <p className={`text-[10px] ${totalExpense <= prevExpense ? "text-success" : "text-destructive"}`}>
              {totalExpense <= prevExpense ? "▼" : "▲"} {Math.abs(((totalExpense - prevExpense) / prevExpense) * 100).toFixed(0)}% vs anterior
            </p>
          )}
        </CardContent></Card>
        <Card><CardContent className="pt-4 pb-3 text-center">
          <p className="text-xs text-muted-foreground">Resultado</p>
          <p className={`text-lg font-bold ${result >= 0 ? "text-success" : "text-destructive"}`}>{formatCurrency(result)}</p>
        </CardContent></Card>
        <Card><CardContent className="pt-4 pb-3 text-center">
          <p className="text-xs text-muted-foreground">Margem Real</p>
          <p className={`text-lg font-bold ${marginReal >= 12 ? "text-success" : "text-destructive"}`}>{marginReal.toFixed(1)}%</p>
          {prevMargin > 0 && (
            <p className={`text-[10px] ${marginReal >= prevMargin ? "text-success" : "text-destructive"}`}>
              {marginReal >= prevMargin ? "▲" : "▼"} anterior: {prevMargin.toFixed(1)}%
            </p>
          )}
        </CardContent></Card>
      </div>

      {/* Strategic Alerts */}
      {(analysis.alerts.length > 0 || analysis.insights.length > 0) && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              🚨 Alertas Estratégicos — {monthLabel}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {analysis.alerts.map((a, i) => (
              <div key={i} className="flex items-start gap-2 text-sm p-2 rounded-lg bg-destructive/5 text-destructive">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>{a}</span>
              </div>
            ))}
            {analysis.insights.map((ins, i) => (
              <p key={i} className="text-sm text-muted-foreground">{ins}</p>
            ))}
            {marginReal < 12 && totalRevenue > 0 && (
              <div className="mt-2 p-3 rounded-lg bg-warning/10 border border-warning/30 text-sm">
                <strong>Recomendação:</strong> Margem abaixo de 12%. Avaliar custos fixos e revisar despesas variáveis.
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Cartões de crédito: total de todos os cartões (compras já estão nas categorias; encargos entram em "Cartão de crédito") */}
      {cardSum.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">💳 Cartões de crédito — total de todos os cartões</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {cardSum.map(c => (
              <div key={c.id} className="flex justify-between gap-2 border-b border-border/50 pb-1">
                <span>{c.nome}{c.final ? ` final ${c.final}` : ""}<span className="block text-xs text-muted-foreground">compras {formatCurrency(c.pur)} · juros, tarifas e ajustes {formatCurrency(c.enc)}</span></span>
                <span className="font-medium">{formatCurrency(c.pur + c.enc)}</span>
              </div>
            ))}
            <div className="flex justify-between pt-1 font-semibold"><span>Total dos cartões</span><span className="text-destructive">{formatCurrency(cardSum.reduce((a, c) => a + c.pur + c.enc, 0))}</span></div>
            <p className="text-xs text-muted-foreground">As compras já aparecem nas categorias acima; os encargos aparecem na categoria “Cartão de crédito”. O pagamento da fatura não é despesa de novo.</p>
          </CardContent>
        </Card>
      )}

      {/* DRE Detail */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Detalhamento — {monthLabel}</CardTitle></CardHeader>
        <CardContent className="space-y-0">
          <div className="border-b pb-3 mb-3">
            <h3 className="font-semibold text-success mb-2 text-sm">RECEITAS</h3>
            {transactions.filter(t => t.type === "revenue").map(tx => {
              const cat = categories.find(c => c.id === tx.category_id);
              return (
                <div key={tx.id} className="flex justify-between py-1 text-sm">
                  <span className="text-muted-foreground">{formatDate(tx.transaction_date)} – {cat?.icon} {cat?.name || "Sem categoria"}{tx.description ? ` · ${tx.description}` : ""}</span>
                  <span>{formatCurrency(Number(tx.amount))}</span>
                </div>
              );
            })}
            {transactions.filter(t => t.type === "revenue").length === 0 && (
              <p className="text-xs text-muted-foreground">Nenhuma receita no período</p>
            )}
            <div className="flex justify-between py-2 font-semibold border-t mt-2 text-sm">
              <span>Total de Receitas</span>
              <span className="text-success">{formatCurrency(totalRevenue)}</span>
            </div>
          </div>

          <div className="border-b pb-3 mb-3">
            <h3 className="font-semibold text-destructive mb-2 text-sm">(-) DESPESAS</h3>
            {transactions.filter(t => t.type === "expense").map(tx => {
              const cat = categories.find(c => c.id === tx.category_id);
              return (
                <div key={tx.id} className="flex justify-between py-1 text-sm">
                  <span className="text-muted-foreground">{formatDate(tx.transaction_date)} – {cat?.icon} {cat?.name || "Sem categoria"}{tx.description ? ` · ${tx.description}` : ""}</span>
                  <span>{formatCurrency(Number(tx.amount))}</span>
                </div>
              );
            })}
            {transactions.filter(t => t.type === "expense").length === 0 && (
              <p className="text-xs text-muted-foreground">Nenhuma despesa no período</p>
            )}
            <div className="flex justify-between py-2 font-semibold border-t mt-2 text-sm">
              <span>Total de Despesas</span>
              <span className="text-destructive">{formatCurrency(totalExpense)}</span>
            </div>
          </div>

          <div className="flex justify-between py-3 text-lg font-bold">
            <span>(=) RESULTADO LÍQUIDO</span>
            <span className={result >= 0 ? "text-success" : "text-destructive"}>{formatCurrency(result)}</span>
          </div>
        </CardContent>
      </Card>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Receita vs Despesa por Dia</CardTitle></CardHeader>
          <CardContent>
            {barData.length > 0 ? (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={barData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" tickFormatter={formatDate} tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => formatCurrency(v)} labelFormatter={formatDate} />
                  <Legend />
                  <Bar dataKey="receita" name="Receita" fill="hsl(152, 60%, 36%)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="despesa" name="Despesa" fill="hsl(0, 72%, 51%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <p className="text-center text-muted-foreground py-12 text-sm">Sem dados</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Despesas por Categoria</CardTitle></CardHeader>
          <CardContent>
            {expenseByCategory.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={expenseByCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                      {expenseByCategory.map((_, i) => (
                        <Cell key={i} fill={i === 0 ? "hsl(0, 72%, 51%)" : COLORS[i % COLORS.length]} strokeWidth={i === 0 ? 2 : 0} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => formatCurrency(v)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="mt-2 space-y-1">
                  {expenseByCategory.map((e, i) => (
                    <div key={e.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: i === 0 ? "hsl(0, 72%, 51%)" : COLORS[i % COLORS.length] }} />
                        <span>{e.icon} {e.name}</span>
                        {i === 0 && <Badge variant="destructive" className="text-[10px] px-1 py-0">Maior custo</Badge>}
                      </div>
                      <span className="font-medium">{formatCurrency(e.value)} ({totalExpense > 0 ? ((e.value / totalExpense) * 100).toFixed(0) : 0}%)</span>
                    </div>
                  ))}
                </div>
              </>
            ) : <p className="text-center text-muted-foreground py-12 text-sm">Sem dados</p>}
          </CardContent>
        </Card>
      </div>
      </div> {/* end dreRef */}
    </div>
  );
};

export default DRE;
