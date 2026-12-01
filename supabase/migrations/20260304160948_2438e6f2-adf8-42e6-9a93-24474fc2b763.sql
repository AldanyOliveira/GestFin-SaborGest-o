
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
