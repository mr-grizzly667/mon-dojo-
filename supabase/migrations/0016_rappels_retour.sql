-- Mon Dojo : après une absence, des rappels plus doux et plus rares. Aucune table ni donnée ne change.

-- Jours depuis la dernière séance si la personne est absente, sinon null.
-- Même règle que l'écran de retour (src/domain/motivation/absence.ts) : 3 jours sans séance sur aucun objectif actif, et une mission qui attend.
create function public.jours_absence(p_user uuid, p_jour date) returns int
language sql stable security definer set search_path = '' as $$
  with objectifs as (
    select max(m.faite_date) as derniere, coalesce(max(m.faite_date), min(m.date)) as repere, bool_or(m.statut = 'a_faire' and m.date < p_jour) as attend
    from public.goals g join public.missions m on m.goal_id = g.id where g.user_id = p_user and g.statut = 'actif' group by g.id
  )
  select case when coalesce(bool_or(p_jour - derniere < 3), false) then null else min(p_jour - repere) filter (where attend and p_jour - repere >= 3) end from objectifs;
$$;

-- Comme avant, avec un rythme en plus après une absence :
-- un rappel tous les 3 jours, puis un par semaine après 2 semaines, puis plus rien après 6 semaines.
create or replace function public.rappels_dus(p_maintenant timestamptz) returns table (user_id uuid, prenom text, jour date, goals uuid[], missions jsonb)
language sql stable security definer set search_path = '' as $$
  with gens as (
    select p.id, p.prenom, p_maintenant at time zone p.fuseau as ici from public.profiles p
    where exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
  ), prets as (
    select x.id, x.prenom, x.ici, g.id as goal_id, g.nom, x.ici::date + r.heure as moment, m.minutes, m.titre
    from gens x join public.goal_reminders r on r.user_id = x.id join public.goals g on g.id = r.goal_id and g.statut = 'actif'
    cross join lateral (select sum(mi.minutes)::int as minutes, (array_agg(mi.titre order by mi.position))[1] as titre
      from public.missions mi where mi.goal_id = g.id and mi.statut = 'a_faire' and mi.date = x.ici::date) m
    where m.minutes is not null and x.ici::date + r.heure between x.ici - interval '1 hour' and x.ici + interval '30 minutes'
      and not exists (select 1 from public.reminder_sends e where e.user_id = x.id and e.date = x.ici::date and g.id = any (e.goals))
  ), groupes as (
    select id, prenom, ici::date as jour, array_agg(goal_id order by moment, nom) as goals,
      jsonb_agg(jsonb_build_object('objectif', nom, 'titre', titre, 'minutes', minutes) order by moment, nom) as missions
    from prets group by id, prenom, ici
    having bool_or(moment <= ici) and (select count(*) from public.reminder_sends e where e.user_id = prets.id and e.date = ici::date) < 3
  )
  select g.id, g.prenom, g.jour, g.goals, g.missions from groupes g cross join lateral (select public.jours_absence(g.id, g.jour) as jours) a
  where a.jours is null or (a.jours < 42 and not exists (
    select 1 from public.reminder_sends e where e.user_id = g.id and e.date > g.jour - case when a.jours < 14 then 3 else 7 end));
$$;

-- Comme avant, avec l'absence en plus : l'app choisit alors un texte de retour.
create or replace function public.prendre_rappels(p_jeton text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; v jsonb := '[]';
begin
  update public.reminder_tokens set pris = true where jeton = p_jeton and not pris and expire_le > now();
  if not found then return null; end if;
  delete from public.reminder_sends where date < current_date - 30;
  for r in select * from public.rappels_dus(now()) limit 500 loop
    insert into public.reminder_sends (user_id, date, numero, goals)
      select r.user_id, r.jour, count(*) + 1, r.goals from public.reminder_sends e where e.user_id = r.user_id and e.date = r.jour;
    v := v || jsonb_build_object('prenom', r.prenom, 'jour', r.jour, 'missions', r.missions, 'retour', public.jours_absence(r.user_id, r.jour) is not null,
      'appareils', (select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)) from public.push_subscriptions s where s.user_id = r.user_id));
  end loop;
  return v;
end $$;

revoke execute on function public.jours_absence(uuid, date) from public, anon, authenticated;
