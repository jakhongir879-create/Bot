-- Account deletion: payment and payout records stay (accounting law) but lose the link to the person.
alter table payments alter column user_id drop not null;
alter table payments drop constraint payments_user_id_fkey,
  add constraint payments_user_id_fkey foreign key (user_id) references users(id) on delete set null;
alter table payouts alter column user_id drop not null;
alter table payouts drop constraint payouts_user_id_fkey,
  add constraint payouts_user_id_fkey foreign key (user_id) references users(id) on delete set null;
