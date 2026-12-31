-- Mon Dojo, phase 7 : offres, limites, administration et suspension.
-- Aucun paiement ici : une offre s'active à la main dans l'administration. Un paiement automatique pourra plus tard remplir « subscriptions ».
-- Dépasser une limite empêche seulement d'ajouter. Rien n'est effacé, caché ou bloqué en lecture.

-- ───────────── Offres : tout se règle dans l'administration ─────────────
create table public.plans (
  code text primary key check (code in ('gratuit', 'premium', 'equipe')),
  rang int not null unique,
  nom text not null check (char_length(btrim(nom)) between 1 and 30),
  prix int not null check (prix between 0 and 10000000), -- en FCFA, par mois
  par_membre boolean not null default false,             -- le prix se multiplie par le nombre de places
  projets_max int not null check (projets_max between 1 and 200), -- projets actifs dans chaque espace
  equipes_max int not null check (equipes_max between 0 and 20),  -- équipes dont la personne est propriétaire
  membres_max int not null check (membres_max between 1 and 50),  -- personnes dans chaque équipe
  ia_mois int not null check (ia_mois between 0 and 10000),       -- demandes à l'IA par personne
  stats_longues boolean not null default false,
  suivi_equipe boolean not null default false
);
insert into public.plans (code, rang, nom, prix, par_membre, projets_max, equipes_max, membres_max, ia_mois, stats_longues, suivi_equipe) values
  ('gratuit', 0, 'Gratuit', 0, false, 5, 1, 3, 10, false, false),
  ('premium', 1, 'Premium', 1500, false, 100, 1, 3, 100, true, false),
  ('equipe', 2, 'Équipe', 1000, true, 100, 5, 50, 100, true, true);

-- Le quota de l'IA dépend maintenant de l'offre.
alter table public.ai_settings drop column quota_mois;

-- Pas de ligne, ou une date passée : offre gratuite.
create table public.subscriptions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  plan text not null references public.plans (code) check (plan <> 'gratuit'),
  places int check (places between 2 and 250), -- offre Équipe : personnes différentes dans toutes ses équipes, elle comprise
  fin date, -- dernier jour compris ; vide : sans fin
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
create trigger dater_abonnement before update on public.subscriptions for each row execute function public.dater();

create table public.offer_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan text not null references public.plans (code) check (plan <> 'gratuit'),
  places int check (places between 2 and 250),
  message text not null default '' check (char_length(message) <= 500),
  etat text not null default 'attente' check (etat in ('attente', 'acceptee', 'refusee')),
  cree_le timestamptz not null default now(),
  traitee_le timestamptz
);
create unique index offer_requests_attente on public.offer_requests (user_id) where etat = 'attente';
create index offer_requests_personne on public.offer_requests (user_id, cree_le desc);

-- Une seule ligne : comment payer, montré à la personne qui a fait une demande.
create table public.site_settings (
  seul boolean primary key default true check (seul),
  consignes text not null default '' check (char_length(consignes) <= 600)
);
insert into public.site_settings default values;

-- Les comptes déjà créés gardent trois mois de Premium : leurs habitudes ne changent pas d'un coup.
insert into public.subscriptions (user_id, plan, fin) select id, 'premium', (current_date + interval '3 months')::date from public.profiles;

-- ───────────── Administration ─────────────
-- Une personne y entre seulement par une commande dans Supabase (voir GUIDE.md).
create table public.admins (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  cree_le timestamptz not null default now()
);
create table public.admin_logs (
  id bigint generated always as identity primary key,
  admin_id uuid references public.profiles (id) on delete set null,
  cible_id uuid references public.profiles (id) on delete set null,
  action text not null check (action in ('offre_donnee', 'offre_retiree', 'demande_refusee', 'offre_modifiee', 'reglages_modifies', 'compte_suspendu', 'compte_retabli', 'signalement_traite', 'signalement_rouvert')),
  details jsonb not null default '{}',
  cree_le timestamptz not null default now()
);
create index admin_logs_cible on public.admin_logs (cible_id) where cible_id is not null;
create index admin_logs_admin on public.admin_logs (admin_id) where admin_id is not null;

alter table public.reports add column traite_le timestamptz;
alter table public.profiles add column suspendu_le timestamptz, add column suspendu_motif text check (char_length(suspendu_motif) <= 300);

