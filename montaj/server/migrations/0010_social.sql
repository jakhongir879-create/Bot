-- SMM: a connected Instagram account, a queue of posts (reels and carousels) and weekly posting slots ("cycles").
create table ig_accounts (
  user_id          uuid primary key references users(id) on delete cascade,
  ig_user_id       text not null,
  username         text,
  token_enc        text not null,            -- AES-GCM, key derived from JWT_SECRET (social/crypto.js)
  token_expires_at timestamptz,
  connected_at     timestamptz not null default now()
);

create table posts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  kind          text not null check (kind in ('reel', 'carousel')),
  status        text not null default 'draft'
                  check (status in ('draft', 'scheduled', 'publishing', 'published', 'failed', 'cancelled')),
  montage_id    uuid references montages(id) on delete set null,
  clip          int,                       -- podcast clip index, when the reel is one clip
  caption       text not null default '' check (length(caption) <= 2200),
  media         jsonb not null default '[]',   -- [{key, type: 'video' | 'image'}] in storage
  scheduled_at  timestamptz,
  published_at  timestamptz,
  ig_media_id   text,
  permalink     text,
  error         text,
  attempts      int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index on posts (user_id, created_at desc);
create index on posts (scheduled_at) where status = 'scheduled';

create table post_slots (
  user_id  uuid not null references users(id) on delete cascade,
  dow      int not null check (dow between 0 and 6),          -- 0 = Sunday
  minute   int not null check (minute between 0 and 1439),    -- Tashkent local time
  primary key (user_id, dow, minute)
);
