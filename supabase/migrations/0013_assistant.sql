-- Mon Dojo, phase 6 : assistant IA. Accord de la personne, quotas, conversations et propositions à confirmer.
-- Les tables existantes ne changent pas, sauf une date d'accord dans le profil.

alter table public.profiles add column ia_accord_le timestamptz; -- vide : rien n'est jamais envoyé à l'IA

-- ───────────── Réglages : une seule ligne, invisible pour l'app ─────────────
create table public.ai_settings (
  seul boolean primary key default true check (seul),
  actif boolean not null default true,
  modele text not null default 'claude-haiku-5-5',
  -- En millionièmes de dollar : prix d'un million de jetons lus, puis écrits. À changer en même temps que le modèle.
  prix_entree bigint not null default 100000 check (prix_entree > 0),
  prix_sortie bigint not null default 500000 check (prix_sortie > 0),
  quota_mois int not null default 30 check (quota_mois between 0 and 10000),   -- demandes par personne et par mois
  plafond_mois bigint not null default 5000000 check (plafond_mois >= 0)       -- pour tout le site : 5 dollars par mois
);
insert into public.ai_settings default values;

-- ───────────── Consommation ─────────────
-- La ligne survit au compte, sans la personne : le plafond du mois reste juste.
create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  modele text not null,
  etat text not null default 'reserve' check (etat in ('reserve', 'ok', 'echec')),
  entree int check (entree >= 0),
  sortie int check (sortie >= 0),
  cout bigint not null check (cout >= 0), -- en millionièmes de dollar
  cree_le timestamptz not null default now()
);
create index ai_usage_personne on public.ai_usage (user_id, cree_le);
create index ai_usage_mois on public.ai_usage (cree_le);

-- ───────────── Conversations ─────────────
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  titre text not null check (char_length(titre) between 1 and 80),
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now(),
  unique (id, user_id)
);
create index ai_conversations_personne on public.ai_conversations (user_id, modifie_le desc);

create table public.ai_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null,
  user_id uuid not null,
  auteur text not null check (auteur in ('moi', 'sensei')),
  texte text not null check (char_length(texte) between 1 and 20000),
  propositions jsonb not null default '[]' check (jsonb_typeof(propositions) = 'array' and jsonb_array_length(propositions) <= 30),
  etat text check (etat in ('attente', 'appliquee', 'ignoree')), -- vide : rien à confirmer
  choix jsonb, -- rangs des propositions confirmées
  cree_le timestamptz not null default now(),
  foreign key (conversation_id, user_id) references public.ai_conversations (id, user_id) on delete cascade
);
create index ai_messages_conversation on public.ai_messages (conversation_id, id);
create index ai_messages_personne on public.ai_messages (user_id);

alter table public.audit_logs drop constraint audit_logs_action_check;
alter table public.audit_logs add constraint audit_logs_action_check check (action in ('mot_de_passe_change', 'donnees_exportees', 'compte_supprime', 'signalement_envoye',
  'projet_supprime', 'projet_deplace', 'equipe_supprimee', 'membre_invite', 'membre_retire', 'role_change', 'ia_activee', 'ia_desactivee', 'ia_changements'));

-- ───────────── Accord ─────────────
create function public.accorder_ia(p_oui boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'INTROUVABLE'; end if;
  perform public.limiter('ia_accord', 20);
  update public.profiles set ia_accord_le = case when p_oui then now() end where id = auth.uid() and (ia_accord_le is not null) is distinct from p_oui;
  if not found then return; end if;
  if not p_oui then delete from public.ai_conversations where user_id = auth.uid(); end if;
  insert into public.audit_logs (auteur_id, action) values (auth.uid(), case when p_oui then 'ia_activee' else 'ia_desactivee' end);
end $$;

-- ───────────── Quotas ─────────────
create function public.mois_ia() returns timestamptz language sql stable set search_path = '' as $$
  select date_trunc('month', now() at time zone 'UTC') at time zone 'UTC' $$;

-- Demandes comptées ce mois-ci. Un échec est rendu. Une demande restée en plan aussi, après 10 minutes.
create function public.demandes_ia() returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.ai_usage where user_id = auth.uid() and cree_le >= public.mois_ia()
    and (etat = 'ok' or (etat = 'reserve' and cree_le > now() - interval '10 minutes')) $$;

-- Le coût le plus haut d'une demande : 40 000 jetons lus, 6 000 écrits. L'app respecte ces limites.
create function public.cout_max_ia() returns bigint language sql stable security definer set search_path = '' as $$
  select ceil((40000 * prix_entree + 6000 * prix_sortie) / 1000000.0)::bigint from public.ai_settings $$;

create function public.etat_ia() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('accord', p.ia_accord_le is not null, 'quota', r.quota_mois, 'reste', greatest(0, r.quota_mois - public.demandes_ia()),
    'ouvert', r.actif and (select coalesce(sum(cout), 0) from public.ai_usage where cree_le >= public.mois_ia()) + public.cout_max_ia() <= r.plafond_mois)
  from public.profiles p cross join public.ai_settings r where p.id = auth.uid() $$;

-- Avant chaque appel : vérifie tout, puis met de côté le coût le plus haut.
create function public.reserver_ia() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.ai_settings; v uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and ia_accord_le is not null) then raise exception 'ACCORD_IA'; end if;
  perform public.limiter('ia', 20);
  -- Une réservation à la fois : deux envois simultanés ne dépassent pas les limites.
  select * into r from public.ai_settings for update;
  if not r.actif then raise exception 'IA_COUPEE'; end if;
  -- Les échecs sont rendus, mais pas sans fin : une personne ne peut pas vider seule la réserve du site.
  if public.demandes_ia() >= r.quota_mois or (select count(*) from public.ai_usage where user_id = auth.uid() and cree_le >= public.mois_ia()) >= r.quota_mois * 2 then raise exception 'QUOTA_IA'; end if;
  if (select coalesce(sum(cout), 0) from public.ai_usage where cree_le >= public.mois_ia()) + public.cout_max_ia() > r.plafond_mois then raise exception 'PLAFOND_IA'; end if;
  delete from public.ai_usage where cree_le < now() - interval '13 months';
  insert into public.ai_usage (user_id, modele, cout) values (auth.uid(), r.modele, public.cout_max_ia()) returning id into v;
  return jsonb_build_object('id', v, 'modele', r.modele);
