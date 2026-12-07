-- Base schema (applied once at startup). The agent adds NNN_name.sql files.
create table if not exists app_meta (key text primary key, value text not null)
