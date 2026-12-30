-- Mon Dojo, étape e : binôme.
-- Personne ne lit directement les lignes de l'autre : tout passe par des fonctions qui ne renvoient que ce qui est partagé.

create table public.pairs (id uuid primary key default gen_random_uuid(), cree_le timestamptz not null default now());

-- Un seul binôme à la fois : la clé est la personne.
create table public.pair_members (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  pair_id uuid not null references public.pairs (id) on delete cascade,
  lu_le timestamptz not null default now()
);
create index pair_members_pair on public.pair_members (pair_id);

-- Si l'un part ou supprime son compte, le binôme et ses messages disparaissent.
create function public.dissoudre_binome() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.pairs where id = old.pair_id;
  delete from public.goal_shares where user_id = old.user_id;
  return null;
end $$;
create trigger apres_depart after delete on public.pair_members for each row execute function public.dissoudre_binome();

create table public.pair_invites (
  user_id uuid primary key references public.profiles (id) on delete cascade, -- une invitation à la fois
  code text not null unique,
  expire_le timestamptz not null default now() + interval '7 days'
);

create table public.goal_shares (
  goal_id uuid primary key,
  user_id uuid not null,
  programme boolean not null default false, -- l'autre peut copier les étapes et les missions
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

create table public.pair_messages (
  id uuid primary key default gen_random_uuid(),
  pair_id uuid not null references public.pairs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('encouragement', 'message')),
  texte text not null check (char_length(texte) between 1 and 200),
  cree_le timestamptz not null default now()
);
create index pair_messages_recents on public.pair_messages (pair_id, cree_le desc);

create table public.blocks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  bloque_id uuid not null references public.profiles (id) on delete cascade,
  prenom text not null,
  primary key (user_id, bloque_id)
);

-- Lu seulement par la personne qui gère l'app, dans Supabase.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  vise_id uuid references public.profiles (id) on delete set null,
  motif text not null check (char_length(motif) between 1 and 500),
  messages jsonb not null,
  cree_le timestamptz not null default now()
);

-- ───────────── Aides internes ─────────────
create function public.mon_binome() returns uuid
language sql stable security definer set search_path = '' as $$
  select pair_id from public.pair_members where user_id = auth.uid();
$$;
create function public.mon_partenaire() returns uuid
language sql stable security definer set search_path = '' as $$
  select user_id from public.pair_members where pair_id = public.mon_binome() and user_id <> auth.uid();
$$;
create function public.lire_code(p text) returns text
language sql immutable set search_path = '' as $$ select regexp_replace(upper(p), '[^0-9A-F]', '', 'g') $$;

-- ───────────── Invitations ─────────────
create function public.creer_invitation() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.pair_invites;
begin
  perform public.limiter('inviter', 20);
  if public.mon_binome() is not null then return jsonb_build_object('erreur', 'DEJA_MOI'); end if;
  insert into public.pair_invites as i (user_id, code)
    values (auth.uid(), upper(left(replace(gen_random_uuid()::text, '-', ''), 10)))
    on conflict (user_id) do update set code = excluded.code, expire_le = excluded.expire_le
    returning * into v;
  return jsonb_build_object('code', v.code, 'expire_le', v.expire_le);
end $$;

create function public.annuler_invitation() returns void
language sql security definer set search_path = '' as $$ delete from public.pair_invites where user_id = auth.uid() $$;

create function public.mon_invitation() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', code, 'expire_le', expire_le) from public.pair_invites where user_id = auth.uid() and expire_le > now();
$$;