-- Le code du téléphone doit avoir été donné il y a moins de 12 heures.
create function public.est_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid()) and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]')) a where a ->> 'method' = 'totp' and to_timestamp((a ->> 'timestamp')::bigint) > now() - interval '12 hours') $$;
create function public.exiger_admin() returns void
language plpgsql stable security definer set search_path = '' as $$ begin if not public.est_admin() then raise exception 'ADMIN'; end if; end $$;
-- Où en est la personne connectée : pas admin, code à donner, ou prête.
create function public.acces_admin() returns text
language sql stable security definer set search_path = '' as $$
  select case when public.est_admin() then 'oui' when exists (select 1 from public.admins where user_id = auth.uid()) then 'code' else 'non' end $$;

-- ───────────── Quelle offre s'applique ? ─────────────
-- L'offre que la personne a elle-même.
create function public.offre_de(p_user uuid) returns setof public.plans
language sql stable security definer set search_path = '' as $$
  select * from public.plans where code = coalesce((select plan from public.subscriptions where user_id = p_user and (fin is null or fin >= (now() at time zone 'UTC')::date)), 'gratuit') $$;
-- L'offre dont elle profite : la sienne, ou celle d'une équipe payée par place.
create function public.offre_utile(p_user uuid) returns setof public.plans
language sql stable security definer set search_path = '' as $$
  select o.* from (
    select * from public.offre_de(p_user)
    union all
    select x.* from public.workspace_members m join public.workspaces w on w.id = m.workspace_id and w.personnel_de is null
      join public.workspace_members p on p.workspace_id = m.workspace_id and p.role = 'proprietaire' cross join lateral public.offre_de(p.user_id) x
      where m.user_id = p_user and x.par_membre) o
  order by o.rang desc limit 1 $$;
-- Une équipe suit la meilleure offre de ses propriétaires.
create function public.offre_espace(p_espace uuid) returns setof public.plans
language sql stable security definer set search_path = '' as $$
  select o.* from (
    select x.* from public.workspaces w cross join lateral public.offre_utile(w.personnel_de) x where w.id = p_espace and w.personnel_de is not null
    union all
    select x.* from public.workspaces w join public.workspace_members p on p.workspace_id = w.id and p.role = 'proprietaire' cross join lateral public.offre_de(p.user_id) x
      where w.id = p_espace and w.personnel_de is null) o
  order by o.rang desc limit 1 $$;
