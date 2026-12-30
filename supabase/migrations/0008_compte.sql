-- Mon Dojo, étape g : exporter ses données et supprimer son compte.

create function public.exporter_donnees() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'compte', (select jsonb_build_object('prenom', p.prenom, 'email', u.email, 'fuseau', p.fuseau, 'theme', p.theme, 'cree_le', p.cree_le)
      from public.profiles p join auth.users u on u.id = p.id where p.id = auth.uid()),
    'objectifs', coalesce((select jsonb_agg(to_jsonb(g) - 'user_id' || jsonb_build_object(
        'raison', (select raison from public.goal_private where goal_id = g.id),
        'horaire', (select coalesce(jsonb_agg(jsonb_build_object('jour', jour, 'minutes', minutes) order by jour), '[]') from public.goal_schedule where goal_id = g.id),
        'rappel', (select heure from public.goal_reminders where goal_id = g.id),
        'etapes', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id' - 'goal_id' order by s.position), '[]') from public.steps s where s.goal_id = g.id),
        'missions', (select coalesce(jsonb_agg(to_jsonb(m) - 'user_id' - 'goal_id' || jsonb_build_object('note', (select note from public.mission_notes n where n.mission_id = m.id)) order by m.date, m.position), '[]') from public.missions m where m.goal_id = g.id),
        'seances', (select coalesce(jsonb_agg(to_jsonb(x) - 'user_id' - 'goal_id' order by x.date), '[]') from public.sessions x where x.goal_id = g.id),
        'jours_manques', (select coalesce(jsonb_agg(date order by date), '[]') from public.missed_days where goal_id = g.id),
        'pauses', (select coalesce(jsonb_agg(jsonb_build_object('debut', debut, 'fin', fin) order by debut), '[]') from public.goal_pauses where goal_id = g.id),
        'ceintures', (select coalesce(jsonb_agg(jsonb_build_object('niveau', niveau, 'obtenue_le', obtenue_le) order by niveau), '[]') from public.belt_awards where goal_id = g.id),
        'programme_importe', (select to_jsonb(i) - 'user_id' - 'goal_id' from public.imports i where i.goal_id = g.id)
      ) order by g.cree_le) from public.goals g where g.user_id = auth.uid()), '[]'),
    'bilans', coalesce((select jsonb_agg(to_jsonb(w) - 'user_id' order by w.semaine) from public.weekly_reviews w where w.user_id = auth.uid()), '[]'),
    'messages_envoyes', coalesce((select jsonb_agg(jsonb_build_object('texte', texte, 'cree_le', cree_le) order by cree_le) from public.pair_messages where user_id = auth.uid()), '[]'),
    'signalements_envoyes', coalesce((select jsonb_agg(jsonb_build_object('motif', motif, 'cree_le', cree_le) order by cree_le) from public.reports where user_id = auth.uid()), '[]'),
    'appareils_avec_rappels', (select count(*) from public.push_subscriptions where user_id = auth.uid()));
$$;

-- Efface la personne et tout ce qui dépend d'elle.
create function public.supprimer_compte() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'INTROUVABLE'; end if;
  delete from public.rate_limits where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.exporter_donnees(), public.supprimer_compte() from public, anon, authenticated;
grant execute on function public.exporter_donnees(), public.supprimer_compte() to authenticated;
