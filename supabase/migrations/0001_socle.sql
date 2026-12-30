-- Mon Dojo, étape a : comptes, objectifs, étapes et missions.
-- Chaque table a Row Level Security : une personne ne voit que ses lignes.

-- ───────────── Compte ─────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  prenom text not null check (char_length(prenom) between 1 and 40),
  fuseau text not null default 'Africa/Abidjan',
  theme text not null default 'auto' check (theme in ('auto', 'clair', 'sombre')),
  cree_le timestamptz not null default now()
);

create function public.fuseau_valide(p text) returns boolean
language plpgsql stable set search_path = '' as $$
begin
  if p is null then return false; end if;
  perform now() at time zone p;
  return true;
exception when others then
  return false;
end $$;

alter table public.profiles add constraint fuseau_connu check (public.fuseau_valide(fuseau));

-- Crée le profil dès l'inscription.
create function public.creer_profil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_fuseau text := new.raw_user_meta_data ->> 'fuseau';
  v_prenom text := left(btrim(coalesce(new.raw_user_meta_data ->> 'prenom', '')), 40);
begin
  insert into public.profiles (id, prenom, fuseau) values (
    new.id,
    case when v_prenom = '' then 'Élève' else v_prenom end,
    case when public.fuseau_valide(v_fuseau) then v_fuseau else 'Africa/Abidjan' end
  );
  return new;
end $$;

create trigger apres_inscription after insert on auth.users
  for each row execute function public.creer_profil();

-- ───────────── Modèles (un nouveau domaine = une nouvelle ligne) ─────────────
create table public.templates (
  id text primary key,
  nom text not null,
  description text not null,
  icone text not null,
  couleur text not null,
  mots_cles text[] not null default '{}',
  suivi text not null check (suivi in ('tache', 'duree', 'quantite', 'projet')),
  unite text,
  quantite_seance numeric,
  heures_indicatives numeric,
  premiere_mission text not null,
  etapes jsonb not null,
  ordre int not null default 0,
  actif boolean not null default true
);

-- ───────────── Objectifs ─────────────
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  template_id text references public.templates (id) on delete set null,
  nom text not null check (char_length(nom) between 3 and 120),
  icone text not null check (char_length(icone) <= 16),
  couleur text not null check (char_length(couleur) <= 20),
  resultat text not null check (char_length(resultat) between 1 and 300),
  date_cible date,
  heures_estimees numeric check (heures_estimees > 0 and heures_estimees <= 10000),
  suivi text not null check (suivi in ('tache', 'duree', 'quantite', 'projet')),
  unite text check (char_length(unite) <= 30),
  quantite_seance numeric check (quantite_seance > 0),
  statut text not null default 'actif' check (statut in ('actif', 'pause', 'atteint', 'abandonne')),
  cree_le timestamptz not null default now(),
  termine_le timestamptz,
  unique (id, user_id)
);
create index goals_utilisateur on public.goals (user_id, statut);

