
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
