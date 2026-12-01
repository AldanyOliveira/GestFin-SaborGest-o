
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
