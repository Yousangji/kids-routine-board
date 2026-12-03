-- Append-only log of diary entries. What a day shows is derived from it: the latest entry of the day wins,
-- and an entry with empty text takes the diary back, the way a 'remove' takes back a reading note.
create table diary_entries (
  id          uuid primary key,
  day         date not null,
  text        text not null check (char_length(text) <= 500),
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);

create index diary_entries_day_idx on diary_entries (day);

-- Same reason as 001: the app uses a direct Postgres connection, so lock the table for the API roles.
alter table diary_entries enable row level security;
