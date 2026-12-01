-- GestFin v3 — todas as migrações em ordem. Cole no SQL Editor do Supabase e clique em Run.

-- ===== 20260213112827_0dc51b85-38d4-45ca-b1f0-74cfeafd2cca.sql =====

-- Create profiles table
CREATE TABLE public.profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);

-- Create categories table
CREATE TABLE public.categories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('expense', 'revenue')),
  icon TEXT DEFAULT '📁',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own categories" ON public.categories FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Create transactions table
CREATE TABLE public.transactions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  amount NUMERIC NOT NULL CHECK (amount > 0),
  type TEXT NOT NULL CHECK (type IN ('expense', 'revenue')),
  description TEXT NOT NULL DEFAULT '',
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own transactions" ON public.transactions FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Create chat_messages table
CREATE TABLE public.chat_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own messages" ON public.chat_messages FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Trigger for profiles updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, company_name)
  VALUES (NEW.id, '');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Auto-create default categories on profile creation
CREATE OR REPLACE FUNCTION public.create_default_categories()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.categories (user_id, name, type, icon) VALUES
    (NEW.user_id, 'Alimentação', 'expense', '🍔'),
    (NEW.user_id, 'Transporte', 'expense', '🚗'),
    (NEW.user_id, 'Salários', 'expense', '💰'),
    (NEW.user_id, 'Aluguel', 'expense', '🏠'),
    (NEW.user_id, 'Energia', 'expense', '⚡'),
    (NEW.user_id, 'Internet/Telefone', 'expense', '📱'),
    (NEW.user_id, 'Material de Escritório', 'expense', '📎'),
    (NEW.user_id, 'Impostos', 'expense', '📋'),
    (NEW.user_id, 'Outros Gastos', 'expense', '📦'),
    (NEW.user_id, 'Vendas', 'revenue', '🛒'),
    (NEW.user_id, 'Serviços', 'revenue', '🔧'),
    (NEW.user_id, 'Consultoria', 'revenue', '💼'),
    (NEW.user_id, 'Outras Receitas', 'revenue', '💵');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER on_profile_created
AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.create_default_categories();

-- Enable realtime for chat messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;


-- ===== 20260218011315_aa98a7cb-0ca7-4cf4-9f56-ec9f3e2f9103.sql =====

-- Create role enum
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

-- Create user_roles table
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL DEFAULT 'user',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

-- Enable RLS
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security definer function to check roles
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- RLS: users can read their own roles
CREATE POLICY "Users can view own roles"
  ON public.user_roles FOR SELECT
  USING (auth.uid() = user_id);

-- RLS: admins can manage all roles
CREATE POLICY "Admins can manage roles"
  ON public.user_roles FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Auto-assign 'user' role on new user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, company_name)
  VALUES (NEW.id, '');
  
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user');
  
  RETURN NEW;
END;
$$;

-- Create trigger for new user (drop if exists to recreate)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- ===== 20260218225303_1b83a3c2-070b-4c98-9a80-3b0f50c190df.sql =====

-- Update the default categories trigger to include new operational categories
CREATE OR REPLACE FUNCTION public.create_default_categories()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.categories (user_id, name, type, icon) VALUES
    (NEW.user_id, 'Alimentação', 'expense', '🍔'),
    (NEW.user_id, 'Transporte', 'expense', '🚗'),
    (NEW.user_id, 'Salários', 'expense', '💰'),
    (NEW.user_id, 'Aluguel', 'expense', '🏠'),
    (NEW.user_id, 'Energia', 'expense', '⚡'),
    (NEW.user_id, 'Internet/Telefone', 'expense', '📱'),
    (NEW.user_id, 'Material de Escritório', 'expense', '📎'),
    (NEW.user_id, 'Impostos', 'expense', '📋'),
    (NEW.user_id, 'Combustível', 'expense', '⛽'),
    (NEW.user_id, 'Manutenção', 'expense', '🔧'),
    (NEW.user_id, 'Marketing', 'expense', '📢'),
    (NEW.user_id, 'Software', 'expense', '💻'),
    (NEW.user_id, 'Encargos Trabalhistas', 'expense', '📑'),
    (NEW.user_id, 'Serviços Terceirizados', 'expense', '🤝'),
    (NEW.user_id, 'Outros Gastos', 'expense', '📦'),
    (NEW.user_id, 'Vendas', 'revenue', '🛒'),
    (NEW.user_id, 'Serviços', 'revenue', '🔧'),
    (NEW.user_id, 'Consultoria', 'revenue', '💼'),
    (NEW.user_id, 'Outras Receitas', 'revenue', '💵');
  RETURN NEW;
END;
$function$;


-- ===== 20260219173618_6c4192c1-685c-4796-88e0-d9c0cb798fc1.sql =====

-- Step 1: Add 'master' to the app_role enum
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'master';


-- ===== 20260219173640_dc014298-7ce2-44ea-be09-3aea2ca46d52.sql =====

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


-- ===== 20260219173650_ef15529c-7c3d-45b7-bc27-9f01d6276da0.sql =====

-- Fix: restrict audit_logs INSERT to authenticated users only
DROP POLICY IF EXISTS "System can insert audit logs" ON public.audit_logs;

CREATE POLICY "Authenticated can insert audit logs"
  ON public.audit_logs FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);


-- ===== 20260226182232_3824fb08-88ce-41e9-be4d-5e6751382d8a.sql =====
-- Allow users to manage their own chat messages by user_id (for users without empresa)
CREATE POLICY "Users can manage own messages"
ON public.chat_messages
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Allow users to manage their own transactions by user_id (for users without empresa)
CREATE POLICY "Users can manage own transactions"
ON public.transactions
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Allow users to manage their own categories by user_id (for users without empresa)
CREATE POLICY "Users can manage own categories"
ON public.categories
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- ===== 20260226183355_1ba713cb-fcb0-424a-8803-f32d55b94632.sql =====

-- 1. Add NULL validation to SECURITY DEFINER functions
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE 
    WHEN _user_id IS NULL THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.user_roles 
      WHERE user_id = _user_id AND role = _role
    )
  END
$$;

CREATE OR REPLACE FUNCTION public.get_user_empresa_id(_user_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT CASE
    WHEN _user_id IS NULL THEN NULL::uuid
    ELSE (SELECT empresa_id FROM public.profiles WHERE user_id = _user_id LIMIT 1)
  END
$$;

-- 2. Fix user_roles privilege escalation: prevent admins from assigning master role
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;

CREATE POLICY "Masters can manage all roles"
  ON public.user_roles FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'master'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'master'::app_role));

CREATE POLICY "Admins can manage non-master roles"
  ON public.user_roles FOR ALL
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::app_role) AND 
    role != 'master'::app_role
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::app_role) AND 
    role != 'master'::app_role
  );

