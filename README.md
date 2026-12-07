# Santuário Senhor do Bonfim — Gestão de Carnês

Sistema web completo de tesouraria e prestação de contas para a **Campanha para Energia Solar e Refrigeração** do **Santuário Senhor do Bonfim** (*Alto do Cruzeiro - Feira - BA*).

## Funcionalidades principais

- **Resumo Geral e Painel Público de Transparência (`?publico=1`):** termômetro da meta, totais Pix vs. Dinheiro, aderência às 12 parcelas e chave Pix oficial sem expor dados pessoais.
- **Assembleia (Dashboards Dinâmicos):** painel dedicado para projeção em assembleias com filtros por origem/parcela, gráfico combinado mensal + linha acumulada vs. meta, gráfico rosca interativo, distribuição por faixa (R$ 30, 50, 100, 150+), simulador ao vivo ("E se vendermos mais carnês?") e síntese pronta para leitura.
- **Controle dos Carnês (`001` a `100`+):** edição cadastral, histórico por carnê, lembrete via WhatsApp e baixa rápida de parcelas com comprovante.
- **Extra-Carnê e Despesas:** registro de caixinha, QR Code, doações diretas e saídas da obra com conciliação da tesouraria.
- **Importação/Exportação Excel (`.xlsx`):** compatível com as 4 abas da planilha de controle.
- **Login com Google + Painel Superadmin:** criação de usuários, redefinição de senha, controle de papéis (`superadmin`, `operador`, `leitor`), cadastro/edição rápida de pessoas nos carnês e configurações gerais do site.

## Como rodar localmente

```bash
npm install
npm run dev
```

*(No Windows com PowerShell restringindo scripts `.ps1`, use `npm.cmd install` e `npm.cmd run dev`.)*

## Banco de dados Supabase e Deploy no Vercel

1. Consulte [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md) para executar as migrações SQL (`001_initial_schema.sql` e `002_santuario_auth_superadmin.sql`), habilitar Google OAuth e implantar a Edge Function `admin-users`.
2. Para publicar no **Vercel**:
   - Importe este repositório no painel da Vercel (o arquivo `vercel.json` já configura Vite e reescrita SPA).
   - Cadastre as variáveis de ambiente no projeto Vercel:
     - `VITE_SUPABASE_URL`
     - `VITE_SUPABASE_ANON_KEY`
     - `VITE_SUPERADMIN_EMAIL`
   - Após o deploy, adicione o domínio `.vercel.app` em **Authentication → URL Configuration → Redirect URLs** no Supabase para que o login com Google redirecione corretamente.

