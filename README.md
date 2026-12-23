# Disputa Pro

Sistema profissional de torneios esportivos (bocha, futsal, futebol e outros), feito em **Next.js + TypeScript + Supabase**, para publicar na **Vercel**.

## O que tem

- **Formatos:** duas vidas suíço (com chapéu), duas vidas por sorteio, ganhadores e perdedores, mata-mata, pontos corridos e grupos com mata-mata.
- **Sorteio aleatório ou por roleta**, com chapéu sorteado que nunca repete (só repete se todas as equipes vivas já tiveram).
- **Perfis:** organizador (dono), organizador convidado, mesário (só lança placar), público (só vê) e administrador.
- **Página pública** de cada torneio, com link, QR code, placar que atualiza sozinho, chave e classificação.
- **Impressão:** chave e súmulas (`/t/seu-torneio/imprimir`) e resumo da rodada para WhatsApp.
- **Gestão:** equipes, jogadores, patrocinadores, histórico de alterações de placar, planos com limites e painel admin (contas, planos, bloqueio, torneios em destaque).
- **Segurança no banco (RLS):** o contato das equipes e as áreas de edição ficam protegidos no próprio Supabase.

## Como colocar no ar

1. **Supabase:** crie um projeto. No **SQL Editor**, cole todo o `supabase/schema.sql` e clique em **Run** (pode rodar de novo sem apagar nada).
2. Em **Project Settings > API Keys**, copie a **URL** e a chave **publishable** (ou `anon`). Nunca use a chave `secret`/`service_role` no site.
3. **GitHub:** envie esta pasta inteira para um repositório.
4. **Vercel:** *Add New > Project*, escolha o repositório (o Framework é detectado como Next.js) e em **Environment Variables** crie:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SITE_URL` (o endereço da Vercel, ex.: `https://disputa.vercel.app`)
   - `NEXT_PUBLIC_GOOGLE` = `1` (só se ligar o login com Google)
5. No Supabase, em **Authentication > URL Configuration**, coloque o endereço da Vercel em *Site URL* e `https://SEU-SITE/auth/callback` em *Redirect URLs*.
6. **E-mail de confirmação:** o e-mail padrão do Supabase é limitado. Antes de divulgar, ligue um SMTP próprio em *Authentication*, ou desligue *Confirm email* no provedor Email.
7. **Primeiro administrador:** crie sua conta no site, depois rode `supabase/tornar-admin.sql` (com o seu e-mail) no SQL Editor.

## Planos (venda do sistema)

A tabela `planos` já traz Grátis (3 torneios, 16 equipes), Pro e Ilimitado. O limite é imposto pelo banco. O administrador troca o plano de cada conta em **/admin**. Para cobrar automaticamente (Pix, cartão), o próximo passo é ligar um gateway (Mercado Pago, Stripe ou Asaas) que chame a função `admin_atualizar_conta`.

## Desenvolvimento

```bash
npm install --legacy-peer-deps
cp .env.example .env.local   # preencha
npm run dev                  # http://localhost:3000
npm test                     # testes das regras dos torneios
npm run typecheck && npm run build
```

## Estrutura

```
app/                 páginas (início, entrar, painel, t/[slug], convite, admin)
components/torneio/  telas do torneio (jogos, chave, classificação, equipes, configurações)
lib/motor/           regras dos torneios, puras e testadas (index.ts, motor.test.ts)
lib/acoes.ts         gravações no banco
supabase/            schema.sql (tabelas, planos, permissões) e tornar-admin.sql
proxy.ts             renova a sessão e protege /painel e /admin
```
