-- Ideas remember their language and what inspired them (a reference post, a top carousel abroad).
alter table ideas add column lang text not null default 'uz' check (lang in ('uz', 'ru', 'en'));
alter table ideas add column source_url text not null default '';
alter table ideas add column source_note text not null default '';
alter table ideas add column origin text not null default 'generated' check (origin in ('generated', 'reference', 'translation'));
