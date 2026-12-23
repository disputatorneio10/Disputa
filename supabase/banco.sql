-- Disputa, organizador de torneios: cole tudo no SQL Editor do Supabase e clique em Run.
-- Pode rodar de novo sem perder dados.

create table if not exists public.torneios (
  id text primary key check (id ~ '^[a-z0-9]{8,40}$'),
  dono uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and length(dados::text) < 600000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists torneios_dono on public.torneios (dono);
-- tirado do ar pela administração
alter table public.torneios add column if not exists oculto boolean not null default false;

-- Administradores e contas bloqueadas: ninguém lê nem altera direto, só pelas funções abaixo
create table if not exists public.admins (conta uuid primary key references auth.users (id) on delete cascade);
create table if not exists public.bloqueados (conta uuid primary key references auth.users (id) on delete cascade, desde timestamptz not null default now());
alter table public.admins enable row level security;
alter table public.bloqueados enable row level security;
revoke all on public.admins, public.bloqueados from anon, authenticated;

create or replace function public.minha_conta()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'admin', exists (select 1 from public.admins where conta = auth.uid()),
    'bloqueado', exists (select 1 from public.bloqueados where conta = auth.uid()));
$$;
revoke all on function public.minha_conta() from public, anon;
grant execute on function public.minha_conta() to authenticated;

create or replace function public.marca_hora() returns trigger language plpgsql set search_path = '' as $$
begin new.atualizado_em = now(); return new; end $$;
revoke all on function public.marca_hora() from public, anon, authenticated;
drop trigger if exists marca_hora on public.torneios;
create trigger marca_hora before update on public.torneios for each row execute function public.marca_hora();

-- Cada pessoa só enxerga e altera os próprios torneios
alter table public.torneios enable row level security;
revoke all on public.torneios from anon, authenticated;
-- o dono não alcança as colunas dono e oculto
grant select, insert (id, dados), update (id, dados), delete on public.torneios to authenticated;

drop policy if exists "dono le" on public.torneios;
drop policy if exists "dono cria" on public.torneios;
drop policy if exists "dono altera" on public.torneios;
drop policy if exists "dono exclui" on public.torneios;
create policy "dono le" on public.torneios for select to authenticated using (dono = (select auth.uid()));
create policy "dono cria" on public.torneios for insert to authenticated
  with check (dono = (select auth.uid()) and not (select (public.minha_conta() ->> 'bloqueado')::boolean));
create policy "dono altera" on public.torneios for update to authenticated using (dono = (select auth.uid()))
  with check (dono = (select auth.uid()) and not (select (public.minha_conta() ->> 'bloqueado')::boolean));
create policy "dono exclui" on public.torneios for delete to authenticated using (dono = (select auth.uid()));

-- Grava só o que mudou: placares lançados ao mesmo tempo em jogos diferentes não se apagam
create or replace function public.mesclar_torneio(p_id text, p_dados jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  update public.torneios
     set dados = dados || (p_dados - 'jogos')
               || jsonb_build_object('jogos', coalesce(dados -> 'jogos', '{}'::jsonb) || coalesce(p_dados -> 'jogos', '{}'::jsonb))
   where id = p_id
  returning dados;
$$;

-- Acompanhamento pelo link, sem conta: só se o dono ligou, e sem os contatos das equipes
create or replace function public.ver_torneio(p_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select t.dados || jsonb_build_object('equipes',
           coalesce((select jsonb_agg(e.v - 'contato' order by e.n)
                       from jsonb_array_elements(t.dados -> 'equipes') with ordinality as e(v, n)), '[]'::jsonb))
    from public.torneios t
   where t.id = p_id and t.dados -> 'publico' = 'true'::jsonb and not t.oculto
     and not exists (select 1 from public.bloqueados b where b.conta = t.dono);
$$;

-- Página inicial: só torneios que o organizador escolheu divulgar
create or replace function public.vitrine()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(v.x), '[]'::jsonb) from (
    select jsonb_build_object('id', t.id, 'nome', t.dados ->> 'nome', 'esporte', t.dados ->> 'esporte', 'outro', t.dados ->> 'outro',
             'local', t.dados ->> 'local', 'ini', t.dados ->> 'ini', 'fim', t.dados ->> 'fim',
             'equipes', case when jsonb_typeof(t.dados -> 'equipes') = 'array' then jsonb_array_length(t.dados -> 'equipes') else 0 end) as x
      from public.torneios t
     where t.dados -> 'publico' = 'true'::jsonb and t.dados -> 'divulgar' = 'true'::jsonb and not t.oculto
       and not exists (select 1 from public.bloqueados b where b.conta = t.dono)
     order by t.atualizado_em desc limit 24) v;
$$;

-- Painel do administrador
create or replace function public.exige_admin() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.admins where conta = auth.uid()) then
    raise exception 'só administradores' using errcode = '42501';
  end if;
