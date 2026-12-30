-- Mon Dojo, étape d : évolution, série et ceintures.

-- Date du jour chez la personne, selon son fuseau.
create function public.jour_local(p_user uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select fuseau from public.profiles where id = p_user), 'Africa/Abidjan'))::date;
$$;

-- ───────────── Jours manqués ─────────────
-- Quand on décale une mission en retard, sa date change. On garde ici la trace du jour prévu,
-- sinon la série ne verrait jamais un jour manqué.
create table public.missed_days (
  goal_id uuid not null,
  user_id uuid not null,
  date date not null,
  primary key (goal_id, date),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

create function public.noter_jour_manque() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.date = old.date then return null; end if;
  if old.statut = 'a_faire' and old.date < public.jour_local(old.user_id) then
    -- L'objectif n'existe plus quand on le supprime en entier : rien à noter.
    insert into public.missed_days (goal_id, user_id, date)
      select g.id, g.user_id, old.date from public.goals g where g.id = old.goal_id
      on conflict do nothing;
  end if;
  return null;
end $$;
create trigger suivre_jours_manques after update of date or delete on public.missions
  for each row execute function public.noter_jour_manque();

-- ───────────── Pauses ─────────────
-- Un objectif arrêté ou en pause ne crée aucun jour manqué. « fin » est le jour de la reprise.
create table public.goal_pauses (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null,
  user_id uuid not null,
  debut date not null,
  fin date,
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
create unique index une_pause_ouverte on public.goal_pauses (goal_id) where fin is null;

create function public.noter_pause() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_jour date := public.jour_local(new.user_id);
begin
  if new.statut = 'actif' then
    update public.goal_pauses set fin = greatest(debut, v_jour) where goal_id = new.id and fin is null;
  else
    insert into public.goal_pauses (goal_id, user_id, debut) values (new.id, new.user_id, v_jour)
      on conflict (goal_id) where fin is null do nothing;
  end if;
  return null;
end $$;
create trigger suivre_pauses after insert or update of statut on public.goals
  for each row execute function public.noter_pause();
insert into public.goal_pauses (goal_id, user_id, debut)
  select id, user_id, public.jour_local(user_id) from public.goals where statut <> 'actif';

-- ───────────── Ceintures obtenues ─────────────
-- Une ceinture gagnée reste acquise, même si le programme change ensuite.
create table public.belt_awards (
  goal_id uuid not null,
  user_id uuid not null default auth.uid(),
  niveau int not null check (niveau between 1 and 6), -- 1 = jaune, 6 = noire
  obtenue_le date not null,
  fetee boolean not null default false,
  primary key (goal_id, niveau),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

-- p_retirer : une mission cochée par erreur puis annulée retire la ceinture gagnée le jour même.
create function public.noter_ceinture(p_goal uuid, p_niveau int, p_date date, p_retirer boolean) returns void
language plpgsql set search_path = '' as $$
begin
  if p_retirer then
    delete from public.belt_awards where goal_id = p_goal and niveau > p_niveau and obtenue_le = p_date;
  end if;
  if p_niveau > 0 then
    insert into public.belt_awards (goal_id, niveau, obtenue_le) values (p_goal, p_niveau, p_date)
      on conflict do nothing;
  end if;
end $$;

-- Ceintures déjà méritées avant cette étape : mêmes règles que l'app (critère validé et 60 % des minutes).
insert into public.belt_awards (goal_id, user_id, niveau, obtenue_le)
  select e.goal_id, e.user_id, e.niveau, max((e.validee_le at time zone 'Africa/Abidjan')::date)
  from (select s.*, round(row_number() over (partition by s.goal_id order by s.position) * 6.0 / count(*) over (partition by s.goal_id))::int as niveau
        from public.steps s) e
  where e.validee_le is not null and e.niveau > 0
    and (select coalesce(sum(m.minutes) filter (where m.statut = 'faite'), 0) >= ceil(coalesce(sum(m.minutes), 0) * 0.6)
         from public.missions m where m.step_id = e.id)
  group by e.goal_id, e.user_id, e.niveau;

-- ───────────── Accès ─────────────
alter table public.missed_days enable row level security;
alter table public.goal_pauses enable row level security;
alter table public.belt_awards enable row level security;
create policy "ses jours manqués" on public.missed_days for select to authenticated using (user_id = (select auth.uid()));
create policy "ses pauses" on public.goal_pauses for select to authenticated using (user_id = (select auth.uid()));
create policy "ses ceintures" on public.belt_awards for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.missed_days, public.goal_pauses, public.belt_awards from anon, authenticated;
grant select on public.missed_days, public.goal_pauses to authenticated;
grant select, insert, delete on public.belt_awards to authenticated;
grant update (fetee) on public.belt_awards to authenticated;

revoke execute on function public.jour_local(uuid), public.noter_jour_manque(), public.noter_pause(),
  public.noter_ceinture(uuid, int, date, boolean) from public, anon, authenticated;
grant execute on function public.noter_ceinture(uuid, int, date, boolean) to authenticated;
