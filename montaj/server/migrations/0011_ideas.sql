-- SMM brain: the business profile ideas are written for, the generated ideas, and autopilot.
create table smm_profiles (
  user_id    uuid primary key references users(id) on delete cascade,
  niche      text not null default '' check (length(niche) <= 300),
  audience   text not null default '' check (length(audience) <= 300),
  tone       text not null default '' check (length(tone) <= 200),
  offer      text not null default '' check (length(offer) <= 300),
  autopilot  boolean not null default false,   -- prepare carousel drafts on its own and ask for approval
  updated_at timestamptz not null default now()
);

create table ideas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references users(id) on delete cascade,
  format     text not null check (format in ('reel', 'carousel')),
  title      text not null,
  hook       text not null default '',
  why        text not null default '',
  caption    text not null default '',
  hashtags   jsonb not null default '[]',
  scenes     jsonb not null default '[]',
  slides     jsonb not null default '[]',
  status     text not null default 'new' check (status in ('new', 'used', 'dismissed')),
  post_id    uuid references posts(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on ideas (user_id, created_at desc);
