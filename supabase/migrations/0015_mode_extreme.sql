-- Mode Extrême : une séance sans quitter l'écran, qui double les points de la mission.
-- Le serveur mesure le temps. L'app n'écrit jamais dans cette table directement.

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null,
  goal_id uuid not null,
  user_id uuid not null default auth.uid(),
  minutes int not null check (minutes between 5 and 120), -- durée au départ : c'est aussi le bonus
  etat text not null default 'en_cours' check (etat in ('en_cours', 'gagne', 'perdu')),
  debut timestamptz not null default now(),
  fini_le timestamptz,
  check ((etat = 'en_cours') = (fini_le is null)),
  foreign key (mission_id, user_id) references public.missions (id, user_id) on delete cascade,
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
create unique index challenges_un_en_cours on public.challenges (user_id) where etat = 'en_cours';
create unique index challenges_un_bonus on public.challenges (mission_id) where etat = 'gagne'; -- une mission ne double qu'une fois
create index challenges_objectif on public.challenges (goal_id) where etat = 'gagne';
create index challenges_jour on public.challenges (user_id, fini_le) where etat = 'gagne';

alter table public.challenges enable row level security;
create policy "ses défis" on public.challenges for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.challenges from anon, authenticated;
grant select on public.challenges to authenticated;
create trigger suspension before insert or update or delete on public.challenges for each statement execute function public.refuser_suspendu();

-- Deux bonus par jour, selon le jour de la personne.
create function public.defis_restants() returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0, 2 - count(c.id))::int from public.profiles p
    left join public.challenges c on c.user_id = p.id and c.etat = 'gagne' and (c.fini_le at time zone p.fuseau)::date = (now() at time zone p.fuseau)::date
    where p.id = auth.uid() $$;

create function public.commencer_defi(p_mission uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m record; v uuid;
begin
  if auth.uid() is null then raise exception 'INTROUVABLE'; end if;
  perform public.limiter('defi', 30);
  perform 1 from public.profiles where id = auth.uid() for update; -- un seul départ à la fois
  select id, goal_id, minutes into m from public.missions where id = p_mission and user_id = auth.uid() and statut = 'a_faire';
  if not found then raise exception 'INTROUVABLE'; end if;
  if m.minutes not between 5 and 120 then raise exception 'DEFI_DUREE'; end if;
  if exists (select 1 from public.challenges where mission_id = m.id and etat = 'gagne') then raise exception 'DEFI_DEJA_GAGNE'; end if;
  if public.defis_restants() < 1 then raise exception 'DEFI_LIMITE'; end if;
  update public.challenges set etat = 'perdu', fini_le = now() where user_id = auth.uid() and etat = 'en_cours';
  insert into public.challenges (mission_id, goal_id, user_id, minutes) values (m.id, m.goal_id, auth.uid(), m.minutes) returning id into v;
  return v;
end $$;

-- Gagné seulement si le temps est vraiment passé, à l'heure du serveur. Deux secondes de marge pour les horloges.
create function public.gagner_defi(p_defi uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  if auth.uid() is null then raise exception 'INTROUVABLE'; end if;
  perform 1 from public.profiles where id = auth.uid() for update;
  select * into c from public.challenges where id = p_defi and user_id = auth.uid();
  if not found then raise exception 'INTROUVABLE'; end if;
  if c.etat = 'gagne' then return c.minutes; end if; -- réponse perdue en route : on redonne la même
  if c.etat = 'perdu' then raise exception 'DEFI_PERDU'; end if;
  if now() < c.debut + make_interval(mins => c.minutes) - interval '2 seconds' then raise exception 'DEFI_TROP_TOT'; end if;
  if public.defis_restants() < 1 then raise exception 'DEFI_LIMITE'; end if;
  update public.challenges set etat = 'gagne', fini_le = now() where id = c.id;
  return c.minutes;
end $$;

create function public.abandonner_defi(p_defi uuid) returns void
language sql security definer set search_path = '' as $$
  update public.challenges set etat = 'perdu', fini_le = now() where id = p_defi and user_id = auth.uid() and etat = 'en_cours' $$;

-- ───────────── Export ─────────────
alter function public.exporter_donnees() rename to exporter_offres;
create function public.exporter_donnees() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.exporter_offres() || jsonb_build_object(
    'defis_extremes', coalesce((select jsonb_agg(jsonb_build_object('mission', m.titre, 'minutes', c.minutes, 'etat', c.etat, 'debut', c.debut, 'fini_le', c.fini_le) order by c.debut)
      from public.challenges c join public.missions m on m.id = c.mission_id where c.user_id = auth.uid()), '[]')) $$;

revoke execute on function public.defis_restants(), public.commencer_defi(uuid), public.gagner_defi(uuid), public.abandonner_defi(uuid), public.exporter_offres(), public.exporter_donnees() from public, anon, authenticated;
grant execute on function public.defis_restants(), public.commencer_defi(uuid), public.gagner_defi(uuid), public.abandonner_defi(uuid), public.exporter_donnees() to authenticated;
