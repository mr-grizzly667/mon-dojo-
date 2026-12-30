-- Mon Dojo, phase 3 : projets, tâches, sous-tâches, jalons et activité.
-- Tout appartient à un espace. Les objectifs et les missions ne changent pas.

create function public.espaces_modifiables() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select workspace_id from public.workspace_members where user_id = auth.uid() and role in ('proprietaire', 'administrateur', 'membre') $$;

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  proprietaire_id uuid default auth.uid() references public.profiles (id) on delete set null,
  nom text not null check (char_length(nom) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  categorie text not null default '' check (char_length(categorie) <= 40),
  icone text not null check (char_length(icone) between 1 and 16),
  debut date,
  echeance date,
  priorite text not null default 'normale' check (priorite in ('basse', 'normale', 'haute', 'urgente')),
  statut text not null default 'actif' check (statut in ('actif', 'pause', 'termine', 'archive')),
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now(),
  constraint projet_dates check (debut <= echeance),
  unique (id, workspace_id)
);
create index projects_espace on public.projects (workspace_id, statut);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  workspace_id uuid not null,
  titre text not null check (char_length(titre) between 1 and 120),
  date date,
  atteint_le date,
  cree_le timestamptz not null default now(),
  unique (id, project_id),
  foreign key (project_id, workspace_id) references public.projects (id, workspace_id) on delete cascade
);
create index milestones_projet on public.milestones (project_id, date);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  workspace_id uuid not null,
  milestone_id uuid,
  responsable_id uuid default auth.uid() references public.profiles (id) on delete set null,
  titre text not null check (char_length(titre) between 1 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  priorite text not null default 'normale' check (priorite in ('basse', 'normale', 'haute', 'urgente')),
  statut text not null default 'a_faire' check (statut in ('a_faire', 'en_cours', 'en_revision', 'terminee')),
  debut date,
  echeance date,
  minutes_estimees int check (minutes_estimees between 1 and 60000),
  minutes_passees int not null default 0 check (minutes_passees between 0 and 60000),
  terminee_le date, -- remplie par la base
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now(),
  constraint tache_dates check (debut <= echeance),
  unique (id, workspace_id),
  foreign key (project_id, workspace_id) references public.projects (id, workspace_id) on delete cascade,
  foreign key (milestone_id, project_id) references public.milestones (id, project_id) on delete set null (milestone_id)
);
create index tasks_projet on public.tasks (project_id, statut);
create index tasks_responsable on public.tasks (responsable_id, echeance) where statut <> 'terminee';
create index tasks_jalon on public.tasks (milestone_id) where milestone_id is not null;

create table public.subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  workspace_id uuid not null,
  titre text not null check (char_length(titre) between 1 and 200),
  faite boolean not null default false,
  cree_le timestamptz not null default now(),
  foreign key (task_id, workspace_id) references public.tasks (id, workspace_id) on delete cascade
);
create index subtasks_tache on public.subtasks (task_id, cree_le);

create table public.activity_logs (
  id bigint generated always as identity primary key,
  project_id uuid not null,
  workspace_id uuid not null,
  auteur_id uuid references public.profiles (id) on delete set null,
  action text not null check (action in ('projet_cree', 'tache_creee', 'tache_terminee', 'tache_rouverte', 'jalon_atteint')),
  titre text not null,
  cree_le timestamptz not null default now(),
  foreign key (project_id, workspace_id) references public.projects (id, workspace_id) on delete cascade
);
create index activity_logs_projet on public.activity_logs (project_id, id desc);
create index activity_logs_espace on public.activity_logs (workspace_id, id desc);

create trigger dater_projet before update on public.projects for each row execute function public.dater();
create trigger dater_tache before update on public.tasks for each row execute function public.dater();

-- ───────────── Règles des tâches ─────────────
create function public.verifier_tache() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.responsable_id is not null and (tg_op = 'INSERT' or new.responsable_id is distinct from old.responsable_id)
    and not exists (select 1 from public.workspace_members where workspace_id = new.workspace_id and user_id = new.responsable_id) then
    raise exception 'RESPONSABLE_HORS_ESPACE';
  end if;
  new.terminee_le := case when new.statut <> 'terminee' then null
    when tg_op = 'UPDATE' and old.statut = 'terminee' then old.terminee_le
    else coalesce(public.jour_local(auth.uid()), current_date) end;
  return new;