-- 3. Fix audit_logs INSERT policy to only allow own entries
DROP POLICY IF EXISTS "Authenticated can insert audit logs" ON public.audit_logs;

CREATE POLICY "Users can insert own audit logs"
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);


-- ===== 20260227213019_6c7b0942-01a2-40c5-8642-366dcd67d874.sql =====

-- 1. Criar tabela de grupos empresariais
CREATE TABLE public.grupos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.grupos ENABLE ROW LEVEL SECURITY;

-- 2. Adicionar novos roles ao enum existente
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'diretor';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'operador';

-- 3. Adicionar grupo_id na tabela empresas
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS grupo_id UUID REFERENCES public.grupos(id);

-- 4. Adicionar grupo_id na tabela profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS grupo_id UUID REFERENCES public.grupos(id);

-- 5. Trigger para updated_at em grupos
CREATE TRIGGER update_grupos_updated_at
  BEFORE UPDATE ON public.grupos
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 6. RLS para grupos
CREATE POLICY "Master can manage all grupos"
  ON public.grupos FOR ALL
  USING (public.has_role(auth.uid(), 'master'::app_role));

CREATE POLICY "Diretor can view own grupo"
  ON public.grupos FOR SELECT
  USING (id = (SELECT grupo_id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1));

CREATE POLICY "Admin can view own grupo"
  ON public.grupos FOR SELECT
  USING (id = (SELECT grupo_id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1));


-- ===== 20260227215648_f735e904-25f6-4dfe-9b3f-ccf3f5cd9857.sql =====

-- Tabela de termos aceitos
CREATE TABLE public.termos_aceitos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    versao_termo TEXT NOT NULL DEFAULT '1.0',
    data_aceite TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    ip TEXT
);

ALTER TABLE public.termos_aceitos ENABLE ROW LEVEL SECURITY;

-- Users can view own terms
CREATE POLICY "Users can view own terms"
ON public.termos_aceitos
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- Users can insert own terms
CREATE POLICY "Users can insert own terms"
ON public.termos_aceitos
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

-- Master can view all terms
CREATE POLICY "Master can view all terms"
ON public.termos_aceitos
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'master'::app_role));

-- Add tipo_documento and documento to empresas
ALTER TABLE public.empresas ADD COLUMN tipo_documento TEXT;
ALTER TABLE public.empresas ADD COLUMN documento TEXT;


-- ===== 20260227231434_8a80bc09-d342-48c5-b0cc-36711442f803.sql =====

-- Helper function to get user's grupo_id
CREATE OR REPLACE FUNCTION public.get_user_grupo_id(_user_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN _user_id IS NULL THEN NULL::uuid
    ELSE (SELECT grupo_id FROM public.profiles WHERE user_id = _user_id LIMIT 1)
  END
$$;

-- Diretor can view empresas in their grupo
CREATE POLICY "Diretor can view grupo empresas"
ON public.empresas
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'diretor'::app_role) 
  AND grupo_id = get_user_grupo_id(auth.uid())
);

-- Diretor can manage empresas in their grupo
CREATE POLICY "Diretor can manage grupo empresas"
ON public.empresas
FOR ALL
TO authenticated
USING (
  has_role(auth.uid(), 'diretor'::app_role) 
  AND grupo_id = get_user_grupo_id(auth.uid())
)
WITH CHECK (
  has_role(auth.uid(), 'diretor'::app_role) 
  AND grupo_id = get_user_grupo_id(auth.uid())
);

-- Diretor can view profiles in their grupo
CREATE POLICY "Diretor can view grupo profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'diretor'::app_role) 
  AND grupo_id = get_user_grupo_id(auth.uid())
);

-- Diretor can update profiles in their grupo
CREATE POLICY "Diretor can update grupo profiles"
ON public.profiles
FOR UPDATE
TO authenticated
USING (
  has_role(auth.uid(), 'diretor'::app_role) 
  AND grupo_id = get_user_grupo_id(auth.uid())
);

-- Diretor can view roles for users in their grupo
CREATE POLICY "Diretor can view grupo user roles"
ON public.user_roles
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'diretor'::app_role)
  AND user_id IN (
    SELECT p.user_id FROM public.profiles p 
    WHERE p.grupo_id = get_user_grupo_id(auth.uid())
  )
);

-- Diretor can manage admin/operador/user roles in their grupo
CREATE POLICY "Diretor can manage grupo roles"
ON public.user_roles
FOR ALL
TO authenticated
USING (
  has_role(auth.uid(), 'diretor'::app_role)
  AND role NOT IN ('master'::app_role, 'diretor'::app_role)
  AND user_id IN (
    SELECT p.user_id FROM public.profiles p 
    WHERE p.grupo_id = get_user_grupo_id(auth.uid())
  )
)
WITH CHECK (
  has_role(auth.uid(), 'diretor'::app_role)
  AND role NOT IN ('master'::app_role, 'diretor'::app_role)
  AND user_id IN (
    SELECT p.user_id FROM public.profiles p 
    WHERE p.grupo_id = get_user_grupo_id(auth.uid())
  )
);


-- ===== 20260228000301_20e8f829-70b4-428e-a625-584e0e2f3956.sql =====
-- Prevent users from updating or deleting their acceptance records (LGPD compliance)
CREATE POLICY "No one can update terms" ON public.termos_aceitos FOR UPDATE USING (false);
CREATE POLICY "No one can delete terms" ON public.termos_aceitos FOR DELETE USING (false);

-- ===== 20260228004053_8a48d061-46ef-4c07-9c11-9f0a9914d410.sql =====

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


-- ===== 20260228010413_fe3fbbb7-4a23-42bd-8a38-079279dcf362.sql =====

-- 1) Attach the existing trigger function to profiles table
CREATE TRIGGER on_profile_created_default_categories
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.create_default_categories();

-- 2) Insert default categories for all existing users who don't have any
INSERT INTO public.categories (user_id, name, type, icon)
SELECT p.user_id, c.name, c.type, c.icon
FROM public.profiles p
CROSS JOIN (VALUES
  ('Alimentação', 'expense', '🍔'),
  ('Transporte', 'expense', '🚗'),
  ('Salários', 'expense', '💰'),
  ('Aluguel', 'expense', '🏠'),
  ('Energia', 'expense', '⚡'),
  ('Internet/Telefone', 'expense', '📱'),
  ('Material de Escritório', 'expense', '📎'),
  ('Impostos', 'expense', '📋'),
  ('Combustível', 'expense', '⛽'),
  ('Manutenção', 'expense', '🔧'),
  ('Marketing', 'expense', '📢'),
  ('Software', 'expense', '💻'),
  ('Encargos Trabalhistas', 'expense', '📑'),
  ('Serviços Terceirizados', 'expense', '🤝'),
  ('Outros Gastos', 'expense', '📦'),
  ('Vendas', 'revenue', '🛒'),
  ('Serviços', 'revenue', '🔧'),
  ('Consultoria', 'revenue', '💼'),
  ('Outras Receitas', 'revenue', '💵')
) AS c(name, type, icon)
WHERE NOT EXISTS (
  SELECT 1 FROM public.categories cat WHERE cat.user_id = p.user_id AND cat.name = c.name AND cat.type = c.type
);


