# GestFin — o que encontrei no código do Lovable, o que corrigi e como se compara

Código analisado: 144 arquivos (React + Vite + Supabase), 19 migrações, 5 funções do servidor.
Como verifiquei: instalei o projeto, rodei as migrações em um Postgres de teste, **simulei ataques** contra o banco antigo e o novo, e escrevi **307 testes automáticos** (303 de regras/telas + 4 de tela com banco simulado). O que **não** pude testar aqui: o Supabase e a Vercel reais (rede bloqueada), então o teste final é o checklist do `GUIA-PUBLICAR.md`.

## A) Por que você não conseguia atualizar/publicar fora do Lovable

| # | Problema | Efeito | Correção v3 |
|---|---|---|---|
| 1 | As tabelas **cartoes**, **orcamentos** e **faturas_pagas** só existem na pasta `drizzle/`, que usa `LOVABLE_DB_MIGRATION_URL` (só existe no Lovable). A pasta `supabase/migrations` não as cria. | Em um Supabase novo as telas Cartões/Orçamentos e o chat quebram (“relation does not exist”). | Migração `20260401000001_tabelas_faltantes.sql` (idempotente: serve para banco novo e para o atual). |
| 2 | O chat usa `ai.gateway.lovable.dev` + `LOVABLE_API_KEY`. | Fora do Lovable essa chave não existe → o chat responde “erro”. | Chat reescrito **sem IA externa**: regras determinísticas, grátis, rápidas e testadas (33 + 19 testes). |
| 3 | `create-user` com link fixo `gestfinsaborgestao.lovable.app`. | Convites levam ao site antigo. | Usa o secret `SITE_URL`. |
| 4 | `delete-user` apaga em `faturas_pagas` e apaga lançamentos da **empresa** do usuário excluído. | Erro ao excluir e perda de dados. | Só apaga dados pessoais; dados da empresa ficam sem autor. |
| 5 | `config.toml` com `project_id` do Lovable; `.env.example` com chaves do projeto Lovable; `verify_jwt` inconsistente. | Deploy no projeto errado / erro 401 com chaves novas. | Placeholders, `verify_jwt=false` em todas (cada função já valida o login). |
| 6 | Node 20 desatualizado no `package.json`. | Aviso/erro da Vercel. | `engines: node 26.x`. |

## B) Falhas de **segurança** (provadas por teste de ataque no banco original)

| # | Falha | Prova no banco original | v3 |
|---|---|---|---|
| 7 | Qualquer usuário podia **trocar a própria empresa** (`profiles` UPDATE sem limite de colunas). | Operador da Empresa 1 mudou para a Empresa 2 e **leu os lançamentos dela** (“SEGREDO da Empresa 2”). | Gatilho bloqueia empresa, grupo, bloqueio e crédito. **Bloqueado.** |
| 8 | Usuário gravava lançamentos/categorias **dentro de outra empresa** (a política só olhava `user_id`). | Insert na Empresa 2 permitido. | Política restritiva por empresa. **Bloqueado.** |
| 9 | **Bloqueio só visual**: usuário bloqueado continuava lendo o banco; também podia se desbloquear (`ativo=true`). | Leitura permitida; update permitido. | Bloqueio no banco para todas as tabelas (+ banimento do login). **Bloqueado.** |
| 10 | `manage-user`: um admin/diretor podia **rebaixar o MASTER** e mexer em usuários de outras lojas; admin sem empresa passava na checagem. | Verificação de código (sem checar o alvo). | Alvo protegido e dentro do escopo. |
| 11 | **Auditoria falhava**: o log do master/diretor usava um UUID zerado que viola a chave estrangeira. Também dava para inserir log direto. | Insert direto bloqueado por acaso; log do master perdido. | `log_audit` usa a identidade real e nunca falha por FK. |
| 12 | **Desbloquear rebaixava** admin/diretor para operador. | Código. | Função preservada. |

## C) Erros de cálculo e de dados

