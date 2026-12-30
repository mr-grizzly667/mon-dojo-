-- Mon Dojo, étape f : rappels, reprise en douceur et bilan de la semaine.

create table public.goal_reminders (
  goal_id uuid primary key,
  user_id uuid not null default auth.uid(),
  heure time not null,
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
create index goal_reminders_personne on public.goal_reminders (user_id);

-- Un appareil qui accepte les notifications. Seuls les vrais services de notification sont admis :
-- sinon, quelqu'un pourrait faire appeler n'importe quelle adresse par le serveur.
create table public.push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) between 80 and 100),
  auth text not null check (char_length(auth) between 16 and 40),
  cree_le timestamptz not null default now()
);
create index push_subscriptions_personne on public.push_subscriptions (user_id);

-- Trace des envois : évite les doublons et limite à 3 par jour.
create table public.reminder_sends (
  user_id uuid not null references public.profiles (id) on delete cascade,
  date date not null,
  numero int not null check (numero between 1 and 3),
  goals uuid[] not null,
  primary key (user_id, date, numero)
);

-- Laissez-passer à usage unique, créé par la base toutes les 5 minutes s'il y a un rappel à envoyer.
create table public.reminder_tokens (
  jeton text primary key,
  expire_le timestamptz not null default now() + interval '3 minutes',
  pris boolean not null default false
);

create table public.weekly_reviews (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  semaine date not null check (extract(isodow from semaine) = 1),
  ressenti text not null check (ressenti in ('facile', 'juste', 'dur')),
  note text not null default '' check (char_length(note) <= 500),
  primary key (user_id, semaine)
);

-- ───────────── Réglages ─────────────
create function public.definir_rappel(p_goal uuid, p_heure time) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.goals where id = p_goal and user_id = auth.uid()) then raise exception 'INTROUVABLE'; end if;
  if p_heure is null then delete from public.goal_reminders where goal_id = p_goal;
  else
    insert into public.goal_reminders (goal_id, user_id, heure) values (p_goal, auth.uid(), p_heure)
      on conflict (goal_id) do update set heure = excluded.heure;
  end if;
end $$;

create function public.enregistrer_appareil(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.limiter('appareil', 30);
  -- Un appareil appartient à la dernière personne connectée dessus.
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, cree_le = now();
  delete from public.push_subscriptions where user_id = auth.uid()
    and endpoint not in (select endpoint from public.push_subscriptions where user_id = auth.uid() order by cree_le desc limit 5);
end $$;

create function public.retirer_appareil(p_endpoint text) returns void
language sql security definer set search_path = '' as $$ delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid() $$;

-- ───────────── Envoi ─────────────
-- Un rappel part seulement s'il reste une mission prévue aujourd'hui : jamais un jour de repos, en pause ou déjà fini.
-- Les rappels des 30 minutes suivantes partent en même temps.
create function public.rappels_dus(p_maintenant timestamptz) returns table (user_id uuid, prenom text, jour date, goals uuid[], missions jsonb)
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
  )
  select id, prenom, ici::date, array_agg(goal_id order by moment, nom),
    jsonb_agg(jsonb_build_object('objectif', nom, 'titre', titre, 'minutes', minutes) order by moment, nom)
  from prets group by id, prenom, ici
  having bool_or(moment <= ici) and (select count(*) from public.reminder_sends e where e.user_id = prets.id and e.date = ici::date) < 3;
$$;

-- Appelée par l'app avec le laissez-passer. L'envoi est noté avant de partir : jamais deux fois le même rappel.
create function public.prendre_rappels(p_jeton text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; v jsonb := '[]';
begin
  update public.reminder_tokens set pris = true where jeton = p_jeton and not pris and expire_le > now();
  if not found then return null; end if;
  delete from public.reminder_sends where date < current_date - 30;
  for r in select * from public.rappels_dus(now()) limit 500 loop
    insert into public.reminder_sends (user_id, date, numero, goals)
      select r.user_id, r.jour, count(*) + 1, r.goals from public.reminder_sends e where e.user_id = r.user_id and e.date = r.jour;
    v := v || jsonb_build_object('prenom', r.prenom, 'jour', r.jour, 'missions', r.missions,
      'appareils', (select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)) from public.push_subscriptions s where s.user_id = r.user_id));
  end loop;
  return v;
end $$;

-- Efface les appareils qui n'existent plus.
create function public.oublier_appareils(p_jeton text, p_endpoints jsonb) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint in (select jsonb_array_elements_text(p_endpoints))
    and exists (select 1 from public.reminder_tokens where jeton = p_jeton and pris and expire_le > now());
$$;

-- ───────────── Reprise en douceur ─────────────
-- Une courte mission pour revenir. Elle n'appartient à aucune étape : elle ne change pas les ceintures.
create function public.creer_reprise(p_goal uuid, p_date date, p_titre text, p_minutes int) returns uuid
language plpgsql set search_path = '' as $$
declare v uuid;
begin
  select id into v from public.missions where goal_id = p_goal and date = p_date and type = 'reprise' and statut = 'a_faire';
  if v is null then
    insert into public.missions (goal_id, date, position, titre, minutes, type, origine) values (p_goal, p_date, 0, p_titre, p_minutes, 'reprise', 'modifiee') returning id into v;
  end if;
  return v;
end $$;

create function public.noter_bilan(p_semaine date, p_ressenti text, p_note text) returns void
language sql set search_path = '' as $$
  insert into public.weekly_reviews (semaine, ressenti, note) values (p_semaine, p_ressenti, btrim(p_note))
    on conflict (user_id, semaine) do update set ressenti = excluded.ressenti, note = excluded.note;
$$;

-- ───────────── Accès ─────────────
alter table public.goal_reminders enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.reminder_sends enable row level security;
alter table public.reminder_tokens enable row level security;
alter table public.weekly_reviews enable row level security;
create policy "ses rappels" on public.goal_reminders for select to authenticated using (user_id = (select auth.uid()));
create policy "ses appareils" on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "ses bilans" on public.weekly_reviews for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.goal_reminders, public.push_subscriptions, public.reminder_sends, public.reminder_tokens, public.weekly_reviews from anon, authenticated;
grant select on public.goal_reminders, public.push_subscriptions to authenticated;
grant select, insert, update on public.weekly_reviews to authenticated;

revoke execute on function public.definir_rappel(uuid, time), public.enregistrer_appareil(text, text, text), public.retirer_appareil(text),
  public.rappels_dus(timestamptz), public.prendre_rappels(text), public.oublier_appareils(text, jsonb),
  public.creer_reprise(uuid, date, text, int), public.noter_bilan(date, text, text) from public, anon, authenticated;
grant execute on function public.definir_rappel(uuid, time), public.enregistrer_appareil(text, text, text), public.retirer_appareil(text),
  public.creer_reprise(uuid, date, text, int), public.noter_bilan(date, text, text) to authenticated;
-- Ouvertes à l'app sans compte, mais inutiles sans un laissez-passer valide.
grant execute on function public.prendre_rappels(text), public.oublier_appareils(text, jsonb) to anon;
grant usage on schema public to anon;
