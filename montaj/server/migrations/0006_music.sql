-- built-in background tracks (assets/music): default mood per style; the user can change it per montage
update styles set config = (config - 'music_db') || '{"music": "sokin"}' where slug = 'sof';
update styles set config = config || '{"music": "quvnoq"}' where slug = 'sarlavha';
