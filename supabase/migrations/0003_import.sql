-- Mon Dojo, étape b : import d'un programme.

-- Les lignes d'un programme peuvent être plus longues qu'une mission proposée par l'app.
alter table public.missions drop constraint missions_titre_check;
alter table public.missions add constraint missions_titre_check check (char_length(titre) between 1 and 500);

-- Texte d'origine, gardé pour la personne seulement. Elle peut le supprimer sans perdre ses missions.
create table public.imports (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null unique,
  user_id uuid not null default auth.uid(),
  source text not null check (source in ('texte', 'csv', 'txt', 'pdf', 'docx', 'xlsx')),
  nom_fichier text check (char_length(nom_fichier) <= 200),
  contenu text not null check (char_length(contenu) between 1 and 500000),
  cree_le timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
alter table public.imports enable row level security;
create policy "ses imports" on public.imports for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.imports from anon, authenticated;
grant select, insert, delete on public.imports to authenticated;

-- L'objectif, ses étapes, ses missions et le programme d'origine : tout est enregistré, ou rien.
create function public.importer_programme(p jsonb, p_import jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare v_goal uuid;
begin
  v_goal := public.creer_objectif(p);
  insert into public.imports (goal_id, source, nom_fichier, contenu)
    values (v_goal, p_import ->> 'source', p_import ->> 'nom_fichier', p_import ->> 'contenu');
  return v_goal;
end $$;
revoke execute on function public.importer_programme(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.importer_programme(jsonb, jsonb) to authenticated;
