-- GestFin v3 · 2/3 · Recursos novos: palavras-chave das categorias, contas fixas, pagamentos de fatura,
-- lançamentos de ajuste, dias de crédito e comprovação do aceite dos termos.

-- ===== 1) Categorias: palavras-chave + remoção de duplicadas + proteção contra novas duplicadas =====
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS keywords text[] NOT NULL DEFAULT '{}';

-- renomeia a categoria antiga "Estudos" quando a oficial ainda não existe na mesma empresa
UPDATE public.categories c SET name = 'Educação/Esportes'
WHERE lower(c.name) = 'estudos' AND c.type = 'expense'
  AND NOT EXISTS (SELECT 1 FROM public.categories x WHERE x.id <> c.id AND x.type = c.type
                  AND coalesce(x.empresa_id::text, x.user_id::text) = coalesce(c.empresa_id::text, c.user_id::text)
                  AND lower(x.name) = 'educação/esportes');

-- junta duplicadas (mesmo dono + mesmo nome + mesmo tipo): mantém a mais antiga e move tudo para ela
CREATE TEMP TABLE _dup ON COMMIT DROP AS
SELECT id,
       first_value(id) OVER (PARTITION BY coalesce(empresa_id::text, user_id::text), lower(btrim(name)), type ORDER BY created_at, id) AS keep_id
FROM public.categories;
DELETE FROM _dup WHERE id = keep_id;
UPDATE public.transactions t SET category_id = d.keep_id FROM _dup d WHERE t.category_id = d.id;
UPDATE public.categoria_aprendizado a SET categoria_id = d.keep_id FROM _dup d WHERE a.categoria_id = d.id;
-- orçamento: se a mantida já tem limite, apaga o da duplicada; senão move
DELETE FROM public.orcamentos o USING _dup d
WHERE o.category_id = d.id AND EXISTS (SELECT 1 FROM public.orcamentos k WHERE k.category_id = d.keep_id);
UPDATE public.orcamentos o SET category_id = d.keep_id FROM _dup d WHERE o.category_id = d.id;
DELETE FROM public.categories c USING _dup d WHERE c.id = d.id;

CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_dono_nome_tipo
  ON public.categories (coalesce(empresa_id::text, user_id::text), lower(btrim(name)), type);

