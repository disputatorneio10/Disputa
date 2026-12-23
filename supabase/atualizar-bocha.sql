-- Rode UMA vez no SQL Editor do Supabase (depois do atualizar-reinscricao.sql). Não apaga dados.
alter table public.torneios add column if not exists partidas jsonb not null default '[]';
alter table public.torneios add column if not exists regra_confronto text not null default 'pontos' check (regra_confronto in ('pontos','partidas'));
alter table public.torneios add column if not exists criterios text[] not null default '{pts,v,saldo,gp}';
alter table public.jogos add column if not exists partidas jsonb;

drop function if exists public.lancar_resultado(uuid, int, int, text, boolean, boolean);
create or replace function public.lancar_resultado(p_jogo uuid, p_sa int, p_sb int, p_venc text, p_wo boolean, p_vivo boolean, p_partidas jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  select torneio_id into t from public.jogos where id = p_jogo;
  if t is null or not public.pode_lancar(t) then raise exception 'sem permissão' using errcode = '42501'; end if;
  if p_venc is not null and p_venc not in ('a','b','e') then raise exception 'vencedor inválido'; end if;
  update public.jogos set sa = p_sa, sb = p_sb, venc = p_venc, wo = coalesce(p_wo,false), vivo = coalesce(p_vivo,false), partidas = p_partidas where id = p_jogo;
end $$;
grant execute on function public.lancar_resultado(uuid, int, int, text, boolean, boolean, jsonb) to anon, authenticated;
