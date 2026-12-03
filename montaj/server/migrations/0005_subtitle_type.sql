-- "Subtitles only": the video is not cut, captions go on top, the original size is kept; priced per started minute.
alter table montage_types drop constraint montage_types_aspect_check;
alter table montage_types add constraint montage_types_aspect_check check (aspect in ('9:16', '16:9', 'original'));
update montage_types set aspect = 'original', is_active = true where code = 'subtitle';
insert into styles (type_code, slug, name, description, credit_cost, cost_unit, supports_voice, renderer, config, sort) values
  ('subtitle', 'subtitr', 'Subtitr', 'Video kesilmaydi: ustiga so''zma-so''z o''zbekcha subtitr qo''yiladi, o''lchami o''zgarmaydi.', 3, 'minute', false, 'ffmpeg:subtitr',
   '{"cuts": false, "denoise": false}', 10)
on conflict (slug) do nothing;
