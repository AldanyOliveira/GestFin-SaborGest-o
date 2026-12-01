# GestFin v3 — Como publicar (GitHub → Supabase → Vercel)

Ordem recomendada: **1) Supabase** (banco) → **2) GitHub** (código) → **3) Vercel** (site) → **4) Ajustes finais**.
Tempo estimado: 40 a 60 minutos. Tudo no plano gratuito para testes (a Vercel gratuita é só para uso não comercial; para cobrar clientes use o plano Pro).

---
## 1) Supabase (banco de dados e login)

1. Entre em **supabase.com** → **New project**. Nome `gestfin`, região **South America (São Paulo)**, defina e **guarde** a senha do banco.
2. Quando o projeto abrir, vá em **Project Settings → API** e anote:
   - **Project URL** (ex.: `https://abcd1234.supabase.co`) e o **Reference ID** (`abcd1234`)
   - **anon / publishable key** (chave pública)
   - **service_role key** (secreta: só será usada no servidor da Vercel)
3. **Criar as tabelas:** **SQL Editor → New query**. Abra o arquivo `supabase/ALL_IN_ONE.sql`, copie tudo, cole e clique **Run**. Deve terminar com “Success”.
   - *Se você já usa o banco do Lovable:* rode **somente** os 3 arquivos `supabase/migrations/202604*.sql`, nesta ordem (testado: preserva os dados e remove categorias duplicadas).
4. **Publicar as funções do servidor** (precisa do Node instalado). No computador, dentro da pasta do projeto:
   ```
   npm install
   npx supabase login
   npx supabase link --project-ref SEU_REFERENCE_ID
   npx supabase functions deploy
   npx supabase secrets set SITE_URL=https://SEU-APP.vercel.app
   ```
   (o `SITE_URL` pode ser ajustado depois que a Vercel gerar o endereço). Isso publica `chat-financial`, `create-user`, `list-users`, `manage-user` e `delete-user`.
5. **Autenticação → URL Configuration:** *Site URL* = endereço da Vercel; em *Redirect URLs* adicione `https://SEU-APP.vercel.app/**` e `http://localhost:8080/**`.
6. **Autenticação → Emails/SMTP:** o e-mail padrão do Supabase tem limite baixo. Para convidar usuários com segurança configure **SMTP próprio** (por exemplo o do Resend, com o domínio `saborgestao.com.br`).

## 2) GitHub (guardar o código)

1. Em **github.com → New repository**, nome `gestfin`, **Private**.
2. No computador, dentro da pasta do projeto (a pasta `node_modules` **não** sobe, o `.gitignore` já cuida disso):
   ```
   git init
   git add .
   git commit -m "GestFin v3"
   git branch -M main
   git remote add origin https://github.com/SEU_USUARIO/gestfin.git
   git push -u origin main
   ```
   (Sem Git? Em `Add file → Upload files` arraste o **conteúdo** da pasta, exceto `node_modules`.)
3. **Nunca** suba o arquivo `.env` nem a `service_role key` para o GitHub.

## 3) Vercel (o site)

1. **vercel.com → Add New → Project →** escolha o repositório `gestfin` → **Framework Preset: Vite** (detectado sozinho).
2. Em **Environment Variables**, cadastre (marque Production, Preview e Development):
   | Nome | Valor |
   |---|---|
   | `VITE_SUPABASE_URL` | Project URL do passo 1.2 |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | anon/publishable key |
   | `VITE_SUPABASE_PROJECT_ID` | Reference ID |
   | `VITE_COMPANY_NAME`, `VITE_COMPANY_CNPJ`, `VITE_COMPANY_CITY`, `VITE_CONTACT_EMAIL`, `VITE_COMPANY_PHONE` | dados que aparecem nos Termos de Uso (opcionais) |