-- ===== 20260304160948_2438e6f2-adf8-42e6-9a93-24474fc2b763.sql =====

-- 1. Add ativo column to categories
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true;

-- 2. Add performance index
CREATE INDEX IF NOT EXISTS idx_categories_empresa_tipo ON public.categories (empresa_id, type);

-- 3. Replace default categories function with updated list (includes Lazer, Estudos)
CREATE OR REPLACE FUNCTION public.create_default_categories()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.categories (user_id, name, type, icon) VALUES
    (NEW.user_id, 'Alimentação', 'expense', '🍔'),
    (NEW.user_id, 'Aluguel', 'expense', '🏠'),
    (NEW.user_id, 'Combustível', 'expense', '⛽'),
    (NEW.user_id, 'Encargos Trabalhistas', 'expense', '📑'),
    (NEW.user_id, 'Energia', 'expense', '⚡'),
    (NEW.user_id, 'Estudos', 'expense', '🎓'),
    (NEW.user_id, 'Impostos', 'expense', '📋'),
    (NEW.user_id, 'Internet/Telefone', 'expense', '📱'),
    (NEW.user_id, 'Lazer', 'expense', '📁'),
    (NEW.user_id, 'Manutenção', 'expense', '🔧'),
    (NEW.user_id, 'Marketing', 'expense', '📢'),
    (NEW.user_id, 'Material de Escritório', 'expense', '📎'),
    (NEW.user_id, 'Outros Gastos', 'expense', '📦'),
    (NEW.user_id, 'Salários', 'expense', '💰'),
    (NEW.user_id, 'Serviços Terceirizados', 'expense', '🤝'),
    (NEW.user_id, 'Software', 'expense', '💻'),
    (NEW.user_id, 'Transporte', 'expense', '🚗'),
    (NEW.user_id, 'Consultoria', 'revenue', '💼'),
    (NEW.user_id, 'Outras Receitas', 'revenue', '💵'),
    (NEW.user_id, 'Serviços', 'revenue', '🔧'),
    (NEW.user_id, 'Vendas', 'revenue', '🛒');
  RETURN NEW;
END;
$function$;

-- 4. Add missing categories (Lazer, Estudos) to ALL existing users who don't have them
INSERT INTO public.categories (user_id, name, type, icon)
SELECT DISTINCT p.user_id, 'Lazer', 'expense', '📁'
FROM public.profiles p
WHERE NOT EXISTS (
  SELECT 1 FROM public.categories c WHERE c.user_id = p.user_id AND c.name = 'Lazer'
);

INSERT INTO public.categories (user_id, name, type, icon)
SELECT DISTINCT p.user_id, 'Estudos', 'expense', '🎓'
FROM public.profiles p
WHERE NOT EXISTS (
  SELECT 1 FROM public.categories c WHERE c.user_id = p.user_id AND c.name = 'Estudos'
);


-- ===== 20260304164626_a736e265-bb16-4787-a3f5-39f11a5912dd.sql =====

-- Create centros_custo table
CREATE TABLE public.centros_custo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  nome text NOT NULL,
  descricao text DEFAULT '',
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Create index for performance
CREATE INDEX idx_centros_custo_empresa ON public.centros_custo(empresa_id, ativo);

-- Add centro_custo_id to transactions
ALTER TABLE public.transactions ADD COLUMN centro_custo_id uuid REFERENCES public.centros_custo(id);

-- Enable RLS
ALTER TABLE public.centros_custo ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Master can manage all centros_custo" ON public.centros_custo FOR ALL
  USING (has_role(auth.uid(), 'master'::app_role));

CREATE POLICY "Users can manage own centros_custo" ON public.centros_custo FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage empresa centros_custo" ON public.centros_custo FOR ALL
  USING (empresa_id = get_user_empresa_id(auth.uid()))
  WITH CHECK (empresa_id = get_user_empresa_id(auth.uid()));

CREATE POLICY "Diretor can view linked empresa centros_custo" ON public.centros_custo FOR SELECT
  USING (has_role(auth.uid(), 'diretor'::app_role) AND empresa_id IN (SELECT get_diretor_empresa_ids(auth.uid())));

-- Create default centros_custo function
CREATE OR REPLACE FUNCTION public.create_default_centros_custo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.centros_custo (user_id, nome, descricao) VALUES
    (NEW.user_id, 'Administrativo', 'Departamento administrativo'),
    (NEW.user_id, 'Operacional', 'Operações e produção'),
    (NEW.user_id, 'Marketing', 'Marketing e publicidade'),
    (NEW.user_id, 'Comercial', 'Vendas e atendimento'),
    (NEW.user_id, 'Produção', 'Linha de produção'),
    (NEW.user_id, 'Logística', 'Transporte e distribuição'),
    (NEW.user_id, 'Financeiro', 'Departamento financeiro'),
    (NEW.user_id, 'Tecnologia', 'TI e sistemas'),
    (NEW.user_id, 'RH', 'Recursos Humanos');
  RETURN NEW;
END;
$$;

-- Trigger for new profiles
CREATE TRIGGER on_profile_created_centros_custo
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.create_default_centros_custo();

-- Insert default centros_custo for existing users
INSERT INTO public.centros_custo (user_id, nome, descricao)
SELECT p.user_id, c.nome, c.descricao
FROM public.profiles p
CROSS JOIN (VALUES
  ('Administrativo', 'Departamento administrativo'),
  ('Operacional', 'Operações e produção'),
  ('Marketing', 'Marketing e publicidade'),
  ('Comercial', 'Vendas e atendimento'),
  ('Produção', 'Linha de produção'),
  ('Logística', 'Transporte e distribuição'),
  ('Financeiro', 'Departamento financeiro'),
  ('Tecnologia', 'TI e sistemas'),
  ('RH', 'Recursos Humanos')
) AS c(nome, descricao)
WHERE NOT EXISTS (
  SELECT 1 FROM public.centros_custo cc WHERE cc.user_id = p.user_id AND cc.nome = c.nome
);


-- ===== 20260307011605_1318d919-421c-4867-bb5d-b061d40894c9.sql =====

-- 1. Update categories with NULL empresa_id: set empresa_id from the user's profile
UPDATE public.categories c
SET empresa_id = p.empresa_id
FROM public.profiles p
WHERE c.user_id = p.user_id
  AND c.empresa_id IS NULL
  AND p.empresa_id IS NOT NULL;