-- Personnes différentes dans les équipes de ce propriétaire.
create function public.places_prises(p_proprietaire uuid, p_sauf uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(distinct m.user_id)::int from public.workspace_members m where m.user_id is distinct from p_sauf
    and m.workspace_id in (select p.workspace_id from public.workspace_members p join public.workspaces w on w.id = p.workspace_id and w.personnel_de is null where p.user_id = p_proprietaire and p.role = 'proprietaire') $$;
-- Reste-t-il une place ? Il suffit que l'offre d'un propriétaire le permette.
create function public.place_libre(p_espace uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members p cross join lateral public.offre_de(p.user_id) o where p.workspace_id = p_espace and p.role = 'proprietaire'
    and (select count(*) from public.workspace_members where workspace_id = p_espace and user_id is distinct from p_user) < o.membres_max
    and (not o.par_membre or public.places_prises(p.user_id, p_user) < (select places from public.subscriptions where user_id = p.user_id))) $$;

-- ───────────── Limites : seulement quand une personne ajoute ─────────────
create function public.limiter_projets_actifs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or new.statut <> 'actif' or (tg_op = 'UPDATE' and old.statut = 'actif' and old.workspace_id = new.workspace_id) then return new; end if;
  perform 1 from public.workspaces where id = new.workspace_id for update; -- deux créations en même temps comptent bien pour deux
  if (select count(*) from public.projects where workspace_id = new.workspace_id and statut = 'actif' and id <> new.id) >= (select projets_max from public.offre_espace(new.workspace_id)) then raise exception 'OFFRE_PROJETS'; end if;
  return new;
end $$;
create trigger offre_projets before insert or update of statut, workspace_id on public.projects for each row execute function public.limiter_projets_actifs();

create function public.limiter_equipes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or exists (select 1 from public.workspaces where id = new.workspace_id and personnel_de is not null) then return new; end if;
  if not exists (select 1 from public.workspace_members where workspace_id = new.workspace_id) then
    -- Première personne : elle crée l'équipe.
    perform 1 from public.profiles where id = new.user_id for update;
    if (select count(*) from public.workspace_members m join public.workspaces w on w.id = m.workspace_id and w.personnel_de is null where m.user_id = new.user_id and m.role = 'proprietaire')
      >= (select equipes_max from public.offre_de(new.user_id)) then raise exception 'OFFRE_EQUIPES'; end if;
    return new;
  end if;
  perform 1 from public.subscriptions where user_id in (select user_id from public.workspace_members where workspace_id = new.workspace_id and role = 'proprietaire') order by user_id for update;
  if not public.place_libre(new.workspace_id, new.user_id) then raise exception 'OFFRE_PLEINE'; end if;
  return new;
end $$;
create trigger offre_equipes before insert on public.workspace_members for each row execute function public.limiter_equipes();

create or replace function public.etat_ia() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('accord', p.ia_accord_le is not null, 'quota', o.ia_mois, 'reste', greatest(0, o.ia_mois - public.demandes_ia()),
    'ouvert', r.actif and (select coalesce(sum(cout), 0) from public.ai_usage where cree_le >= public.mois_ia()) + public.cout_max_ia() <= r.plafond_mois)
  from public.profiles p cross join public.ai_settings r cross join lateral public.offre_utile(p.id) o where p.id = auth.uid() $$;

create or replace function public.reserver_ia() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.ai_settings; v uuid; v_quota int := (select ia_mois from public.offre_utile(auth.uid()));
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and ia_accord_le is not null) then raise exception 'ACCORD_IA'; end if;
  perform public.limiter('ia', 20);
  -- Une réservation à la fois : deux envois simultanés ne dépassent pas les limites.
  select * into r from public.ai_settings for update;
  if not r.actif then raise exception 'IA_COUPEE'; end if;
  -- Les échecs sont rendus, mais pas sans fin : une personne ne peut pas vider seule la réserve du site.
  if public.demandes_ia() >= v_quota or (select count(*) from public.ai_usage where user_id = auth.uid() and cree_le >= public.mois_ia()) >= v_quota * 2 then raise exception 'QUOTA_IA'; end if;
  if (select coalesce(sum(cout), 0) from public.ai_usage where cree_le >= public.mois_ia()) + public.cout_max_ia() > r.plafond_mois then raise exception 'PLAFOND_IA'; end if;
  delete from public.ai_usage where cree_le < now() - interval '13 months';
  insert into public.ai_usage (user_id, modele, cout) values (auth.uid(), r.modele, public.cout_max_ia()) returning id into v;
  return jsonb_build_object('id', v, 'modele', r.modele);
end $$;

-- ───────────── Mon offre ─────────────
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in ('tache_confiee', 'commentaire', 'mention', 'membre_arrive', 'role_change', 'retire', 'equipe_supprimee', 'echeance', 'retard', 'evenement', 'resume',
  'demande_offre', 'offre', 'offre_refusee'));

create function public.mon_offre() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('offre', to_jsonb(u), 'perso', d.code,
    'fin', case when d.code <> 'gratuit' then s.fin end, 'places', case when d.par_membre then s.places end, 'places_prises', case when d.par_membre then public.places_prises(auth.uid(), null) end,
    'projets', (select count(*) from public.projects p join public.workspaces w on w.id = p.workspace_id where w.personnel_de = auth.uid() and p.statut = 'actif'),
    'equipes', (select count(*) from public.workspace_members m join public.workspaces w on w.id = m.workspace_id and w.personnel_de is null where m.user_id = auth.uid() and m.role = 'proprietaire'),
    'equipes_max', d.equipes_max, 'membres_max', d.membres_max, 'ia', public.demandes_ia(),
    'demande', (select jsonb_build_object('plan', q.plan, 'places', q.places, 'cree_le', q.cree_le) from public.offer_requests q where q.user_id = auth.uid() and q.etat = 'attente'),
    'consignes', (select consignes from public.site_settings))
  from public.offre_utile(auth.uid()) u cross join public.offre_de(auth.uid()) d left join public.subscriptions s on s.user_id = auth.uid() where auth.uid() is not null $$;