3. Clique **Deploy**. Ao terminar, abra o endereço `https://….vercel.app`.
4. **Node.js:** em *Settings → General → Node.js Version* deixe **26.x** (o `package.json` já pede 26.x).
5. **Aviso de crédito por e-mail** (opcional, recomendado): em *Settings → Environment Variables* cadastre, **sem** o prefixo `VITE_`:
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET` (texto aleatório com 32+ caracteres), `RESEND_API_KEY`, `MAIL_FROM` (`GestFin <aviso@saborgestao.com.br>`), `APP_URL`, `SUPPORT_CONTACT`, `COMPANY_NAME`, `COMPANY_PHONE`. Depois: **Deployments → ⋯ → Redeploy**.
   A rotina roda todo dia às 08:00 (Brasília): avisa quando restam 5 dias e quando o crédito acaba (uma vez cada). Resend: verifique o domínio `saborgestao.com.br` (registros DNS no Registro.br).
6. **Domínio:** *Settings → Domains →* `gestfin.saborgestao.com.br`; no Registro.br crie o registro **CNAME** que a Vercel mostrar. Depois troque o *Site URL* do Supabase e o secret `SITE_URL` para o endereço final.

## 4) Administrador MASTER (aldany@saborgestao.com.br)

1. No site, **Criar conta** com `aldany@saborgestao.com.br` e uma senha forte (ou Supabase → Authentication → Users → Add user).
2. No Supabase → SQL Editor, rode `supabase/seed_master.sql`. Pronto: esse login vira MASTER.
3. Entre no site. No menu aparecem **Usuários, Empresas, Grupos, Auditoria**. Em **Usuários** você vê e-mails, função, **dias de crédito (30→0)**, termos aceitos, e pode **bloquear/desbloquear** (inadimplência), **+30d** e redefinir funções.
4. Fluxo de cliente: Empresas → cadastre a empresa → Usuários → **Novo usuário** (convite por e-mail) → atribua a função (admin/operador). No primeiro acesso o cliente vê a **tela de Termos de Uso** (duas confirmações) e só então usa o sistema.

## 5) Teste de aceitação (faça nesta ordem)

- [ ] Login do master e do cliente em **dois aparelhos** diferentes: mesmos dados.
- [ ] Chat: `despesa 14,97 mercado` → registra em Alimentação.
- [ ] Chat: `recebi 1200 do cliente João` → receita de R$ 1.200,00 (não R$ 120).
- [ ] Chat: `lux 150` → pergunta se vincula a Energia; responda `sim`; repita `lux 160` (sem pergunta).
- [ ] Cartões: cadastre cartão (virada dia 8, vence 15); no chat `notebook 3000 em 10x no itaú` → 10 parcelas mês a mês.
- [ ] Cartões → **Pagar fatura** com valor maior que o lançado → pergunta o que foi acrescentado; DRE mostra “Cartão de crédito”.
- [ ] Contas fixas: crie “Provedor em nuvem 9,99” cobrado no cartão → aparece todo mês sozinha.
- [ ] Dashboard/DRE/Orçamentos: troque mês e ano; “Ano inteiro” funciona; Orçamentos mostra % e gráfico.
- [ ] Master bloqueia um cliente → o cliente é desconectado e **não consegue mais ler dados** (nem pela API).
- [ ] DRE → **Exportar PDF**.

## 6) Problemas comuns

| Sintoma | Causa / solução |
|---|---|
| Tela de login mas “Invalid API key” | `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` errados na Vercel. Corrija e faça Redeploy. |
| Chat responde “Erro ao processar” | Funções não publicadas (passo 1.4) ou migrações não rodadas. Veja *Supabase → Edge Functions → Logs*. |
| `relation "cartoes" does not exist` | Rodou só as migrações antigas. Rode `ALL_IN_ONE.sql` ou os 3 arquivos `202604*`. |
| Convite de usuário não chega | Falta SMTP próprio (passo 1.6) ou `SITE_URL` não definido. |
| Link do convite abre “localhost” | Ajuste *Site URL* e *Redirect URLs* no Supabase (passo 1.5). |
| Cliente cai direto no login com “bloqueado”/“crédito esgotado” | Esperado. O master reativa em Usuários (+30d / desbloquear). |
