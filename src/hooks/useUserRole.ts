import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "master" | "diretor" | "admin" | "operador" | "user";

export const useUserRole = () => {
  const [role, setRole] = useState<AppRole>("user");
  const [isAdmin, setIsAdmin] = useState(false);
  const [isMaster, setIsMaster] = useState(false);
  const [isDiretor, setIsDiretor] = useState(false);
  const [isOperador, setIsOperador] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchRole = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setLoading(false);
        return;
      }

      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id);

      if (data && data.length > 0) {
        const hasMaster = data.some((r: any) => r.role === "master");
        const hasDiretor = data.some((r: any) => r.role === "diretor");
        const hasAdmin = data.some((r: any) => r.role === "admin");
        const hasOperador = data.some((r: any) => r.role === "operador");
        
        setIsMaster(hasMaster);
        setIsDiretor(hasMaster || hasDiretor);
        setIsAdmin(hasMaster || hasDiretor || hasAdmin);
        setIsOperador(hasOperador && !hasAdmin && !hasDiretor && !hasMaster);
        
        const topRole: AppRole = hasMaster ? "master" 
          : hasDiretor ? "diretor" 
          : hasAdmin ? "admin" 
          : hasOperador ? "operador" 
          : "user";
        setRole(topRole);
      }
      setLoading(false);
    };

    fetchRole();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      fetchRole();
    });

    return () => subscription.unsubscribe();
  }, []);

  return { role, isAdmin, isMaster, isDiretor, isOperador, loading };
};