-- La raison est séparée : elle ne sera jamais visible par un binôme.
create table public.goal_private (
  goal_id uuid primary key,
  user_id uuid not null default auth.uid(),
  raison text not null check (char_length(raison) between 1 and 500),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

create table public.goal_schedule (
  goal_id uuid not null,
  user_id uuid not null default auth.uid(),
  jour int not null check (jour between 1 and 7), -- 1 = lundi
  minutes int not null check (minutes between 5 and 600),
  primary key (goal_id, jour),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

create table public.steps (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null,
  user_id uuid not null default auth.uid(),
  position int not null,
  titre text not null check (char_length(titre) between 1 and 120),
  critere text not null check (char_length(critere) between 1 and 300),
  taches text[] not null default '{}',
  validee_le timestamptz,
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
create index steps_objectif on public.steps (goal_id, position);

create table public.missions (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null,
  user_id uuid not null default auth.uid(),
  step_id uuid,
  date date not null, -- date locale : ne bouge pas si la personne voyage
  position int not null,
  titre text not null check (char_length(titre) between 1 and 200),
  minutes int not null check (minutes between 1 and 600),
  duree_estimee boolean not null default false,
  quantite numeric check (quantite > 0),
  type text not null default 'normale' check (type in ('normale', 'revision', 'reprise')),
  origine text not null default 'generee' check (origine in ('generee', 'modifiee', 'import')),
  statut text not null default 'a_faire' check (statut in ('a_faire', 'faite')),
  faite_date date,
  check ((statut = 'faite') = (faite_date is not null)),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade,
  foreign key (step_id, user_id) references public.steps (id, user_id) on delete set null (step_id)
);
create index missions_a_faire on public.missions (user_id, date) where statut = 'a_faire';
create index missions_faites on public.missions (user_id, faite_date) where statut = 'faite';
create index missions_objectif on public.missions (goal_id, position);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null unique, -- une seule séance finale par mission : pas de doublon
  goal_id uuid not null,
  user_id uuid not null default auth.uid(),
  date date not null,
  minutes int not null check (minutes between 0 and 1440),
  quantite numeric check (quantite >= 0),
  difficulte int check (difficulte between 1 and 5),
  cree_le timestamptz not null default now(),
  foreign key (mission_id, user_id) references public.missions (id, user_id) on delete cascade,
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
create index sessions_objectif on public.sessions (goal_id, date);

create table public.mission_notes (
  mission_id uuid primary key,
  user_id uuid not null default auth.uid(),
  note text not null check (char_length(note) between 1 and 2000),
  foreign key (mission_id, user_id) references public.missions (id, user_id) on delete cascade
);

-- ───────────── Limitation des requêtes ─────────────
create table public.rate_limits (
  user_id uuid not null,
  action text not null,
  fenetre timestamptz not null,
  compte int not null default 1,
  primary key (user_id, action, fenetre)
);

create function public.limiter(p_action text, p_max int) returns void
language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  delete from public.rate_limits
    where user_id = auth.uid() and fenetre < now() - interval '1 day';
  insert into public.rate_limits as r (user_id, action, fenetre)
    values (auth.uid(), left(p_action, 40), date_trunc('hour', now()))
    on conflict (user_id, action, fenetre) do update set compte = r.compte + 1
    returning compte into v;
  if v > p_max then raise exception 'TROP_DE_REQUETES'; end if;
end $$;

-- ───────────── 3 objectifs actifs au maximum ─────────────
create function public.verifier_objectifs_actifs() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.statut = 'actif' and (tg_op = 'INSERT' or old.statut <> 'actif') then
    -- Le verrou évite que deux demandes simultanées passent ensemble.
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
    if (select count(*) from public.goals
        where user_id = new.user_id and statut = 'actif' and id <> new.id) >= 3 then
      raise exception 'MAX_OBJECTIFS_ACTIFS';
    end if;
  end if;
  new.termine_le := case when new.statut in ('atteint', 'abandonne')
    then coalesce(new.termine_le, now()) end;
  return new;
end $$;

create trigger limite_objectifs before insert or update on public.goals
  for each row execute function public.verifier_objectifs_actifs();

-- ───────────── Opérations en une seule transaction ─────────────
-- Ces fonctions s'exécutent avec les droits de la personne connectée : RLS s'applique.
create function public.inserer_missions(p_goal uuid, p_etapes uuid[], p jsonb) returns void
language sql set search_path = '' as $$
  insert into public.missions
    (goal_id, step_id, date, position, titre, minutes, duree_estimee, quantite, type, origine)
  select p_goal, p_etapes[(m ->> 'etape')::int + 1], (m ->> 'date')::date, (m ->> 'position')::int,
    m ->> 'titre', (m ->> 'minutes')::int, coalesce((m ->> 'duree_estimee')::boolean, false),
    (m ->> 'quantite')::numeric, coalesce(m ->> 'type', 'normale'), coalesce(m ->> 'origine', 'generee')
  from jsonb_array_elements(p) m;
$$;

create function public.creer_objectif(p jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_goal uuid;
  v_etapes uuid[] := '{}';
  v_id uuid;
  e record;
begin
  perform public.limiter('creer_objectif', 20);
  insert into public.goals (template_id, nom, icone, couleur, resultat, date_cible, heures_estimees,
      suivi, unite, quantite_seance, statut)
    values (p ->> 'template_id', p ->> 'nom', p ->> 'icone', p ->> 'couleur', p ->> 'resultat',
      (p ->> 'date_cible')::date, (p ->> 'heures_estimees')::numeric, p ->> 'suivi', p ->> 'unite',
      (p ->> 'quantite_seance')::numeric, coalesce(p ->> 'statut', 'actif'))
    returning id into v_goal;
  insert into public.goal_private (goal_id, raison) values (v_goal, p ->> 'raison');
  insert into public.goal_schedule (goal_id, jour, minutes)
    select v_goal, (h ->> 'jour')::int, (h ->> 'minutes')::int from jsonb_array_elements(p -> 'horaire') h;
  for e in select value, ordinality from jsonb_array_elements(p -> 'etapes') with ordinality loop
    insert into public.steps (goal_id, position, titre, critere, taches)
      values (v_goal, e.ordinality, e.value ->> 'titre', e.value ->> 'critere',
        array(select jsonb_array_elements_text(coalesce(e.value -> 'taches', '[]'))))
      returning id into v_id;
    v_etapes := v_etapes || v_id;
  end loop;
  perform public.inserer_missions(v_goal, v_etapes, p -> 'missions');
  return v_goal;
end $$;

-- Si « missions » est fourni, remplace les missions générées encore à faire.
-- Les missions terminées ou modifiées à la main ne changent jamais.
create function public.modifier_objectif(p_goal uuid, p jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  v_etapes uuid[] := '{}';
  v_id uuid;
  e record;
begin
  update public.goals set nom = p ->> 'nom', icone = p ->> 'icone', couleur = p ->> 'couleur',
      resultat = p ->> 'resultat', date_cible = (p ->> 'date_cible')::date
    where id = p_goal;
  if not found then raise exception 'INTROUVABLE'; end if;
  update public.goal_private set raison = p ->> 'raison' where goal_id = p_goal;

  delete from public.goal_schedule where goal_id = p_goal
    and jour not in (select (h ->> 'jour')::int from jsonb_array_elements(p -> 'horaire') h);
  insert into public.goal_schedule (goal_id, jour, minutes)
    select p_goal, (h ->> 'jour')::int, (h ->> 'minutes')::int from jsonb_array_elements(p -> 'horaire') h
    on conflict (goal_id, jour) do update set minutes = excluded.minutes;

  for e in select value, ordinality from jsonb_array_elements(p -> 'etapes') with ordinality loop
    v_id := null;
    if e.value ->> 'id' is not null then
      update public.steps set titre = e.value ->> 'titre', critere = e.value ->> 'critere', position = e.ordinality
        where id = (e.value ->> 'id')::uuid and goal_id = p_goal returning id into v_id;
      if v_id is null then raise exception 'INTROUVABLE'; end if;
    else
      insert into public.steps (goal_id, position, titre, critere)
        values (p_goal, e.ordinality, e.value ->> 'titre', e.value ->> 'critere') returning id into v_id;
    end if;
    v_etapes := v_etapes || v_id;
  end loop;
  delete from public.steps where goal_id = p_goal and validee_le is null and id <> all (v_etapes);

  if p ? 'missions' then
    delete from public.missions where goal_id = p_goal and statut = 'a_faire' and origine = 'generee';
    perform public.inserer_missions(p_goal, v_etapes, p -> 'missions');
  end if;
end $$;

create function public.terminer_mission(p_mission uuid, p_date date, p_minutes int,
  p_quantite numeric, p_difficulte int, p_note text) returns void
language plpgsql set search_path = '' as $$
declare v_goal uuid;
begin
  update public.missions set statut = 'faite', faite_date = p_date
    where id = p_mission and statut = 'a_faire' returning goal_id into v_goal;
  if v_goal is null then
    if exists (select 1 from public.missions where id = p_mission) then return; end if; -- déjà faite
    raise exception 'INTROUVABLE';
  end if;
  insert into public.sessions (mission_id, goal_id, date, minutes, quantite, difficulte)
    values (p_mission, v_goal, p_date, p_minutes, p_quantite, p_difficulte);
  if btrim(coalesce(p_note, '')) <> '' then
    insert into public.mission_notes (mission_id, note) values (p_mission, btrim(p_note))
      on conflict (mission_id) do update set note = excluded.note;
  end if;
end $$;

-- Annule un cochage fait par erreur. La note est gardée.
create function public.annuler_mission(p_mission uuid) returns void
language plpgsql set search_path = '' as $$
begin
  delete from public.sessions where mission_id = p_mission;
  update public.missions set statut = 'a_faire', faite_date = null where id = p_mission;
end $$;

create function public.deplacer_missions(p jsonb) returns void
language sql set search_path = '' as $$
  update public.missions m set date = (x ->> 'date')::date
  from jsonb_array_elements(p) x
  where m.id = (x ->> 'id')::uuid and m.statut = 'a_faire';
$$;

-- ───────────── Row Level Security ─────────────
alter table public.profiles enable row level security;
alter table public.templates enable row level security;
alter table public.goals enable row level security;
alter table public.goal_private enable row level security;
alter table public.goal_schedule enable row level security;
alter table public.steps enable row level security;
alter table public.missions enable row level security;
alter table public.sessions enable row level security;
alter table public.mission_notes enable row level security;
alter table public.rate_limits enable row level security; -- aucune règle : accès interdit

create policy "voir son profil" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "modifier son profil" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "voir les modèles" on public.templates for select to authenticated using (actif);

create policy "ses objectifs" on public.goals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ses raisons" on public.goal_private for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ses horaires" on public.goal_schedule for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ses étapes" on public.steps for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ses missions" on public.missions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ses séances" on public.sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ses notes" on public.mission_notes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to authenticated;
grant select on public.profiles, public.templates to authenticated;
grant update (prenom, fuseau, theme) on public.profiles to authenticated;
grant select, insert, update, delete on public.goals, public.goal_private, public.goal_schedule,
  public.steps, public.missions, public.sessions, public.mission_notes to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.fuseau_valide(text), public.limiter(text, int),
  public.inserer_missions(uuid, uuid[], jsonb), public.creer_objectif(jsonb),
  public.modifier_objectif(uuid, jsonb), public.annuler_mission(uuid), public.deplacer_missions(jsonb),
  public.terminer_mission(uuid, date, int, numeric, int, text) to authenticated;