-- Pour les membres de l'équipe seulement.
create function public.droits_equipe(p_espace uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('offre', o.nom, 'membres_max', o.membres_max, 'suivi', o.suivi_equipe, 'place', public.place_libre(p_espace, null))
  from public.offre_espace(p_espace) o where public.role_dans(p_espace) is not null $$;

create function public.demander_offre(p_plan text, p_places int, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.plans;
begin
  perform public.limiter('offre', 10);
  select * into v from public.plans where code = p_plan and code <> 'gratuit';
  if not found or (v.par_membre and p_places is null) then raise exception 'INTROUVABLE'; end if;
  delete from public.offer_requests where user_id = auth.uid() and etat = 'attente';
  insert into public.offer_requests (user_id, plan, places, message) values (auth.uid(), p_plan, case when v.par_membre then p_places end, btrim(p_message));
  delete from public.notifications where type = 'demande_offre' and acteur_id = auth.uid() and lu_le is null;
  insert into public.notifications (user_id, type, acteur_id, titre, donnees) select a.user_id, 'demande_offre', auth.uid(), p.prenom, jsonb_build_object('offre', v.nom)
    from public.admins a cross join public.profiles p where p.id = auth.uid();
end $$;
create function public.annuler_demande_offre() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.offer_requests where user_id = auth.uid() and etat = 'attente';
  delete from public.notifications where type = 'demande_offre' and acteur_id = auth.uid() and lu_le is null;
end $$;

-- ───────────── Suspension ─────────────
-- La personne peut encore télécharger ses données et supprimer son compte. Toute autre écriture est refusée, même sans passer par l'app.
create function public.est_suspendu() returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.profiles where id = auth.uid() and suspendu_le is not null) $$;
create function public.refuser_suspendu() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.est_suspendu() and coalesce(current_setting('dojo.suppression', true), '') <> 'oui' then raise exception 'SUSPENDU'; end if;
  return null;
end $$;
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename not in ('rate_limits', 'audit_logs') loop
    execute format('create trigger suspension before insert or update or delete on public.%I for each statement execute function public.refuser_suspendu()', t);
  end loop;
end $$;
create policy "compte non suspendu" on storage.objects as restrictive for insert to authenticated with check (not public.est_suspendu());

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
  perform set_config('dojo.suppression', 'oui', true); -- un compte suspendu peut toujours s'effacer
  delete from public.workspaces where id = any (v_equipes);
  insert into public.audit_logs (auteur_id, action) values (auth.uid(), 'compte_supprime');
  delete from public.rate_limits where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
  perform set_config('dojo.suppression', '', true);
end $$;

-- ───────────── Ce que l'administration lit : des nombres, jamais un titre d'objectif, de projet ou de tâche ─────────────
create function public.fiche_admin(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'prenom', p.prenom, 'email', a.email, 'cree_le', a.created_at, 'suspendu_le', p.suspendu_le, 'suspendu_motif', p.suspendu_motif,
    'admin', exists (select 1 from public.admins where user_id = p.id), 'offre', o.code, 'fin', case when o.code <> 'gratuit' then s.fin end, 'places', case when o.par_membre then s.places end)
  from public.profiles p join auth.users a on a.id = p.id cross join lateral public.offre_de(p.id) o left join public.subscriptions s on s.user_id = p.id where p.id = p_user $$;

create function public.admin_personnes(p_cherche text, p_page int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  return (with trouves as (select p.id, a.created_at from public.profiles p join auth.users a on a.id = p.id where position(lower(btrim(p_cherche)) in lower(p.prenom || ' ' || a.email)) > 0)
    select jsonb_build_object('total', (select count(*) from trouves),
      'liste', coalesce((select jsonb_agg(public.fiche_admin(x.id) order by x.created_at desc, x.id) from (select * from trouves order by created_at desc, id limit 30 offset greatest(p_page, 0) * 30) x), '[]')));
end $$;

create function public.admin_personne(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  return (select public.fiche_admin(p_user) || jsonb_build_object(
    'nombres', jsonb_build_object('objectifs', (select count(*) from public.goals where user_id = p_user),
      'projets', (select count(*) from public.projects x join public.workspaces w on w.id = x.workspace_id where w.personnel_de = p_user),
      'equipes', (select count(*) from public.workspace_members m join public.workspaces w on w.id = m.workspace_id and w.personnel_de is null where m.user_id = p_user),
      'places_prises', public.places_prises(p_user, null),
      'ia', (select count(*) from public.ai_usage where user_id = p_user and etat = 'ok' and cree_le >= public.mois_ia())),
    'demande', (select jsonb_build_object('id', q.id, 'plan', q.plan, 'places', q.places, 'message', q.message, 'cree_le', q.cree_le) from public.offer_requests q where q.user_id = p_user and q.etat = 'attente'),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'action', l.action, 'details', l.details, 'cree_le', l.cree_le, 'admin', b.prenom) order by l.id desc)
      from (select * from public.admin_logs where cible_id = p_user order by id desc limit 20) l left join public.profiles b on b.id = l.admin_id), '[]'))
    where exists (select 1 from public.profiles where id = p_user));