-- 2. Update centros_custo with NULL empresa_id similarly
UPDATE public.centros_custo cc
SET empresa_id = p.empresa_id
FROM public.profiles p
WHERE cc.user_id = p.user_id
  AND cc.empresa_id IS NULL
  AND p.empresa_id IS NOT NULL;

-- 3. Update create_default_categories trigger to also set empresa_id
CREATE OR REPLACE FUNCTION public.create_default_categories()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_empresa_id uuid;
BEGIN
  -- Get the empresa_id from the new profile
  v_empresa_id := NEW.empresa_id;
  
  INSERT INTO public.categories (user_id, empresa_id, name, type, icon) VALUES
    (NEW.user_id, v_empresa_id, 'Alimentação', 'expense', '🍔'),
    (NEW.user_id, v_empresa_id, 'Aluguel', 'expense', '🏠'),
    (NEW.user_id, v_empresa_id, 'Combustível', 'expense', '⛽'),
    (NEW.user_id, v_empresa_id, 'Encargos Trabalhistas', 'expense', '📑'),
    (NEW.user_id, v_empresa_id, 'Energia', 'expense', '⚡'),
    (NEW.user_id, v_empresa_id, 'Estudos', 'expense', '🎓'),
    (NEW.user_id, v_empresa_id, 'Impostos', 'expense', '📋'),
    (NEW.user_id, v_empresa_id, 'Internet/Telefone', 'expense', '📱'),
    (NEW.user_id, v_empresa_id, 'Lazer', 'expense', '📁'),
    (NEW.user_id, v_empresa_id, 'Manutenção', 'expense', '🔧'),
    (NEW.user_id, v_empresa_id, 'Marketing', 'expense', '📢'),
    (NEW.user_id, v_empresa_id, 'Material de Escritório', 'expense', '📎'),
    (NEW.user_id, v_empresa_id, 'Outros Gastos', 'expense', '📦'),
    (NEW.user_id, v_empresa_id, 'Salários', 'expense', '💰'),
    (NEW.user_id, v_empresa_id, 'Serviços Terceirizados', 'expense', '🤝'),
    (NEW.user_id, v_empresa_id, 'Software', 'expense', '💻'),
    (NEW.user_id, v_empresa_id, 'Transporte', 'expense', '🚗'),
    (NEW.user_id, v_empresa_id, 'Consultoria', 'revenue', '💼'),
    (NEW.user_id, v_empresa_id, 'Outras Receitas', 'revenue', '💵'),
    (NEW.user_id, v_empresa_id, 'Serviços', 'revenue', '🔧'),
    (NEW.user_id, v_empresa_id, 'Vendas', 'revenue', '🛒');
  RETURN NEW;
END;
$function$;

-- 4. Update create_default_centros_custo trigger to also set empresa_id
CREATE OR REPLACE FUNCTION public.create_default_centros_custo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_empresa_id uuid;
BEGIN
  v_empresa_id := NEW.empresa_id;
  
  INSERT INTO public.centros_custo (user_id, empresa_id, nome, descricao) VALUES
    (NEW.user_id, v_empresa_id, 'Administrativo', 'Departamento administrativo'),
    (NEW.user_id, v_empresa_id, 'Operacional', 'Operações e produção'),
    (NEW.user_id, v_empresa_id, 'Marketing', 'Marketing e publicidade'),
    (NEW.user_id, v_empresa_id, 'Comercial', 'Vendas e atendimento'),
    (NEW.user_id, v_empresa_id, 'Produção', 'Linha de produção'),
    (NEW.user_id, v_empresa_id, 'Logística', 'Transporte e distribuição'),
    (NEW.user_id, v_empresa_id, 'Financeiro', 'Departamento financeiro'),
    (NEW.user_id, v_empresa_id, 'Tecnologia', 'TI e sistemas'),
    (NEW.user_id, v_empresa_id, 'RH', 'Recursos Humanos');
  RETURN NEW;
END;
$function$;


-- ===== 20260307013939_6a269174-c3b7-4ccd-829a-75ad5842bc29.sql =====

