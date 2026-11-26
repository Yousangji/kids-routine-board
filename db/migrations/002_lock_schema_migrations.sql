-- The migration record sits in the public schema too, so lock it for Supabase's API roles like the
-- other tables (row level security with no policies means no access through the REST API).
alter table schema_migrations enable row level security;
