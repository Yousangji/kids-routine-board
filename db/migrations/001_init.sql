-- Append-only log of presses. State is always derived from it.
create table routine_events (
  id          uuid primary key,
  day         date not null,
  section     text,
  item_id     text,
  kind        text not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  constraint routine_events_kind_check
    check (kind in ('done', 'undo', 'skip', 'unskip', 'rest', 'unrest')),
  constraint routine_events_section_check
    check (section is null or section in ('morning', 'outing', 'evening')),
  -- rest/unrest apply to the whole day and carry no section or item; every other kind needs both.
  constraint routine_events_shape_check check (
    (kind in ('rest', 'unrest') and section is null and item_id is null)
    or (kind in ('done', 'undo', 'skip', 'unskip') and section is not null and item_id is not null)
  )
);

create index routine_events_day_idx on routine_events (day);

-- The items that were on the board on a day, saved once with the first press of that day.
create table day_configs (
  day   date primary key,
  items jsonb not null
);

-- Supabase exposes the public schema through its REST API. This app reads and writes only through a
-- direct Postgres connection, so lock the tables for the API roles (no policies means no access).
alter table routine_events enable row level security;
alter table day_configs enable row level security;
