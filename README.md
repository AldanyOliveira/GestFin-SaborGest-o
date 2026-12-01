# GestFin v3 — gestão financeira por chat (SaborGestão)

React + Vite + Supabase (banco, login e funções) publicado na Vercel.

**Comece por aqui**
1. `docs/GUIA-PUBLICAR.md` — passo a passo: Supabase → GitHub → Vercel (e o usuário MASTER).
2. `docs/RELATORIO-ERROS-E-COMPARACAO.md` — erros encontrados no código do Lovable, correções e comparação com as outras versões.

**Pastas**
- `src/` telas e regras · `supabase/migrations/` banco (22 migrações; `supabase/ALL_IN_ONE.sql` junta tudo) · `supabase/functions/` funções do servidor (chat, usuários)
- `api/credit-notices.js` aviso de crédito por e-mail (Vercel Cron) · `tests-banco/` testes de segurança do banco

**Comandos** `npm install` · `npm run dev` · `npm test` (307 testes) · `npm run build`
Teste do banco (opcional): `npm i --no-save @electric-sql/pglite` e `node tests-banco/verify.mjs`

---
## Documentação original do projeto

# Finance Chat

Se considere um expert em tecnologia da informação e software.
Crie um aplicativo com integração no WhatsApp para despesas e receita.
Para que possa passar as informações de despesas e receita em tempo real e com Demonstrativo de resultado em cada atualização.
De relatórios atualizados a cada solicitação por meio de voz.
Nessa solicitação passe um relatório em gráfico para mostrar quais gastos mais relevantes e quais os valores atualizados. 
está uma proposta técnica completa, com visão de arquitetura, funcionalidades, integrações e tecnologias, para um aplicativo de controle de despesas e receitas integrado ao WhatsApp, com atualização em tempo real, DRE automático, relatórios por voz e gráficos sob demanda.
Crie um MVP 
Simule e faça testes com exemplos reais de conversa via WhatsApp pelo número 47) 99281-7412

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://gestfinsaborgestao.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/ae3bb87f-3810-453e-b66e-1858c77d5508).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
 
