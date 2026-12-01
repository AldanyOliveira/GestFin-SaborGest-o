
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