-- Les refus sont renvoyés, pas levés : une erreur annulerait aussi le compteur d'essais.
create function public.apercu_invitation(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.limiter('code', 30);
  return (select p.prenom from public.pair_invites i join public.profiles p on p.id = i.user_id
    where i.code = public.lire_code(p_code) and i.expire_le > now() and i.user_id <> auth.uid()
      and not exists (select 1 from public.blocks b where (b.user_id, b.bloque_id) in ((i.user_id, auth.uid()), (auth.uid(), i.user_id))));
end $$;

create function public.accepter_invitation(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_hote uuid; v_pair uuid;
begin
  perform public.limiter('code', 30);
  select user_id into v_hote from public.pair_invites where code = public.lire_code(p_code) and expire_le > now() for update;
  if v_hote is null or exists (select 1 from public.blocks b where (b.user_id, b.bloque_id) in ((v_hote, auth.uid()), (auth.uid(), v_hote)))
    then return jsonb_build_object('erreur', 'CODE'); end if;
  if v_hote = auth.uid() then return jsonb_build_object('erreur', 'SOI'); end if;
  if public.mon_binome() is not null then return jsonb_build_object('erreur', 'DEJA_MOI'); end if;
  if exists (select 1 from public.pair_members where user_id = v_hote) then return jsonb_build_object('erreur', 'DEJA_LUI'); end if;
  insert into public.pairs default values returning id into v_pair;
  insert into public.pair_members (user_id, pair_id) values (v_hote, v_pair), (auth.uid(), v_pair);
  delete from public.pair_invites where user_id in (v_hote, auth.uid());
  return '{}'::jsonb;
end $$;

-- ───────────── Partage ─────────────
create function public.partager_objectif(p_goal uuid, p_partage boolean, p_programme boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.goals where id = p_goal and user_id = auth.uid()) then raise exception 'INTROUVABLE'; end if;
  if p_partage then
    insert into public.goal_shares (goal_id, user_id, programme) values (p_goal, auth.uid(), p_programme)
      on conflict (goal_id) do update set programme = excluded.programme;
  else delete from public.goal_shares where goal_id = p_goal; end if;
end $$;

-- Ce que l'autre a choisi de montrer : des dates, des durées et des noms d'étapes.
-- Jamais la raison, les notes, le résultat attendu ni le titre des missions.
create function public.vue_binome() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'depuis', (select (cree_le at time zone 'UTC')::date from public.pairs where id = public.mon_binome()),
    'prenom', p.prenom, 'jour', public.jour_local(p.id),
    'partages', coalesce((select jsonb_agg(jsonb_build_object('goal_id', goal_id, 'programme', programme)) from public.goal_shares where user_id = auth.uid()), '[]'),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'moi', m.user_id = auth.uid(), 'type', m.type, 'texte', m.texte, 'cree_le', m.cree_le) order by m.cree_le, m.id)
      from (select * from public.pair_messages where pair_id = public.mon_binome() order by cree_le desc, id desc limit 30) m), '[]'),
    'objectifs', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'nom', g.nom, 'icone', g.icone, 'statut', g.statut, 'programme', s.programme,
        'horaire', (select coalesce(jsonb_agg(jsonb_build_object('jour', jour, 'minutes', minutes) order by jour), '[]') from public.goal_schedule where goal_id = g.id),
        'etapes', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'titre', titre, 'validee_le', validee_le) order by position), '[]') from public.steps where goal_id = g.id),
        'missions', (select coalesce(jsonb_agg(jsonb_build_object('step_id', step_id, 'date', date, 'minutes', minutes, 'statut', statut, 'faite_date', faite_date)), '[]') from public.missions where goal_id = g.id),
        'seances', (select coalesce(jsonb_agg(jsonb_build_object('date', date, 'minutes', minutes)), '[]') from public.sessions where goal_id = g.id),
        'manques', (select coalesce(jsonb_agg(date), '[]') from public.missed_days where goal_id = g.id),
        'pauses', (select coalesce(jsonb_agg(jsonb_build_object('debut', debut, 'fin', fin)), '[]') from public.goal_pauses where goal_id = g.id),
        'niveau', (select coalesce(max(niveau), 0) from public.belt_awards where goal_id = g.id)
      ) order by g.cree_le) from public.goal_shares s join public.goals g on g.id = s.goal_id where s.user_id = p.id and g.statut <> 'abandonne'), '[]'))
  from public.profiles p where p.id = public.mon_partenaire();
$$;