end $$;

-- Après l'appel : note le vrai coût et garde l'échange. Sans réponse, la demande est rendue à la personne.
-- Jetons inconnus : le coût mis de côté reste compté. Le numéro de réservation ne sort jamais du serveur de l'app.
create function public.conclure_ia(p_id uuid, p_entree int, p_sortie int, p_conversation uuid, p_question text, p_reponse text, p_propositions jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  update public.ai_usage u set entree = p_entree, sortie = p_sortie, etat = case when p_reponse is null then 'echec' else 'ok' end,
      cout = case when p_entree is null or p_sortie is null then u.cout
        else least(u.cout * 2, ceil((p_entree * r.prix_entree + p_sortie * r.prix_sortie) / 1000000.0)::bigint) end
    from public.ai_settings r where u.id = p_id and u.user_id = auth.uid() and u.etat = 'reserve';
  if not found then raise exception 'INTROUVABLE'; end if;
  -- L'accord a pu être retiré pendant la réponse : on ne garde rien.
  if p_reponse is null or not exists (select 1 from public.profiles where id = auth.uid() and ia_accord_le is not null) then return null; end if;
  update public.ai_conversations set modifie_le = now() where id = p_conversation and user_id = auth.uid() returning id into v;
  if v is null then insert into public.ai_conversations (user_id, titre) values (auth.uid(), left(btrim(regexp_replace(p_question, '\s+', ' ', 'g')), 80)) returning id into v; end if;
  insert into public.ai_messages (conversation_id, user_id, auteur, texte) values (v, auth.uid(), 'moi', p_question);
  insert into public.ai_messages (conversation_id, user_id, auteur, texte, propositions, etat)
    values (v, auth.uid(), 'sensei', p_reponse, coalesce(p_propositions, '[]'), case when jsonb_array_length(coalesce(p_propositions, '[]')) > 0 then 'attente' end);
  delete from public.ai_conversations where user_id = auth.uid() and modifie_le < now() - interval '90 days';
  return v;
end $$;

-- ───────────── Confirmation ─────────────
-- Une proposition ne sert qu'une fois, même avec deux clics.
create function public.prendre_propositions(p_message bigint, p_choix jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_quand timestamptz; v_oui boolean := jsonb_array_length(p_choix) > 0;
begin
  update public.ai_messages set etat = case when v_oui then 'appliquee' else 'ignoree' end, choix = p_choix
    where id = p_message and user_id = auth.uid() and etat = 'attente' returning propositions, cree_le into v, v_quand;
  if not found then raise exception 'DEJA_FAIT'; end if;
  if not v_oui then return v; end if;
  if v_quand < now() - interval '3 days' or exists (select 1 from jsonb_array_elements(v) with ordinality e(x, rang) where p_choix @> to_jsonb((rang - 1)::int)
      and coalesce(x -> 'apres' ->> 'date', x -> 'apres' ->> 'echeance')::date < public.jour_local(auth.uid())) then raise exception 'TROP_VIEUX'; end if;
  insert into public.audit_logs (auteur_id, action) values (auth.uid(), 'ia_changements');
  return v;
end $$;

-- Applique les propositions cochées, toutes ou aucune, avec les droits de la personne (RLS s'applique).
-- « avant » garde les valeurs montrées à l'écran : si elles ont changé depuis, rien n'est modifié.
create function public.appliquer_propositions(p_message bigint, p_choix jsonb) returns int
language plpgsql set search_path = '' as $$
declare v jsonb := public.prendre_propositions(p_message, p_choix); x jsonb; a jsonb; n int; fait int := 0;
begin
  for x in select e.value from jsonb_array_elements(v) with ordinality e(value, rang) where p_choix @> to_jsonb((rang - 1)::int) order by rang loop
    a := x -> 'apres'; n := 0;
    if x ->> 'type' = 'creer_tache' then
      insert into public.tasks (project_id, workspace_id, titre, priorite, echeance, minutes_estimees)
        select p.id, p.workspace_id, a ->> 'titre', a ->> 'priorite', (a ->> 'echeance')::date, (a ->> 'minutes_estimees')::int from public.projects p where p.id = (x ->> 'cible')::uuid;
    elsif x ->> 'type' = 'modifier_tache' then
      update public.tasks t set
        echeance = case when a ? 'echeance' then (a ->> 'echeance')::date else t.echeance end, priorite = coalesce(a ->> 'priorite', t.priorite),
        minutes_estimees = coalesce((a ->> 'minutes_estimees')::int, t.minutes_estimees)
        where t.id = (x ->> 'cible')::uuid and to_jsonb(t) @> (x -> 'avant');
    elsif x ->> 'type' = 'creer_sous_tache' then
      insert into public.subtasks (task_id, workspace_id, titre) select t.id, t.workspace_id, a ->> 'titre' from public.tasks t where t.id = (x ->> 'cible')::uuid;
    elsif x ->> 'type' = 'creer_evenement' then
      insert into public.events (workspace_id, task_id, titre, date, debut, fin)
        select coalesce((select workspace_id from public.tasks where id = (x ->> 'cible')::uuid), (select id from public.workspaces where personnel_de = auth.uid())),
          (select id from public.tasks where id = (x ->> 'cible')::uuid), a ->> 'titre', (a ->> 'date')::date, (a ->> 'debut')::time, (a ->> 'fin')::time;
    elsif x ->> 'type' = 'deplacer_mission' then
      update public.missions m set date = (a ->> 'date')::date where m.id = (x ->> 'cible')::uuid and m.statut = 'a_faire' and to_jsonb(m) @> (x -> 'avant');
    end if;
    get diagnostics n = row_count;
    if n <> 1 then raise exception 'A_CHANGE:%', x ->> 'titre'; end if;
    fait := fait + 1;
  end loop;
  return fait;
end $$;

-- ───────────── Export ─────────────
alter function public.exporter_donnees() rename to exporter_collaboration;
create function public.exporter_donnees() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.exporter_collaboration() || jsonb_build_object(
    'assistant', coalesce((select jsonb_agg(jsonb_build_object('titre', c.titre, 'cree_le', c.cree_le, 'messages',
        (select jsonb_agg(jsonb_build_object('auteur', m.auteur, 'texte', m.texte, 'propositions', m.propositions, 'etat', m.etat, 'cree_le', m.cree_le) order by m.id) from public.ai_messages m where m.conversation_id = c.id)) order by c.cree_le)
      from public.ai_conversations c where c.user_id = auth.uid()), '[]'),
    'demandes_ia', coalesce((select jsonb_agg(jsonb_build_object('le', u.cree_le, 'etat', u.etat) order by u.cree_le) from public.ai_usage u where u.user_id = auth.uid()), '[]'));
$$;

-- ───────────── Accès ─────────────
alter table public.ai_settings enable row level security;
alter table public.ai_usage enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
create policy "voir ses conversations" on public.ai_conversations for select to authenticated using (user_id = (select auth.uid()));
create policy "effacer ses conversations" on public.ai_conversations for delete to authenticated using (user_id = (select auth.uid()));
create policy "voir ses messages à l'assistant" on public.ai_messages for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.ai_settings, public.ai_usage, public.ai_conversations, public.ai_messages from anon, authenticated;
grant select, delete on public.ai_conversations to authenticated;
grant select on public.ai_messages to authenticated;

revoke execute on function public.accorder_ia(boolean), public.mois_ia(), public.demandes_ia(), public.cout_max_ia(), public.etat_ia(), public.reserver_ia(),
  public.conclure_ia(uuid, int, int, uuid, text, text, jsonb), public.prendre_propositions(bigint, jsonb), public.appliquer_propositions(bigint, jsonb),
  public.exporter_collaboration(), public.exporter_donnees() from public, anon, authenticated;
grant execute on function public.accorder_ia(boolean), public.etat_ia(), public.reserver_ia(), public.conclure_ia(uuid, int, int, uuid, text, text, jsonb),
  public.prendre_propositions(bigint, jsonb), public.appliquer_propositions(bigint, jsonb), public.exporter_donnees() to authenticated;
