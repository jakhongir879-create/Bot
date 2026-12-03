-- Launch pricing (replica/launch/pricing.md). No subscriptions; credits valid 90 days; one cheap trial.
update styles set credit_cost = 35 where slug = 'sof';
update styles set credit_cost = 45 where slug = 'sarlavha';
update styles set credit_cost = 15 where slug = 'dars';

update packages set is_active = false where slug in ('boshlash', 'faol', 'jamoa');
update packages set name = 'Agentlik', credits = 2000, price_tiyin = 159000000, valid_days = 90, queue_priority = 2, free_fixes = true, sort = 4
  where slug = 'agentlik';

insert into packages (slug, name, kind, credits, price_tiyin, valid_days, queue_priority, free_fixes, sort) values
  ('sinov',  'Sinov',  'trial',   45,    500000, 30, 0, false, 0),
  ('bloger', 'Bloger', 'montage', 150, 14900000, 90, 0, false, 1),
  ('biznes', 'Biznes', 'montage', 450, 39900000, 90, 1, true,  2)
on conflict (slug) do nothing;
