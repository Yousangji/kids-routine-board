-- Append-only log of word cards (the 단어 tab), like 003 for reading. A card is added once; a 'review' says the
-- child knew it or missed it on a day; a 'remove' takes the card back. When a card comes back is derived from the
-- log by the app, so nothing here stores a schedule. The tab reads the whole log (the newest 5000 entries).
create table flashcard_entries (
  id          uuid primary key,
  day         date not null,
  kind        text not null,
  card_id     uuid,
  lang        text,
  word        text,
  meaning     text,
  result      text,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  constraint flashcard_entries_kind_check check (kind in ('card', 'review', 'remove')),
  -- A card has a language and a word, and a Korean meaning exactly when it is English; it names no card.
  -- A review names a card and carries a result. A remove names a card and carries nothing else.
  -- Every column a kind needs is tested "is not null" first, because a check that evaluates to NULL passes.
  constraint flashcard_entries_shape_check check (
    (kind = 'card'
      and card_id is null and result is null
      and lang is not null and lang in ('ko', 'en')
      and word is not null and char_length(word) between 1 and 40
      and ((lang = 'ko' and meaning is null)
        or (lang = 'en' and meaning is not null and char_length(meaning) between 1 and 40)))
    or (kind = 'review'
      and card_id is not null and lang is null and word is null and meaning is null
      and result is not null and result in ('knew', 'missed'))
    or (kind = 'remove'
      and card_id is not null and lang is null and word is null and meaning is null and result is null)
  )
);

create index flashcard_entries_occurred_idx on flashcard_entries (occurred_at desc);

-- The picture of a card: a cache of what the model drew, keyed by the card's id. It is not part of the log, so it
-- can be deleted at any time and is drawn again on the next request.
create table flashcard_pictures (
  card_id    uuid primary key references flashcard_entries (id),
  svg        text not null check (char_length(svg) between 1 and 60000),
  created_at timestamptz not null default now()
);

-- When a card's drawing last failed (the model declined, or drew something the check turned away). The picture
-- route does not ask the model again for a while after this, so a card that cannot be drawn does not cost a
-- model call every time the tab is opened. A row here is only a memo: deleting it lets the next request try at once.
create table flashcard_picture_failures (
  card_id   uuid primary key references flashcard_entries (id),
  failed_at timestamptz not null default now()
);

-- Same reason as 001: the app uses a direct Postgres connection, so lock the tables for the API roles.
alter table flashcard_entries enable row level security;
alter table flashcard_pictures enable row level security;
alter table flashcard_picture_failures enable row level security;