-- Le contenu à copier, seulement si l'autre l'a permis. Sans dates, sans avancement, sans raison.
create function public.programme_partage(p_goal uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('nom', g.nom, 'icone', g.icone, 'couleur', g.couleur, 'resultat', g.resultat, 'date_cible', g.date_cible,
    'template_id', g.template_id, 'suivi', g.suivi, 'unite', g.unite, 'quantite_seance', g.quantite_seance,
    'horaire', (select jsonb_agg(jsonb_build_object('jour', jour, 'minutes', minutes) order by jour) from public.goal_schedule where goal_id = g.id),
    'etapes', (select jsonb_agg(jsonb_build_object('id', id, 'titre', titre, 'critere', critere, 'taches', to_jsonb(taches)) order by position) from public.steps where goal_id = g.id),
    'missions', (select jsonb_agg(jsonb_build_object('step_id', step_id, 'titre', titre, 'minutes', minutes, 'quantite', quantite, 'duree_estimee', duree_estimee, 'type', type, 'origine', origine) order by position, id)
      from public.missions where goal_id = g.id and type <> 'reprise'))
  from public.goal_shares s join public.goals g on g.id = s.goal_id
  where s.goal_id = p_goal and s.programme and s.user_id = public.mon_partenaire();
$$;

-- ───────────── Messages ─────────────
create function public.envoyer_message(p_type text, p_texte text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.limiter('message', 60);
  if public.mon_binome() is null then raise exception 'INTROUVABLE'; end if;
  insert into public.pair_messages (pair_id, user_id, type, texte) values (public.mon_binome(), auth.uid(), p_type, btrim(p_texte));
end $$;

create function public.marquer_lu() returns void
language sql security definer set search_path = '' as $$ update public.pair_members set lu_le = now() where user_id = auth.uid() $$;

create function public.messages_non_lus() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('prenom', (select prenom from public.profiles where id = public.mon_partenaire()), 'nombre', count(*),
    'dernier', (array_agg(x.texte order by x.cree_le desc))[1])
  from public.pair_messages x join public.pair_members m on m.user_id = auth.uid() and m.pair_id = x.pair_id
  where x.user_id <> auth.uid() and x.cree_le > m.lu_le having count(*) > 0;
$$;

-- ───────────── Quitter, bloquer, signaler ─────────────
create function public.quitter_binome(p_bloquer boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_bloquer then
    insert into public.blocks (user_id, bloque_id, prenom) select auth.uid(), id, prenom from public.profiles where id = public.mon_partenaire()
      on conflict do nothing;
  end if;
  delete from public.pair_members where pair_id = public.mon_binome();
end $$;

create function public.signaler_binome(p_motif text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.limiter('signaler', 5);
  if public.mon_binome() is null then raise exception 'INTROUVABLE'; end if;
  insert into public.reports (user_id, vise_id, motif, messages) values (auth.uid(), public.mon_partenaire(), btrim(p_motif),
    coalesce((select jsonb_agg(jsonb_build_object('de', user_id, 'texte', texte, 'le', cree_le) order by cree_le)
      from (select * from public.pair_messages where pair_id = public.mon_binome() order by cree_le desc limit 30) m), '[]'));
end $$;

-- ───────────── Accès ─────────────
alter table public.pairs enable row level security;
alter table public.pair_members enable row level security;
alter table public.pair_invites enable row level security;
alter table public.goal_shares enable row level security;
alter table public.pair_messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
create policy "ses blocages" on public.blocks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.pairs, public.pair_members, public.pair_invites, public.goal_shares, public.pair_messages, public.blocks, public.reports from anon, authenticated;
grant select, delete on public.blocks to authenticated;

revoke execute on function public.dissoudre_binome(), public.mon_binome(), public.mon_partenaire(), public.lire_code(text),
  public.creer_invitation(), public.annuler_invitation(), public.mon_invitation(), public.apercu_invitation(text), public.accepter_invitation(text),
  public.partager_objectif(uuid, boolean, boolean), public.vue_binome(), public.programme_partage(uuid), public.envoyer_message(text, text),
  public.marquer_lu(), public.messages_non_lus(), public.quitter_binome(boolean), public.signaler_binome(text) from public, anon, authenticated;
grant execute on function public.creer_invitation(), public.annuler_invitation(), public.mon_invitation(), public.apercu_invitation(text), public.accepter_invitation(text),
  public.partager_objectif(uuid, boolean, boolean), public.vue_binome(), public.programme_partage(uuid), public.envoyer_message(text, text),
  public.marquer_lu(), public.messages_non_lus(), public.quitter_binome(boolean), public.signaler_binome(text) to authenticated;
