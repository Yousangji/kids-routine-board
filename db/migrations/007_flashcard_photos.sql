-- A card says where its picture comes from: 'drawn' (the model draws it, the cache is flashcard_pictures) or 'photo'
-- (the parent attached one). Cards made before this migration were all drawn. Only a card has a picture kind.
-- A card with no kind is a drawn one: the app version from before this migration writes none, and must still be able
-- to save cards while it is the one running.
alter table flashcard_entries add column picture text;
update flashcard_entries set picture = 'drawn' where kind = 'card';

alter table flashcard_entries drop constraint flashcard_entries_shape_check;
alter table flashcard_entries add constraint flashcard_entries_shape_check check (
  (kind = 'card'
    and card_id is null and result is null
    and (picture is null or picture in ('drawn', 'photo'))
    and lang is not null and lang in ('ko', 'en')
    and word is not null and char_length(word) between 1 and 40
    and ((lang = 'ko' and meaning is null)
      or (lang = 'en' and meaning is not null and char_length(meaning) between 1 and 40)))
  or (kind = 'review'
    and card_id is not null and lang is null and word is null and meaning is null and picture is null
    and result is not null and result in ('knew', 'missed'))
  or (kind = 'remove'
    and card_id is not null and lang is null and word is null and meaning is null and picture is null and result is null)
);

-- The photo of a 'photo' card: a JPEG the device already shrank (at most 512 KB). Unlike flashcard_pictures this is
-- the only copy of what the parent chose, not a cache: nothing can make it again.
create table flashcard_photos (
  card_id    uuid primary key references flashcard_entries (id),
  jpeg       bytea not null check (octet_length(jpeg) between 1 and 524288),
  created_at timestamptz not null default now()
);

alter table flashcard_photos enable row level security;
