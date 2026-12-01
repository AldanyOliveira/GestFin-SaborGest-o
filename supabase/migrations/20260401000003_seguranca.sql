-- GestFin v3 · 3/3 · Correções de segurança (todas verificadas com testes de ataque no Postgres)

-- 1) Usuário "ativo" = não bloqueado e com dias de crédito. O MASTER nunca é bloqueado.
CREATE OR REPLACE FUNCTION public.user_is_active(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT CASE
    WHEN _uid IS NULL THEN false
    WHEN public.has_role(_uid, 'master') THEN true
    ELSE coalesce((SELECT p.ativo AND (p.credito_expira_em IS NULL OR p.credito_expira_em > now())
                   FROM public.profiles p WHERE p.user_id = _uid), false)
  END
$f$;

-- 2) Bloqueio de verdade no banco (antes só escondia a tela): usuário bloqueado ou sem crédito não lê nem grava nada.
--    Política RESTRICTIVE = vale em conjunto com todas as outras.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['transactions','categories','centros_custo','cartoes','orcamentos','contas_fixas',
                           'fatura_pagamentos','chat_messages','categoria_aprendizado'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Somente usuarios ativos" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Somente usuarios ativos" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated
                    USING ((SELECT public.user_is_active(auth.uid()))) WITH CHECK ((SELECT public.user_is_active(auth.uid())))', t);
    -- 3) Ninguém grava dados dentro de outra empresa (antes bastava user_id = o próprio id)
    EXECUTE format('DROP POLICY IF EXISTS "Escrita apenas na propria empresa (insert)" ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "Escrita apenas na propria empresa (update)" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Escrita apenas na propria empresa (insert)" ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated
                    WITH CHECK (empresa_id IS NULL OR public.has_role(auth.uid(),''master'') OR empresa_id = public.get_user_empresa_id(auth.uid()))', t);
    EXECUTE format('CREATE POLICY "Escrita apenas na propria empresa (update)" ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated
                    USING (true) WITH CHECK (empresa_id IS NULL OR public.has_role(auth.uid(),''master'') OR empresa_id = public.get_user_empresa_id(auth.uid()))', t);
  END LOOP;
END $$;

-- 4) Perfil: o usuário só edita o próprio nome da empresa. Não pode trocar empresa, grupo, bloqueio ou crédito.
CREATE OR REPLACE FUNCTION public.protect_profile_columns()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF coalesce(auth.role(), '') IN ('authenticated', 'anon') AND NOT public.has_role(auth.uid(), 'master') THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.empresa_id IS DISTINCT FROM OLD.empresa_id
       OR NEW.grupo_id IS DISTINCT FROM OLD.grupo_id OR NEW.ativo IS DISTINCT FROM OLD.ativo
       OR NEW.credito_expira_em IS DISTINCT FROM OLD.credito_expira_em OR NEW.credito_avisos IS DISTINCT FROM OLD.credito_avisos THEN
      RAISE EXCEPTION 'Alteração não permitida neste campo do perfil' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS trg_protect_profile ON public.profiles;
CREATE TRIGGER trg_protect_profile BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_profile_columns();

DROP POLICY IF EXISTS "Novo perfil sem empresa nem grupo" ON public.profiles;
CREATE POLICY "Novo perfil sem empresa nem grupo" ON public.profiles AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'master') OR (empresa_id IS NULL AND grupo_id IS NULL));

-- 5) Auditoria: ninguém insere registro direto (dava para forjar em nome de outra pessoa) e a função usa a identidade real.
DROP POLICY IF EXISTS "Users can insert own audit logs" ON public.audit_logs;
CREATE OR REPLACE FUNCTION public.log_audit(_user_id uuid, _empresa_id uuid, _acao text, _tabela text DEFAULT NULL,
                                            _registro_id uuid DEFAULT NULL, _detalhes jsonb DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_user uuid; v_emp uuid;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'master') THEN
    v_user := auth.uid(); v_emp := public.get_user_empresa_id(auth.uid());      -- identidade vem do login, não do cliente
  ELSE
    v_user := _user_id; v_emp := _empresa_id;
  END IF;
  IF v_emp IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.empresas WHERE id = v_emp) THEN v_emp := NULL; END IF;   -- evita erro de chave (uuid zerado)
  INSERT INTO public.audit_logs (user_id, empresa_id, acao, tabela_afetada, registro_id, detalhes)
  VALUES (v_user, v_emp, _acao, _tabela, _registro_id, _detalhes);
END $f$;

-- 6) Excluir um usuário não apaga mais os lançamentos/categorias da EMPRESA (ficam sem autor).
DO $$
DECLARE t text; c record;
BEGIN
  FOREACH t IN ARRAY ARRAY['transactions','categories','centros_custo'] LOOP
    FOR c IN SELECT conname FROM pg_constraint
             WHERE conrelid = ('public.' || t)::regclass AND contype = 'f' AND confrelid = 'auth.users'::regclass LOOP
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', t, c.conname);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN user_id DROP NOT NULL', t);
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL', t, t || '_user_id_fkey');
  END LOOP;
END $$;
