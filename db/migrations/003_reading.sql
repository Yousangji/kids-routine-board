-- Append-only log of reading notes. What is shown is derived from it: a 'remove' entry takes back
-- the note it names, the way an 'undo' press takes back a 'done'. A remove carries the day of its
-- note, so reading a range of days returns both.
create table reading_entries (
  id          uuid primary key,
  day         date not null,
  kind        text not null,
  note_id     uuid,
  title       text,
  line        text,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  constraint reading_entries_kind_check check (kind in ('note', 'remove')),
  -- A note has a title and a line and names no note; a remove names a note and carries no text.
  constraint reading_entries_shape_check check (
    (kind = 'note'
      and note_id is null
      and title is not null and char_length(title) between 1 and 80
      and line is not null and char_length(line) between 1 and 200)
    or (kind = 'remove' and note_id is not null and title is null and line is null)
  )
);

create index reading_entries_day_idx on reading_entries (day);

-- Same reason as 001: the app uses a direct Postgres connection, so lock the table for the API roles.
alter table reading_entries enable row level security;
