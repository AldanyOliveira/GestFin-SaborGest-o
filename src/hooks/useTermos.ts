import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TERMOS_VERSAO } from "@/lib/termos";

export const useTermos = () => {
  const [aceitou, setAceitou] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);

  const verificar = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setAceitou(false); setLoading(false); return; }
    // o MASTER (administrador) não precisa aceitar os termos do cliente
    const { data: rs } = await supabase.from("user_roles").select("role").eq("user_id", session.user.id);
    if ((rs || []).some((r) => r.role === "master")) { setAceitou(true); setLoading(false); return; }
    const { data } = await supabase.from("termos_aceitos").select("id").eq("user_id", session.user.id).eq("versao_termo", TERMOS_VERSAO).limit(1);
    setAceitou(!!data && data.length > 0);
    setLoading(false);
  };
  useEffect(() => { verificar(); }, []);

  /** Registra o aceite. IP, navegador e data/hora são gravados pelo banco (gatilho), não pelo cliente. */
  const aceitar = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return false;
    const { error } = await supabase.from("termos_aceitos").insert({ user_id: session.user.id, versao_termo: TERMOS_VERSAO, acesso_pessoal: true });
    if (!error) { setAceitou(true); return true; }
    return false;
  };
  return { aceitou, loading, aceitar, versao: TERMOS_VERSAO };
};
