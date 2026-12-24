-- Brasão das equipes (imagem pequena enviada pelo organizador)
alter table public.equipes add column if not exists brasao text check (brasao is null or length(brasao) <= 400);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brasoes', 'brasoes', true, 524288, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 524288, allowed_mime_types = array['image/png','image/jpeg','image/webp'];

drop policy if exists brasao_inserir on storage.objects;
drop policy if exists brasao_atualizar on storage.objects;
drop policy if exists brasao_apagar on storage.objects;
create policy brasao_inserir on storage.objects for insert to authenticated
  with check (bucket_id = 'brasoes' and public.pode_editar(((storage.foldername(name))[1])::uuid));
create policy brasao_atualizar on storage.objects for update to authenticated
  using (bucket_id = 'brasoes' and public.pode_editar(((storage.foldername(name))[1])::uuid));
create policy brasao_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'brasoes' and public.pode_editar(((storage.foldername(name))[1])::uuid));
