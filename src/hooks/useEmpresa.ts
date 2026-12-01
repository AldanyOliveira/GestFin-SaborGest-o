import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "./useUserRole";

export type Empresa = {
  id: string;
  nome: string;
  cnpj: string | null;
  ativo: boolean;
  grupo_id: string | null;
};

export const useEmpresa = () => {
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [empresaAtual, setEmpresaAtual] = useState<Empresa | null>(null);
  const [consolidado, setConsolidado] = useState(false);
  const [loading, setLoading] = useState(true);
  const { isMaster, isDiretor, isAdmin, role } = useUserRole();

  const loadEmpresas = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setLoading(false); return; }

    if (isMaster) {
      // Master sees all empresas
      const { data } = await supabase.from("empresas").select("*").eq("ativo", true).order("nome");
      if (data && data.length > 0) {
        setEmpresas(data as Empresa[]);
        if (!empresaAtual) {
          const { data: profile } = await supabase.from("profiles").select("empresa_id").eq("user_id", session.user.id).single();
          const userEmpresa = data.find((e: any) => e.id === profile?.empresa_id);
          setEmpresaAtual((userEmpresa || data[0]) as Empresa);
        }
      }
    } else if (isDiretor) {
      // Diretor sees only linked empresas via diretor_lojas
      const { data: links } = await supabase
        .from("diretor_lojas")
        .select("empresa_id")
        .eq("diretor_id", session.user.id);
      
      if (links && links.length > 0) {
        const empresaIds = links.map((l: any) => l.empresa_id);
        const { data } = await supabase
          .from("empresas")
          .select("*")
          .in("id", empresaIds)
          .eq("ativo", true)
          .order("nome");
        
        if (data && data.length > 0) {
          setEmpresas(data as Empresa[]);
          if (!empresaAtual && !consolidado) {
            setConsolidado(true); // Default to consolidado for director
          }
        }
      } else {
        setEmpresas([]);
      }
    } else {
      // Admin/Operador sees only their own empresa
      const { data: profile } = await supabase.from("profiles").select("empresa_id").eq("user_id", session.user.id).single();
      if (profile?.empresa_id) {
        const { data } = await supabase.from("empresas").select("*").eq("id", profile.empresa_id).eq("ativo", true);
        if (data && data.length > 0) {
          setEmpresas(data as Empresa[]);
          setEmpresaAtual(data[0] as Empresa);
        }
      }
    }
    setLoading(false);
  }, [isMaster, isDiretor, empresaAtual, consolidado]);

  useEffect(() => { loadEmpresas(); }, [loadEmpresas]);

  const selecionarEmpresa = (empresaId: string) => {
    if (empresaId === "consolidado") {
      setConsolidado(true);
      setEmpresaAtual(null);
      return;
    }
    setConsolidado(false);
    const emp = empresas.find(e => e.id === empresaId);
    if (emp) setEmpresaAtual(emp);
  };

  // Get all empresa IDs the user has access to (for queries)
  const empresaIds = empresas.map(e => e.id);

  return {
    empresas,
    empresaAtual,
    empresaIds,
    consolidado,
    selecionarEmpresa,
    loading,
    canSwitchEmpresa: isMaster || (isDiretor && empresas.length > 0),
    reloadEmpresas: loadEmpresas,
  };
};
