-- TRUCO ONLINE (gaúcho e paulista; 1x1, duplas e trios): mesas em tempo real. As regras rodam no banco (as mãos ficam secretas por RLS).
create table if not exists public.truco_partidas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  criado_por uuid not null references auth.users(id) on delete cascade,
  modo int not null check (modo in (2,4,6)),
  status text not null default 'aguardando' check (status in ('aguardando','jogando','fim')),
  placar_a int not null default 0, placar_b int not null default 0,
  vencedor text check (vencedor in ('A','B')),
  mao_num int not null default 0, dealer int not null default 0, vira text,
  valor int not null default 1, turno int not null default 0, lider int not null default 0,
  vazas jsonb not null default '[]', mesa jsonb not null default '[]', ultima_vaza jsonb not null default '[]',
  pendente_valor int, pendente_time text, ultimo_aumento text,
  sem_aumento boolean not null default false, ultima_mao text,
  variante text not null default 'gaucho' check (variante in ('gaucho','paulista')),
  alvo int not null default 24,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);
create table if not exists public.truco_assentos (
  partida_id uuid not null references public.truco_partidas(id) on delete cascade,
  seat int not null check (seat between 0 and 5),
  user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null,
  primary key (partida_id, seat), unique (partida_id, user_id)
);
create table if not exists public.truco_maos (
  partida_id uuid not null references public.truco_partidas(id) on delete cascade,
  seat int not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  cartas text[] not null default '{}',
  primary key (partida_id, seat)
);
alter table public.truco_partidas enable row level security;
alter table public.truco_assentos enable row level security;
alter table public.truco_maos enable row level security;
create or replace function public.truco_participa(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.truco_assentos where partida_id = p_id and user_id = auth.uid()); $$;
drop policy if exists truco_partidas_ver on public.truco_partidas;
create policy truco_partidas_ver on public.truco_partidas for select to authenticated using (public.truco_participa(id));
drop policy if exists truco_assentos_ver on public.truco_assentos;
create policy truco_assentos_ver on public.truco_assentos for select to authenticated using (public.truco_participa(partida_id));
drop policy if exists truco_maos_ver on public.truco_maos;
create policy truco_maos_ver on public.truco_maos for select to authenticated using (user_id = auth.uid());
revoke all on public.truco_partidas, public.truco_assentos, public.truco_maos from anon, authenticated;
grant select on public.truco_partidas, public.truco_assentos, public.truco_maos to authenticated;
-- Funções do jogo
CREATE OR REPLACE FUNCTION public.truco_criar(p_modo integer, p_nome text, p_variante text DEFAULT 'gaucho'::text, p_alvo integer DEFAULT NULL::integer)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cod text; pid uuid; v text; al int;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta primeiro'; end if;
  if p_modo not in (2,4,6) then raise exception 'Modo inválido'; end if;
  v := case when p_variante = 'paulista' then 'paulista' else 'gaucho' end;
  al := coalesce(p_alvo, case when v = 'gaucho' then p_modo * 6 else 12 end);
  if al < 6 or al > 48 then raise exception 'O jogo vai de 6 a 48 pontos'; end if;
  loop
    cod := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.truco_partidas where codigo = cod);
  end loop;
  insert into public.truco_partidas(codigo, criado_por, modo, dealer, variante, alvo)
    values (cod, auth.uid(), p_modo, p_modo - 1, v, al)
    returning id into pid;
  insert into public.truco_assentos(partida_id, seat, user_id, nome)
    values (pid, 0, auth.uid(), left(coalesce(nullif(trim(p_nome), ''), 'Jogador'), 30));
  return json_build_object('id', pid, 'codigo', cod);
end $function$
;

