# Truco online

Truco gaúcho (padrão) ou paulista, 1x1, duplas ou trios. Todo o estado fica no Supabase e as jogadas passam por funções
SECURITY DEFINER (`truco_criar`, `truco_entrar`, `truco_jogar`, `truco_pedir`, `truco_responder`);
as tabelas só têm SELECT para usuários. A mão de cada jogador (`truco_maos`) só é lida por ele mesmo.
A tela consulta a mesa a cada 2 segundos (`components/truco/MesaTruco.tsx`).
