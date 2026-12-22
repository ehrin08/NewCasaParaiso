-- Migration 1: schemas, default rights, the "last changed" helper and the health check.
-- Design: docs/decisions/0003-foundation-and-sign-in-design.md, section 2.
-- Never edit this file after it has been pushed; add a new one.

create schema app; -- tables and working functions, NOT exposed by the API
create schema api; -- thin functions, the only exposed schema

-- New functions are open to everyone by default. Close that for functions made by postgres,
-- which is who runs migrations. No "in schema": a per-schema version does not undo the
-- default (handover 04-data/data-model.md; design section 2, problems 1 and 2).
alter default privileges for role postgres revoke execute on functions from public;

revoke all on schema app, api from public;
grant usage on schema app, api to anon, authenticated, service_role;

-- Used by the triggers that migration 2 puts on its tables.
create function app.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Reads no table, so it has no app half. True means the database answered (AC-3).
create function api.health() returns json
language sql stable security invoker set search_path = '' as $$
  select pg_catalog.to_json(true);
$$;

-- Take away everything first, then give exactly what is needed.
revoke execute on function app.touch_updated_at() from public, anon, authenticated, service_role;
revoke execute on function api.health() from public, anon, authenticated, service_role;

grant execute on function api.health() to anon;
