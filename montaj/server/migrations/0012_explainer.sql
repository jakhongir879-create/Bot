-- "Tushuntir": the client's reference look. Key moments switch to white cards (speaker in a round window, icon, yellow label, headline).
insert into styles (type_code, slug, name, description, credit_cost, cost_unit, supports_voice, renderer, config, sort) values
  ('reels', 'tushuntir', 'Tushuntir', 'Muhim joylarda oq karta: yumaloq oynada siz, katta belgi, sariq yorliq va sarlavha. Qadam-baqadam tushuntirishlar uchun.',
   55, 'video', false, 'ffmpeg:tushuntir', '{"explainer": true, "music": "ilhom"}', 2)
on conflict (slug) do nothing;
