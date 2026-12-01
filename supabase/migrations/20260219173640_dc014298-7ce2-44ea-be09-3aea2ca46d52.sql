
-- 2. Create empresas table
CREATE TABLE public.empresas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  cnpj TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ativo BOOLEAN NOT NULL DEFAULT true
);
ALTER TABLE public.empresas ENABLE ROW LEVEL SECURITY;

-- 3. Add empresa_id to existing tables
ALTER TABLE public.profiles ADD COLUMN empresa_id UUID REFERENCES public.empresas(id);
ALTER TABLE public.categories ADD COLUMN empresa_id UUID REFERENCES public.empresas(id);
ALTER TABLE public.transactions ADD COLUMN empresa_id UUID REFERENCES public.empresas(id);
ALTER TABLE public.chat_messages ADD COLUMN empresa_id UUID REFERENCES public.empresas(id);

-- 4. Create audit_logs table
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  empresa_id UUID REFERENCES public.empresas(id),
  acao TEXT NOT NULL,
  tabela_afetada TEXT,
  registro_id UUID,
  detalhes JSONB,
  ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 5. Indexes for scale
CREATE INDEX idx_transactions_empresa_date ON public.transactions (empresa_id, transaction_date);
CREATE INDEX idx_categories_empresa ON public.categories (empresa_id);
CREATE INDEX idx_profiles_empresa ON public.profiles (empresa_id);
CREATE INDEX idx_audit_logs_empresa ON public.audit_logs (empresa_id, created_at);
CREATE INDEX idx_audit_logs_user ON public.audit_logs (user_id, created_at);

-- 6. Helper function: get user empresa_id
CREATE OR REPLACE FUNCTION public.get_user_empresa_id(_user_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT empresa_id FROM public.profiles WHERE user_id = _user_id LIMIT 1
$$;

-- 7. RLS for empresas
CREATE POLICY "Master can manage all empresas"
  ON public.empresas FOR ALL
  USING (public.has_role(auth.uid(), 'master'));

CREATE POLICY "Users can view own empresa"
  ON public.empresas FOR SELECT
  USING (id = public.get_user_empresa_id(auth.uid()));

-- 8. Update RLS for profiles
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;

CREATE POLICY "Master can manage all profiles"
  ON public.profiles FOR ALL
  USING (public.has_role(auth.uid(), 'master'));

CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- 9. Update RLS for categories: empresa-scoped
DROP POLICY IF EXISTS "Users can manage own categories" ON public.categories;

CREATE POLICY "Master can manage all categories"
  ON public.categories FOR ALL
  USING (public.has_role(auth.uid(), 'master'));

CREATE POLICY "Users can manage empresa categories"
  ON public.categories FOR ALL
  USING (empresa_id = public.get_user_empresa_id(auth.uid()))
  WITH CHECK (empresa_id = public.get_user_empresa_id(auth.uid()));

-- 10. Update RLS for transactions: empresa-scoped
DROP POLICY IF EXISTS "Users can manage own transactions" ON public.transactions;

CREATE POLICY "Master can manage all transactions"
  ON public.transactions FOR ALL
  USING (public.has_role(auth.uid(), 'master'));

CREATE POLICY "Users can manage empresa transactions"
  ON public.transactions FOR ALL
  USING (empresa_id = public.get_user_empresa_id(auth.uid()))
  WITH CHECK (empresa_id = public.get_user_empresa_id(auth.uid()));

-- 11. Update RLS for chat_messages: empresa-scoped
DROP POLICY IF EXISTS "Users can manage own messages" ON public.chat_messages;

CREATE POLICY "Master can manage all messages"
  ON public.chat_messages FOR ALL
  USING (public.has_role(auth.uid(), 'master'));

CREATE POLICY "Users can manage empresa messages"
  ON public.chat_messages FOR ALL
  USING (empresa_id = public.get_user_empresa_id(auth.uid()))
  WITH CHECK (empresa_id = public.get_user_empresa_id(auth.uid()));

-- 12. RLS for audit_logs: only MASTER can read, anyone can insert (via function)
CREATE POLICY "Master can view all audit logs"
  ON public.audit_logs FOR SELECT
  USING (public.has_role(auth.uid(), 'master'));

CREATE POLICY "System can insert audit logs"
  ON public.audit_logs FOR INSERT
  WITH CHECK (true);

-- 13. Audit log helper function
CREATE OR REPLACE FUNCTION public.log_audit(
  _user_id uuid,
  _empresa_id uuid,
  _acao text,
  _tabela text DEFAULT NULL,
  _registro_id uuid DEFAULT NULL,
  _detalhes jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.audit_logs (user_id, empresa_id, acao, tabela_afetada, registro_id, detalhes)
  VALUES (_user_id, _empresa_id, _acao, _tabela, _registro_id, _detalhes);
END;
$$;

-- 14. Updated_at trigger for empresas
CREATE TRIGGER update_empresas_updated_at
  BEFORE UPDATE ON public.empresas
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
