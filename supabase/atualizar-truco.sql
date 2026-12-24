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