end $$;

create function public.admin_equipes(p_cherche text, p_page int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  return (with trouves as (select w.id, w.nom, w.cree_le from public.workspaces w where w.personnel_de is null and position(lower(btrim(p_cherche)) in lower(w.nom)) > 0)
    select jsonb_build_object('total', (select count(*) from trouves), 'liste', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nom', x.nom, 'cree_le', x.cree_le,
        'membres', (select count(*) from public.workspace_members where workspace_id = x.id), 'projets', (select count(*) from public.projects where workspace_id = x.id),
        'offre', (select code from public.offre_espace(x.id)), 'proprietaires', (select jsonb_agg(jsonb_build_object('id', p.id, 'prenom', p.prenom) order by m.cree_le) from public.workspace_members m join public.profiles p on p.id = m.user_id where m.workspace_id = x.id and m.role = 'proprietaire'))
      order by x.cree_le desc, x.id) from (select * from trouves order by cree_le desc, id limit 30 offset greatest(p_page, 0) * 30) x), '[]')));
end $$;

create function public.admin_resume() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  return (with travail as (
      select user_id, date::timestamptz as le from public.sessions union all select user_id, date::timestamptz from public.focus_sessions
      union all select auteur_id, cree_le from public.activity_logs where auteur_id is not null union all select user_id, cree_le from public.ai_usage where user_id is not null)
    select jsonb_build_object('comptes', (select count(*) from public.profiles), 'nouveaux', (select count(*) from auth.users where created_at > now() - interval '30 days'),
      'actifs7', (select count(distinct user_id) from travail where le > now() - interval '7 days'), 'actifs30', (select count(distinct user_id) from travail where le > now() - interval '30 days'),
      'equipes', (select count(*) from public.workspaces where personnel_de is null), 'projets', (select count(*) from public.projects), 'suspendus', (select count(*) from public.profiles where suspendu_le is not null),
      'signalements', (select count(*) from public.reports where traite_le is null),
      'offres', (select jsonb_agg(jsonb_build_object('code', p.code, 'nom', p.nom, 'nombre', (select count(*) from public.profiles x cross join lateral public.offre_de(x.id) o where o.code = p.code)) order by p.rang) from public.plans p),
      'finissent', coalesce((select jsonb_agg(public.fiche_admin(user_id) order by fin) from public.subscriptions where fin between current_date and current_date + 14), '[]'),
      'demandes', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'user_id', q.user_id, 'prenom', p.prenom, 'email', a.email, 'plan', q.plan, 'places', q.places, 'message', q.message, 'cree_le', q.cree_le) order by q.cree_le)
        from public.offer_requests q join public.profiles p on p.id = q.user_id join auth.users a on a.id = q.user_id where q.etat = 'attente'), '[]'),
      'ia', (select jsonb_agg(jsonb_build_object('mois', to_char(m.debut, 'YYYY-MM'), 'demandes', (select count(*) from public.ai_usage u where u.etat = 'ok' and u.cree_le >= m.debut and u.cree_le < m.debut + interval '1 month'),
          'cout', (select coalesce(sum(cout), 0) from public.ai_usage u where u.cree_le >= m.debut and u.cree_le < m.debut + interval '1 month')) order by m.debut desc)
        from (select (date_trunc('month', now() at time zone 'UTC') - make_interval(months => n)) at time zone 'UTC' as debut from generate_series(0, 5) n) m),
      'plafond', (select plafond_mois from public.ai_settings)));
end $$;

create function public.admin_reglages() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  return (select jsonb_build_object('actif', r.actif, 'modele', r.modele, 'plafond', r.plafond_mois, 'consignes', s.consignes) from public.ai_settings r cross join public.site_settings s);
end $$;