-- ===== 2) Lista oficial de categorias (com palavras-chave) =====
CREATE OR REPLACE FUNCTION public.default_categories_list()
RETURNS TABLE(name text, type text, icon text, keywords text[])
LANGUAGE sql IMMUTABLE SET search_path = public AS $f$
  SELECT * FROM (VALUES
      ('Alimentação', 'expense', '🍔', string_to_array('lanche, ifood, restaurante, padaria, almoço, janta, café, uber eats, pizzaria, mercado, lanchonete, marmita, coffee break, doces, salgados', ', ')),
      ('Aluguel', 'expense', '🏠', string_to_array('aluguel, locação, condomínio, imobiliária, caução, galpão, sala comercial, escritório', ', ')),
      ('Cartão de crédito', 'expense', '💵', string_to_array('fatura, visa, mastercard, amex, elo, itaucard, nubank, bradesco, parcelas', ', ')),
      ('Combustível', 'expense', '⛽', string_to_array('gasolina, etanol, diesel, posto, shell, ipiranga, br, abastecimento, gnv', ', ')),
      ('Educação/Esportes', 'expense', '🎓', string_to_array('curso, faculdade, udemy, hotmart, alura, mentoria, workshop, academia, crossfit, natação, futebol, treinamento, palestra, livros, judô, escola', ', ')),
      ('Encargos Trabalhistas', 'expense', '📑', string_to_array('fgts, inss, irrf, rescisão, decimo terceiro, 13º, férias, vale transporte, vt, vale refeição, vr, plano de saúde, seguro desemprego', ', ')),
      ('Energia', 'expense', '⚡', string_to_array('luz, energia, equatorial, enel, neoenergia, cemig, cpfl, eletropaulo', ', ')),
      ('Impostos', 'expense', '📋', string_to_array('das, simples nacional, mei, pis, cofins, icms, iss, iptu, ipva, irpj, tributos, taxa prefeitura, darf', ', ')),
      ('Internet/Telefone', 'expense', '📱', string_to_array('internet, wifi, claro, vivo, tim, oi, plano celular, telefone fixo, link dedicado', ', ')),
      ('Lazer', 'expense', '📁', string_to_array('cinema, netflix, spotify, bar, balada, show, viagem, hotel, airbnb, jogos, psn, steam, entretenimento', ', ')),
      ('Manutenção', 'expense', '🔧', string_to_array('reforma, conserto, pintura, encanador, eletricista, material de construção, ar condicionado, troca de lâmpada, reparo', ', ')),
      ('Marketing', 'expense', '📢', string_to_array('facebook ads, google ads, instagram ads, tráfego pago, agência, panfleteiro, designer, logo, branding, anúncio, propaganda, gráfica, cartaz', ', ')),
      ('Material de Escritório', 'expense', '📎', string_to_array('papel, caneta, caderno, grampeador, tinta impressora, folha sulfite, pasta, post-it, tesoura, impressões', ', ')),
      ('Outros Gastos', 'expense', '📦', string_to_array('imprevisto, taxa bancaria, juros, multa, anuidade, despesa geral, lixo, cartório, xerox', ', ')),
      ('Salários', 'expense', '💰', string_to_array('salário, folha de pagamento, adiantamento, comissão, pro-labore, pagamento funcionários, contracheque', ', ')),
      ('Serviços Terceirizados', 'expense', '🤝', string_to_array('consultor externo, freelancer, freela, motoboy, contabilidade, contador, advogado, honorários, segurança, faxineira, diarista, limpeza', ', ')),
      ('Software', 'expense', '💻', string_to_array('aws, cloud, chatgpt, canva, notion, asana, trello, rd station, crm, erp, hospedagem, domínio, go daddy, hostgator, slack, zoom', ', ')),
      ('Transporte', 'expense', '🚗', string_to_array('uber, 99, táxi, metrô, ônibus, passagem, pedágio, estacionamento, rodoviária, aeroporto', ', ')),
      ('Consultoria', 'revenue', '💼', string_to_array('consultoria, mentoria paga, assessoria, diagnóstico, auditoria, hora técnica, aconselhamento', ', ')),
      ('Outras Receitas', 'revenue', '💵', string_to_array('rendimento, pix recebido, estorno, reembolso, venda de ativo, doação, patrocínio', ', ')),
      ('Serviços', 'revenue', '🔧', string_to_array('prestação de serviço, mão de obra, contrato, mensalidade cliente, projeto, instalação, assistência técnica', ', ')),
      ('Vendas', 'revenue', '🛒', string_to_array('venda, produto, e-commerce, loja, pedido, faturamento, recebimento maquininha, venda balcão', ', ')),
      ('Água', 'expense', '💧', string_to_array('agua, saneamento, sabesp, copasa, sanepar, caesb', ', '))
  ) AS d(name, type, icon, keywords)
$f$;

CREATE OR REPLACE FUNCTION public.create_default_categories()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NEW.empresa_id IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.categories (user_id, empresa_id, name, type, icon, keywords)
  SELECT NEW.user_id, NEW.empresa_id, d.name, d.type, d.icon, d.keywords
  FROM public.default_categories_list() d
  WHERE NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.empresa_id = NEW.empresa_id
                    AND lower(btrim(c.name)) = lower(d.name) AND c.type = d.type)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $f$;

-- atualiza clientes existentes: preenche palavras-chave vazias e cria as categorias oficiais que faltam
UPDATE public.categories c SET keywords = d.keywords
FROM public.default_categories_list() d
WHERE c.keywords = '{}' AND lower(btrim(c.name)) = lower(d.name) AND c.type = d.type;