CREATE OR REPLACE FUNCTION public.truco_entrar(p_codigo text, p_nome text, p_seat integer DEFAULT NULL::integer)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; qtd int;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta primeiro'; end if;
  select * into p from public.truco_partidas where codigo = upper(trim(p_codigo)) for update;
  if not found then raise exception 'Código não encontrado'; end if;
  if exists (select 1 from public.truco_assentos where partida_id = p.id and user_id = auth.uid()) then
    return json_build_object('id', p.id);
  end if;
  if p.status <> 'aguardando' then raise exception 'Essa partida já começou'; end if;
  if p_seat is not null then
    if p_seat < 0 or p_seat >= p.modo or exists (select 1 from public.truco_assentos where partida_id = p.id and seat = p_seat) then
      raise exception 'Lugar indisponível';
    end if;
    s := p_seat;
  else
    select min(g) into s from generate_series(0, p.modo - 1) g
      where not exists (select 1 from public.truco_assentos a where a.partida_id = p.id and a.seat = g);
  end if;
  if s is null then raise exception 'Mesa cheia'; end if;
  insert into public.truco_assentos(partida_id, seat, user_id, nome)
    values (p.id, s, auth.uid(), left(coalesce(nullif(trim(p_nome), ''), 'Jogador'), 30));
  select count(*) into qtd from public.truco_assentos where partida_id = p.id;
  if qtd = p.modo then
    update public.truco_partidas set status = 'jogando', atualizado_em = now() where id = p.id;
    perform public.truco_nova_mao(p.id);
  end if;
  return json_build_object('id', p.id);
end $function$
;

