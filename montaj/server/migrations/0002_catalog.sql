-- Our own catalogue. Prices are placeholders until /replica-launch.
insert into montage_types (code, aspect, sort, is_active) values
  ('reels','9:16',1,true), ('youtube','16:9',2,true), ('podcast','9:16',3,false),
  ('subtitle','9:16',4,false), ('blog','16:9',5,false)
on conflict (code) do nothing;

insert into styles (type_code, slug, name, description, credit_cost, supports_voice, renderer, config, sort) values
  ('reels','sof','Sof','Pauzalar kesiladi, har bir so''z o''z vaqtida chiqadi, ostida sokin musiqa.',40,false,'ffmpeg:sof',
   '{"font":"Manrope ExtraBold","size":64,"stroke":6,"music_db":-24,"min_pause_ms":400}',1),
  ('reels','sarlavha','Sarlavha','Birinchi 3 soniyada gapingiz katta sarlavha bo''ladi, muhim so''zlarda yaqinlashish, mos B-roll.',50,false,'remotion:Sarlavha',
   '{"hook_seconds":3}',2),
  ('youtube','dars','Dars','Subtitrsiz toza dars: xato va pauzalar kesiladi, bo''limlar orasida sarlavha kartasi.',15,true,'ffmpeg:dars',
   '{"captions":false,"min_pause_ms":600}',3)
on conflict (slug) do nothing;

insert into packages (slug, name, kind, credits, price_tiyin, valid_days, queue_priority, free_fixes, sort) values
  ('boshlash','Boshlash','montage',100,13500000,30,0,false,1),
  ('faol','Faol','montage',300,32000000,30,1,true,2),
  ('jamoa','Jamoa','montage',600,56000000,30,2,true,3),
  ('agentlik','Agentlik','montage',3000,210000000,30,2,true,4)
on conflict (slug) do nothing;