-- Create categoria_aprendizado table for AI learning
CREATE TABLE public.categoria_aprendizado (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE CASCADE,
  keyword text NOT NULL,
  categoria_id uuid REFERENCES public.categories(id) ON DELETE CASCADE NOT NULL,
  categoria_nome text NOT NULL,
  frequencia integer NOT NULL DEFAULT 1,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Create index for fast keyword lookup
CREATE INDEX idx_categoria_aprendizado_keyword ON public.categoria_aprendizado (lower(keyword), empresa_id);

-- Unique constraint: one keyword per empresa
CREATE UNIQUE INDEX idx_categoria_aprendizado_unique ON public.categoria_aprendizado (lower(keyword), empresa_id) WHERE empresa_id IS NOT NULL;

-- Enable RLS
ALTER TABLE public.categoria_aprendizado ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Master can manage all aprendizado"
  ON public.categoria_aprendizado FOR ALL
  USING (has_role(auth.uid(), 'master'::app_role));

CREATE POLICY "Users can manage empresa aprendizado"
  ON public.categoria_aprendizado FOR ALL
  USING (empresa_id = get_user_empresa_id(auth.uid()))
  WITH CHECK (empresa_id = get_user_empresa_id(auth.uid()));

CREATE POLICY "Diretor can view linked empresa aprendizado"
  ON public.categoria_aprendizado FOR SELECT
  USING (has_role(auth.uid(), 'diretor'::app_role) AND empresa_id IN (SELECT get_diretor_empresa_ids(auth.uid())));

-- Seed default keywords for ALL existing empresas
INSERT INTO public.categoria_aprendizado (empresa_id, keyword, categoria_id, categoria_nome, frequencia)
SELECT e.id, kw.keyword, c.id, c.name, 10
FROM public.empresas e
CROSS JOIN (VALUES
  ('ifood', 'Alimentação'), ('restaurante', 'Alimentação'), ('mercado', 'Alimentação'), 
  ('supermercado', 'Alimentação'), ('lanche', 'Alimentação'), ('almoço', 'Alimentação'),
  ('jantar', 'Alimentação'), ('marmita', 'Alimentação'), ('café', 'Alimentação'),
  ('uber', 'Transporte'), ('taxi', 'Transporte'), ('metrô', 'Transporte'),
  ('ônibus', 'Transporte'), ('pedágio', 'Transporte'), ('estacionamento', 'Transporte'),
  ('gasolina', 'Combustível'), ('etanol', 'Combustível'), ('diesel', 'Combustível'),
  ('posto', 'Combustível'), ('abastecimento', 'Combustível'),
  ('salário', 'Salários'), ('funcionário', 'Salários'), ('folha', 'Salários'),
  ('holerite', 'Salários'), ('pró-labore', 'Salários'),
  ('aluguel', 'Aluguel'), ('locação', 'Aluguel'),
  ('internet', 'Internet/Telefone'), ('telefone', 'Internet/Telefone'), ('celular', 'Internet/Telefone'),
  ('luz', 'Energia'), ('energia', 'Energia'), ('cpfl', 'Energia'), ('enel', 'Energia'),
  ('imposto', 'Impostos'), ('icms', 'Impostos'), ('iss', 'Impostos'), ('das', 'Impostos'),
  ('anúncio', 'Marketing'), ('ads', 'Marketing'), ('propaganda', 'Marketing'),
  ('contador', 'Serviços Terceirizados'), ('advocacia', 'Serviços Terceirizados'),
  ('sistema', 'Software'), ('software', 'Software'), ('licença', 'Software'),
  ('conserto', 'Manutenção'), ('reparo', 'Manutenção'), ('manutenção', 'Manutenção'),
  ('venda', 'Vendas'), ('faturamento', 'Vendas'),
  ('consultoria', 'Consultoria'), ('assessoria', 'Consultoria'),
  ('papel', 'Material de Escritório'), ('caneta', 'Material de Escritório'), ('toner', 'Material de Escritório'),
  ('academia', 'Lazer'), ('cinema', 'Lazer'), ('natação', 'Lazer'), ('viagem', 'Lazer'),
  ('curso', 'Estudos'), ('livro', 'Estudos'), ('treinamento', 'Estudos'), ('faculdade', 'Estudos'),
  ('frete', 'Transporte'), ('correios', 'Transporte'), ('transportadora', 'Transporte'),
  ('freelance', 'Serviços'), ('cliente', 'Vendas')
) AS kw(keyword, cat_name)
JOIN public.categories c ON c.name = kw.cat_name AND c.empresa_id = e.id AND c.ativo = true
ON CONFLICT DO NOTHING;


-- ===== 20260315165909_b8f8d71d-d3e7-41d8-98f2-dddac867a2c5.sql =====
-- Fix onboarding provisioning for categories/centros and prevent null/duplicate data

-- 1) Harden default categories function: only runs when empresa_id exists, inserts only missing rows per empresa
CREATE OR REPLACE FUNCTION public.create_default_categories()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa_id uuid;
BEGIN
  v_empresa_id := NEW.empresa_id;

  IF v_empresa_id IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.categories (user_id, empresa_id, name, type, icon)
  SELECT NEW.user_id, v_empresa_id, d.name, d.type, d.icon
  FROM (
    VALUES
      ('Alimentação', 'expense', '🍔'),
      ('Aluguel', 'expense', '🏠'),
      ('Combustível', 'expense', '⛽'),
      ('Encargos Trabalhistas', 'expense', '📑'),
      ('Energia', 'expense', '⚡'),
      ('Estudos', 'expense', '🎓'),
      ('Impostos', 'expense', '📋'),
      ('Internet/Telefone', 'expense', '📱'),
      ('Lazer', 'expense', '📁'),
      ('Manutenção', 'expense', '🔧'),
      ('Marketing', 'expense', '📢'),
      ('Material de Escritório', 'expense', '📎'),
      ('Outros Gastos', 'expense', '📦'),
      ('Salários', 'expense', '💰'),
      ('Serviços Terceirizados', 'expense', '🤝'),
      ('Software', 'expense', '💻'),
      ('Transporte', 'expense', '🚗'),
      ('Consultoria', 'revenue', '💼'),
      ('Outras Receitas', 'revenue', '💵'),
      ('Serviços', 'revenue', '🔧'),
      ('Vendas', 'revenue', '🛒')
  ) AS d(name, type, icon)
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.categories c
    WHERE c.empresa_id = v_empresa_id
      AND lower(c.name) = lower(d.name)
      AND c.type = d.type
  );

  RETURN NEW;
END;
$$;

-- 2) Harden default centros function: only runs when empresa_id exists, inserts only missing rows per empresa
CREATE OR REPLACE FUNCTION public.create_default_centros_custo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa_id uuid;
BEGIN
  v_empresa_id := NEW.empresa_id;

  IF v_empresa_id IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.centros_custo (user_id, empresa_id, nome, descricao)
  SELECT NEW.user_id, v_empresa_id, d.nome, d.descricao
  FROM (
    VALUES
      ('Administrativo', 'Departamento administrativo'),
      ('Operacional', 'Operações e produção'),
      ('Marketing', 'Marketing e publicidade'),
      ('Comercial', 'Vendas e atendimento'),
      ('Produção', 'Linha de produção'),
      ('Logística', 'Transporte e distribuição'),
      ('Financeiro', 'Departamento financeiro'),
      ('Tecnologia', 'TI e sistemas'),
      ('RH', 'Recursos Humanos')
  ) AS d(nome, descricao)
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.centros_custo cc
    WHERE cc.empresa_id = v_empresa_id
      AND lower(cc.nome) = lower(d.nome)
  );

  RETURN NEW;
END;
$$;

-- 3) Remove duplicated/legacy profile triggers
DROP TRIGGER IF EXISTS on_profile_created ON public.profiles;
DROP TRIGGER IF EXISTS on_profile_created_default_categories ON public.profiles;
DROP TRIGGER IF EXISTS on_profile_created_centros_custo ON public.profiles;
DROP TRIGGER IF EXISTS on_profile_insert_default_categories ON public.profiles;
DROP TRIGGER IF EXISTS on_profile_insert_default_centros_custo ON public.profiles;
DROP TRIGGER IF EXISTS on_profile_empresa_change_default_categories ON public.profiles;
DROP TRIGGER IF EXISTS on_profile_empresa_change_default_centros_custo ON public.profiles;

-- 4) Recreate deterministic triggers for insert and empresa reassignment
CREATE TRIGGER on_profile_insert_default_categories
AFTER INSERT ON public.profiles
FOR EACH ROW
WHEN (NEW.empresa_id IS NOT NULL)
EXECUTE FUNCTION public.create_default_categories();

CREATE TRIGGER on_profile_insert_default_centros_custo
AFTER INSERT ON public.profiles
FOR EACH ROW
WHEN (NEW.empresa_id IS NOT NULL)
EXECUTE FUNCTION public.create_default_centros_custo();

CREATE TRIGGER on_profile_empresa_change_default_categories
AFTER UPDATE OF empresa_id ON public.profiles
FOR EACH ROW
WHEN (NEW.empresa_id IS NOT NULL AND OLD.empresa_id IS DISTINCT FROM NEW.empresa_id)
EXECUTE FUNCTION public.create_default_categories();

CREATE TRIGGER on_profile_empresa_change_default_centros_custo
AFTER UPDATE OF empresa_id ON public.profiles
FOR EACH ROW
WHEN (NEW.empresa_id IS NOT NULL AND OLD.empresa_id IS DISTINCT FROM NEW.empresa_id)
EXECUTE FUNCTION public.create_default_centros_custo();

-- ===== 20260401000001_tabelas_faltantes.sql =====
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