-- Les messages joints à un signalement sont la seule exception : la personne les a envoyés elle-même.
create function public.admin_signalements() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'motif', r.motif, 'cree_le', r.cree_le, 'traite_le', r.traite_le, 'auteur_id', r.user_id, 'auteur', a.prenom, 'vise_id', r.vise_id, 'vise', v.prenom,
      'messages', (select jsonb_agg(jsonb_build_object('vise', m ->> 'de' = r.vise_id::text, 'texte', m ->> 'texte', 'le', m ->> 'le') order by rang) from jsonb_array_elements(r.messages) with ordinality x(m, rang))) order by r.traite_le is not null, r.cree_le desc)
    from (select * from public.reports order by traite_le is not null, cree_le desc limit 100) r left join public.profiles a on a.id = r.user_id left join public.profiles v on v.id = r.vise_id), '[]');
end $$;

create function public.admin_journal(p_page int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  return jsonb_build_object('total', (select count(*) from public.admin_logs), 'liste', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'action', l.action, 'details', l.details, 'cree_le', l.cree_le, 'admin', a.prenom, 'cible_id', l.cible_id, 'cible', c.prenom) order by l.id desc)
    from (select * from public.admin_logs order by id desc limit 50 offset greatest(p_page, 0) * 50) l left join public.profiles a on a.id = l.admin_id left join public.profiles c on c.id = l.cible_id), '[]'));
end $$;

-- ───────────── Ce que l'administration change : chaque action laisse une trace ─────────────
create function public.tracer_admin(p_cible uuid, p_action text, p_details jsonb) returns void
language sql security definer set search_path = '' as $$ insert into public.admin_logs (admin_id, cible_id, action, details) values (auth.uid(), p_cible, p_action, p_details) $$;

create function public.admin_donner_offre(p_user uuid, p_plan text, p_fin date, p_places int) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.plans;
begin
  perform public.exiger_admin();
  perform 1 from public.profiles where id = p_user for update;
  if not found then raise exception 'INTROUVABLE'; end if;
  select * into v from public.plans where code = p_plan;
  if not found then raise exception 'INTROUVABLE'; end if;
  if v.code = 'gratuit' then
    delete from public.subscriptions where user_id = p_user;
    if not found then return; end if;
    perform public.tracer_admin(p_user, 'offre_retiree', '{}');
  else
    if p_fin < current_date then raise exception 'DATE_PASSEE'; end if;
    if v.par_membre and p_places is null then raise exception 'PLACES'; end if;
    insert into public.subscriptions as s (user_id, plan, fin, places) values (p_user, v.code, p_fin, case when v.par_membre then p_places end)
      on conflict (user_id) do update set plan = excluded.plan, fin = excluded.fin, places = excluded.places;
    update public.offer_requests set etat = 'acceptee', traitee_le = now() where user_id = p_user and etat = 'attente';
    perform public.tracer_admin(p_user, 'offre_donnee', jsonb_strip_nulls(jsonb_build_object('offre', v.nom, 'fin', p_fin, 'places', case when v.par_membre then p_places end)));
  end if;
  insert into public.notifications (user_id, type, donnees) values (p_user, 'offre', jsonb_strip_nulls(jsonb_build_object('offre', v.nom, 'date', case when v.code <> 'gratuit' then p_fin end)));
end $$;