CREATE OR REPLACE FUNCTION public.truco_fechar_mao(p_id uuid, p_time text, p_pontos integer, p_msg text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; a int; b int;
begin
  select * into p from public.truco_partidas where id = p_id;
  a := least(p.alvo, p.placar_a + case when p_time = 'A' then p_pontos else 0 end);
  b := least(p.alvo, p.placar_b + case when p_time = 'B' then p_pontos else 0 end);
  if a >= p.alvo or b >= p.alvo then
    update public.truco_partidas set placar_a = a, placar_b = b, status = 'fim',
      vencedor = case when a >= p.alvo then 'A' else 'B' end, ultima_mao = p_msg,
      pendente_valor = null, pendente_time = null, mesa = '[]', atualizado_em = now()
    where id = p_id;
    delete from public.truco_maos where partida_id = p_id;
    return;
  end if;
  update public.truco_partidas set placar_a = a, placar_b = b, ultima_mao = p_msg where id = p_id;
  perform public.truco_nova_mao(p_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.truco_forca(c text, v text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case when strpos('4567QJKA23', left(c,1)) = (strpos('4567QJKA23', left(v,1)) % 10) + 1
    then 20 + strpos('DSHC', right(c,1)) - 1
    else strpos('4567QJKA23', left(c,1)) end;
$function$
;

CREATE OR REPLACE FUNCTION public.truco_forca_g(c text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case c
    when 'AS' then 14 when 'AC' then 13 when '7S' then 12 when '7D' then 11
    when 'AH' then 8 when 'AD' then 8 when '7H' then 4 when '7C' then 4
    else case left(c,1) when '3' then 10 when '2' then 9 when 'K' then 7 when 'Q' then 6 when 'J' then 5
                        when '6' then 3 when '5' then 2 when '4' then 1 else 0 end
  end;
$function$
;

CREATE OR REPLACE FUNCTION public.truco_jogar(p_id uuid, p_carta text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; mao text[]; m jsonb; n int; melhor int := -1; f int; item jsonb;
  empate boolean := false; vseat int; vt text; vz jsonb; r1 text; r2 text; r3 text; ganhou text; novo_lider int; mt text;
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' then raise exception 'A partida não está em andamento'; end if;
  if p.pendente_valor is not null then raise exception 'Há um pedido de truco esperando resposta'; end if;
  if p.turno <> s then raise exception 'Não é a sua vez'; end if;
  select cartas into mao from public.truco_maos where partida_id = p_id and seat = s;
  if mao is null or not (p_carta = any(mao)) then raise exception 'Carta inválida'; end if;
  update public.truco_maos set cartas = array_remove(cartas, p_carta) where partida_id = p_id and seat = s;
  n := p.modo;
  m := p.mesa || jsonb_build_array(jsonb_build_object('seat', s, 'carta', p_carta));
  if jsonb_array_length(m) < n then
    update public.truco_partidas set mesa = m, turno = (s + 1) % n, atualizado_em = now() where id = p_id;
    return;
  end if;
  for item in select * from jsonb_array_elements(m) loop
    f := case when p.variante = 'gaucho' then public.truco_forca_g(item->>'carta') else public.truco_forca(item->>'carta', p.vira) end;
    if f > melhor then
      melhor := f; vseat := (item->>'seat')::int; empate := false;
    elsif f = melhor and ((item->>'seat')::int % 2) <> (vseat % 2) then
      empate := true;
    end if;
  end loop;
  vt := case when vseat % 2 = 0 then 'A' else 'B' end;
  vz := p.vazas || to_jsonb(case when empate then 'E' else vt end);
  r1 := vz->>0; r2 := vz->>1; r3 := vz->>2;
  ganhou := null;
  if jsonb_array_length(vz) >= 2 then
    if r1 <> 'E' and r2 = r1 then ganhou := r1;
    elsif r1 = 'E' and r2 <> 'E' then ganhou := r2;
    elsif r1 <> 'E' and r2 = 'E' then ganhou := r1;
    elsif jsonb_array_length(vz) = 3 then
      if r3 <> 'E' then ganhou := r3;
      elsif r1 <> 'E' then ganhou := r1;
      elsif r2 <> 'E' then ganhou := r2;
      end if;
    end if;
  end if;
  if ganhou is not null or jsonb_array_length(vz) = 3 then
    update public.truco_partidas set mesa = '[]', ultima_vaza = m, vazas = vz where id = p_id;
    if ganhou is null then
      if p.variante = 'gaucho' then
        mt := case when ((p.dealer + 1) % n) % 2 = 0 then 'A' else 'B' end;
        perform public.truco_fechar_mao(p_id, mt, p.valor, 'Três rodadas empatadas: ganhou o time da mão (Time ' || mt || ') ' || p.valor || ' ponto(s).');
      else
        perform public.truco_fechar_mao(p_id, null, 0, 'Mão empatada: ninguém marcou ponto.');
      end if;
    else
      perform public.truco_fechar_mao(p_id, ganhou, p.valor, 'Time ' || ganhou || ' ganhou ' || p.valor || ' ponto(s).');
    end if;
  else
    novo_lider := case when empate then p.lider else vseat end;
    update public.truco_partidas set mesa = '[]', ultima_vaza = m, vazas = vz,
      turno = novo_lider, lider = novo_lider, atualizado_em = now() where id = p_id;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.truco_nova_mao(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; n int; deck text[]; s int; nd int; sem boolean; val int; prim int;
begin
  select * into p from public.truco_partidas where id = p_id;
  n := p.modo;
  select array_agg(x.rk || y.st order by random()) into deck
    from unnest(array['4','5','6','7','Q','J','K','A','2','3']) as x(rk),
         unnest(array['C','H','S','D']) as y(st);
  delete from public.truco_maos where partida_id = p_id;
  for s in 0..n-1 loop
    insert into public.truco_maos(partida_id, seat, user_id, cartas)
    select p_id, s, a.user_id, deck[s*3+1:s*3+3]
      from public.truco_assentos a where a.partida_id = p_id and a.seat = s;
  end loop;
  nd := (p.dealer + 1) % n;
  prim := (nd + 1) % n;
  sem := p.variante = 'paulista' and (p.placar_a = 11 or p.placar_b = 11);
  val := case when sem and not (p.placar_a = 11 and p.placar_b = 11) then 3 else 1 end;
  update public.truco_partidas set
    mao_num = mao_num + 1, dealer = nd, turno = prim, lider = prim,
    vira = case when p.variante = 'paulista' then deck[n*3+1] else null end,
    valor = val, sem_aumento = sem, vazas = '[]', mesa = '[]',
    pendente_valor = null, pendente_time = null, ultimo_aumento = null, atualizado_em = now()
  where id = p_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.truco_pedir(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; t text; nv int;
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' then raise exception 'A partida não está em andamento'; end if;
  if p.pendente_valor is not null then raise exception 'Já existe um pedido esperando resposta'; end if;
  if p.turno <> s then raise exception 'Só dá para pedir na sua vez'; end if;
  if p.sem_aumento then raise exception 'Mão de onze: não pode pedir truco'; end if;
  nv := public.truco_prox(p.variante, p.valor);
  if nv is null then raise exception 'A mão já vale o máximo'; end if;
  t := case when s % 2 = 0 then 'A' else 'B' end;
  if p.ultimo_aumento = t then raise exception 'Seu time pediu por último: espere o adversário aumentar'; end if;
  update public.truco_partidas set pendente_valor = nv, pendente_time = t, atualizado_em = now() where id = p_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.truco_prox(p_var text, p_valor integer)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case when p_var = 'gaucho'
    then (case p_valor when 1 then 2 when 2 then 3 when 3 then 4 else null end)
    else (case p_valor when 1 then 3 when 3 then 6 when 6 then 9 when 9 then 12 else null end) end;
$function$
;

CREATE OR REPLACE FUNCTION public.truco_responder(p_id uuid, p_acao text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; t text; nv int;
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' or p.pendente_valor is null then raise exception 'Não há pedido para responder'; end if;
  t := case when s % 2 = 0 then 'A' else 'B' end;
  if t = p.pendente_time then raise exception 'Aguarde a resposta do adversário'; end if;
  if p_acao = 'correr' then
    perform public.truco_fechar_mao(p_id, p.pendente_time, p.valor,
      'Time ' || t || ' correu. Time ' || p.pendente_time || ' ganhou ' || p.valor || ' ponto(s).');
  elsif p_acao = 'aceitar' then
    update public.truco_partidas set valor = pendente_valor, ultimo_aumento = pendente_time,
      pendente_valor = null, pendente_time = null, atualizado_em = now() where id = p_id;
  elsif p_acao = 'aumentar' then
    nv := public.truco_prox(p.variante, p.pendente_valor);
    if nv is null then raise exception 'Não dá para aumentar mais'; end if;
    update public.truco_partidas set valor = pendente_valor, ultimo_aumento = pendente_time,
      pendente_valor = nv, pendente_time = t, atualizado_em = now() where id = p_id;
  else
    raise exception 'Ação inválida';
  end if;
end $function$
;

revoke execute on function public.truco_prox(text,int), public.truco_forca_g(text), public.truco_forca(text,text), public.truco_nova_mao(uuid), public.truco_fechar_mao(uuid,text,int,text) from public, anon, authenticated;
revoke execute on function public.truco_criar(int,text,text,int), public.truco_entrar(text,text,int), public.truco_jogar(uuid,text), public.truco_pedir(uuid), public.truco_responder(uuid,text), public.truco_participa(uuid) from public, anon;
grant execute on function public.truco_criar(int,text,text,int), public.truco_entrar(text,text,int), public.truco_jogar(uuid,text), public.truco_pedir(uuid), public.truco_responder(uuid,text), public.truco_participa(uuid) to authenticated;

-- ===== CHAT, ENVIDO E FLOR (truco gaúcho) =====
create table if not exists public.truco_chat (
  id bigint generated always as identity primary key,
  partida_id uuid not null references public.truco_partidas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null,
  texto text not null check (char_length(texto) between 1 and 200),
  criado timestamptz not null default now()
);
create index if not exists truco_chat_p on public.truco_chat(partida_id, id);
alter table public.truco_chat enable row level security;
drop policy if exists truco_chat_ver on public.truco_chat;
create policy truco_chat_ver on public.truco_chat for select to authenticated using (public.truco_participa(partida_id));
revoke all on public.truco_chat from anon, authenticated;
grant select on public.truco_chat to authenticated;
alter table public.truco_partidas add column if not exists envido_usado boolean not null default false;
alter table public.truco_partidas add column if not exists envido_cadeia text[] not null default '{}';
alter table public.truco_partidas add column if not exists envido_time text;
alter table public.truco_partidas add column if not exists evento text;
alter table public.truco_partidas add column if not exists evento_mao int;
alter table public.truco_maos add column if not exists cartas_orig text[] not null default '{}';
CREATE OR REPLACE FUNCTION public.truco_envido(p_id uuid, p_tipo text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; t text; cod text; ch text[];
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' then raise exception 'A partida não está em andamento'; end if;
  if p.variante <> 'gaucho' then raise exception 'Envido só existe no truco gaúcho'; end if;
  if jsonb_array_length(p.vazas) > 0 then raise exception 'O envido só vale na primeira rodada'; end if;
  if p.envido_usado then raise exception 'O envido (ou a flor) desta mão já foi resolvido'; end if;
  if p.valor > 1 then raise exception 'Depois do truco aceito não há mais envido'; end if;
  cod := case p_tipo when 'envido' then 'E' when 'real' then 'R' when 'falta' then 'F' else null end;
  if cod is null then raise exception 'Pedido inválido'; end if;
  t := case when s % 2 = 0 then 'A' else 'B' end;
  ch := p.envido_cadeia;
  if p.envido_time is null then
    if p.pendente_valor is null then
      if p.turno <> s then raise exception 'Só dá para cantar envido na sua vez'; end if;
    elsif p.pendente_time = t then
      raise exception 'Aguarde a resposta do truco';
    end if;
    if exists (select 1 from public.truco_maos where partida_id = p_id and public.truco_tem_flor(cartas_orig)) then
      perform public.truco_flor_resolver(p_id);
      return;
    end if;
    update public.truco_partidas set envido_cadeia = array[cod], envido_time = t, atualizado_em = now() where id = p_id;
  else
    if p.envido_time = t then raise exception 'Aguarde a resposta do adversário'; end if;
    if cod = 'E' and (('R' = any(ch)) or ('F' = any(ch)) or (select count(*) from unnest(ch) x where x = 'E') >= 2) then raise exception 'Não dá para cantar envido agora'; end if;
    if cod = 'R' and (('R' = any(ch)) or ('F' = any(ch))) then raise exception 'Não dá para cantar real envido agora'; end if;
    if cod = 'F' and ('F' = any(ch)) then raise exception 'A falta envido já foi cantada'; end if;
    update public.truco_partidas set envido_cadeia = envido_cadeia || cod, envido_time = t, atualizado_em = now() where id = p_id;
  end if;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_envido_pts(cartas text[])
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare s text; best int := -1; v int[]; m int;
begin
  foreach s in array array['C','H','S','D'] loop
    select array_agg(public.truco_val(c) order by public.truco_val(c) desc) into v from unnest(cartas) c where right(c,1) = s;
    if v is not null and array_length(v,1) >= 2 then best := greatest(best, 20 + v[1] + v[2]); end if;
  end loop;
  if best >= 0 then return best; end if;
  select max(public.truco_val(c)) into m from unnest(cartas) c;
  return coalesce(m, 0);
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_envido_responder(p_id uuid, p_acao text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; t text; ch text[]; x text; pts int := 0; falta int; sa int := -1; sb int := -1; r record; n int; mao int; i int; sd int;
  wt text; msg text; mx int; ok boolean; prev text[];
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' or p.envido_time is null then raise exception 'Não há envido para responder'; end if;
  t := case when s % 2 = 0 then 'A' else 'B' end;
  if t = p.envido_time then raise exception 'Aguarde a resposta do adversário'; end if;
  ch := p.envido_cadeia;
  n := p.modo;
  falta := greatest(1, p.alvo - greatest(p.placar_a, p.placar_b));
  if p_acao = 'naoquero' then
    prev := ch[1:array_length(ch,1) - 1];
    foreach x in array coalesce(prev, '{}') loop pts := pts + case x when 'E' then 2 when 'R' then 3 else 0 end; end loop;
    pts := greatest(1, pts);
    update public.truco_partidas set envido_usado = true, envido_time = null, envido_cadeia = '{}' where id = p_id;
    perform public.truco_somar(p_id, p.envido_time, pts, 'Time ' || t || ' não quis o envido: Time ' || p.envido_time || ' ganhou ' || pts || ' ponto(s).');
  elsif p_acao = 'quero' then
    if 'F' = any(ch) then pts := falta;
    else foreach x in array ch loop pts := pts + case x when 'E' then 2 else 3 end; end loop;
    end if;
    for r in select seat, cartas_orig from public.truco_maos where partida_id = p_id loop
      if r.seat % 2 = 0 then sa := greatest(sa, public.truco_envido_pts(r.cartas_orig)); else sb := greatest(sb, public.truco_envido_pts(r.cartas_orig)); end if;
    end loop;
    if sa <> sb then
      wt := case when sa > sb then 'A' else 'B' end;
    else
      mao := (p.dealer + 1) % n;
      for i in 0..n-1 loop
        sd := (mao + i) % n;
        select public.truco_envido_pts(cartas_orig) = sa into ok from public.truco_maos where partida_id = p_id and seat = sd;
        if ok then wt := case when sd % 2 = 0 then 'A' else 'B' end; exit; end if;
      end loop;
    end if;
    msg := 'Envido: Time A (' || sa || ') contra Time B (' || sb || '). Time ' || wt || ' ganhou ' || pts || ' ponto(s).';
    update public.truco_partidas set envido_usado = true, envido_time = null, envido_cadeia = '{}' where id = p_id;
    perform public.truco_somar(p_id, wt, pts, msg);
  else
    raise exception 'Ação inválida';
  end if;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_falar(p_id uuid, p_texto text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare nm text; t text;
begin
  select nome into nm from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if nm is null then raise exception 'Você não está nesta mesa'; end if;
  t := left(trim(coalesce(p_texto, '')), 200);
  if t = '' then return; end if;
  if (select count(*) from public.truco_chat where partida_id = p_id and user_id = auth.uid() and criado > now() - interval '10 seconds') >= 5 then
    raise exception 'Calma! Muitas mensagens seguidas';
  end if;
  insert into public.truco_chat(partida_id, user_id, nome, texto) values (p_id, auth.uid(), nm, t);
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_flor_resolver(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; r record; fa int := -1; fb int := -1; v int; n int; mao int; i int; sd int; wt text; msg text; pts int; ok boolean;
begin
  select * into p from public.truco_partidas where id = p_id;
  n := p.modo;
  for r in select seat, cartas_orig from public.truco_maos where partida_id = p_id loop
    if public.truco_tem_flor(r.cartas_orig) then
      v := public.truco_flor_val(r.cartas_orig);
      if r.seat % 2 = 0 then fa := greatest(fa, v); else fb := greatest(fb, v); end if;
    end if;
  end loop;
  if fa < 0 and fb < 0 then return false; end if;
  update public.truco_partidas set envido_usado = true, envido_time = null, envido_cadeia = '{}' where id = p_id;
  if fa >= 0 and fb >= 0 then
    if fa <> fb then
      wt := case when fa > fb then 'A' else 'B' end;
    else
      mao := (p.dealer + 1) % n;
      for i in 0..n-1 loop
        sd := (mao + i) % n;
        select public.truco_tem_flor(cartas_orig) and public.truco_flor_val(cartas_orig) = fa into ok
          from public.truco_maos where partida_id = p_id and seat = sd;
        if ok then wt := case when sd % 2 = 0 then 'A' else 'B' end; exit; end if;
      end loop;
    end if;
    pts := 6;
    msg := 'Flor dos dois times: Time A (' || fa || ') contra Time B (' || fb || '). Time ' || wt || ' ganhou 6 pontos.';
  else
    wt := case when fa >= 0 then 'A' else 'B' end;
    pts := 3;
    msg := 'Flor! Time ' || wt || ' ganhou 3 pontos (envido cancelado).';
  end if;
  perform public.truco_somar(p_id, wt, pts, msg);
  return true;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_flor_val(cartas text[])
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select 20 + (select coalesce(sum(public.truco_val(c)),0) from unnest(cartas) c);
$function$

;
CREATE OR REPLACE FUNCTION public.truco_jogar(p_id uuid, p_carta text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; mao text[]; orig text[]; m jsonb; n int; melhor int := -1; f int; item jsonb;
  empate boolean := false; vseat int; vt text; vz jsonb; r1 text; r2 text; r3 text; ganhou text; novo_lider int; mt text;
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' then raise exception 'A partida não está em andamento'; end if;
  if p.envido_time is not null then raise exception 'Há um envido esperando resposta'; end if;
  if p.pendente_valor is not null then raise exception 'Há um pedido de truco esperando resposta'; end if;
  if p.turno <> s then raise exception 'Não é a sua vez'; end if;
  select cartas, cartas_orig into mao, orig from public.truco_maos where partida_id = p_id and seat = s;
  if mao is null or not (p_carta = any(mao)) then raise exception 'Carta inválida'; end if;
  if p.variante = 'gaucho' and jsonb_array_length(p.vazas) = 0 and not p.envido_usado and public.truco_tem_flor(orig) then
    perform public.truco_flor_resolver(p_id);
    select * into p from public.truco_partidas where id = p_id;
    if p.status = 'fim' then return; end if;
  end if;
  update public.truco_maos set cartas = array_remove(cartas, p_carta) where partida_id = p_id and seat = s;
  n := p.modo;
  m := p.mesa || jsonb_build_array(jsonb_build_object('seat', s, 'carta', p_carta));
  if jsonb_array_length(m) < n then
    update public.truco_partidas set mesa = m, turno = (s + 1) % n, atualizado_em = now() where id = p_id;
    return;
  end if;
  for item in select * from jsonb_array_elements(m) loop
    f := case when p.variante = 'gaucho' then public.truco_forca_g(item->>'carta') else public.truco_forca(item->>'carta', p.vira) end;
    if f > melhor then
      melhor := f; vseat := (item->>'seat')::int; empate := false;
    elsif f = melhor and ((item->>'seat')::int % 2) <> (vseat % 2) then
      empate := true;
    end if;
  end loop;
  vt := case when vseat % 2 = 0 then 'A' else 'B' end;
  vz := p.vazas || to_jsonb(case when empate then 'E' else vt end);
  r1 := vz->>0; r2 := vz->>1; r3 := vz->>2;
  ganhou := null;
  if jsonb_array_length(vz) >= 2 then
    if r1 <> 'E' and r2 = r1 then ganhou := r1;
    elsif r1 = 'E' and r2 <> 'E' then ganhou := r2;
    elsif r1 <> 'E' and r2 = 'E' then ganhou := r1;
    elsif jsonb_array_length(vz) = 3 then
      if r3 <> 'E' then ganhou := r3;
      elsif r1 <> 'E' then ganhou := r1;
      elsif r2 <> 'E' then ganhou := r2;
      end if;
    end if;
  end if;
  if ganhou is not null or jsonb_array_length(vz) = 3 then
    update public.truco_partidas set mesa = '[]', ultima_vaza = m, vazas = vz where id = p_id;
    if ganhou is null then
      if p.variante = 'gaucho' then
        mt := case when ((p.dealer + 1) % n) % 2 = 0 then 'A' else 'B' end;
        perform public.truco_fechar_mao(p_id, mt, p.valor, 'Três rodadas empatadas: ganhou o time da mão (Time ' || mt || ') ' || p.valor || ' ponto(s).');
      else
        perform public.truco_fechar_mao(p_id, null, 0, 'Mão empatada: ninguém marcou ponto.');
      end if;
    else
      perform public.truco_fechar_mao(p_id, ganhou, p.valor, 'Time ' || ganhou || ' ganhou ' || p.valor || ' ponto(s).');
    end if;
  else
    novo_lider := case when empate then p.lider else vseat end;
    update public.truco_partidas set mesa = '[]', ultima_vaza = m, vazas = vz,
      turno = novo_lider, lider = novo_lider, atualizado_em = now() where id = p_id;
  end if;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_nova_mao(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; n int; deck text[]; s int; nd int; sem boolean; val int; prim int;
begin
  select * into p from public.truco_partidas where id = p_id;
  n := p.modo;
  select array_agg(x.rk || y.st order by random()) into deck
    from unnest(array['4','5','6','7','Q','J','K','A','2','3']) as x(rk),
         unnest(array['C','H','S','D']) as y(st);
  delete from public.truco_maos where partida_id = p_id;
  for s in 0..n-1 loop
    insert into public.truco_maos(partida_id, seat, user_id, cartas, cartas_orig)
    select p_id, s, a.user_id, deck[s*3+1:s*3+3], deck[s*3+1:s*3+3]
      from public.truco_assentos a where a.partida_id = p_id and a.seat = s;
  end loop;
  nd := (p.dealer + 1) % n;
  prim := (nd + 1) % n;
  sem := p.variante = 'paulista' and (p.placar_a = 11 or p.placar_b = 11);
  val := case when sem and not (p.placar_a = 11 and p.placar_b = 11) then 3 else 1 end;
  update public.truco_partidas set
    mao_num = mao_num + 1, dealer = nd, turno = prim, lider = prim,
    vira = case when p.variante = 'paulista' then deck[n*3+1] else null end,
    valor = val, sem_aumento = sem, vazas = '[]', mesa = '[]',
    pendente_valor = null, pendente_time = null, ultimo_aumento = null,
    envido_usado = false, envido_cadeia = '{}', envido_time = null, atualizado_em = now()
  where id = p_id;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_pedir(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; t text; nv int;
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' then raise exception 'A partida não está em andamento'; end if;
  if p.envido_time is not null then raise exception 'Resolva o envido primeiro'; end if;
  if p.pendente_valor is not null then raise exception 'Já existe um pedido esperando resposta'; end if;
  if p.turno <> s then raise exception 'Só dá para pedir na sua vez'; end if;
  if p.sem_aumento then raise exception 'Mão de onze: não pode pedir truco'; end if;
  nv := public.truco_prox(p.variante, p.valor);
  if nv is null then raise exception 'A mão já vale o máximo'; end if;
  t := case when s % 2 = 0 then 'A' else 'B' end;
  if p.ultimo_aumento = t then raise exception 'Seu time pediu por último: espere o adversário aumentar'; end if;
  update public.truco_partidas set pendente_valor = nv, pendente_time = t, atualizado_em = now() where id = p_id;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_responder(p_id uuid, p_acao text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; t text; nv int;
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' or p.pendente_valor is null then raise exception 'Não há pedido para responder'; end if;
  if p.envido_time is not null then raise exception 'Resolva o envido primeiro'; end if;
  t := case when s % 2 = 0 then 'A' else 'B' end;
  if t = p.pendente_time then raise exception 'Aguarde a resposta do adversário'; end if;
  if p_acao = 'correr' then
    perform public.truco_fechar_mao(p_id, p.pendente_time, p.valor,
      'Time ' || t || ' correu. Time ' || p.pendente_time || ' ganhou ' || p.valor || ' ponto(s).');
  elsif p_acao = 'aceitar' then
    update public.truco_partidas set valor = pendente_valor, ultimo_aumento = pendente_time,
      pendente_valor = null, pendente_time = null, atualizado_em = now() where id = p_id;
  elsif p_acao = 'aumentar' then
    nv := public.truco_prox(p.variante, p.pendente_valor);
    if nv is null then raise exception 'Não dá para aumentar mais'; end if;
    update public.truco_partidas set valor = pendente_valor, ultimo_aumento = pendente_time,
      pendente_valor = nv, pendente_time = t, atualizado_em = now() where id = p_id;
  else
    raise exception 'Ação inválida';
  end if;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_somar(p_id uuid, p_time text, p_pontos integer, p_msg text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; a int; b int;
begin
  select * into p from public.truco_partidas where id = p_id;
  a := least(p.alvo, p.placar_a + case when p_time = 'A' then p_pontos else 0 end);
  b := least(p.alvo, p.placar_b + case when p_time = 'B' then p_pontos else 0 end);
  if a >= p.alvo or b >= p.alvo then
    update public.truco_partidas set placar_a = a, placar_b = b, status = 'fim',
      vencedor = case when a >= p.alvo then 'A' else 'B' end, evento = p_msg, evento_mao = p.mao_num, ultima_mao = p_msg,
      pendente_valor = null, pendente_time = null, envido_time = null, mesa = '[]', atualizado_em = now()
    where id = p_id;
    delete from public.truco_maos where partida_id = p_id;
  else
    update public.truco_partidas set placar_a = a, placar_b = b, evento = p_msg, evento_mao = p.mao_num, atualizado_em = now() where id = p_id;
  end if;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_tem_flor(cartas text[])
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select array_length(cartas,1) = 3 and right(cartas[1],1) = right(cartas[2],1) and right(cartas[2],1) = right(cartas[3],1);
$function$

;
CREATE OR REPLACE FUNCTION public.truco_val(c text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case left(c,1) when 'A' then 1 when 'J' then 0 when 'Q' then 0 when 'K' then 0 else left(c,1)::int end;
$function$
;

revoke execute on function public.truco_val(text), public.truco_envido_pts(text[]), public.truco_tem_flor(text[]), public.truco_flor_val(text[]),
  public.truco_somar(uuid,text,int,text), public.truco_flor_resolver(uuid) from public, anon, authenticated;
revoke execute on function public.truco_envido(uuid,text), public.truco_envido_responder(uuid,text), public.truco_falar(uuid,text) from public, anon;
grant execute on function public.truco_envido(uuid,text), public.truco_envido_responder(uuid,text), public.truco_falar(uuid,text) to authenticated;

-- Botão "Flor!"
create or replace function public.truco_flor(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p public.truco_partidas; s int; o text[];
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' then raise exception 'A partida não está em andamento'; end if;
  if p.variante <> 'gaucho' then raise exception 'Flor só existe no truco gaúcho'; end if;
  if jsonb_array_length(p.vazas) > 0 or p.envido_usado then raise exception 'A flor só vale na primeira rodada'; end if;
  select cartas_orig into o from public.truco_maos where partida_id = p_id and seat = s;
  if o is null or not public.truco_tem_flor(o) then raise exception 'Você não tem flor'; end if;
  perform public.truco_flor_resolver(p_id);
end $$;
revoke execute on function public.truco_flor(uuid) from public, anon;
grant execute on function public.truco_flor(uuid) to authenticated;
