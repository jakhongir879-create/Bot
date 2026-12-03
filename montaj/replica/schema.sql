-- Montaj clone: first migration (PostgreSQL 16, Neon).
-- Prisma: apply this as migration 0001, then `prisma db pull` to generate schema.prisma.
-- Access rules: data-layer checks (every query in the API is scoped by the user_id
-- taken from the verified session). No RLS: the API is the only DB client.
-- Times: timestamptz, UTC. Money: bigint tiyin (1 so'm = 100 tiyin) + currency.

create extension if not exists pgcrypto;

-- updated_at trigger ---------------------------------------------------------
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- users -----------------------------------------------------------------------
create table users (
  id            uuid primary key default gen_random_uuid(),
  telegram_id   bigint unique,
  phone         text unique,                       -- E.164, after SMS OTP
  apple_sub     text unique,
  google_sub    text unique,
  first_name    text,
  username      text,
  language      text not null default 'uz' check (language in ('uz','uz_cyrl','ru','en')),
  referred_by   uuid references users(id) on delete set null,
  ref_code      text not null unique default encode(gen_random_bytes(5),'hex'),
  is_admin      boolean not null default false,
  blocked_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint has_identity check (coalesce(telegram_id::text, phone, apple_sub, google_sub) is not null)
);
create index on users (referred_by);
create trigger users_upd before update on users for each row execute function set_updated_at();

create table otp_codes (
  id          uuid primary key default gen_random_uuid(),
  phone       text not null,
  code_hash   text not null,
  attempts    int not null default 0,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index on otp_codes (phone, created_at desc);

-- catalogue -------------------------------------------------------------------
create table montage_types (
  code        text primary key check (code in ('reels','youtube','blog','podcast','subtitle')),
  aspect      text not null check (aspect in ('9:16','16:9')),
  sort        int not null default 0,
  is_active   boolean not null default true
);

create table styles (
  id               uuid primary key default gen_random_uuid(),
  type_code        text not null references montage_types(code) on delete restrict,
  slug             text not null unique,
  name             text not null,
  description      text not null default '',
  credit_cost      int not null check (credit_cost >= 0),      -- per video (or per clip for podcast)
  cost_unit        text not null default 'video' check (cost_unit in ('video','clip','minute')),
  supports_voice   boolean not null default false,
  sample_video_key text,                                        -- R2 key
  renderer         text not null,                               -- e.g. 'remotion:CleanCaptions'
  config           jsonb not null default '{}',                 -- fonts, colours, music mood, motion flags
  sort             int not null default 0,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index on styles (type_code, is_active, sort);
create trigger styles_upd before update on styles for each row execute function set_updated_at();

create table packages (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,                 -- start, active, popular, enterprise, subtitle30, trial
  name          text not null,
  kind          text not null check (kind in ('montage','subtitle','trial')),
  credits       int not null check (credits > 0),     -- for 'subtitle': minutes
  price_tiyin   bigint not null check (price_tiyin > 0),
  currency      text not null default 'UZS',
  valid_days    int not null default 30,
  queue_priority int not null default 0,              -- 0 normal, 1 faster, 2 first
  free_fixes    boolean not null default false,
  is_active     boolean not null default true,
  sort          int not null default 0,
  created_at    timestamptz not null default now()
);

-- payments --------------------------------------------------------------------
create table payments (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references users(id) on delete restrict, -- keep for accounting; anonymise on account delete
  package_id        uuid not null references packages(id) on delete restrict,
  provider          text not null check (provider in ('click','payme','uzum','manual')),
  provider_txn_id   text,
  amount_tiyin      bigint not null check (amount_tiyin > 0),
  currency          text not null default 'UZS',
  status            text not null default 'pending'
                      check (status in ('pending','paid','cancelled','failed','refunded')),
  card_token_hash   text,          -- one trial per card
  card_last4        text,
  payer_phone_tail  text,
  paid_at           timestamptz,
  raw               jsonb not null default '{}',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create unique index payments_provider_txn on payments (provider, provider_txn_id) where provider_txn_id is not null;
create index on payments (user_id, created_at desc);
create index on payments (status);
create trigger payments_upd before update on payments for each row execute function set_updated_at();

-- credits: lots (expiring buckets) + an append-only ledger ----------------------
create table credit_lots (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  kind          text not null check (kind in ('montage','subtitle')),
  source        text not null check (source in ('purchase','trial','bonus','referral_swap','admin')),
  payment_id    uuid references payments(id) on delete set null,
  granted       int not null check (granted > 0),
  remaining     int not null check (remaining >= 0),
  priority      int not null default 0,
  expires_at    timestamptz,                         -- null = never
  created_at    timestamptz not null default now(),
  constraint remaining_le_granted check (remaining <= granted)
);
create index on credit_lots (user_id, kind, expires_at) where remaining > 0;
create unique index credit_lots_one_per_payment on credit_lots (payment_id) where payment_id is not null;

create table credit_ledger (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  lot_id        uuid references credit_lots(id) on delete set null,
  delta         int not null check (delta <> 0),
  reason        text not null check (reason in ('grant','charge','refund','expire','admin')),
  montage_id    uuid,                                  -- fk added below
  broll_id      uuid,
  note          text,
  created_at    timestamptz not null default now()
);
create index on credit_ledger (user_id, created_at desc);
create index on credit_ledger (montage_id);

create table trial_uses (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null unique references users(id) on delete cascade,
  card_token_hash text unique,
  payment_id      uuid references payments(id) on delete set null,
  created_at      timestamptz not null default now()
);

-- montages --------------------------------------------------------------------
create table montages (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references users(id) on delete cascade,
  style_id         uuid not null references styles(id) on delete restrict,
  source_channel   text not null check (source_channel in ('telegram','web','ios','android','desktop')),
  status           text not null default 'uploading' check (status in (
                     'uploading','transcribing','awaiting_approval','queued','rendering',
                     'done','failed','cancelled','expired')),
  transcript       jsonb,           -- {lang, words:[{w,start,end,conf}], segments:[...]}
  approved_text    text,
  edit_plan        jsonb,           -- cuts, hook, captions, b-roll placements, music
  credit_cost      int,             -- price at approval time (style can change later)
  credits_charged  int not null default 0,
  priority         int not null default 0,
  fix_of           uuid references montages(id) on delete set null,   -- a "fix" re-render
  fix_count        int not null default 0,
  output_key       text,            -- R2
  srt_key          text,
  duration_ms      int,
  error            text,
  attempts         int not null default 0,
  approved_at      timestamptz,
  finished_at      timestamptz,
  notified_at      timestamptz,
  expires_at       timestamptz,     -- finished_at + 7 days
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index on montages (user_id, created_at desc);
create index on montages (status, priority desc, approved_at) where status in ('queued','rendering');
create index on montages (expires_at) where status = 'done';
create index on montages (style_id);
create index on montages (fix_of);
create trigger montages_upd before update on montages for each row execute function set_updated_at();

alter table credit_ledger
  add constraint credit_ledger_montage_fk foreign key (montage_id) references montages(id) on delete set null;

create table montage_parts (
  id           uuid primary key default gen_random_uuid(),
  montage_id   uuid not null references montages(id) on delete cascade,
  ord          int not null,
  role         text not null default 'main' check (role in ('hook','main','cta')),
  media        text not null check (media in ('video','voice')),
  file_key     text not null,     -- R2
  mime         text not null,
  size_bytes   bigint not null check (size_bytes > 0),
  duration_ms  int,
  width        int,
  height       int,
  created_at   timestamptz not null default now(),
  unique (montage_id, ord)
);

create table broll_clips (
  id           uuid primary key default gen_random_uuid(),
  montage_id   uuid not null references montages(id) on delete cascade,
  kind         text not null check (kind in ('stock','ai_image','ai_video')),
  at_ms        int not null,
  prompt       text,
  provider_ref text,
  file_key     text,
  credit_cost  int not null default 0,
  status       text not null default 'suggested'
                 check (status in ('suggested','approved','generating','ready','failed','rejected')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on broll_clips (montage_id);
create trigger broll_upd before update on broll_clips for each row execute function set_updated_at();

alter table credit_ledger
  add constraint credit_ledger_broll_fk foreign key (broll_id) references broll_clips(id) on delete set null;

-- podcast clips (one montage -> many outputs)
create table podcast_clips (
  id          uuid primary key default gen_random_uuid(),
  montage_id  uuid not null references montages(id) on delete cascade,
  start_ms    int not null,
  end_ms      int not null,
  hook        text,
  score       real,
  status      text not null default 'proposed' check (status in ('proposed','selected','rendering','done','failed')),
  output_key  text,
  created_at  timestamptz not null default now(),
  constraint clip_len check (end_ms > start_ms)
);
create index on podcast_clips (montage_id);

-- referrals -------------------------------------------------------------------
create table referral_earnings (
  id            uuid primary key default gen_random_uuid(),
  referrer_id   uuid not null references users(id) on delete cascade,
  payment_id    uuid not null unique references payments(id) on delete cascade,
  percent       int not null check (percent between 1 and 50),
  amount_tiyin  bigint not null,
  unlock_at     timestamptz not null,     -- payment + 14 days
  reversed_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index on referral_earnings (referrer_id, unlock_at);

create table payouts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete restrict,
  kind          text not null check (kind in ('card','credits')),
  amount_tiyin  bigint not null check (amount_tiyin > 0),
  card_masked   text,
  status        text not null default 'requested' check (status in ('requested','paid','rejected')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index on payouts (user_id, created_at desc);
create index on payouts (status);
create trigger payouts_upd before update on payouts for each row execute function set_updated_at();

-- job queue: pg-boss creates its own schema ("pgboss") at startup.