INSERT INTO public.categories (user_id, empresa_id, name, type, icon, keywords)
SELECT o.user_id, o.empresa_id, d.name, d.type, d.icon, d.keywords
FROM (SELECT DISTINCT ON (empresa_id) empresa_id, user_id FROM public.profiles WHERE empresa_id IS NOT NULL ORDER BY empresa_id, created_at) o
CROSS JOIN public.default_categories_list() d
WHERE NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.empresa_id = o.empresa_id
                  AND lower(btrim(c.name)) = lower(d.name) AND c.type = d.type)
ON CONFLICT DO NOTHING;

-- ===== 3) Contas fixas (mensais) =====
CREATE TABLE IF NOT EXISTS public.contas_fixas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE CASCADE,
  nome text NOT NULL,
  valor_previsto numeric NOT NULL DEFAULT 0 CHECK (valor_previsto >= 0),
  dia_vencimento int NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  palavras text[] NOT NULL DEFAULT '{}',
  cartao_id uuid REFERENCES public.cartoes(id) ON DELETE SET NULL,
  auto_cartao boolean NOT NULL DEFAULT false,
  desde date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo')::date),
  pular text[] NOT NULL DEFAULT '{}',
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.contas_fixas ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX IF NOT EXISTS uq_contas_fixas_dono_nome
  ON public.contas_fixas (coalesce(empresa_id::text, user_id::text), lower(btrim(nome)));

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS competencia text,                 -- 'AAAA-MM' da conta fixa paga
  ADD COLUMN IF NOT EXISTS conta_fixa_id uuid REFERENCES public.contas_fixas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ajuste_tipo text CHECK (ajuste_tipo IN ('juros','tarifa','esquecida','outro'));
CREATE UNIQUE INDEX IF NOT EXISTS uq_tx_conta_fixa_competencia
  ON public.transactions (conta_fixa_id, competencia) WHERE conta_fixa_id IS NOT NULL AND ajuste_tipo IS NULL;

-- ===== 4) Pagamentos de fatura (parciais ou totais) =====
CREATE TABLE IF NOT EXISTS public.fatura_pagamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cartao_id uuid NOT NULL REFERENCES public.cartoes(id) ON DELETE CASCADE,
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  fatura_ref text NOT NULL CHECK (fatura_ref ~ '^[0-9]{4}-[0-9]{2}$'),   -- mês do fechamento da fatura
  valor numeric NOT NULL CHECK (valor > 0),
  pago_em date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo')::date),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.fatura_pagamentos ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_fatura_pag_cartao ON public.fatura_pagamentos(cartao_id, fatura_ref);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['contas_fixas','fatura_pagamentos'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Master manage %1$s" ON public.%1$s', t);
    EXECUTE format('DROP POLICY IF EXISTS "Own %1$s" ON public.%1$s', t);
    EXECUTE format('DROP POLICY IF EXISTS "Empresa manage %1$s" ON public.%1$s', t);
    EXECUTE format('DROP POLICY IF EXISTS "Diretor view %1$s" ON public.%1$s', t);
    EXECUTE format($p$CREATE POLICY "Master manage %1$s" ON public.%1$s FOR ALL TO authenticated USING (public.has_role(auth.uid(),'master')) WITH CHECK (public.has_role(auth.uid(),'master'))$p$, t);
    EXECUTE format($p$CREATE POLICY "Own %1$s" ON public.%1$s FOR ALL TO authenticated USING (auth.uid()=user_id AND empresa_id IS NULL) WITH CHECK (auth.uid()=user_id AND empresa_id IS NULL)$p$, t);
    -- quem lança no chat (admin/operador) também marca contas e pagamentos
    EXECUTE format($p$CREATE POLICY "Empresa manage %1$s" ON public.%1$s FOR ALL TO authenticated USING (empresa_id = public.get_user_empresa_id(auth.uid()) AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'operador'))) WITH CHECK (empresa_id = public.get_user_empresa_id(auth.uid()) AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'operador')))$p$, t);
    EXECUTE format($p$CREATE POLICY "Diretor view %1$s" ON public.%1$s FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'diretor') AND empresa_id IN (SELECT public.get_diretor_empresa_ids(auth.uid())))$p$, t);
  END LOOP;
