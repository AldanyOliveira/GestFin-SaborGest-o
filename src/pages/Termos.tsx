import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useTermos } from "@/hooks/useTermos";
import { toast } from "@/hooks/use-toast";
import { Shield, FileText } from "lucide-react";
import { TermosTexto, TERMOS_VERSAO, TERMOS_VIGENCIA } from "@/lib/termos";

const Termos = () => {
  const [checked, setChecked] = useState(false);
  const [pessoal, setPessoal] = useState(false);
  const [lido, setLido] = useState(false);
  const [loading, setLoading] = useState(false);
  const { aceitar } = useTermos();
  const navigate = useNavigate();

  const handleAceitar = async () => {
    setLoading(true);
    const ok = await aceitar();
    if (ok) {
      toast({ title: "Termos aceitos!", description: "Você já pode acessar o sistema." });
      navigate("/chat");
    } else {
      toast({ title: "Erro", description: "Não foi possível registrar o aceite.", variant: "destructive" });
    }
    setLoading(false);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="flex items-center justify-center gap-2">
            <div className="h-10 w-10 rounded-xl bg-primary flex items-center justify-center">
              <Shield className="h-5 w-5 text-primary-foreground" />
            </div>
            <h1 className="text-3xl font-bold">Termos de Uso</h1>
          </div>
          <p className="text-muted-foreground">Leia e aceite os termos para continuar</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Termos de Uso e Política de Privacidade — GestFin
            </CardTitle>
            <CardDescription>Versão {TERMOS_VERSAO} — em vigor desde {TERMOS_VIGENCIA}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ScrollArea className="h-80 rounded-md border p-4" onScrollCapture={(e) => { const el = e.target as HTMLElement; if (el.scrollTop + el.clientHeight >= el.scrollHeight - 12) setLido(true); }}>
              <TermosTexto />
            </ScrollArea>
            {!lido && <p className="text-xs text-muted-foreground">Role o texto até o final para liberar a confirmação.</p>}

            <div className="space-y-2 p-3 rounded-lg bg-muted/50">
              <div className="flex items-start gap-3">
                <Checkbox id="aceite" disabled={!lido} checked={checked} onCheckedChange={(v) => setChecked(v === true)} />
                <label htmlFor="aceite" className="text-sm cursor-pointer leading-relaxed">Li e concordo com os <strong>Termos de Uso</strong> e a <strong>Política de Privacidade</strong> do GestFin.</label>
              </div>
              <div className="flex items-start gap-3">
                <Checkbox id="pessoal" disabled={!lido} checked={pessoal} onCheckedChange={(v) => setPessoal(v === true)} />
                <label htmlFor="pessoal" className="text-sm cursor-pointer leading-relaxed">Declaro que este login e esta senha são <strong>pessoais</strong> e que <strong>somente eu</strong> acessarei o sistema.</label>
              </div>
            </div>

            <Button
              className="w-full"
              disabled={!checked || !pessoal || loading}
              onClick={handleAceitar}
            >
              {loading ? "Registrando..." : "Aceito os Termos"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Termos;
