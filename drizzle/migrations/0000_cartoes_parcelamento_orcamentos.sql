CREATE TABLE public.cartoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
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
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cartoes TO authenticated;
GRANT ALL ON public.cartoes TO service_role;
ALTER TABLE public.cartoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Master manage cartoes" ON public.cartoes FOR ALL USING (has_role(auth.uid(),'master'::app_role)) WITH CHECK (has_role(auth.uid(),'master'::app_role));
CREATE POLICY "Own cartoes" ON public.cartoes FOR ALL USING (auth.uid()=user_id AND empresa_id IS NULL) WITH CHECK (auth.uid()=user_id);
CREATE POLICY "Empresa view cartoes" ON public.cartoes FOR SELECT USING (empresa_id = get_user_empresa_id(auth.uid()));
CREATE POLICY "Admin manage empresa cartoes" ON public.cartoes FOR ALL USING (empresa_id = get_user_empresa_id(auth.uid()) AND has_role(auth.uid(),'admin'::app_role)) WITH CHECK (empresa_id = get_user_empresa_id(auth.uid()) AND has_role(auth.uid(),'admin'::app_role));
CREATE POLICY "Diretor view cartoes" ON public.cartoes FOR SELECT USING (has_role(auth.uid(),'diretor'::app_role) AND empresa_id IN (SELECT get_diretor_empresa_ids(auth.uid())));

ALTER TABLE public.transactions
  ADD COLUMN forma_pagamento text,
  ADD COLUMN cartao_id uuid REFERENCES public.cartoes(id) ON DELETE SET NULL,
  ADD COLUMN parcela_atual int,
  ADD COLUMN total_parcelas int,
  ADD COLUMN compra_id uuid;
CREATE INDEX idx_transactions_cartao ON public.transactions(cartao_id);

CREATE TABLE public.orcamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  valor_limite numeric NOT NULL CHECK (valor_limite > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (category_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orcamentos TO authenticated;
GRANT ALL ON public.orcamentos TO service_role;
ALTER TABLE public.orcamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Master manage orcamentos" ON public.orcamentos FOR ALL USING (has_role(auth.uid(),'master'::app_role)) WITH CHECK (has_role(auth.uid(),'master'::app_role));
CREATE POLICY "Own orcamentos" ON public.orcamentos FOR ALL USING (auth.uid()=user_id AND empresa_id IS NULL) WITH CHECK (auth.uid()=user_id);
CREATE POLICY "Empresa view orcamentos" ON public.orcamentos FOR SELECT USING (empresa_id = get_user_empresa_id(auth.uid()));
CREATE POLICY "Admin manage empresa orcamentos" ON public.orcamentos FOR ALL USING (empresa_id = get_user_empresa_id(auth.uid()) AND has_role(auth.uid(),'admin'::app_role)) WITH CHECK (empresa_id = get_user_empresa_id(auth.uid()) AND has_role(auth.uid(),'admin'::app_role));
CREATE POLICY "Diretor view orcamentos" ON public.orcamentos FOR SELECT USING (has_role(auth.uid(),'diretor'::app_role) AND empresa_id IN (SELECT get_diretor_empresa_ids(auth.uid())));