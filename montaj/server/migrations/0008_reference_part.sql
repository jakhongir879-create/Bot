-- "Make it like this one": an optional reference reel uploaded with the montage (not part of the result)
alter table montage_parts drop constraint montage_parts_role_check;
alter table montage_parts add constraint montage_parts_role_check check (role in ('hook','main','cta','ref'));
