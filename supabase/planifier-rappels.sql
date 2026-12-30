-- Mon Dojo : fait vérifier les rappels toutes les 5 minutes par Supabase.
-- À exécuter une fois, après 0007_rappels.sql. Si ton site a une autre adresse, change-la ci-dessous.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.declencher_rappels() returns void
language plpgsql security definer set search_path = '' as $$
declare v_jeton text;
begin
  delete from public.reminder_tokens where expire_le < now();
  if not exists (select 1 from public.rappels_dus(now())) then return; end if;
  insert into public.reminder_tokens (jeton) values (gen_random_uuid()::text || gen_random_uuid()::text) returning jeton into v_jeton;
  perform net.http_post(
    url := 'https://mon-dojo-smoky.vercel.app/api/rappels',
    body := jsonb_build_object('jeton', v_jeton),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 20000);
end $$;
revoke execute on function public.declencher_rappels() from public, anon, authenticated;

select cron.schedule('rappels-mon-dojo', '*/5 * * * *', 'select public.declencher_rappels()');