end $$;
create trigger regles_tache before insert or update on public.tasks for each row execute function public.verifier_tache();

create function public.noter_activite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_action text; v_projet uuid; v_titre text;
begin
  if tg_table_name = 'projects' then v_action := 'projet_cree'; v_projet := new.id; v_titre := new.nom;
  else
    v_projet := new.project_id; v_titre := new.titre;
    if tg_table_name = 'milestones' then
      if new.atteint_le is not null and old.atteint_le is null then v_action := 'jalon_atteint'; end if;
    elsif tg_op = 'INSERT' then v_action := 'tache_creee';
    elsif new.statut = 'terminee' and old.statut <> 'terminee' then v_action := 'tache_terminee';
    elsif new.statut <> 'terminee' and old.statut = 'terminee' then v_action := 'tache_rouverte'; end if;
  end if;
  if v_action is null then return new; end if;
  insert into public.activity_logs (project_id, workspace_id, auteur_id, action, titre) values (v_projet, new.workspace_id, auth.uid(), v_action, v_titre);
  -- Les 300 dernières lignes suffisent.
  delete from public.activity_logs where project_id = v_projet
    and id <= (select id from public.activity_logs where project_id = v_projet order by id desc offset 300 limit 1);
  return new;
end $$;
create trigger activite_projet after insert on public.projects for each row execute function public.noter_activite();
create trigger activite_tache after insert or update of statut on public.tasks for each row execute function public.noter_activite();
create trigger activite_jalon after update of atteint_le on public.milestones for each row execute function public.noter_activite();

-- Supprimer un projet efface ses tâches : c'est une opération sensible.
alter table public.audit_logs drop constraint audit_logs_action_check;
alter table public.audit_logs add constraint audit_logs_action_check
  check (action in ('mot_de_passe_change', 'donnees_exportees', 'compte_supprime', 'signalement_envoye', 'projet_supprime'));
create function public.journaliser_projet() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Rien à noter quand l'espace entier disparaît.
  if exists (select 1 from public.workspaces where id = old.workspace_id) then
    insert into public.audit_logs (auteur_id, workspace_id, action) values (auth.uid(), old.workspace_id, 'projet_supprime');
  end if;
  return old;
end $$;
create trigger apres_projet_supprime after delete on public.projects for each row execute function public.journaliser_projet();

-- ───────────── Limites ─────────────
create function public.limiter_volume() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v boolean;
begin
  -- tg_argv : colonne de regroupement, puis nombre maximum
  execute format('select exists (select 1 from public.%I where %I in (select %I from nouvelles) group by %I having count(*) > %s)',
    tg_table_name, tg_argv[0], tg_argv[0], tg_argv[0], tg_argv[1]::int) into v;
  if v then raise exception 'LIMITE_ATTEINTE'; end if;
  return null;
end $$;
create trigger volume_projets after insert on public.projects referencing new table as nouvelles for each statement execute function public.limiter_volume('workspace_id', '200');
create trigger volume_jalons after insert on public.milestones referencing new table as nouvelles for each statement execute function public.limiter_volume('project_id', '50');
create trigger volume_taches after insert on public.tasks referencing new table as nouvelles for each statement execute function public.limiter_volume('project_id', '1000');
create trigger volume_sous_taches after insert on public.subtasks referencing new table as nouvelles for each statement execute function public.limiter_volume('task_id', '50');

-- ───────────── Accès ─────────────
alter table public.projects enable row level security;
alter table public.milestones enable row level security;
alter table public.tasks enable row level security;
alter table public.subtasks enable row level security;
alter table public.activity_logs enable row level security;

create policy "voir les projets" on public.projects for select to authenticated using (workspace_id in (select public.mes_espaces()));
create policy "créer un projet" on public.projects for insert to authenticated with check (workspace_id in (select public.espaces_modifiables()));
create policy "modifier un projet" on public.projects for update to authenticated
  using (workspace_id in (select public.espaces_modifiables())) with check (workspace_id in (select public.espaces_modifiables()));
create policy "supprimer un projet" on public.projects for delete to authenticated
  using (workspace_id in (select public.espaces_modifiables())
    and (proprietaire_id = (select auth.uid()) or public.role_dans(workspace_id) in ('proprietaire', 'administrateur')));

