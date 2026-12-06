-- Voice and video left for a day. The bytes live in the parent's Google Drive; this table only knows where.
-- Unlike diary_entries it is not an append log: a file cannot be queued offline, so the server owns each row.
--   pending: the upload session was handed out, the file may not be complete
--   ready:   the server saw the whole file in Drive; only ready, not removed rows are listed or played
create table diary_media (
  id            uuid primary key,
  day           date not null,
  kind          text not null check (kind in ('audio', 'video')),
  mime_type     text not null,
  bytes         bigint not null check (bytes > 0),
  drive_file_id text not null,
  status        text not null check (status in ('pending', 'ready')),
  occurred_at   timestamptz not null,
  received_at   timestamptz not null default now(),
  removed_at    timestamptz
);

create index diary_media_day_idx on diary_media (day);

-- Same reason as 001: the app uses a direct Postgres connection, so lock the table for the API roles.
alter table diary_media enable row level security;