-- ===== 20260401000002_recursos_v3.sql =====
-- GestFin v3 · 2/3 · Recursos novos: palavras-chave das categorias, contas fixas, pagamentos de fatura,
-- lançamentos de ajuste, dias de crédito e comprovação do aceite dos termos.

-- ===== 1) Categorias: palavras-chave + remoção de duplicadas + proteção contra novas duplicadas =====
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS keywords text[] NOT NULL DEFAULT '{}';

-- renomeia a categoria antiga "Estudos" quando a oficial ainda não existe na mesma empresa
UPDATE public.categories c SET name = 'Educação/Esportes'
WHERE lower(c.name) = 'estudos' AND c.type = 'expense'
  AND NOT EXISTS (SELECT 1 FROM public.categories x WHERE x.id <> c.id AND x.type = c.type
                  AND coalesce(x.empresa_id::text, x.user_id::text) = coalesce(c.empresa_id::text, c.user_id::text)
                  AND lower(x.name) = 'educação/esportes');

-- junta duplicadas (mesmo dono + mesmo nome + mesmo tipo): mantém a mais antiga e move tudo para ela
CREATE TEMP TABLE _dup ON COMMIT DROP AS
SELECT id,
       first_value(id) OVER (PARTITION BY coalesce(empresa_id::text, user_id::text), lower(btrim(name)), type ORDER BY created_at, id) AS keep_id
FROM public.categories;
DELETE FROM _dup WHERE id = keep_id;
UPDATE public.transactions t SET category_id = d.keep_id FROM _dup d WHERE t.category_id = d.id;
UPDATE public.categoria_aprendizado a SET categoria_id = d.keep_id FROM _dup d WHERE a.categoria_id = d.id;
-- orçamento: se a mantida já tem limite, apaga o da duplicada; senão move
DELETE FROM public.orcamentos o USING _dup d
WHERE o.category_id = d.id AND EXISTS (SELECT 1 FROM public.orcamentos k WHERE k.category_id = d.keep_id);
UPDATE public.orcamentos o SET category_id = d.keep_id FROM _dup d WHERE o.category_id = d.id;
DELETE FROM public.categories c USING _dup d WHERE c.id = d.id;

CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_dono_nome_tipo
  ON public.categories (coalesce(empresa_id::text, user_id::text), lower(btrim(name)), type);

-- ===== 2) Lista oficial de categorias (com palavras-chave) =====
CREATE OR REPLACE FUNCTION public.default_categories_list()
RETURNS TABLE(name text, type text, icon text, keywords text[])
LANGUAGE sql IMMUTABLE SET search_path = public AS $f$
  SELECT * FROM (VALUES
      ('Alimentação', 'expense', '🍔', string_to_array('lanche, ifood, restaurante, padaria, almoço, janta, café, uber eats, pizzaria, mercado, lanchonete, marmita, coffee break, doces, salgados', ', ')),
      ('Aluguel', 'expense', '🏠', string_to_array('aluguel, locação, condomínio, imobiliária, caução, galpão, sala comercial, escritório', ', ')),
      ('Cartão de crédito', 'expense', '💵', string_to_array('fatura, visa, mastercard, amex, elo, itaucard, nubank, bradesco, parcelas', ', ')),
      ('Combustível', 'expense', '⛽', string_to_array('gasolina, etanol, diesel, posto, shell, ipiranga, br, abastecimento, gnv', ', ')),
      ('Educação/Esportes', 'expense', '🎓', string_to_array('curso, faculdade, udemy, hotmart, alura, mentoria, workshop, academia, crossfit, natação, futebol, treinamento, palestra, livros, judô, escola', ', ')),
      ('Encargos Trabalhistas', 'expense', '📑', string_to_array('fgts, inss, irrf, rescisão, decimo terceiro, 13º, férias, vale transporte, vt, vale refeição, vr, plano de saúde, seguro desemprego', ', ')),
      ('Energia', 'expense', '⚡', string_to_array('luz, energia, equatorial, enel, neoenergia, cemig, cpfl, eletropaulo', ', ')),
      ('Impostos', 'expense', '📋', string_to_array('das, simples nacional, mei, pis, cofins, icms, iss, iptu, ipva, irpj, tributos, taxa prefeitura, darf', ', ')),
      ('Internet/Telefone', 'expense', '📱', string_to_array('internet, wifi, claro, vivo, tim, oi, plano celular, telefone fixo, link dedicado', ', ')),
      ('Lazer', 'expense', '📁', string_to_array('cinema, netflix, spotify, bar, balada, show, viagem, hotel, airbnb, jogos, psn, steam, entretenimento', ', ')),
      ('Manutenção', 'expense', '🔧', string_to_array('reforma, conserto, pintura, encanador, eletricista, material de construção, ar condicionado, troca de lâmpada, reparo', ', ')),
      ('Marketing', 'expense', '📢', string_to_array('facebook ads, google ads, instagram ads, tráfego pago, agência, panfleteiro, designer, logo, branding, anúncio, propaganda, gráfica, cartaz', ', ')),
      ('Material de Escritório', 'expense', '📎', string_to_array('papel, caneta, caderno, grampeador, tinta impressora, folha sulfite, pasta, post-it, tesoura, impressões', ', ')),
      ('Outros Gastos', 'expense', '📦', string_to_array('imprevisto, taxa bancaria, juros, multa, anuidade, despesa geral, lixo, cartório, xerox', ', ')),
      ('Salários', 'expense', '💰', string_to_array('salário, folha de pagamento, adiantamento, comissão, pro-labore, pagamento funcionários, contracheque', ', ')),
      ('Serviços Terceirizados', 'expense', '🤝', string_to_array('consultor externo, freelancer, freela, motoboy, contabilidade, contador, advogado, honorários, segurança, faxineira, diarista, limpeza', ', ')),
      ('Software', 'expense', '💻', string_to_array('aws, cloud, chatgpt, canva, notion, asana, trello, rd station, crm, erp, hospedagem, domínio, go daddy, hostgator, slack, zoom', ', ')),
      ('Transporte', 'expense', '🚗', string_to_array('uber, 99, táxi, metrô, ônibus, passagem, pedágio, estacionamento, rodoviária, aeroporto', ', ')),
      ('Consultoria', 'revenue', '💼', string_to_array('consultoria, mentoria paga, assessoria, diagnóstico, auditoria, hora técnica, aconselhamento', ', ')),
      ('Outras Receitas', 'revenue', '💵', string_to_array('rendimento, pix recebido, estorno, reembolso, venda de ativo, doação, patrocínio', ', ')),
      ('Serviços', 'revenue', '🔧', string_to_array('prestação de serviço, mão de obra, contrato, mensalidade cliente, projeto, instalação, assistência técnica', ', ')),
      ('Vendas', 'revenue', '🛒', string_to_array('venda, produto, e-commerce, loja, pedido, faturamento, recebimento maquininha, venda balcão', ', ')),
      ('Água', 'expense', '💧', string_to_array('agua, saneamento, sabesp, copasa, sanepar, caesb', ', '))
  ) AS d(name, type, icon, keywords)
