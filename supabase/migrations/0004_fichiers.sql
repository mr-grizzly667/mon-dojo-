-- Mon Dojo, étape c : stockage privé des fichiers, le temps de les lire.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('programmes', 'programmes', false, 10485760, array[
  'application/pdf', 'text/csv', 'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Chaque personne n'a accès qu'à son dossier, nommé d'après son identifiant.
create policy "déposer ses programmes" on storage.objects for insert to authenticated
  with check (bucket_id = 'programmes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "lire ses programmes" on storage.objects for select to authenticated
  using (bucket_id = 'programmes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "supprimer ses programmes" on storage.objects for delete to authenticated
  using (bucket_id = 'programmes' and (storage.foldername(name))[1] = (select auth.uid())::text);
