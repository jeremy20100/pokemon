-- Pokémon → eBay : schéma V1

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Réglages (une seule ligne)
create table public.settings (
  id int primary key default 1 check (id = 1),
  lot_threshold numeric not null default 2,           -- € : en dessous, la carte part en lot
  strategy text not null default 'marche' check (strategy in ('rapide','marche','max')),
  review_count int not null default 5,                -- annonces en revue au début de chaque session
  best_offer_accept numeric not null default 0.90,
  best_offer_decline numeric not null default 0.75,
  colissimo_threshold numeric not null default 50,    -- € : au-dessus, Colissimo avec signature
  policy_lettre text,       -- fulfillmentPolicyId lettre suivie
  policy_colissimo text,    -- fulfillmentPolicyId Colissimo
  policy_mondial_relay text,-- fulfillmentPolicyId Mondial Relay (lots, V2)
  payment_policy text,
  return_policy text,
  category_id text,
  location_key text,
  postal_code text,
  city text,
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  label text
);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.sessions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  photo_front text not null,          -- chemin dans le bucket photos
  photo_back text,
  status text not null default 'uploaded'
    check (status in ('uploaded','processing','review','ready','lot','publishing','online','sold','ended','error')),
  needs_review boolean not null default false,
  reviewed_at timestamptz,
  ident jsonb,                         -- résultat de l'identification
  confidence numeric,
  tcg_id text,                         -- id TCGdex
  price_low numeric, price_mid numeric, price_high numeric,
  price_sources jsonb,
  price numeric,
  title text,
  description text,
  condition text,                      -- near_mint | excellent | very_good | poor
  sku text unique,
  offer_id text,
  listing_id text,
  published_at timestamptz,
  views int,
  error text
);
create index on public.cards (status);
create index on public.cards (session_id);

create table public.corrections (
  id bigint generated always as identity primary key,
  card_id uuid references public.cards(id) on delete cascade,
  field text not null,
  before text,
  after text,
  created_at timestamptz not null default now()
);

-- Jetons eBay : lus uniquement par les Edge Functions (service role)
create table public.ebay_tokens (
  id int primary key default 1 check (id = 1),
  refresh_token text,
  refresh_expires_at timestamptz,
  access_token text,
  access_expires_at timestamptz,
  oauth_state text,
  updated_at timestamptz not null default now()
);

-- Config privée (secret du cron)
create schema if not exists private;
create table private.config (
  id int primary key default 1 check (id = 1),
  cron_secret text not null default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
);
insert into private.config (id) values (1);
revoke all on schema private from anon, authenticated;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger cards_touch before update on public.cards for each row execute function public.touch_updated_at();
create trigger settings_touch before update on public.settings for each row execute function public.touch_updated_at();

-- RLS : tout utilisateur connecté (toi seul) a accès ; ebay_tokens fermé
alter table public.settings enable row level security;
alter table public.sessions enable row level security;
alter table public.cards enable row level security;
alter table public.corrections enable row level security;
alter table public.ebay_tokens enable row level security;

create policy "auth all" on public.settings for all to authenticated using (true) with check (true);
create policy "auth all" on public.sessions for all to authenticated using (true) with check (true);
create policy "auth all" on public.cards for all to authenticated using (true) with check (true);
create policy "auth all" on public.corrections for all to authenticated using (true) with check (true);

-- Statut de connexion eBay visible sans exposer les jetons
create or replace view public.ebay_status with (security_invoker = false) as
  select (refresh_token is not null) as connected, refresh_expires_at, updated_at from public.ebay_tokens;
revoke all on public.ebay_status from anon;
grant select on public.ebay_status to authenticated;

-- Bucket photos : public en lecture (eBay doit pouvoir télécharger les images)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 7340032, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

create policy "auth upload photos" on storage.objects for insert to authenticated with check (bucket_id = 'photos');
create policy "auth update photos" on storage.objects for update to authenticated using (bucket_id = 'photos');
create policy "auth delete photos" on storage.objects for delete to authenticated using (bucket_id = 'photos');

-- Realtime sur les cartes (le dashboard se met à jour seul)
alter publication supabase_realtime add table public.cards;

-- Synchro eBay toutes les heures
select cron.schedule('ebay-sync-hourly', '7 * * * *', $$
  select net.http_post(
    url := 'https://sbldykpfdgiwhyoeklay.supabase.co/functions/v1/ebay-sync',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select cron_secret from private.config where id = 1)),
    body := '{}'::jsonb
  );
$$);

-- Lecture du secret cron par les Edge Functions
create or replace function public.check_cron_secret(s text) returns boolean
language sql security definer set search_path = '' as $$
  select exists (select 1 from private.config where id = 1 and cron_secret = s);
$$;
revoke all on function public.check_cron_secret(text) from public, anon, authenticated;
grant execute on function public.check_cron_secret(text) to service_role;