end $$;

create or replace function public.admin_painel()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exige_admin();
  return jsonb_build_object(
    'total_contas', (select count(*) from auth.users),
    'novas_30', (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'total_torneios', (select count(*) from public.torneios),
    'total_publicos', (select count(*) from public.torneios where dados -> 'publico' = 'true'::jsonb and not oculto),
    'contas', (select coalesce(jsonb_agg(x.j), '[]'::jsonb) from (
        select jsonb_build_object('id', u.id, 'email', u.email, 'nome', u.raw_user_meta_data ->> 'full_name', 'criada', u.created_at,
                 'acesso', u.last_sign_in_at, 'confirmado', u.email_confirmed_at is not null,
                 'torneios', (select count(*) from public.torneios t where t.dono = u.id),
                 'admin', exists (select 1 from public.admins a where a.conta = u.id),
                 'bloqueado', exists (select 1 from public.bloqueados b where b.conta = u.id)) as j
          from auth.users u order by u.created_at desc limit 500) x),
    'torneios', (select coalesce(jsonb_agg(x.j), '[]'::jsonb) from (
        select jsonb_build_object('id', t.id, 'nome', t.dados ->> 'nome', 'esporte', t.dados ->> 'esporte', 'outro', t.dados ->> 'outro',
                 'equipes', case when jsonb_typeof(t.dados -> 'equipes') = 'array' then jsonb_array_length(t.dados -> 'equipes') else 0 end,
                 'publico', coalesce(t.dados -> 'publico' = 'true'::jsonb, false), 'divulgar', coalesce(t.dados -> 'divulgar' = 'true'::jsonb, false),
                 'oculto', t.oculto, 'criado', t.criado_em, 'email', u.email) as j
          from public.torneios t join auth.users u on u.id = t.dono order by t.criado_em desc limit 500) x));
end $$;

create or replace function public.admin_bloquear(p_conta uuid, p_sim boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.exige_admin();
  if exists (select 1 from public.admins where conta = p_conta) then
    raise exception 'não é possível bloquear um administrador' using errcode = '42501';
  end if;
  if p_sim then insert into public.bloqueados (conta) values (p_conta) on conflict do nothing;
  else delete from public.bloqueados where conta = p_conta; end if;
end $$;

create or replace function public.admin_ocultar(p_id text, p_sim boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.exige_admin();
  update public.torneios set oculto = p_sim where id = p_id;
end $$;

revoke all on function public.exige_admin(), public.admin_painel(), public.admin_bloquear(uuid, boolean), public.admin_ocultar(text, boolean) from public, anon, authenticated;
grant execute on function public.admin_painel(), public.admin_bloquear(uuid, boolean), public.admin_ocultar(text, boolean) to authenticated;
revoke all on function public.vitrine() from public;
grant execute on function public.vitrine() to anon, authenticated;

revoke all on function public.mesclar_torneio(text, jsonb) from public, anon;
revoke all on function public.ver_torneio(text) from public;
grant execute on function public.mesclar_torneio(text, jsonb) to authenticated;
grant execute on function public.ver_torneio(text) to anon, authenticated;

-- Atualização ao vivo entre os aparelhos do dono
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'torneios')
  then alter publication supabase_realtime add table public.torneios; end if;
end $$;
