-- Torna uma conta administradora. Primeiro crie a conta no site.
-- Já está com o e-mail da Disputa. Cole no SQL Editor e clique em Run.
insert into public.admins (conta)
select id from auth.users where email = lower('disputa.torneios10@gmail.com')
on conflict do nothing
returning 'Pronto: conta agora é administradora' as resultado;
-- Se não aparecer "Pronto", o e-mail não foi encontrado (ou a conta já era administradora).