create policy "voir les jalons" on public.milestones for select to authenticated using (workspace_id in (select public.mes_espaces()));
create policy "créer un jalon" on public.milestones for insert to authenticated with check (workspace_id in (select public.espaces_modifiables()));
create policy "modifier un jalon" on public.milestones for update to authenticated using (workspace_id in (select public.espaces_modifiables()));
create policy "supprimer un jalon" on public.milestones for delete to authenticated using (workspace_id in (select public.espaces_modifiables()));

create policy "voir les tâches" on public.tasks for select to authenticated using (workspace_id in (select public.mes_espaces()));
create policy "créer une tâche" on public.tasks for insert to authenticated with check (workspace_id in (select public.espaces_modifiables()));
create policy "modifier une tâche" on public.tasks for update to authenticated using (workspace_id in (select public.espaces_modifiables()));
create policy "supprimer une tâche" on public.tasks for delete to authenticated using (workspace_id in (select public.espaces_modifiables()));

create policy "voir les sous-tâches" on public.subtasks for select to authenticated using (workspace_id in (select public.mes_espaces()));
create policy "créer une sous-tâche" on public.subtasks for insert to authenticated with check (workspace_id in (select public.espaces_modifiables()));
create policy "modifier une sous-tâche" on public.subtasks for update to authenticated using (workspace_id in (select public.espaces_modifiables()));
create policy "supprimer une sous-tâche" on public.subtasks for delete to authenticated using (workspace_id in (select public.espaces_modifiables()));

create policy "voir l'activité" on public.activity_logs for select to authenticated using (workspace_id in (select public.mes_espaces()));

revoke all on public.projects, public.milestones, public.tasks, public.subtasks, public.activity_logs from anon, authenticated;
grant select, delete on public.projects, public.milestones, public.tasks, public.subtasks to authenticated;
grant select on public.activity_logs to authenticated;
-- Colonne par colonne : on ne change ni l'espace, ni le propriétaire, ni les dates calculées.
grant insert (workspace_id, nom, description, categorie, icone, debut, echeance, priorite, statut),
  update (nom, description, categorie, icone, debut, echeance, priorite, statut) on public.projects to authenticated;
grant insert (project_id, workspace_id, titre, date), update (titre, date, atteint_le) on public.milestones to authenticated;
grant insert (project_id, workspace_id, milestone_id, responsable_id, titre, description, priorite, statut, debut, echeance, minutes_estimees, minutes_passees),
  update (milestone_id, responsable_id, titre, description, priorite, statut, debut, echeance, minutes_estimees, minutes_passees) on public.tasks to authenticated;
grant insert (task_id, workspace_id, titre), update (titre, faite) on public.subtasks to authenticated;

