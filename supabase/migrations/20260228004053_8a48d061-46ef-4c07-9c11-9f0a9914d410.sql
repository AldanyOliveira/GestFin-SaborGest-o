
-- 1) Create diretor_lojas many-to-many linking table
CREATE TABLE public.diretor_lojas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  diretor_id uuid NOT NULL,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(diretor_id, empresa_id)
);

ALTER TABLE public.diretor_lojas ENABLE ROW LEVEL SECURITY;

-- RLS: Master full access
CREATE POLICY "Master can manage all diretor_lojas"
  ON public.diretor_lojas FOR ALL
  USING (public.has_role(auth.uid(), 'master'))
  WITH CHECK (public.has_role(auth.uid(), 'master'));

-- RLS: Diretor can view own links
CREATE POLICY "Diretor can view own links"
  ON public.diretor_lojas FOR SELECT
  USING (auth.uid() = diretor_id);

-- 2) Add ativo column to profiles for user blocking
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true;

-- 3) Create helper function: get empresas linked to a director
CREATE OR REPLACE FUNCTION public.get_diretor_empresa_ids(_user_id uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT empresa_id FROM public.diretor_lojas WHERE diretor_id = _user_id
$$;

-- 4) Update RLS on empresas: drop old diretor policies, add new ones using diretor_lojas
DROP POLICY IF EXISTS "Diretor can view grupo empresas" ON public.empresas;
DROP POLICY IF EXISTS "Diretor can manage grupo empresas" ON public.empresas;

CREATE POLICY "Diretor can view linked empresas"
  ON public.empresas FOR SELECT
  USING (
    public.has_role(auth.uid(), 'diretor') 
    AND id IN (SELECT public.get_diretor_empresa_ids(auth.uid()))
  );

-- 5) Update RLS on transactions for diretor
CREATE POLICY "Diretor can view linked empresa transactions"
  ON public.transactions FOR SELECT
  USING (
    public.has_role(auth.uid(), 'diretor') 
    AND empresa_id IN (SELECT public.get_diretor_empresa_ids(auth.uid()))
  );

-- 6) Update RLS on categories for diretor
CREATE POLICY "Diretor can view linked empresa categories"
  ON public.categories FOR SELECT
  USING (
    public.has_role(auth.uid(), 'diretor') 
    AND empresa_id IN (SELECT public.get_diretor_empresa_ids(auth.uid()))
  );

-- 7) Update RLS on chat_messages for diretor
CREATE POLICY "Diretor can view linked empresa messages"
  ON public.chat_messages FOR SELECT
  USING (
    public.has_role(auth.uid(), 'diretor') 
    AND empresa_id IN (SELECT public.get_diretor_empresa_ids(auth.uid()))
  );

-- 8) Update RLS on audit_logs: diretor can view linked empresas
CREATE POLICY "Diretor can view linked empresa audit logs"
  ON public.audit_logs FOR SELECT
  USING (
    public.has_role(auth.uid(), 'diretor') 
    AND empresa_id::text IN (SELECT public.get_diretor_empresa_ids(auth.uid())::text)
  );

-- 9) Update RLS on profiles: admin can view empresa profiles
CREATE POLICY "Admin can view empresa profiles"
  ON public.profiles FOR SELECT
  USING (
    public.has_role(auth.uid(), 'admin') 
    AND empresa_id = public.get_user_empresa_id(auth.uid())
  );
