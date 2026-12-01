-- Executar UMA vez, depois de criar a conta aldany@saborgestao.com.br pela tela de cadastro do app
-- (ou em Supabase → Authentication → Users → Add user).
-- Torna esse login o administrador MASTER (sem bloqueio e sem limite de crédito).
DO $$
DECLARE v_id uuid;
BEGIN
  SELECT id INTO v_id FROM auth.users WHERE lower(email) = 'aldany@saborgestao.com.br';
  IF v_id IS NULL THEN RAISE EXCEPTION 'Crie primeiro a conta aldany@saborgestao.com.br (cadastro no app ou Authentication → Add user).'; END IF;
  DELETE FROM public.user_roles WHERE user_id = v_id;
  INSERT INTO public.user_roles (user_id, role) VALUES (v_id, 'master');
  UPDATE public.profiles SET ativo = true, credito_expira_em = NULL WHERE user_id = v_id;
  RAISE NOTICE 'MASTER definido: %', v_id;
END $$;
