-- Podcast -> clips: one long upload, the user picks suggested 20–60 s clips, each is rendered as its own 9:16 reels.
update montage_types set is_active = true where code = 'podcast';
insert into styles (type_code, slug, name, description, credit_cost, cost_unit, supports_voice, renderer, config, sort) values
  ('podcast', 'klip', 'Klip', 'Uzun suhbatdan eng yaxshi 20–60 soniyalik lavhalar: har biri alohida vertikal reels, subtitr va musiqa bilan.',
   30, 'clip', false, 'ffmpeg:klip', '{"music": "sokin", "min_pause_ms": 500}', 20)
on conflict (slug) do nothing;
