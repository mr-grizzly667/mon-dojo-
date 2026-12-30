-- Mon Dojo, phase 5 : équipes, invitations, commentaires et notifications.
-- Une équipe est un espace sans personne attitrée. Les projets, tâches et événements existants ne changent pas.

-- ───────────── Invitations d'équipe : un lien, une personne, 7 jours ─────────────
create table public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  cree_par uuid not null references public.profiles (id) on delete cascade,
  code text not null unique,
  role text not null check (role in ('administrateur', 'membre', 'lecteur')),
  expire_le timestamptz not null default now() + interval '7 days',
  cree_le timestamptz not null default now()
);
create index workspace_invites_espace on public.workspace_invites (workspace_id);
create index workspace_invites_auteur on public.workspace_invites (cree_par);

-- ───────────── Commentaires ─────────────
create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  workspace_id uuid not null,
  auteur_id uuid default auth.uid() references public.profiles (id) on delete set null,
  texte text not null check (char_length(btrim(texte)) between 1 and 2000),
  cree_le timestamptz not null default now(),
  foreign key (task_id, workspace_id) references public.tasks (id, workspace_id) on delete cascade on update cascade
);
create index task_comments_tache on public.task_comments (task_id, cree_le);
create index task_comments_auteur on public.task_comments (auteur_id);
create trigger volume_commentaires after insert on public.task_comments referencing new table as nouvelles for each statement execute function public.limiter_volume('task_id', '500');

-- ───────────── Notifications ─────────────
alter table public.profiles add column notif_push boolean not null default true;
alter table public.events add column rappel int check (rappel in (0, 10, 30, 60, 1440)); -- minutes avant ; vide : aucun rappel

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('tache_confiee', 'commentaire', 'mention', 'membre_arrive', 'role_change', 'retire', 'equipe_supprimee', 'echeance', 'retard', 'evenement', 'resume')),
  cle text, -- pour les rappels calculés : jamais deux fois le même
  acteur_id uuid references public.profiles (id) on delete set null,
  workspace_id uuid references public.workspaces (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete cascade,
  comment_id uuid references public.task_comments (id) on delete cascade,
  event_id uuid references public.events (id) on delete cascade,
  titre text not null default '' check (char_length(titre) <= 200),
  donnees jsonb not null default '{}',
  lu_le timestamptz,
  pousse_le timestamptz,
  cree_le timestamptz not null default now(),
  unique (user_id, cle)
);
create index notifications_personne on public.notifications (user_id, id desc);
create index notifications_a_pousser on public.notifications (cree_le) where pousse_le is null and lu_le is null;
create index notifications_espace on public.notifications (workspace_id) where workspace_id is not null;
create index notifications_projet on public.notifications (project_id) where project_id is not null;
create index notifications_tache on public.notifications (task_id) where task_id is not null;
create index notifications_commentaire on public.notifications (comment_id) where comment_id is not null;
create index notifications_evenement on public.notifications (event_id) where event_id is not null;

