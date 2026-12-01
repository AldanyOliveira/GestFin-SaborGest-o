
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
