

# 💰 FinChat - Controle Financeiro com Chat Inteligente

## Visão Geral
App web de controle financeiro para pequena empresa, com interface de chat estilo WhatsApp onde o usuário registra despesas e receitas via mensagens de texto. O sistema interpreta as mensagens com IA, categoriza automaticamente e gera DRE e relatórios visuais em tempo real. Relatórios podem ser ouvidos por voz.

---

## 🎯 Funcionalidades do MVP

### 1. Autenticação & Configuração
- Login com email/senha para a empresa
- Tela de configuração de categorias personalizáveis (ex: Alimentação, Transporte, Salários, Vendas, Serviços)

### 2. Chat Financeiro (estilo WhatsApp)
- Interface de chat com visual familiar do WhatsApp (balões de mensagem, timestamps)
- O usuário digita mensagens naturais como:
  - *"Paguei R$350 de energia elétrica"*
  - *"Recebi R$5.000 do cliente João"*
  - *"Gastei R$120 no almoço de equipe"*
- A IA interpreta a mensagem, extrai: valor, tipo (despesa/receita), categoria e descrição
- Responde confirmando o registro e mostrando saldo atualizado
- Comandos especiais: *"Mostre o DRE"*, *"Relatório do mês"*, *"Quais meus maiores gastos?"*

### 3. Dashboard Financeiro
- Resumo visual com cards: Receita Total, Despesa Total, Resultado (Lucro/Prejuízo)
- Gráfico de pizza mostrando distribuição de gastos por categoria
- Gráfico de barras comparando receitas vs despesas por mês
- Top 5 maiores despesas do período

### 4. DRE (Demonstrativo de Resultado)
- DRE simplificado gerado automaticamente a cada novo lançamento
- Estrutura: Receitas → (-) Despesas por categoria → (=) Resultado
- Filtro por período (mês, trimestre, ano)
- Atualização em tempo real ao registrar nova transação

### 5. Relatórios por Voz 🔊
- Botão "Ouvir Relatório" no dashboard e no chat
- A IA gera um resumo em texto e converte para áudio
- Exemplo: *"Seu resultado do mês de fevereiro: receita total de R$15.000, despesas de R$12.300, lucro de R$2.700. Os maiores gastos foram: folha de pagamento com R$6.000 e aluguel com R$3.500."*

### 6. Gestão de Categorias
- Tela para criar, editar e excluir categorias de despesas e receitas
- Categorias padrão pré-configuradas na primeira utilização

---

## 🏗️ Arquitetura Técnica

- **Frontend**: React + Tailwind CSS + Recharts (gráficos)
- **Backend**: Lovable Cloud (Supabase) - banco de dados, autenticação, edge functions
- **IA para interpretação**: Lovable AI (Gemini) para processar mensagens do chat e extrair dados financeiros
- **Voz**: ElevenLabs Text-to-Speech para narrar relatórios

---

## 📱 Telas do App

1. **Login** - Tela de autenticação
2. **Chat** - Interface principal estilo WhatsApp
3. **Dashboard** - Gráficos e resumo financeiro
4. **DRE** - Demonstrativo de resultado detalhado
5. **Categorias** - Gestão de categorias personalizáveis

---

## ⚠️ Nota sobre WhatsApp
O MVP usa um chat simulado dentro do app web (visual do WhatsApp). A integração real com WhatsApp Business API pode ser adicionada em fase futura, requerendo conta Meta Business verificada e custos por mensagem.

