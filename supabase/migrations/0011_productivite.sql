-- Mon Dojo, phase 4 : calendrier, cibles chiffrées, concentration libre et statistiques.
-- Les tables existantes ne changent pas.

-- ───────────── Événements : ils appartiennent à un espace, comme les projets ─────────────
create table public.events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  auteur_id uuid default auth.uid() references public.profiles (id) on delete set null,
  task_id uuid,
  titre text not null check (char_length(titre) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  date date not null,
  debut time,
  fin time,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now(),
  constraint evenement_heures check ((debut is null and fin is null) or (debut is not null and fin is not null and debut < fin)),
  foreign key (task_id, workspace_id) references public.tasks (id, workspace_id) on delete set null (task_id)
);
create index events_espace on public.events (workspace_id, date);
create index events_tache on public.events (task_id) where task_id is not null;
create trigger dater_evenement before update on public.events for each row execute function public.dater();

-- ───────────── Cibles chiffrées : une quantité à atteindre à chaque période ─────────────
create table public.targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 120),
  periode text not null check (periode in ('jour', 'semaine', 'mois', 'trimestre', 'annee')),
  -- « manuel » : la personne note elle-même. Sinon, le calcul vient de son activité réelle.
  source text not null check (source in ('manuel', 'temps', 'concentration', 'missions', 'taches')),
  unite text not null default '' check (char_length(unite) <= 30),
  cible numeric not null check (cible > 0 and cible <= 100000000), -- en minutes pour « temps » et « concentration »
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now(),
  unique (id, user_id)
);
create index targets_personne on public.targets (user_id, cree_le);
create trigger dater_cible before update on public.targets for each row execute function public.dater();

create table public.target_entries (
  id uuid primary key default gen_random_uuid(),
  target_id uuid not null,
  user_id uuid not null default auth.uid(),
  date date not null,
  valeur numeric not null check (valeur > 0 and valeur <= 100000000),
  cree_le timestamptz not null default now(),
  foreign key (target_id, user_id) references public.targets (id, user_id) on delete cascade
);
create index target_entries_cible on public.target_entries (target_id, date);
create index target_entries_personne on public.target_entries (user_id, date);

-- ───────────── Concentration libre, sans mission ─────────────
create table public.focus_sessions (
  id uuid primary key, -- choisi par l'appareil : un second envoi ne crée pas de doublon
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  task_id uuid references public.tasks (id) on delete set null,
  sujet text not null default '' check (char_length(sujet) <= 120),
  date date not null,
  minutes int not null check (minutes between 1 and 1440),
  cree_le timestamptz not null default now()
);
create index focus_sessions_personne on public.focus_sessions (user_id, date);
create index focus_sessions_projet on public.focus_sessions (project_id) where project_id is not null;
create index focus_sessions_tache on public.focus_sessions (task_id) where task_id is not null;

