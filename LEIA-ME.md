# Disputa: como colocar no ar

**Já tinha instalado a versão anterior?** Rode de novo o `supabase/banco.sql` (não apaga nada), substitua os arquivos do site (inclusive a pasta `img`) mantendo o seu `config.js` e siga o passo 6.

Para só experimentar, abra o `index.html` no navegador. Sem configuração ele roda em modo de demonstração e não salva nada.

## 1. Banco de dados (Supabase)

1. Em supabase.com, crie um projeto novo. Escolha a região de São Paulo, se aparecer.
2. Abra **SQL Editor**, cole todo o conteúdo de `supabase/banco.sql` e clique em **Run**.
3. Nas configurações do projeto, em **API Keys**, copie a **URL do projeto** e a chave **publishable** (ou **anon**).
4. Cole as duas no arquivo `config.js`.

Nunca use no site a chave `secret` ou `service_role`: ela passa por cima de todas as proteções.

## 2. Site (GitHub e Vercel)

1. Crie um repositório no GitHub e envie todos os arquivos desta pasta. O `index.html` fica na raiz.
2. Na Vercel, clique em **Add New > Project** e escolha o repositório.
3. Em **Framework Preset**, deixe **Other**. Não preencha comando de build. Clique em **Deploy**.
4. Anote o endereço, por exemplo `https://meus-torneios.vercel.app`.

5. No `index.html`, troque `content="img/compartilhar.jpg"` pelo endereço completo, por exemplo `https://meus-torneios.vercel.app/img/compartilhar.jpg`. Assim a logo aparece quando alguém manda o link no WhatsApp.

## 3. Avisar o Supabase qual é o site

Em **Authentication > URL Configuration**:

- **Site URL**: o endereço da Vercel.
- **Redirect URLs**: o mesmo endereço com `/` no final, por exemplo `https://meus-torneios.vercel.app/`.

Sem isso, o login com Google e os links de e-mail voltam para o lugar errado.

## 4. Cadastro com e-mail e senha

O e-mail de teste do Supabase só envia para quem é da equipe do projeto, e no máximo 2 mensagens por hora. Escolha um caminho antes de divulgar o site:

- **Recomendado:** ligue um serviço de e-mail próprio (SMTP) nas configurações de **Authentication**. A confirmação de conta e o "Esqueci a senha" passam a funcionar para todos.
- **Mais simples:** desligue **Confirm email** no provedor **Email**. A pessoa entra na hora, mas ninguém confere se o e-mail é dela, e o "Esqueci a senha" continua sem funcionar.

## 5. Login com Google

1. No Supabase, abra **Authentication**, o provedor **Google**, e copie o endereço de retorno (**Callback URL**).
2. No Google Cloud Console, crie um projeto e configure o **Google Auth Platform**. Em **Audience**, deixe o app externo e publicado, para aceitar qualquer conta.
3. Em **Clients**, crie um cliente do tipo **Web application**:
   - **Authorized JavaScript origins**: o endereço da Vercel, sem `/` no final.
   - **Authorized redirect URIs**: o endereço copiado do Supabase.
4. Copie o **Client ID** e o **Client Secret** para a página do provedor Google no Supabase, ligue e salve.

Enquanto não fizer isso, deixe `GOOGLE: false` no `config.js` para esconder o botão.

## 6. Virar administrador

1. Crie a sua conta no site e confirme o e-mail.
2. Abra `supabase/tornar-admin.sql`, troque o e-mail pelo seu e rode no **SQL Editor**.
3. Recarregue o site: aparece o botão **Painel** no topo.

No painel você vê os organizadores e os torneios, bloqueia contas e tira torneios do ar. Bloquear não apaga nada: a pessoa ainda vê os torneios dela, mas não cria nem altera, e os links públicos dela param. O painel mostra nome e situação dos torneios, não os contatos das equipes.

## 7. Conferir

1. Crie uma conta, crie um torneio e lance um placar.
2. Recarregue a página: tudo deve continuar lá.
3. Entre com outra conta: ela não pode ver o torneio da primeira.
4. Use **Compartilhar** e abra o link em uma janela anônima: aparece o torneio, sem botões de edição.
5. Marque **Mostrar também na página inicial** e veja se o torneio aparece para quem não entrou na conta.

## Como os formatos funcionam

- **Duas vidas por sorteio:** a cada rodada, todos com vida entram no mesmo sorteio. Quem perde duas sai. Com número ímpar, uma equipe folga, dando preferência a quem folgou menos. O sorteio evita repetir confrontos quando dá.
- **Duas vidas, ganhadores e perdedores:** quem não perdeu joga entre si; quem perdeu uma joga na chave dos perdedores. Na final, se quem está invicto perder, há um jogo extra.
- **Mata-mata**, **pontos corridos** e **grupos com mata-mata** também estão disponíveis.

Corrigir um resultado antigo que muda o vencedor apaga as rodadas sorteadas depois dele. O sistema pergunta antes e dá para desfazer logo em seguida.
