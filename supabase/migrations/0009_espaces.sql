-- Mon Dojo, phase 2 : espaces de travail, rôles, journal et limites.
-- Les objectifs restent liés à une personne. Les projets (phase 3) seront liés à un espace.

-- ───────────── Dates de modification ─────────────
create function public.dater() returns trigger
language plpgsql set search_path = '' as $$ begin new.modifie_le := now(); return new; end $$;

-- Les anciennes lignes gardent une date vide : on ne connaît pas la vraie.
alter table public.goals add column modifie_le timestamptz;
alter table public.goals alter column modifie_le set default now();
alter table public.missions add column modifie_le timestamptz;
alter table public.missions alter column modifie_le set default now();
create trigger dater_objectif before update on public.goals for each row execute function public.dater();
create trigger dater_mission before update on public.missions for each row execute function public.dater();

-- Le sombre devient le thème des nouveaux comptes. Les comptes existants gardent leur réglage.
alter table public.profiles alter column theme set default 'sombre';

-- ───────────── Espaces : la même structure pour une personne seule ou une équipe ─────────────
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(nom) between 1 and 60),
  personnel_de uuid unique references public.profiles (id) on delete cascade, -- vide : c'est une équipe
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
create trigger dater_espace before update on public.workspaces for each row execute function public.dater();

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'membre' check (role in ('proprietaire', 'administrateur', 'membre', 'lecteur')),
  cree_le timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_personne on public.workspace_members (user_id);

-- Un espace personnel n'accueille que sa personne.
create function public.garder_espace_personnel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.workspaces where id = new.workspace_id and personnel_de is not null
      and (personnel_de <> new.user_id or new.role <> 'proprietaire')) then
    raise exception 'ESPACE_PERSONNEL';
  end if;
  return new;
end $$;
create trigger espace_personnel before insert or update on public.workspace_members
  for each row execute function public.garder_espace_personnel();

create function public.creer_espace_personnel() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  insert into public.workspaces (nom, personnel_de) values ('Mon espace', new.id) returning id into v;
  insert into public.workspace_members (workspace_id, user_id, role) values (v, new.id, 'proprietaire');
  return new;
end $$;
create trigger apres_profil after insert on public.profiles for each row execute function public.creer_espace_personnel();

-- Les comptes déjà créés reçoivent aussi leur espace.
insert into public.workspaces (nom, personnel_de) select 'Mon espace', id from public.profiles;
insert into public.workspace_members (workspace_id, user_id, role)
  select id, personnel_de, 'proprietaire' from public.workspaces where personnel_de is not null;

-- Aides pour les règles d'accès : elles ne répondent que pour la personne connectée.
create function public.mes_espaces() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select workspace_id from public.workspace_members where user_id = auth.uid() $$;
create function public.role_dans(p_espace uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.workspace_members where workspace_id = p_espace and user_id = auth.uid() $$;

-- ───────────── Journal des opérations sensibles ─────────────
-- Ni adresse IP, ni contenu : seulement quoi, qui et quand.
create table public.audit_logs (
  id bigint generated always as identity primary key,
  auteur_id uuid references public.profiles (id) on delete set null,
  workspace_id uuid references public.workspaces (id) on delete set null,
  action text not null check (action in ('mot_de_passe_change', 'donnees_exportees', 'compte_supprime', 'signalement_envoye')),
  cree_le timestamptz not null default now()
);
create index audit_logs_auteur on public.audit_logs (auteur_id, cree_le desc);
create index audit_logs_espace on public.audit_logs (workspace_id, cree_le desc) where workspace_id is not null;

create function public.journaliser(p_action text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_action not in ('mot_de_passe_change', 'donnees_exportees') then raise exception 'INTROUVABLE'; end if;
  perform public.limiter('journal', 60);
  delete from public.audit_logs where cree_le < now() - interval '1 year';
  insert into public.audit_logs (auteur_id, action) values (auth.uid(), p_action);
end $$;

create function public.journaliser_signalement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (auteur_id, action) values (new.user_id, 'signalement_envoye');
  return new;
end $$;
create trigger apres_signalement after insert on public.reports for each row execute function public.journaliser_signalement();

-- ───────────── Limites de volume, même sans passer par l'app ─────────────
create function public.limiter_objectifs() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.goals where user_id in (select user_id from nouvelles) group by user_id having count(*) > 100) then
    raise exception 'LIMITE_ATTEINTE'; end if;
  return null;
end $$;
create function public.limiter_etapes() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.steps where goal_id in (select goal_id from nouvelles) group by goal_id having count(*) > 60) then
    raise exception 'LIMITE_ATTEINTE'; end if;
  return null;
