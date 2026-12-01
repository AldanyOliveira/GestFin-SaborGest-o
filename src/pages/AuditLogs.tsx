import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Shield, Clock } from "lucide-react";

type AuditLog = {
  id: string;
  acao: string;
  tabela_afetada: string | null;
  detalhes: any;
  created_at: string;
  user_id: string | null;
  empresa_id: string | null;
};

const AuditLogs = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (data) setLogs(data as AuditLog[]);
      setLoading(false);
    };
    load();
  }, []);

  const formatDate = (d: string) =>
    new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

  const getActionColor = (acao: string) => {
    if (acao.includes("delete") || acao.includes("exclu")) return "destructive";
    if (acao.includes("create") || acao.includes("cri") || acao.includes("insert")) return "default";
    if (acao.includes("update") || acao.includes("alter")) return "secondary";
    return "outline";
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-2">
        <Shield className="h-6 w-6 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">Logs de Auditoria</h1>
          <p className="text-sm text-muted-foreground">Registro de todas as ações do sistema</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Eventos Recentes</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-center text-muted-foreground py-8">Carregando...</p>
          ) : logs.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nenhum log registrado</p>
          ) : (
            <ScrollArea className="h-[60vh]">
              <div className="space-y-2">
                {logs.map((log) => (
                  <div key={log.id} className="flex items-start gap-3 p-3 rounded-lg bg-muted/50 text-sm">
                    <Clock className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant={getActionColor(log.acao)} className="text-[10px]">
                          {log.acao}
                        </Badge>
                        {log.tabela_afetada && (
                          <span className="text-xs text-muted-foreground">em {log.tabela_afetada}</span>
                        )}
                      </div>
                      {log.detalhes && (
                        <p className="text-xs text-muted-foreground mt-1 truncate">
                          {typeof log.detalhes === "string" ? log.detalhes : JSON.stringify(log.detalhes)}
                        </p>
                      )}
                    </div>
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                      {formatDate(log.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AuditLogs;
