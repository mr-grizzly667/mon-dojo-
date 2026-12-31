// Prépare une base locale qui imite Supabase, puis applique les vraies migrations.
// Sert uniquement au mode démo et aux tests.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";

const MIGRATIONS = new URL("../supabase/migrations/", import.meta.url);

let modele;
/** Sans dossier, la base est jetable : les migrations ne passent qu'une fois, puis chaque base part d'une copie neuve. */
export async function ouvrirBase(dossier) {
  if (dossier) return preparerBase(await PGlite.create(dossier));
  modele ??= (async () => { const db = await preparerBase(await PGlite.create()), copie = await db.dumpDataDir("none"); await db.close(); return copie; })();
  return PGlite.create({ loadDataDir: await modele });
}

async function preparerBase(db) {
  await db.exec(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; create role authenticated; end if;
    end $$;
    create schema if not exists auth;
    create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text unique not null,
      mot_de_passe text, raw_user_meta_data jsonb not null default '{}', created_at timestamptz not null default now());
    alter table auth.users add column if not exists facteurs jsonb;
    create or replace function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
    create or replace function auth.jwt() returns jsonb language sql stable as
      $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    grant usage on schema auth to anon, authenticated;
    create schema if not exists storage;
    create table if not exists storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text,
      created_at timestamptz not null default now(), contenu bytea, type text, unique (bucket_id, name));
    alter table storage.objects enable row level security;
    create or replace function storage.foldername(name text) returns text[] language sql immutable as
      $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, delete on storage.objects to anon, authenticated;
    create table if not exists auth.migrations (nom text primary key);`);
  const faites = new Set((await db.query("select nom from auth.migrations")).rows.map((r) => r.nom));
  for (const nom of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    if (faites.has(nom)) continue;
    await db.transaction(async (tx) => {
      await tx.exec(readFileSync(new URL(nom, MIGRATIONS), "utf8"));
      await tx.query("insert into auth.migrations values ($1)", [nom]);
    });
  }
  return db;
}

/** Exécute une action avec les droits d'une personne (ou d'un visiteur si `id` est null). `jeton` : niveau de connexion, comme chez Supabase. */
export const enTantQue = (db, id, action, jeton = {}) => db.transaction(async (tx) => {
  await tx.query("select set_config('request.jwt.sub', $1, true)", [id ?? ""]);
  await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, aal: "aal1", ...jeton })]);
  await tx.exec(`set local role ${id ? "authenticated" : "anon"}`);
  return action(tx);
});