$f$;

CREATE OR REPLACE FUNCTION public.create_default_categories()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NEW.empresa_id IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.categories (user_id, empresa_id, name, type, icon, keywords)
  SELECT NEW.user_id, NEW.empresa_id, d.name, d.type, d.icon, d.keywords
  FROM public.default_categories_list() d
  WHERE NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.empresa_id = NEW.empresa_id
                    AND lower(btrim(c.name)) = lower(d.name) AND c.type = d.type)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $f$;

-- atualiza clientes existentes: preenche palavras-chave vazias e cria as categorias oficiais que faltam
UPDATE public.categories c SET keywords = d.keywords
FROM public.default_categories_list() d
WHERE c.keywords = '{}' AND lower(btrim(c.name)) = lower(d.name) AND c.type = d.type;

INSERT INTO public.categories (user_id, empresa_id, name, type, icon, keywords)
SELECT o.user_id, o.empresa_id, d.name, d.type, d.icon, d.keywords
FROM (SELECT DISTINCT ON (empresa_id) empresa_id, user_id FROM public.profiles WHERE empresa_id IS NOT NULL ORDER BY empresa_id, created_at) o
CROSS JOIN public.default_categories_list() d
WHERE NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.empresa_id = o.empresa_id
                  AND lower(btrim(c.name)) = lower(d.name) AND c.type = d.type)
ON CONFLICT DO NOTHING;

-- ===== 3) Contas fixas (mensais) =====
CREATE TABLE IF NOT EXISTS public.contas_fixas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE CASCADE,
  nome text NOT NULL,
  valor_previsto numeric NOT NULL DEFAULT 0 CHECK (valor_previsto >= 0),
  dia_vencimento int NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  palavras text[] NOT NULL DEFAULT '{}',
  cartao_id uuid REFERENCES public.cartoes(id) ON DELETE SET NULL,
  auto_cartao boolean NOT NULL DEFAULT false,
  desde date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo')::date),
  pular text[] NOT NULL DEFAULT '{}',
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.contas_fixas ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX IF NOT EXISTS uq_contas_fixas_dono_nome
  ON public.contas_fixas (coalesce(empresa_id::text, user_id::text), lower(btrim(nome)));

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS competencia text,                 -- 'AAAA-MM' da conta fixa paga
  ADD COLUMN IF NOT EXISTS conta_fixa_id uuid REFERENCES public.contas_fixas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ajuste_tipo text CHECK (ajuste_tipo IN ('juros','tarifa','esquecida','outro'));
CREATE UNIQUE INDEX IF NOT EXISTS uq_tx_conta_fixa_competencia
  ON public.transactions (conta_fixa_id, competencia) WHERE conta_fixa_id IS NOT NULL AND ajuste_tipo IS NULL;

-- ===== 4) Pagamentos de fatura (parciais ou totais) =====
CREATE TABLE IF NOT EXISTS public.fatura_pagamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cartao_id uuid NOT NULL REFERENCES public.cartoes(id) ON DELETE CASCADE,
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  fatura_ref text NOT NULL CHECK (fatura_ref ~ '^[0-9]{4}-[0-9]{2}$'),   -- mês do fechamento da fatura
  valor numeric NOT NULL CHECK (valor > 0),
  pago_em date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo')::date),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.fatura_pagamentos ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_fatura_pag_cartao ON public.fatura_pagamentos(cartao_id, fatura_ref);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['contas_fixas','fatura_pagamentos'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Master manage %1$s" ON public.%1$s', t);
    EXECUTE format('DROP POLICY IF EXISTS "Own %1$s" ON public.%1$s', t);
    EXECUTE format('DROP POLICY IF EXISTS "Empresa manage %1$s" ON public.%1$s', t);
    EXECUTE format('DROP POLICY IF EXISTS "Diretor view %1$s" ON public.%1$s', t);
    EXECUTE format($p$CREATE POLICY "Master manage %1$s" ON public.%1$s FOR ALL TO authenticated USING (public.has_role(auth.uid(),'master')) WITH CHECK (public.has_role(auth.uid(),'master'))$p$, t);
    EXECUTE format($p$CREATE POLICY "Own %1$s" ON public.%1$s FOR ALL TO authenticated USING (auth.uid()=user_id AND empresa_id IS NULL) WITH CHECK (auth.uid()=user_id AND empresa_id IS NULL)$p$, t);
    -- quem lança no chat (admin/operador) também marca contas e pagamentos
    EXECUTE format($p$CREATE POLICY "Empresa manage %1$s" ON public.%1$s FOR ALL TO authenticated USING (empresa_id = public.get_user_empresa_id(auth.uid()) AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'operador'))) WITH CHECK (empresa_id = public.get_user_empresa_id(auth.uid()) AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'operador')))$p$, t);
    EXECUTE format($p$CREATE POLICY "Diretor view %1$s" ON public.%1$s FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'diretor') AND empresa_id IN (SELECT public.get_diretor_empresa_ids(auth.uid())))$p$, t);
  END LOOP;
END $$;

-- ===== 5) Gera, sem duplicar, as contas fixas cobradas no cartão (pode ser chamada por qualquer aparelho) =====
CREATE OR REPLACE FUNCTION public.gerar_contas_fixas()
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $f$
DECLARE
  r record; m date; v_data date; v_comp text; n int := 0;
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_emp uuid := public.get_user_empresa_id(auth.uid());
BEGIN
  FOR r IN SELECT * FROM public.contas_fixas
           WHERE ativo AND auto_cartao AND cartao_id IS NOT NULL AND valor_previsto > 0
             AND ((v_emp IS NOT NULL AND empresa_id = v_emp) OR (v_emp IS NULL AND empresa_id IS NULL AND user_id = auth.uid()))
  LOOP
    m := date_trunc('month', r.desde)::date;
    WHILE m <= date_trunc('month', v_hoje)::date LOOP
      v_comp := to_char(m, 'YYYY-MM');
      v_data := m + (least(r.dia_vencimento, extract(day FROM (m + interval '1 month - 1 day'))::int) - 1);
      IF v_data <= v_hoje AND NOT (v_comp = ANY (r.pular)) THEN
        INSERT INTO public.transactions (user_id, empresa_id, type, amount, description, transaction_date, category_id,
                                         forma_pagamento, cartao_id, conta_fixa_id, competencia)
        VALUES (auth.uid(), r.empresa_id, 'expense', r.valor_previsto, r.nome, v_data, r.category_id,
                'credito', r.cartao_id, r.id, v_comp)
        ON CONFLICT DO NOTHING;
        IF FOUND THEN n := n + 1; END IF;
      END IF;
      m := (m + interval '1 month')::date;
    END LOOP;
  END LOOP;
  RETURN n;
