import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Scope = { loading: boolean; userId: string | null; empresaId: string | null };
export function useScope(): Scope {
  const [s, setS] = useState<Scope>({ loading: true, userId: null, empresaId: null });
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!alive) return;
      if (!session) { setS({ loading: false, userId: null, empresaId: null }); return; }
      const { data: p } = await supabase.from("profiles").select("empresa_id").eq("user_id", session.user.id).maybeSingle();
      if (alive) setS({ loading: false, userId: session.user.id, empresaId: p?.empresa_id ?? null });
    })();
    return () => { alive = false; };
  }, []);
  return s;
}
/** Filtra por empresa; sem empresa, só os registros pessoais do próprio usuário. */
export const byScope = (q: any, s: Scope) => (s.empresaId ? q.eq("empresa_id", s.empresaId) : q.eq("user_id", s.userId).is("empresa_id", null));
