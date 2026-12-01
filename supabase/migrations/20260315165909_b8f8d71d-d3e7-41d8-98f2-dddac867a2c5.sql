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