-- ───────────── Lectures groupées (RLS s'applique) ─────────────
-- Avancement d'une tâche : terminée = 100 %. Sinon, ses sous-tâches faites comptent jusqu'à 90 %.
-- Avancement d'un projet : la moyenne de ses tâches.
create function public.resume_projets(p_jour date, p_projet uuid) returns table (project_id uuid, total int, terminees int, en_retard int, progression int)
language sql stable set search_path = '' as $$
  select t.project_id, count(*)::int, (count(*) filter (where t.statut = 'terminee'))::int,
    (count(*) filter (where t.statut <> 'terminee' and t.echeance < p_jour))::int,
    floor(100 * avg(case when t.statut = 'terminee' then 1 when s.total > 0 then 0.9 * s.faites / s.total else 0 end))::int
  from public.tasks t
  left join (select task_id, count(*) total, count(*) filter (where faite) faites from public.subtasks group by task_id) s on s.task_id = t.id
  where p_projet is null or t.project_id = p_projet
  group by t.project_id $$;

create function public.vue_projet(p_projet uuid, p_jour date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('projet', to_jsonb(p), 'role', public.role_dans(p.workspace_id),
    'resume', (select to_jsonb(r) from public.resume_projets(p_jour, p.id) r),
    'jalons', coalesce((select jsonb_agg(to_jsonb(j) order by j.date nulls last, j.cree_le) from public.milestones j where j.project_id = p.id), '[]'),
    'taches', coalesce((select jsonb_agg(to_jsonb(t) - 'description' || jsonb_build_object('sous_total', coalesce(s.total, 0), 'sous_faites', coalesce(s.faites, 0))
        order by array_position(array['urgente', 'haute', 'normale', 'basse'], t.priorite), t.echeance nulls last, t.cree_le)
      from public.tasks t
      left join (select task_id, count(*) total, count(*) filter (where faite) faites from public.subtasks group by task_id) s on s.task_id = t.id
      where t.project_id = p.id), '[]'),
    'activites', coalesce((select jsonb_agg(to_jsonb(a) order by a.id desc) from (select id, action, titre, cree_le from public.activity_logs where project_id = p.id order by id desc limit 30) a), '[]'))
  from public.projects p where p.id = p_projet $$;

-- Pour l'accueil : les tâches confiées à la personne, dans les projets actifs.
create function public.tableau_projets(p_jour date, p_lundi date) returns jsonb
language sql stable set search_path = '' as $$
  with miennes as (
    select t.*, p.nom projet, p.icone, p.statut projet_statut from public.tasks t join public.projects p on p.id = t.project_id where t.responsable_id = auth.uid())
  select jsonb_build_object(
    'projets', (select count(*) from public.projects),
    'actifs', (select count(*) from public.projects where statut = 'actif'),
    'terminees', (select count(*) from miennes where terminee_le >= p_lundi),
    'attente', (select count(*) from miennes where statut <> 'terminee' and projet_statut = 'actif'),
    'retard', (select count(*) from miennes where statut <> 'terminee' and projet_statut = 'actif' and echeance < p_jour),
    'taches', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select id, project_id, titre, priorite, statut, echeance, minutes_estimees, projet, icone from miennes
      where statut <> 'terminee' and projet_statut = 'actif' and (echeance <= p_jour or debut <= p_jour or statut = 'en_cours')
      order by echeance nulls last, array_position(array['urgente', 'haute', 'normale', 'basse'], priorite), cree_le limit 6) x), '[]'),
    'activites', coalesce((select jsonb_agg(to_jsonb(a) order by a.id desc) from (
      select a.id, a.project_id, a.action, a.titre, a.cree_le from public.activity_logs a order by a.id desc limit 4) a), '[]')) $$;

-- ───────────── Export ─────────────
create or replace function public.exporter_donnees() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.exporter_suivi() || jsonb_build_object(
    'espaces', coalesce((select jsonb_agg(jsonb_build_object('nom', w.nom, 'personnel', w.personnel_de is not null, 'role', m.role, 'depuis', m.cree_le) order by m.cree_le)
      from public.workspace_members m join public.workspaces w on w.id = m.workspace_id where m.user_id = auth.uid()), '[]'),
    -- Ses projets, et non ceux des autres membres d'une équipe.
    'projets', coalesce((select jsonb_agg(to_jsonb(p) - 'workspace_id' - 'proprietaire_id' || jsonb_build_object(
        'jalons', coalesce((select jsonb_agg(to_jsonb(j) - 'workspace_id' - 'project_id' order by j.date nulls last) from public.milestones j where j.project_id = p.id), '[]'),
        'taches', coalesce((select jsonb_agg(to_jsonb(t) - 'workspace_id' - 'project_id' - 'responsable_id' || jsonb_build_object(
            'sous_taches', coalesce((select jsonb_agg(jsonb_build_object('titre', s.titre, 'faite', s.faite) order by s.cree_le) from public.subtasks s where s.task_id = t.id), '[]')) order by t.cree_le)
          from public.tasks t where t.project_id = p.id), '[]')) order by p.cree_le)
      from public.projects p where p.proprietaire_id = auth.uid()), '[]'),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('action', action, 'cree_le', cree_le) order by cree_le)
      from public.audit_logs where auteur_id = auth.uid()), '[]'));
$$;

revoke execute on function public.espaces_modifiables(), public.verifier_tache(), public.noter_activite(), public.journaliser_projet(), public.limiter_volume(),
  public.resume_projets(date, uuid), public.vue_projet(uuid, date), public.tableau_projets(date, date) from public, anon, authenticated;
grant execute on function public.espaces_modifiables(), public.resume_projets(date, uuid), public.vue_projet(uuid, date), public.tableau_projets(date, date) to authenticated;