-- Prévient une personne, jamais celle qui agit, et seulement si elle est encore dans l'équipe.
create function public.aviser(p_user uuid, p_type text, p_espace uuid, p_projet uuid, p_tache uuid, p_commentaire uuid, p_titre text, p_donnees jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_user is not distinct from auth.uid() then return; end if;
  if not exists (select 1 from public.workspace_members where workspace_id = p_espace and user_id = p_user) then return; end if;
  -- Plusieurs messages non lus sur la même tâche n'en font qu'un : le dernier.
  if p_tache is not null then delete from public.notifications where user_id = p_user and type = p_type and task_id = p_tache and lu_le is null; end if;
  insert into public.notifications (user_id, type, acteur_id, workspace_id, project_id, task_id, comment_id, titre, donnees)
    values (p_user, p_type, auth.uid(), p_espace, p_projet, p_tache, p_commentaire, left(p_titre, 200), p_donnees);
  delete from public.notifications where user_id = p_user
    and id <= (select id from public.notifications where user_id = p_user order by id desc offset 200 limit 1);
end $$;

create function public.aviser_responsable() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.statut <> 'terminee' and (tg_op = 'INSERT' or new.responsable_id is distinct from old.responsable_id) then
    perform public.aviser(new.responsable_id, 'tache_confiee', new.workspace_id, new.project_id, new.id, null, new.titre, '{}');
  end if;
  return new;
end $$;
create trigger avis_tache after insert or update of responsable_id on public.tasks for each row execute function public.aviser_responsable();

-- « @Prénom » prévient cette personne. Le responsable et ceux qui ont déjà répondu sont prévenus aussi.
create function public.aviser_commentaire() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.tasks; r record;
begin
  select * into t from public.tasks where id = new.task_id;
  for r in
    select p.id, new.texte ~* ('@' || regexp_replace(p.prenom, '([^[:alnum:][:space:]])', '\\\1', 'g') || '(?![[:alnum:]])') as cite
    from public.workspace_members m join public.profiles p on p.id = m.user_id where m.workspace_id = new.workspace_id and p.id <> new.auteur_id
  loop
    if r.cite or r.id = t.responsable_id or exists (select 1 from public.task_comments c where c.task_id = new.task_id and c.auteur_id = r.id) then
      perform public.aviser(r.id, case when r.cite then 'mention' else 'commentaire' end, new.workspace_id, t.project_id, t.id, new.id, t.titre, jsonb_build_object('extrait', left(new.texte, 140)));
    end if;
  end loop;
  return new;
end $$;
create trigger avis_commentaire after insert on public.task_comments for each row execute function public.aviser_commentaire();

-- Échéances, retards, rappels d'événements et résumé du lundi. p_user vide : toutes les personnes qui ont un appareil à prévenir.
create function public.preparer_avis(p_maintenant timestamptz, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  with gens as (
    select p.id, p_maintenant at time zone p.fuseau as ici, (p_maintenant at time zone p.fuseau)::date as jour from public.profiles p
    where p.id = p_user or (p_user is null and p.notif_push and exists (select 1 from public.push_subscriptions s where s.user_id = p.id))
  ), avis as (
    -- La veille, puis une seule fois après la date.
    select g.id, case when t.echeance > g.jour then 'echeance' else 'retard' end as type, t.workspace_id, t.project_id, t.id as task_id, null::uuid as event_id, t.titre,
      jsonb_build_object('date', t.echeance) as donnees, t.id || ':' || t.echeance as suite
    from gens g join public.tasks t on t.responsable_id = g.id and t.statut <> 'terminee' and t.echeance between g.jour - 7 and g.jour + 1 and t.echeance <> g.jour
      join public.projects p on p.id = t.project_id and p.statut = 'actif'
    union all
    -- Sans heure, un événement compte à partir de 8 h.
    select g.id, 'evenement', e.workspace_id, null, null, e.id, e.titre, jsonb_build_object('date', e.date, 'debut', e.debut), e.id || ':' || e.date || ':' || coalesce(e.debut::text, '')
    from gens g join public.workspace_members m on m.user_id = g.id join public.events e on e.workspace_id = m.workspace_id and e.rappel is not null and e.date between g.jour and g.jour + 2
    where e.date + coalesce(e.debut, '08:00') - make_interval(mins => e.rappel) <= g.ici and e.date + coalesce(e.fin, '23:59') > g.ici
    union all
    select g.id, 'resume', null, null, null, null, '', jsonb_build_object('missions', x.missions, 'taches', x.taches, 'minutes', x.minutes), g.jour::text
    from gens g cross join lateral (select
        (select count(*) from public.sessions s where s.user_id = g.id and s.date between g.jour - 7 and g.jour - 1) as missions,
        (select count(*) from public.tasks t where t.responsable_id = g.id and t.terminee_le between g.jour - 7 and g.jour - 1) as taches,
        (select coalesce(sum(minutes), 0) from public.sessions s where s.user_id = g.id and s.date between g.jour - 7 and g.jour - 1)
          + (select coalesce(sum(minutes), 0) from public.focus_sessions f where f.user_id = g.id and f.date between g.jour - 7 and g.jour - 1) as minutes) x
    where extract(isodow from g.jour) = 1 and g.ici::time >= '07:00' and x.missions + x.taches + x.minutes > 0
  )
  insert into public.notifications (user_id, type, cle, workspace_id, project_id, task_id, event_id, titre, donnees)
    select id, type, type || ':' || suite, workspace_id, project_id, task_id, event_id, titre, donnees from avis on conflict (user_id, cle) do nothing;
  -- Une tâche finie, déplacée ou confiée à quelqu'un d'autre n'a plus besoin de son alerte.
  delete from public.notifications n using public.tasks t where (p_user is null or n.user_id = p_user) and n.type in ('echeance', 'retard') and n.lu_le is null
    and t.id = n.task_id and (t.statut = 'terminee' or t.responsable_id is distinct from n.user_id or t.echeance::text is distinct from n.donnees ->> 'date');
  delete from public.notifications where cree_le < p_maintenant - interval '60 days' and (p_user is null or user_id = p_user);
end $$;

create function public.avis_non_lus() returns int
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return 0; end if;
  perform public.preparer_avis(now(), auth.uid());
  return (select count(*) from public.notifications where user_id = auth.uid() and lu_le is null);
end $$;

-- Ni la nuit, ni trop tard. Un rappel d'événement part toujours à son heure.
create function public.avis_a_pousser(p_maintenant timestamptz) returns setof bigint
language sql stable security definer set search_path = '' as $$
  select n.id from public.notifications n join public.profiles p on p.id = n.user_id
  where n.pousse_le is null and n.lu_le is null and n.cree_le > p_maintenant - interval '12 hours' and p.notif_push
    and (n.type = 'evenement' or (p_maintenant at time zone p.fuseau)::time between '07:00' and '21:30')
    and exists (select 1 from public.push_subscriptions s where s.user_id = p.id) $$;

-- Appelée par l'app juste après prendre_rappels, avec le même laissez-passer.
create function public.prendre_avis(p_jeton text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if not exists (select 1 from public.reminder_tokens where jeton = p_jeton and pris and expire_le > now()) then return null; end if;
  with pris as (
      update public.notifications set pousse_le = now() where id in (select public.avis_a_pousser(now()) limit 2000) returning *
    ), lignes as (
      select n.user_id, jsonb_agg(jsonb_build_object('type', n.type, 'titre', n.titre, 'donnees', n.donnees, 'project_id', n.project_id, 'task_id', n.task_id, 'event_id', n.event_id,
        'workspace_id', n.workspace_id, 'acteur', a.prenom, 'equipe', w.nom) order by n.id desc) as avis
      from pris n left join public.profiles a on a.id = n.acteur_id left join public.workspaces w on w.id = n.workspace_id group by n.user_id)
    select coalesce(jsonb_agg(jsonb_build_object('avis', avis,
      'appareils', (select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)) from public.push_subscriptions s where s.user_id = l.user_id))), '[]') into v from lignes l;
  return v;
end $$;

-- Toutes les 5 minutes (voir planifier-rappels.sql) : un seul appel pour les rappels et les notifications.
create or replace function public.declencher_rappels() returns void
language plpgsql security definer set search_path = '' as $$
declare v_jeton text;
begin
  delete from public.reminder_tokens where expire_le < now();
  perform public.preparer_avis(now(), null);
  if not exists (select 1 from public.rappels_dus(now())) and not exists (select 1 from public.avis_a_pousser(now())) then return; end if;
  insert into public.reminder_tokens (jeton) values (gen_random_uuid()::text || gen_random_uuid()::text) returning jeton into v_jeton;
  perform net.http_post(
    url := 'https://mon-dojo-smoky.vercel.app/api/rappels',
    body := jsonb_build_object('jeton', v_jeton),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 20000);
end $$;

-- ───────────── Équipes ─────────────
alter table public.audit_logs drop constraint audit_logs_action_check;
alter table public.audit_logs add constraint audit_logs_action_check check (action in ('mot_de_passe_change', 'donnees_exportees', 'compte_supprime', 'signalement_envoye',
  'projet_supprime', 'projet_deplace', 'equipe_supprimee', 'membre_invite', 'membre_retire', 'role_change'));

-- Verrouille l'équipe et rend le rôle de la personne connectée. Refuse un espace personnel.
create function public.verrouiller_equipe(p_espace uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  perform 1 from public.workspaces where id = p_espace and personnel_de is null for update;
  if not found then raise exception 'INTROUVABLE'; end if;
  select role into v from public.workspace_members where workspace_id = p_espace and user_id = auth.uid();
  if v is null then raise exception 'INTROUVABLE'; end if;
  return v;
end $$;

create function public.creer_equipe(p_nom text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform public.limiter('equipe', 20);
  if (select count(*) from public.workspace_members m join public.workspaces w on w.id = m.workspace_id where m.user_id = auth.uid() and w.personnel_de is null) >= 20 then raise exception 'TROP_D_EQUIPES'; end if;
  insert into public.workspaces (nom) values (btrim(p_nom)) returning id into v;
  insert into public.workspace_members (workspace_id, user_id, role) values (v, auth.uid(), 'proprietaire');
  return v;
end $$;

create function public.renommer_equipe(p_espace uuid, p_nom text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.verrouiller_equipe(p_espace) not in ('proprietaire', 'administrateur') then raise exception 'DROIT'; end if;
  update public.workspaces set nom = btrim(p_nom) where id = p_espace;
end $$;

create function public.supprimer_equipe(p_espace uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.verrouiller_equipe(p_espace) <> 'proprietaire' then raise exception 'DROIT'; end if;
  insert into public.notifications (user_id, type, titre) select m.user_id, 'equipe_supprimee', w.nom from public.workspace_members m join public.workspaces w on w.id = m.workspace_id
    where w.id = p_espace and m.user_id <> auth.uid();
  delete from public.workspaces where id = p_espace;
  insert into public.audit_logs (auteur_id, action) values (auth.uid(), 'equipe_supprimee');
end $$;

create function public.inviter_membre(p_espace uuid, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_role text := public.verrouiller_equipe(p_espace); v_code text := upper(left(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 12) || right(replace(gen_random_uuid()::text, '-', ''), 8));
begin
  perform public.limiter('inviter', 20);
  -- Seul un propriétaire nomme des administrateurs.
  if v_role not in ('proprietaire', 'administrateur') or (p_role = 'administrateur' and v_role <> 'proprietaire') then raise exception 'DROIT'; end if;
  delete from public.workspace_invites where workspace_id = p_espace and expire_le < now();
  if (select count(*) from public.workspace_invites where workspace_id = p_espace) >= 20 then raise exception 'TROP_D_INVITATIONS'; end if;
  insert into public.workspace_invites (workspace_id, cree_par, code, role) values (p_espace, auth.uid(), v_code, p_role);
  insert into public.audit_logs (auteur_id, workspace_id, action) values (auth.uid(), p_espace, 'membre_invite');
  return v_code;
end $$;

create function public.annuler_invitation_equipe(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.workspace_invites;
begin
  select * into v from public.workspace_invites where id = p_id;
  if not found or public.verrouiller_equipe(v.workspace_id) not in ('proprietaire', 'administrateur') then raise exception 'INTROUVABLE'; end if;
  delete from public.workspace_invites where id = p_id;
end $$;

-- Les refus sont renvoyés, pas levés : une erreur annulerait aussi le compteur d'essais.
create function public.apercu_equipe(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.limiter('code', 30);
  return (select jsonb_build_object('equipe', w.nom, 'role', i.role, 'par', p.prenom,
      'deja', case when public.role_dans(w.id) is not null then w.id end)
    from public.workspace_invites i join public.workspaces w on w.id = i.workspace_id join public.profiles p on p.id = i.cree_par
    where i.code = public.lire_code(p_code) and i.expire_le > now());
end $$;

create function public.rejoindre_equipe(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.workspace_invites; r record;
begin
  perform public.limiter('code', 30);
  select * into v from public.workspace_invites where code = public.lire_code(p_code) and expire_le > now() for update;
  if not found then return jsonb_build_object('erreur', 'CODE'); end if;
  perform 1 from public.workspaces where id = v.workspace_id for update;
  if public.role_dans(v.workspace_id) is not null then return jsonb_build_object('erreur', 'DEJA', 'espace', v.workspace_id); end if;
  if (select count(*) from public.workspace_members where workspace_id = v.workspace_id) >= 50 then return jsonb_build_object('erreur', 'EQUIPE_PLEINE'); end if;
  if (select count(*) from public.workspace_members m join public.workspaces w on w.id = m.workspace_id where m.user_id = auth.uid() and w.personnel_de is null) >= 20 then return jsonb_build_object('erreur', 'TROP_D_EQUIPES'); end if;
  insert into public.workspace_members (workspace_id, user_id, role) values (v.workspace_id, auth.uid(), v.role);
  delete from public.workspace_invites where id = v.id;
  for r in select user_id from public.workspace_members where workspace_id = v.workspace_id and role in ('proprietaire', 'administrateur') loop
    perform public.aviser(r.user_id, 'membre_arrive', v.workspace_id, null, null, null, '', jsonb_build_object('role', v.role));
  end loop;
  return jsonb_build_object('espace', v.workspace_id);
end $$;

-- Un administrateur gère les membres et les lecteurs. Un propriétaire gère tout le monde. Il reste toujours un propriétaire.
create function public.changer_role(p_espace uuid, p_membre uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_moi text := public.verrouiller_equipe(p_espace); v_avant text;
begin
  select role into v_avant from public.workspace_members where workspace_id = p_espace and user_id = p_membre;
  if v_avant is null then raise exception 'INTROUVABLE'; end if;
  if v_avant = p_role then return; end if;
  if v_moi <> 'proprietaire' and not (v_moi = 'administrateur' and v_avant in ('membre', 'lecteur') and p_role in ('membre', 'lecteur')) then raise exception 'DROIT'; end if;
  if v_avant = 'proprietaire' and (select count(*) from public.workspace_members where workspace_id = p_espace and role = 'proprietaire') = 1 then raise exception 'DERNIER_PROPRIETAIRE'; end if;
  update public.workspace_members set role = p_role where workspace_id = p_espace and user_id = p_membre;
  -- Les liens déjà envoyés ne survivent pas à la perte du droit d'inviter.
  if p_role in ('membre', 'lecteur') then delete from public.workspace_invites where workspace_id = p_espace and cree_par = p_membre; end if;
  if p_role = 'administrateur' then delete from public.workspace_invites where workspace_id = p_espace and cree_par = p_membre and role = 'administrateur'; end if;
  insert into public.audit_logs (auteur_id, workspace_id, action) values (auth.uid(), p_espace, 'role_change');
  perform public.aviser(p_membre, 'role_change', p_espace, null, null, null, '', jsonb_build_object('role', p_role));
end $$;

-- Retirer quelqu'un, ou partir soi-même. Son travail reste à l'équipe ; ses tâches à finir redeviennent libres.
create function public.retirer_membre(p_espace uuid, p_membre uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_moi text := public.verrouiller_equipe(p_espace); v_avant text;
begin
  select role into v_avant from public.workspace_members where workspace_id = p_espace and user_id = p_membre;
  if v_avant is null then raise exception 'INTROUVABLE'; end if;
  if p_membre <> auth.uid() and v_moi <> 'proprietaire' and not (v_moi = 'administrateur' and v_avant in ('membre', 'lecteur')) then raise exception 'DROIT'; end if;
  if v_avant = 'proprietaire' and (select count(*) from public.workspace_members where workspace_id = p_espace and role = 'proprietaire') = 1 then raise exception 'DERNIER_PROPRIETAIRE'; end if;
  update public.tasks set responsable_id = null where workspace_id = p_espace and responsable_id = p_membre and statut <> 'terminee';
  delete from public.workspace_invites where workspace_id = p_espace and cree_par = p_membre;
  delete from public.notifications where workspace_id = p_espace and user_id = p_membre;
  delete from public.workspace_members where workspace_id = p_espace and user_id = p_membre;
  if p_membre <> auth.uid() then
    insert into public.notifications (user_id, type, titre) select p_membre, 'retire', nom from public.workspaces where id = p_espace;
    insert into public.audit_logs (auteur_id, workspace_id, action) values (auth.uid(), p_espace, 'membre_retire');
  end if;
end $$;

-- Les espaces de la personne, avec les prénoms des membres. Rien d'autre du profil ne sort.
create function public.mes_equipes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'nom', w.nom, 'personnel', w.personnel_de is not null, 'role', m.role,
      'membres', (select jsonb_agg(jsonb_build_object('id', p.id, 'prenom', p.prenom, 'role', x.role) order by array_position(array['proprietaire', 'administrateur', 'membre', 'lecteur'], x.role), x.cree_le)
        from public.workspace_members x join public.profiles p on p.id = x.user_id where x.workspace_id = w.id))
    order by (w.personnel_de is null), m.cree_le), '[]')
  from public.workspace_members m join public.workspaces w on w.id = m.workspace_id where m.user_id = auth.uid() $$;

-- Où en est chaque personne (RLS s'applique).
create function public.suivi_equipe(p_espace uuid, p_jour date, p_lundi date) returns table (membre uuid, ouvertes int, en_retard int, terminees int)
language sql stable set search_path = '' as $$
  select t.responsable_id, (count(*) filter (where t.statut <> 'terminee' and p.statut = 'actif'))::int,
    (count(*) filter (where t.statut <> 'terminee' and p.statut = 'actif' and t.echeance < p_jour))::int, (count(*) filter (where t.terminee_le >= p_lundi))::int
  from public.tasks t join public.projects p on p.id = t.project_id where t.workspace_id = p_espace group by t.responsable_id $$;

-- ───────────── Déplacer un projet vers un autre espace ─────────────
-- Les tâches, jalons, sous-tâches et l'historique suivent le projet.
alter table public.milestones drop constraint milestones_project_id_workspace_id_fkey,
  add constraint milestones_project_id_workspace_id_fkey foreign key (project_id, workspace_id) references public.projects (id, workspace_id) on delete cascade on update cascade;
alter table public.tasks drop constraint tasks_project_id_workspace_id_fkey,
  add constraint tasks_project_id_workspace_id_fkey foreign key (project_id, workspace_id) references public.projects (id, workspace_id) on delete cascade on update cascade;
alter table public.subtasks drop constraint subtasks_task_id_workspace_id_fkey,
  add constraint subtasks_task_id_workspace_id_fkey foreign key (task_id, workspace_id) references public.tasks (id, workspace_id) on delete cascade on update cascade;
alter table public.activity_logs drop constraint activity_logs_project_id_workspace_id_fkey,
  add constraint activity_logs_project_id_workspace_id_fkey foreign key (project_id, workspace_id) references public.projects (id, workspace_id) on delete cascade on update cascade;

create function public.deplacer_projet(p_projet uuid, p_espace uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.projects;
begin
  select * into p from public.projects where id = p_projet and workspace_id in (select public.espaces_modifiables()) for update;
  if not found or p_espace not in (select public.espaces_modifiables()) then raise exception 'INTROUVABLE'; end if;
  if p.workspace_id = p_espace then return; end if;
  -- Même droit que pour supprimer : les autres membres peuvent perdre l'accès au projet.
  if p.proprietaire_id is distinct from auth.uid() and public.role_dans(p.workspace_id) not in ('proprietaire', 'administrateur') then raise exception 'DROIT'; end if;
  if (select count(*) from public.projects where workspace_id = p_espace) >= 200 then raise exception 'LIMITE_ATTEINTE'; end if;
  -- Un événement reste dans son espace : il perd seulement son lien.
  update public.events set task_id = null where task_id in (select id from public.tasks where project_id = p_projet);
  update public.tasks set responsable_id = null where project_id = p_projet and responsable_id not in (select user_id from public.workspace_members where workspace_id = p_espace);
  delete from public.notifications where project_id = p_projet and user_id not in (select user_id from public.workspace_members where workspace_id = p_espace);
  update public.projects set workspace_id = p_espace where id = p_projet;
  update public.notifications set workspace_id = p_espace where project_id = p_projet;
  insert into public.audit_logs (auteur_id, workspace_id, action) values (auth.uid(), p.workspace_id, 'projet_deplace');
end $$;

-- ───────────── Qui a fait quoi : l'auteur s'ajoute à l'activité ─────────────
create or replace function public.vue_projet(p_projet uuid, p_jour date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('projet', to_jsonb(p), 'role', public.role_dans(p.workspace_id),
    'resume', (select to_jsonb(r) from public.resume_projets(p_jour, p.id) r),
    'jalons', coalesce((select jsonb_agg(to_jsonb(j) order by j.date nulls last, j.cree_le) from public.milestones j where j.project_id = p.id), '[]'),
    'taches', coalesce((select jsonb_agg(to_jsonb(t) - 'description' || jsonb_build_object('sous_total', coalesce(s.total, 0), 'sous_faites', coalesce(s.faites, 0), 'commentaires', coalesce(c.total, 0))
        order by array_position(array['urgente', 'haute', 'normale', 'basse'], t.priorite), t.echeance nulls last, t.cree_le)
      from public.tasks t
      left join (select task_id, count(*) total, count(*) filter (where faite) faites from public.subtasks group by task_id) s on s.task_id = t.id
      left join (select task_id, count(*) total from public.task_comments group by task_id) c on c.task_id = t.id
      where t.project_id = p.id), '[]'),
    'activites', coalesce((select jsonb_agg(to_jsonb(a) order by a.id desc) from (select id, action, titre, cree_le, auteur_id from public.activity_logs where project_id = p.id order by id desc limit 30) a), '[]'))
  from public.projects p where p.id = p_projet $$;

create or replace function public.tableau_projets(p_jour date, p_lundi date) returns jsonb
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
      select a.id, a.project_id, a.action, a.titre, a.cree_le, a.auteur_id from public.activity_logs a order by a.id desc limit 4) a), '[]')) $$;

-- ───────────── Export ─────────────
alter function public.exporter_donnees() rename to exporter_productivite;
create function public.exporter_donnees() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.exporter_productivite() || jsonb_build_object(
    'commentaires', coalesce((select jsonb_agg(jsonb_build_object('tache', t.titre, 'texte', c.texte, 'cree_le', c.cree_le) order by c.cree_le)
      from public.task_comments c join public.tasks t on t.id = c.task_id where c.auteur_id = auth.uid() and c.workspace_id in (select public.mes_espaces())), '[]'),
    'notifications', coalesce((select jsonb_agg(jsonb_build_object('type', type, 'titre', titre, 'cree_le', cree_le) order by id) from public.notifications where user_id = auth.uid()), '[]'));
$$;

-- ───────────── Accès ─────────────
alter table public.workspace_invites enable row level security;
alter table public.task_comments enable row level security;
alter table public.notifications enable row level security;

create policy "voir les invitations de l'équipe" on public.workspace_invites for select to authenticated
  using (public.role_dans(workspace_id) = 'proprietaire' or (public.role_dans(workspace_id) = 'administrateur' and role <> 'administrateur'));
create policy "voir les commentaires" on public.task_comments for select to authenticated using (workspace_id in (select public.mes_espaces()));
create policy "commenter" on public.task_comments for insert to authenticated with check (workspace_id in (select public.espaces_modifiables()));
create policy "supprimer un commentaire" on public.task_comments for delete to authenticated
  using (workspace_id in (select public.mes_espaces()) and (auteur_id = (select auth.uid()) or public.role_dans(workspace_id) in ('proprietaire', 'administrateur')));
create policy "voir ses notifications" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "lire ses notifications" on public.notifications for update to authenticated using (user_id = (select auth.uid()));

revoke all on public.workspace_invites, public.task_comments, public.notifications from anon, authenticated;
grant select on public.workspace_invites, public.task_comments, public.notifications to authenticated;
grant insert (task_id, workspace_id, texte), delete on public.task_comments to authenticated; -- l'auteur est rempli par la base
grant update (lu_le) on public.notifications to authenticated;
grant update (notif_push) on public.profiles to authenticated;
grant insert (rappel), update (rappel) on public.events to authenticated;

revoke execute on function public.aviser(uuid, text, uuid, uuid, uuid, uuid, text, jsonb), public.aviser_responsable(), public.aviser_commentaire(), public.preparer_avis(timestamptz, uuid),
  public.avis_non_lus(), public.avis_a_pousser(timestamptz), public.prendre_avis(text), public.declencher_rappels(), public.verrouiller_equipe(uuid), public.creer_equipe(text), public.renommer_equipe(uuid, text),
  public.supprimer_equipe(uuid), public.inviter_membre(uuid, text), public.annuler_invitation_equipe(uuid), public.apercu_equipe(text), public.rejoindre_equipe(text), public.changer_role(uuid, uuid, text),
  public.retirer_membre(uuid, uuid), public.mes_equipes(), public.suivi_equipe(uuid, date, date), public.deplacer_projet(uuid, uuid), public.exporter_productivite(), public.exporter_donnees()
  from public, anon, authenticated;
grant execute on function public.avis_non_lus(), public.creer_equipe(text), public.renommer_equipe(uuid, text), public.supprimer_equipe(uuid), public.inviter_membre(uuid, text),
  public.annuler_invitation_equipe(uuid), public.apercu_equipe(text), public.rejoindre_equipe(text), public.changer_role(uuid, uuid, text), public.retirer_membre(uuid, uuid), public.mes_equipes(),
  public.suivi_equipe(uuid, date, date), public.deplacer_projet(uuid, uuid), public.exporter_donnees() to authenticated;
-- Ouverte à l'app sans compte, mais inutile sans un laissez-passer valide.
grant execute on function public.prendre_avis(text) to anon;