END $f$;

-- ===== 6) Dias de crédito por login (30 dias) e comprovação do aceite dos termos =====
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS credito_expira_em timestamptz,
  ADD COLUMN IF NOT EXISTS credito_avisos jsonb NOT NULL DEFAULT '{}'::jsonb;
UPDATE public.profiles p SET credito_expira_em = now() + interval '30 days'
WHERE p.credito_expira_em IS NULL AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.user_id AND r.role = 'master');

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  INSERT INTO public.profiles (user_id, company_name, credito_expira_em) VALUES (NEW.id, '', now() + interval '30 days');
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');
  RETURN NEW;
END $f$;

ALTER TABLE public.termos_aceitos ADD COLUMN IF NOT EXISTS user_agent text;
ALTER TABLE public.termos_aceitos ADD COLUMN IF NOT EXISTS acesso_pessoal boolean NOT NULL DEFAULT false;
-- IP e navegador vêm do próprio pedido (cabeçalhos do PostgREST), não do cliente: não dá para forjar a comprovação.
CREATE OR REPLACE FUNCTION public.termos_evidencia()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE h json;
BEGIN
  BEGIN h := current_setting('request.headers', true)::json; EXCEPTION WHEN others THEN h := NULL; END;
  NEW.ip := CASE WHEN h IS NULL THEN NULL ELSE nullif(btrim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), '') END;
  NEW.user_agent := CASE WHEN h IS NULL THEN NULL ELSE left(h->>'user-agent', 200) END;
  NEW.data_aceite := now();
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS trg_termos_evidencia ON public.termos_aceitos;
CREATE TRIGGER trg_termos_evidencia BEFORE INSERT ON public.termos_aceitos FOR EACH ROW EXECUTE FUNCTION public.termos_evidencia();


-- ===== 20260401000003_seguranca.sql =====
-- GestFin v3 · 3/3 · Correções de segurança (todas verificadas com testes de ataque no Postgres)

-- 1) Usuário "ativo" = não bloqueado e com dias de crédito. O MASTER nunca é bloqueado.
CREATE OR REPLACE FUNCTION public.user_is_active(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT CASE
    WHEN _uid IS NULL THEN false
    WHEN public.has_role(_uid, 'master') THEN true
    ELSE coalesce((SELECT p.ativo AND (p.credito_expira_em IS NULL OR p.credito_expira_em > now())
                   FROM public.profiles p WHERE p.user_id = _uid), false)
  END
$f$;

-- 2) Bloqueio de verdade no banco (antes só escondia a tela): usuário bloqueado ou sem crédito não lê nem grava nada.
--    Política RESTRICTIVE = vale em conjunto com todas as outras.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['transactions','categories','centros_custo','cartoes','orcamentos','contas_fixas',
                           'fatura_pagamentos','chat_messages','categoria_aprendizado'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Somente usuarios ativos" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Somente usuarios ativos" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated
                    USING ((SELECT public.user_is_active(auth.uid()))) WITH CHECK ((SELECT public.user_is_active(auth.uid())))', t);
    -- 3) Ninguém grava dados dentro de outra empresa (antes bastava user_id = o próprio id)
    EXECUTE format('DROP POLICY IF EXISTS "Escrita apenas na propria empresa (insert)" ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "Escrita apenas na propria empresa (update)" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Escrita apenas na propria empresa (insert)" ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated
                    WITH CHECK (empresa_id IS NULL OR public.has_role(auth.uid(),''master'') OR empresa_id = public.get_user_empresa_id(auth.uid()))', t);
    EXECUTE format('CREATE POLICY "Escrita apenas na propria empresa (update)" ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated
                    USING (true) WITH CHECK (empresa_id IS NULL OR public.has_role(auth.uid(),''master'') OR empresa_id = public.get_user_empresa_id(auth.uid()))', t);
  END LOOP;
END $$;

-- 4) Perfil: o usuário só edita o próprio nome da empresa. Não pode trocar empresa, grupo, bloqueio ou crédito.
CREATE OR REPLACE FUNCTION public.protect_profile_columns()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF coalesce(auth.role(), '') IN ('authenticated', 'anon') AND NOT public.has_role(auth.uid(), 'master') THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.empresa_id IS DISTINCT FROM OLD.empresa_id
       OR NEW.grupo_id IS DISTINCT FROM OLD.grupo_id OR NEW.ativo IS DISTINCT FROM OLD.ativo
       OR NEW.credito_expira_em IS DISTINCT FROM OLD.credito_expira_em OR NEW.credito_avisos IS DISTINCT FROM OLD.credito_avisos THEN
      RAISE EXCEPTION 'Alteração não permitida neste campo do perfil' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS trg_protect_profile ON public.profiles;
CREATE TRIGGER trg_protect_profile BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_profile_columns();

DROP POLICY IF EXISTS "Novo perfil sem empresa nem grupo" ON public.profiles;
CREATE POLICY "Novo perfil sem empresa nem grupo" ON public.profiles AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'master') OR (empresa_id IS NULL AND grupo_id IS NULL));

-- 5) Auditoria: ninguém insere registro direto (dava para forjar em nome de outra pessoa) e a função usa a identidade real.
DROP POLICY IF EXISTS "Users can insert own audit logs" ON public.audit_logs;
CREATE OR REPLACE FUNCTION public.log_audit(_user_id uuid, _empresa_id uuid, _acao text, _tabela text DEFAULT NULL,
                                            _registro_id uuid DEFAULT NULL, _detalhes jsonb DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_user uuid; v_emp uuid;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'master') THEN
    v_user := auth.uid(); v_emp := public.get_user_empresa_id(auth.uid());      -- identidade vem do login, não do cliente
  ELSE
    v_user := _user_id; v_emp := _empresa_id;
  END IF;
  IF v_emp IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.empresas WHERE id = v_emp) THEN v_emp := NULL; END IF;   -- evita erro de chave (uuid zerado)
  INSERT INTO public.audit_logs (user_id, empresa_id, acao, tabela_afetada, registro_id, detalhes)
  VALUES (v_user, v_emp, _acao, _tabela, _registro_id, _detalhes);
END $f$;

-- 6) Excluir um usuário não apaga mais os lançamentos/categorias da EMPRESA (ficam sem autor).
DO $$
DECLARE t text; c record;
BEGIN
  FOREACH t IN ARRAY ARRAY['transactions','categories','centros_custo'] LOOP
    FOR c IN SELECT conname FROM pg_constraint
             WHERE conrelid = ('public.' || t)::regclass AND contype = 'f' AND confrelid = 'auth.users'::regclass LOOP
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', t, c.conname);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN user_id DROP NOT NULL', t);
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL', t, t || '_user_id_fkey');
  END LOOP;
END $$;
