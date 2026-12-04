-- Publishing safety: remember the Instagram container and the moment media_publish was asked for, so a lost
-- response is reconciled instead of posting twice; count idea generations per run (daily limit).
alter table posts add column ig_container_id text;
alter table posts add column publish_requested_at timestamptz;
create index on posts (updated_at) where status = 'publishing';

create table idea_runs (
  user_id    uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index on idea_runs (user_id, created_at desc);