| # | Erro | Efeito | v3 |
|---|---|---|---|
| 13 | Consultas com fim de mês `-31`. | Em abril, junho, setembro, novembro e fevereiro o Postgres recusa a data: **orçamentos e alertas ficam zerados**. | Fim do mês correto (28/29/30/31). |
| 14 | Datas com `toISOString()` (UTC) na função e nas telas. | Lançamento depois das 21h de Brasília vai para **o dia seguinte** (e pode virar outro mês). | Data sempre no fuso de São Paulo. |
| 15 | Dashboard sem data final. | **Parcelas de meses futuros** entravam no mês atual. | Período com início e fim + seletor de mês/ano. |
| 16 | Limite de 1000 linhas do Supabase. | Dashboard, DRE e orçamentos somavam só uma parte. | Leitura paginada. |
| 17 | Fatura por mês-calendário, **ignorando o dia de fechamento** (só valia nas parcelas). “Fatura paga” zerava o mês inteiro e as compras novas sumiam. | Faturas erradas. | Fatura pela virada; pagamentos parciais e totais; ajustes (juros/tarifas). |
| 18 | Chat lia só os 200 lançamentos **mais antigos** (ordem crescente + limite). | Totais do chat desatualizados. | Totais calculados no banco, paginados. |
| 19 | **282 categorias**, muitas duplicadas (visto no vídeo); sem coluna de palavras-chave (as regras e os testes existiam, mas nada as usava). | Relatórios e orçamentos quebrados. | Duplicadas unidas, índice único, palavras-chave por categoria, lista oficial. |
| 20 | Valores como `1200` lidos como `120` (padrão numérico aceito só 3 dígitos antes do separador). | Valor errado. | Corrigido e testado. |

## D) Comparação de versões

| Recurso | Lovable (original) | Protótipo HTML (feito aqui) | **GestFin v3** |
|---|---|---|---|
| Banco / login em vários aparelhos | Supabase | Local ou Upstash | **Supabase (Postgres + Auth)** |
| Chat sem dependência externa | ❌ (Lovable AI) | ✅ | ✅ |
| Categorias com palavras-chave, plural e vínculo de erro de digitação (lux→luz) | ❌ | ✅ | ✅ |
| Reclassificar lançamentos ao editar categoria | ❌ | ✅ | ✅ |
| Cartão: fatura pela virada, vencimento | parcial | ✅ | ✅ |
| Parcelamento (3x, 10x de 300) | ✅ (data errada após virada) | ✅ | ✅ |
| Pagar fatura parcial + ajustes (juros/tarifa/esquecida) | ❌ | ✅ | ✅ (chat e tela) |
| DRE com total dos cartões | ❌ | ✅ | ✅ |
| Contas fixas mensais (paga/pendente, lançamento automático no cartão) | ❌ | ✅ | ✅ |
| Mês/ano no Dashboard, Orçamentos e DRE | só DRE | ✅ | ✅ |
| Orçamentos com gráfico e limites editáveis | básico | ✅ | ✅ |
| DRE em PDF | ✅ | ✅ | ✅ |
| Termos de uso profissionais, 2 confirmações, comprovação | texto simples v1 | ✅ | ✅ (v2.0, IP/navegador gravados pelo banco) |
| 30 dias de crédito por login + aviso por e-mail (5 dias) | ❌ | ✅ | ✅ (cron na Vercel) |
| Painel master: e-mails, ativos/inativos, crédito, bloquear | parcial | ✅ | ✅ (tela Usuários) |
| Bloqueio de verdade (no banco) | ❌ | ✅ | ✅ |
| Multiempresa, grupos, diretores, centros de custo, auditoria, voz, PWA | ✅ | ❌ | ✅ (mantidos) |
| Testes automáticos | 241 (só regras) | — | **307** + 40 verificações de banco |

## E) O que ainda é limite (seja transparente com o cliente)
- Cobrança automática (Paddle/Stripe) continua no roadmap; hoje o crédito é renovado pelo master (+30d).
- O WhatsApp real depende da API oficial da Meta (não incluída).
- Termos de uso: texto-base; **peça revisão de um advogado**. Preencha CNPJ e foro nas variáveis `VITE_COMPANY_*`.
- Pagamentos de fatura antigos (tabela `faturas_pagas`) não são migrados para a nova tabela de pagamentos.