end $$;
create function public.limiter_missions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.missions where goal_id in (select goal_id from nouvelles) group by goal_id having count(*) > 5000) then
    raise exception 'LIMITE_ATTEINTE'; end if;
  return null;
end $$;
create trigger volume_objectifs after insert on public.goals referencing new table as nouvelles for each statement execute function public.limiter_objectifs();
create trigger volume_etapes after insert on public.steps referencing new table as nouvelles for each statement execute function public.limiter_etapes();
create trigger volume_missions after insert on public.missions referencing new table as nouvelles for each statement execute function public.limiter_missions();
alter table public.steps add constraint taches_raisonnables check (cardinality(taches) <= 100 and octet_length(taches::text) <= 30000) not valid;

-- Au plus 20 fichiers en attente de lecture par personne.
create function public.peut_deposer() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 20 from storage.objects where bucket_id = 'programmes' and (storage.foldername(name))[1] = auth.uid()::text $$;
drop policy "déposer ses programmes" on storage.objects;
create policy "déposer ses programmes" on storage.objects for insert to authenticated
  with check (bucket_id = 'programmes' and (storage.foldername(name))[1] = (select auth.uid())::text and public.peut_deposer());

-- ───────────── Compte ─────────────
-- L'export garde son contenu et ajoute les espaces et le journal.
alter function public.exporter_donnees() rename to exporter_suivi;
create function public.exporter_donnees() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.exporter_suivi() || jsonb_build_object(
    'espaces', coalesce((select jsonb_agg(jsonb_build_object('nom', w.nom, 'personnel', w.personnel_de is not null, 'role', m.role, 'depuis', m.cree_le) order by m.cree_le)
      from public.workspace_members m join public.workspaces w on w.id = m.workspace_id where m.user_id = auth.uid()), '[]'),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('action', action, 'cree_le', cree_le) order by cree_le)
      from public.audit_logs where auteur_id = auth.uid()), '[]'));
$$;

create or replace function public.supprimer_compte() returns void
language plpgsql security definer set search_path = '' as $$
declare v_equipes uuid[];
begin
  if auth.uid() is null then raise exception 'INTROUVABLE'; end if;
  -- Équipes dont la personne est la seule propriétaire.
  select coalesce(array_agg(m.workspace_id), '{}') into v_equipes
    from public.workspace_members m join public.workspaces w on w.id = m.workspace_id
    where m.user_id = auth.uid() and m.role = 'proprietaire' and w.personnel_de is null
      and not exists (select 1 from public.workspace_members a where a.workspace_id = m.workspace_id and a.role = 'proprietaire' and a.user_id <> m.user_id);
  if exists (select 1 from public.workspace_members where workspace_id = any (v_equipes) and user_id <> auth.uid()) then
    raise exception 'DERNIER_PROPRIETAIRE'; -- le travail des autres ne doit pas disparaître
  end if;
  delete from public.workspaces where id = any (v_equipes);
  insert into public.audit_logs (auteur_id, action) values (auth.uid(), 'compte_supprime');
  delete from public.rate_limits where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

-- ───────────── Accès : lecture seule, les changements passeront par des fonctions ─────────────
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.audit_logs enable row level security;
create policy "voir ses espaces" on public.workspaces for select to authenticated using (id in (select public.mes_espaces()));
create policy "voir les membres de ses espaces" on public.workspace_members for select to authenticated using (workspace_id in (select public.mes_espaces()));
create policy "voir son journal" on public.audit_logs for select to authenticated
  using (auteur_id = (select auth.uid()) or public.role_dans(workspace_id) in ('proprietaire', 'administrateur'));

revoke all on public.workspaces, public.workspace_members, public.audit_logs from anon, authenticated;
grant select on public.workspaces, public.workspace_members, public.audit_logs to authenticated;

revoke execute on function public.dater(), public.garder_espace_personnel(), public.creer_espace_personnel(), public.mes_espaces(), public.role_dans(uuid),
  public.journaliser(text), public.journaliser_signalement(), public.limiter_objectifs(), public.limiter_etapes(), public.limiter_missions(),
  public.peut_deposer(), public.exporter_suivi(), public.exporter_donnees() from public, anon, authenticated;
grant execute on function public.mes_espaces(), public.role_dans(uuid), public.journaliser(text), public.peut_deposer(), public.exporter_donnees() to authenticated;
