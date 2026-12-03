-- Vlog: several short clips (travel, daily life), no speech needed -> one vertical reel cut to short shots under music.
update montage_types set aspect = '9:16', is_active = true where code = 'blog';
insert into styles (type_code, slug, name, description, credit_cost, cost_unit, supports_voice, renderer, config, sort) values
  ('blog', 'vlog', 'Vlog', 'Bir nechta qisqa videodan musiqa ostida tik reels: har bir lavhadan eng yaxshi bir necha soniya.',
   35, 'video', false, 'ffmpeg:vlog', '{"music": "quvnoq", "captions": false, "denoise": false, "ambient_db": -14, "shot_ms": 3000}', 30)
on conflict (slug) do nothing;
