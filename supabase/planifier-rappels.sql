-- Mon Dojo : fait vérifier les rappels toutes les 5 minutes par Supabase.
-- À exécuter une fois, après les fichiers de `migrations`.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- La fonction appelée, declencher_rappels(), est créée par 0012_collaboration.sql : change l'adresse du site là-bas.
select cron.schedule('rappels-mon-dojo', '*/5 * * * *', 'select public.declencher_rappels()');
