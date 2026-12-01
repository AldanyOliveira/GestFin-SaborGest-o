-- GestFin v3 · 1/3 · Tabelas que existiam só na pasta drizzle/ (Lovable) e não chegavam a um Supabase novo.
-- Idempotente: pode ser executada em um banco novo ou no banco atual do Lovable.

CREATE TABLE IF NOT EXISTS public.cartoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE CASCADE,
  nome text NOT NULL,
  bandeira text,
  ultimos_digitos text,
  limite numeric DEFAULT 0,
  dia_fechamento int CHECK (dia_fechamento BETWEEN 1 AND 31),
  dia_vencimento int CHECK (dia_vencimento BETWEEN 1 AND 31),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.cartoes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS forma_pagamento text,
  ADD COLUMN IF NOT EXISTS cartao_id uuid REFERENCES public.cartoes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS parcela_atual int,
  ADD COLUMN IF NOT EXISTS total_parcelas int,
  ADD COLUMN IF NOT EXISTS compra_id uuid;
CREATE INDEX IF NOT EXISTS idx_transactions_cartao ON public.transactions(cartao_id);
CREATE INDEX IF NOT EXISTS idx_transactions_data ON public.transactions(transaction_date);

CREATE TABLE IF NOT EXISTS public.orcamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  valor_limite numeric NOT NULL CHECK (valor_limite > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (category_id)
);
ALTER TABLE public.orcamentos ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['cartoes','orcamentos'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Master manage %1$s" ON public.%1$s', t);
    EXECUTE format('DROP POLICY IF EXISTS "Own %1$s" ON public.%1$s', t);
    EXECUTE format('DROP POLICY IF EXISTS "Empresa view %1$s" ON public.%1$s', t);
    EXECUTE format('DROP POLICY IF EXISTS "Admin manage empresa %1$s" ON public.%1$s', t);
    EXECUTE format('DROP POLICY IF EXISTS "Diretor view %1$s" ON public.%1$s', t);
    EXECUTE format($p$CREATE POLICY "Master manage %1$s" ON public.%1$s FOR ALL TO authenticated USING (public.has_role(auth.uid(),'master')) WITH CHECK (public.has_role(auth.uid(),'master'))$p$, t);
    EXECUTE format($p$CREATE POLICY "Own %1$s" ON public.%1$s FOR ALL TO authenticated USING (auth.uid()=user_id AND empresa_id IS NULL) WITH CHECK (auth.uid()=user_id AND empresa_id IS NULL)$p$, t);
    EXECUTE format($p$CREATE POLICY "Empresa view %1$s" ON public.%1$s FOR SELECT TO authenticated USING (empresa_id = public.get_user_empresa_id(auth.uid()))$p$, t);
    EXECUTE format($p$CREATE POLICY "Admin manage empresa %1$s" ON public.%1$s FOR ALL TO authenticated USING (empresa_id = public.get_user_empresa_id(auth.uid()) AND public.has_role(auth.uid(),'admin')) WITH CHECK (empresa_id = public.get_user_empresa_id(auth.uid()) AND public.has_role(auth.uid(),'admin'))$p$, t);
    EXECUTE format($p$CREATE POLICY "Diretor view %1$s" ON public.%1$s FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'diretor') AND empresa_id IN (SELECT public.get_diretor_empresa_ids(auth.uid())))$p$, t);
  END LOOP;
END $$;
