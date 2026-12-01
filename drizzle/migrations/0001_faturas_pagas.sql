CREATE TABLE public.faturas_pagas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cartao_id uuid NOT NULL REFERENCES public.cartoes(id) ON DELETE CASCADE,
  empresa_id uuid REFERENCES public.empresas(id),
  user_id uuid NOT NULL,
  mes_referencia text NOT NULL,
  valor numeric NOT NULL DEFAULT 0,
  pago_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cartao_id, mes_referencia)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.faturas_pagas TO authenticated;
GRANT ALL ON public.faturas_pagas TO service_role;
ALTER TABLE public.faturas_pagas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "faturas select" ON public.faturas_pagas FOR SELECT TO authenticated
USING (has_role(auth.uid(),'master') OR user_id = auth.uid()
  OR empresa_id = get_user_empresa_id(auth.uid())
  OR empresa_id IN (SELECT get_diretor_empresa_ids(auth.uid())));
CREATE POLICY "faturas delete" ON public.faturas_pagas FOR DELETE TO authenticated
USING (has_role(auth.uid(),'master') OR (empresa_id = get_user_empresa_id(auth.uid()) AND NOT has_role(auth.uid(),'operador')));