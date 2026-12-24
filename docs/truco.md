# Truco online

Truco gaúcho (padrão) ou paulista, 1x1, duplas ou trios. Todo o estado fica no Supabase e as jogadas passam por funções
SECURITY DEFINER (`truco_criar`, `truco_entrar`, `truco_jogar`, `truco_pedir`, `truco_responder`);
as tabelas só têm SELECT para usuários. A mão de cada jogador (`truco_maos`) só é lida por ele mesmo.
A tela consulta a mesa a cada 2 segundos (`components/truco/MesaTruco.tsx`).

## Chat e envido/flor
- Chat da mesa: todos os jogadores leem e escrevem (200 caracteres, no máximo 5 mensagens a cada 10 s). Tabela `truco_chat`, função `truco_falar`.
- Envido e flor (só no truco gaúcho, na 1ª rodada): envido 2, real envido 3, falta envido; não quero dá o que já estava aceito (mínimo 1). Flor: 3 pontos, ou 6 se os dois times têm flor; cancela o envido. Funções `truco_envido`, `truco_envido_responder`.
