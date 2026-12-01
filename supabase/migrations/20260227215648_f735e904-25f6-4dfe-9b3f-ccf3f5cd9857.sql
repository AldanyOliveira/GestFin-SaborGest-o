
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