END $$;

-- ===== 5) Gera, sem duplicar, as contas fixas cobradas no cartão (pode ser chamada por qualquer aparelho) =====
CREATE OR REPLACE FUNCTION public.gerar_contas_fixas()
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $f$
DECLARE
  r record; m date; v_data date; v_comp text; n int := 0;
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_emp uuid := public.get_user_empresa_id(auth.uid());
BEGIN
  FOR r IN SELECT * FROM public.contas_fixas
           WHERE ativo AND auto_cartao AND cartao_id IS NOT NULL AND valor_previsto > 0
             AND ((v_emp IS NOT NULL AND empresa_id = v_emp) OR (v_emp IS NULL AND empresa_id IS NULL AND user_id = auth.uid()))
  LOOP
    m := date_trunc('month', r.desde)::date;
    WHILE m <= date_trunc('month', v_hoje)::date LOOP
      v_comp := to_char(m, 'YYYY-MM');
      v_data := m + (least(r.dia_vencimento, extract(day FROM (m + interval '1 month - 1 day'))::int) - 1);
      IF v_data <= v_hoje AND NOT (v_comp = ANY (r.pular)) THEN
        INSERT INTO public.transactions (user_id, empresa_id, type, amount, description, transaction_date, category_id,
                                         forma_pagamento, cartao_id, conta_fixa_id, competencia)
        VALUES (auth.uid(), r.empresa_id, 'expense', r.valor_previsto, r.nome, v_data, r.category_id,
                'credito', r.cartao_id, r.id, v_comp)
        ON CONFLICT DO NOTHING;
        IF FOUND THEN n := n + 1; END IF;
      END IF;
      m := (m + interval '1 month')::date;
    END LOOP;
  END LOOP;
  RETURN n;
END $f$;

-- ===== 6) Dias de crédito por login (30 dias) e comprovação do aceite dos termos =====
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS credito_expira_em timestamptz,
  ADD COLUMN IF NOT EXISTS credito_avisos jsonb NOT NULL DEFAULT '{}'::jsonb;
UPDATE public.profiles p SET credito_expira_em = now() + interval '30 days'
WHERE p.credito_expira_em IS NULL AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.user_id AND r.role = 'master');

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  INSERT INTO public.profiles (user_id, company_name, credito_expira_em) VALUES (NEW.id, '', now() + interval '30 days');
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');
  RETURN NEW;
END $f$;

ALTER TABLE public.termos_aceitos ADD COLUMN IF NOT EXISTS user_agent text;
ALTER TABLE public.termos_aceitos ADD COLUMN IF NOT EXISTS acesso_pessoal boolean NOT NULL DEFAULT false;
-- IP e navegador vêm do próprio pedido (cabeçalhos do PostgREST), não do cliente: não dá para forjar a comprovação.
CREATE OR REPLACE FUNCTION public.termos_evidencia()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE h json;
BEGIN
  BEGIN h := current_setting('request.headers', true)::json; EXCEPTION WHEN others THEN h := NULL; END;
  NEW.ip := CASE WHEN h IS NULL THEN NULL ELSE nullif(btrim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), '') END;
  NEW.user_agent := CASE WHEN h IS NULL THEN NULL ELSE left(h->>'user-agent', 200) END;
  NEW.data_aceite := now();
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS trg_termos_evidencia ON public.termos_aceitos;
CREATE TRIGGER trg_termos_evidencia BEFORE INSERT ON public.termos_aceitos FOR EACH ROW EXECUTE FUNCTION public.termos_evidencia();
