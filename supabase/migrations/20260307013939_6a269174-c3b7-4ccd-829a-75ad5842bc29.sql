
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