create function public.admin_refuser_demande(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.offer_requests;
begin
  perform public.exiger_admin();
  update public.offer_requests set etat = 'refusee', traitee_le = now() where id = p_id and etat = 'attente' returning * into v;
  if not found then raise exception 'INTROUVABLE'; end if;
  insert into public.notifications (user_id, type, donnees) select v.user_id, 'offre_refusee', jsonb_build_object('offre', nom) from public.plans where code = v.plan;
  perform public.tracer_admin(v.user_id, 'demande_refusee', jsonb_build_object('offre', v.plan));
end $$;

create function public.admin_modifier_offre(p_code text, p_nom text, p_prix int, p_projets int, p_equipes int, p_membres int, p_ia int, p_stats boolean, p_suivi boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_avant jsonb; v_apres jsonb;
begin
  perform public.exiger_admin();
  select to_jsonb(p) into v_avant from public.plans p where code = p_code for update;
  if not found then raise exception 'INTROUVABLE'; end if;
  update public.plans p set nom = btrim(p_nom), prix = case when code = 'gratuit' then 0 else p_prix end, projets_max = p_projets, equipes_max = p_equipes, membres_max = p_membres, ia_mois = p_ia, stats_longues = p_stats, suivi_equipe = p_suivi
    where code = p_code returning to_jsonb(p) into v_apres;
  if v_avant = v_apres then return; end if;
  -- Seulement ce qui a changé.
  perform public.tracer_admin(null, 'offre_modifiee', jsonb_build_object('offre', v_apres ->> 'nom', 'avant', (select jsonb_object_agg(key, value) from jsonb_each(v_avant) where value is distinct from v_apres -> key),
    'apres', (select jsonb_object_agg(key, value) from jsonb_each(v_apres) where value is distinct from v_avant -> key)));
end $$;

create function public.admin_regler(p_actif boolean, p_plafond bigint, p_consignes text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  if p_plafond > 1000000000 then raise exception 'PLAFOND'; end if; -- 1 000 dollars : au-delà, c'est sûrement une faute de frappe
  update public.ai_settings set actif = p_actif, plafond_mois = p_plafond where seul;
  update public.site_settings set consignes = btrim(p_consignes) where seul;
  perform public.tracer_admin(null, 'reglages_modifies', jsonb_build_object('ia', p_actif, 'plafond', p_plafond));
end $$;

create function public.admin_suspendre(p_user uuid, p_oui boolean, p_motif text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  if p_oui and exists (select 1 from public.admins where user_id = p_user) then raise exception 'ADMIN_PROTEGE'; end if;
  update public.profiles set suspendu_le = case when p_oui then now() end, suspendu_motif = case when p_oui then nullif(btrim(p_motif), '') end where id = p_user and (suspendu_le is not null) is distinct from p_oui;
  if not found then raise exception 'INTROUVABLE'; end if;
  perform public.tracer_admin(p_user, case when p_oui then 'compte_suspendu' else 'compte_retabli' end, case when p_oui then jsonb_build_object('motif', btrim(p_motif)) else '{}' end);
end $$;

create function public.admin_traiter_signalement(p_id uuid, p_fait boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform public.exiger_admin();
  update public.reports set traite_le = case when p_fait then now() end where id = p_id and (traite_le is not null) is distinct from p_fait returning vise_id into v;
  if not found then raise exception 'INTROUVABLE'; end if;
  perform public.tracer_admin(v, case when p_fait then 'signalement_traite' else 'signalement_rouvert' end, '{}');
end $$;

-- ───────────── Export ─────────────
alter function public.exporter_donnees() rename to exporter_assistant;
create function public.exporter_donnees() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.exporter_assistant() || jsonb_build_object(
    'abonnement', (select jsonb_build_object('offre', plan, 'places', places, 'fin', fin, 'cree_le', cree_le) from public.subscriptions where user_id = auth.uid()),
    'demandes_offre', coalesce((select jsonb_agg(jsonb_build_object('offre', plan, 'places', places, 'message', message, 'etat', etat, 'cree_le', cree_le) order by cree_le) from public.offer_requests where user_id = auth.uid()), '[]')) $$;

-- ───────────── Accès ─────────────
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.offer_requests enable row level security;
alter table public.site_settings enable row level security;
alter table public.admins enable row level security;
alter table public.admin_logs enable row level security;
create policy "voir les offres" on public.plans for select to anon, authenticated using (true);

revoke all on public.plans, public.subscriptions, public.offer_requests, public.site_settings, public.admins, public.admin_logs from anon, authenticated;
grant select on public.plans to anon, authenticated;

-- Tout est fermé, puis on ouvre seulement ce que l'app appelle. Les fonctions admin_… vérifient elles-mêmes le droit et le code du téléphone.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as nom, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'admin\_%' or p.proname in ('est_admin', 'exiger_admin', 'acces_admin', 'offre_de', 'offre_utile', 'offre_espace', 'places_prises', 'place_libre',
    'limiter_projets_actifs', 'limiter_equipes', 'mon_offre', 'droits_equipe', 'demander_offre', 'annuler_demande_offre', 'est_suspendu', 'refuser_suspendu', 'fiche_admin', 'tracer_admin', 'exporter_assistant', 'exporter_donnees')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.nom);
    if f.proname like 'admin\_%' or f.proname in ('acces_admin', 'mon_offre', 'droits_equipe', 'demander_offre', 'annuler_demande_offre', 'est_suspendu', 'exporter_donnees') then
      execute format('grant execute on function %s to authenticated', f.nom);
    end if;
  end loop;
end $$;
