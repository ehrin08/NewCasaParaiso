-- Migration 3: the role check and the two things a signed-in person may ask.
-- Design: docs/decisions/0003-foundation-and-sign-in-design.md, sections 2 and 3.
-- Never edit this file after it has been pushed; add a new one.

-- Called first by every working function. Nobody is granted it: they call it as the owner.
-- "is not true" matters: a comparison with null gives null, which "not (...)" lets through.
create function app.require_role(variadic p_roles text[]) returns app.profiles
language plpgsql stable security definer set search_path = '' as $$
declare v_me app.profiles;
begin
  if auth.uid() is null then
    raise exception 'Please sign in.' using errcode = 'PT401', detail = 'unauthenticated';
  end if;
  select p.* into v_me from app.profiles p where p.id = auth.uid();
  if not found then
    raise exception 'You do not have access to this page.' using errcode = 'PT403', detail = 'no_profile';
  end if;
  if not exists (select 1 from auth.users u
                 where u.id = v_me.id and u.email_confirmed_at is not null) then
    raise exception 'Please confirm your email first.' using errcode = 'PT403', detail = 'email_unverified';
  end if;
  if v_me.is_active is not true then
    raise exception 'This account is inactive. Please contact an administrator.'
      using errcode = 'PT403', detail = 'account_inactive';
  end if;
  if (v_me.role = any (p_roles)) is not true then
    raise exception 'You do not have access to this page.' using errcode = 'PT403', detail = 'forbidden';
  end if;
  return v_me;
end;
$$;

-- The caller's own name and role. All five roles.
create function app.get_me() returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_me app.profiles;
begin
  v_me := app.require_role('super_admin', 'admin', 'receptionist', 'therapist', 'customer');
  return json_build_object('name', v_me.name, 'role', v_me.role);
end;
$$;

create function app.get_home(p_home text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_me app.profiles;
begin
  if p_home = 'admin' then           v_me := app.require_role('super_admin', 'admin');
  elsif p_home = 'reception' then    v_me := app.require_role('receptionist');
  elsif p_home = 'therapist' then    v_me := app.require_role('therapist');
  elsif p_home = 'appointments' then v_me := app.require_role('customer');
  else  -- unknown or null: refuse
    raise exception 'We could not find that page.' using errcode = 'PT404', detail = 'not_found';
  end if;
  return json_build_object('home', p_home, 'name', v_me.name, 'role', v_me.role);
end;
$$;

create function api.get_me() returns json
language sql stable security invoker set search_path = '' as $$
  select app.get_me();
$$;

create function api.get_home(p_home text) returns json
language sql stable security invoker set search_path = '' as $$
  select app.get_home(p_home);
$$;

-- Take away everything first, then give exactly what is needed.
revoke execute on function app.require_role(text[]) from public, anon, authenticated, service_role;
revoke execute on function app.get_me() from public, anon, authenticated, service_role;
revoke execute on function app.get_home(text) from public, anon, authenticated, service_role;
revoke execute on function api.get_me() from public, anon, authenticated, service_role;
revoke execute on function api.get_home(text) from public, anon, authenticated, service_role;

grant execute on function app.get_me() to authenticated;
grant execute on function app.get_home(text) to authenticated;
grant execute on function api.get_me() to authenticated;
grant execute on function api.get_home(text) to authenticated;