-- Le temps d'une séance s'ajoute au temps passé de sa tâche, en une seule opération.
create function public.noter_concentration(p_id uuid, p_minutes int, p_sujet text, p_projet uuid, p_tache uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_projet uuid := p_projet;
begin
  if auth.uid() is null then raise exception 'INTROUVABLE'; end if;
  if exists (select 1 from public.focus_sessions where id = p_id and user_id = auth.uid()) then return; end if; -- déjà reçue
  perform public.limiter('concentration', 60);
  if p_tache is not null then
    select project_id into v_projet from public.tasks where id = p_tache and workspace_id in (select public.espaces_modifiables());
    if not found then raise exception 'INTROUVABLE'; end if;
  elsif p_projet is not null and not exists (select 1 from public.projects where id = p_projet and workspace_id in (select public.espaces_modifiables())) then
    raise exception 'INTROUVABLE';
  end if;
  insert into public.focus_sessions (id, user_id, project_id, task_id, sujet, date, minutes)
    values (p_id, auth.uid(), v_projet, p_tache, btrim(coalesce(p_sujet, '')), public.jour_local(auth.uid()), p_minutes)
    on conflict (id) do nothing;
  if not found then return; end if;
  update public.tasks set minutes_passees = least(60000, minutes_passees + p_minutes) where id = p_tache;
end $$;

create function public.supprimer_concentration(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_tache uuid; v_minutes int;
begin
  delete from public.focus_sessions where id = p_id and user_id = auth.uid() returning task_id, minutes into v_tache, v_minutes;
  if not found then raise exception 'INTROUVABLE'; end if;
  update public.tasks set minutes_passees = greatest(0, minutes_passees - v_minutes)
    where id = v_tache and workspace_id in (select public.espaces_modifiables());
end $$;

-- ───────────── Limites ─────────────
create trigger volume_evenements after insert on public.events referencing new table as nouvelles for each statement execute function public.limiter_volume('workspace_id', '5000');
create trigger volume_cibles after insert on public.targets referencing new table as nouvelles for each statement execute function public.limiter_volume('user_id', '50');
create trigger volume_saisies after insert on public.target_entries referencing new table as nouvelles for each statement execute function public.limiter_volume('target_id', '5000');
create trigger volume_concentration after insert on public.focus_sessions referencing new table as nouvelles for each statement execute function public.limiter_volume('user_id', '50000');

-- ───────────── Accès ─────────────
alter table public.events enable row level security;
alter table public.targets enable row level security;
alter table public.target_entries enable row level security;
alter table public.focus_sessions enable row level security;

create policy "voir les événements" on public.events for select to authenticated using (workspace_id in (select public.mes_espaces()));
create policy "créer un événement" on public.events for insert to authenticated with check (workspace_id in (select public.espaces_modifiables()));
create policy "modifier un événement" on public.events for update to authenticated using (workspace_id in (select public.espaces_modifiables()));
create policy "supprimer un événement" on public.events for delete to authenticated using (workspace_id in (select public.espaces_modifiables()));
create policy "ses cibles" on public.targets for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ses saisies" on public.target_entries for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ses séances libres" on public.focus_sessions for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.events, public.targets, public.target_entries, public.focus_sessions from anon, authenticated;
grant select, delete on public.events, public.targets, public.target_entries to authenticated;
grant select on public.focus_sessions to authenticated;
grant insert (workspace_id, task_id, titre, description, date, debut, fin), update (task_id, titre, description, date, debut, fin) on public.events to authenticated;
grant insert (nom, periode, source, unite, cible), update (nom, periode, unite, cible) on public.targets to authenticated;
grant insert (target_id, date, valeur) on public.target_entries to authenticated;

-- ───────────── Activité par jour : la seule source des statistiques (RLS s'applique) ─────────────
-- prevues : missions et tâches attendues ce jour-là. tenues : celles qui sont faites, même en retard.
-- Une mission décalée après son jour garde sa trace dans missed_days : elle compte comme prévue et non tenue.
create function public.activite_par_jour(p_de date, p_a date) returns jsonb
language sql stable set search_path = '' as $$
  with l as (
    select date jour, minutes travail, 0 concentration, 0 seances, 1 missions, 0 taches, 0 prevues, 0 tenues from public.sessions where date between p_de and p_a
    union all select date, 0, minutes, 1, 0, 0, 0, 0 from public.focus_sessions where date between p_de and p_a
    union all select terminee_le, 0, 0, 0, 0, 1, 0, 0 from public.tasks where responsable_id = auth.uid() and terminee_le between p_de and p_a
    union all select m.date, 0, 0, 0, 0, 0, 1, (m.statut = 'faite')::int from public.missions m join public.goals g on g.id = m.goal_id
      where m.date between p_de and p_a and (m.statut = 'faite' or g.statut = 'actif')
    union all select date, 0, 0, 0, 0, 0, 1, 0 from public.missed_days where date between p_de and p_a
    union all select t.echeance, 0, 0, 0, 0, 0, 1, (t.statut = 'terminee')::int from public.tasks t join public.projects p on p.id = t.project_id
      where t.responsable_id = auth.uid() and t.echeance between p_de and p_a and (t.statut = 'terminee' or p.statut = 'actif')),
  j as (select jour, sum(travail)::int travail, sum(concentration)::int concentration, sum(seances)::int seances, sum(missions)::int missions,
      sum(taches)::int taches, sum(prevues)::int prevues, sum(tenues)::int tenues from l group by jour)
  select coalesce(jsonb_agg(to_jsonb(j) order by jour), '[]') from j $$;

-- ───────────── Export ─────────────
alter function public.exporter_donnees() rename to exporter_projets;
create function public.exporter_donnees() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.exporter_projets() || jsonb_build_object(
    'evenements', coalesce((select jsonb_agg(to_jsonb(e) - 'workspace_id' - 'auteur_id' order by e.date, e.debut) from public.events e where e.auteur_id = auth.uid()), '[]'),
    'cibles', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id' || jsonb_build_object('saisies',
        coalesce((select jsonb_agg(jsonb_build_object('date', s.date, 'valeur', s.valeur) order by s.date) from public.target_entries s where s.target_id = c.id), '[]')) order by c.cree_le)
      from public.targets c where c.user_id = auth.uid()), '[]'),
    'concentration', coalesce((select jsonb_agg(to_jsonb(f) - 'user_id' order by f.cree_le) from public.focus_sessions f where f.user_id = auth.uid()), '[]'));
$$;

revoke execute on function public.noter_concentration(uuid, int, text, uuid, uuid), public.supprimer_concentration(uuid), public.activite_par_jour(date, date),
  public.exporter_projets(), public.exporter_donnees() from public, anon, authenticated;
grant execute on function public.noter_concentration(uuid, int, text, uuid, uuid), public.supprimer_concentration(uuid), public.activite_par_jour(date, date),
  public.exporter_donnees() to authenticated;
