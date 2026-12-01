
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
