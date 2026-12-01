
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
