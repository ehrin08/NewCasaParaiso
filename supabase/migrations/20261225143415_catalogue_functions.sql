-- Migration 5: reading and saving the catalogue. The tables are closed, so these are the
-- only way in. Design: docs/decisions/0004-catalogue-design.md, sections 2 and 3.
-- Never edit this file after it has been pushed; add a new one.

-- Saves run one at a time, so two cannot each pass a check and together break a rule.
-- The wait ends after 3 seconds (55P03). Not 724011, which is the test run lock.
create function app.lock_catalogue() returns void
language plpgsql volatile security invoker set search_path = '' as $$
begin
  perform set_config('lock_timeout', '3s', true); -- this transaction only
  perform pg_advisory_xact_lock(724012); -- freed when the transaction ends
end;
$$;

-- "Baños Scrub" to "banos-scrub", with -2, -3 and so on when it is taken.
create function app.new_identifier(p_name text, p_fallback text, p_taken text[]) returns text
language plpgsql immutable security invoker set search_path = '' as $$
declare
  v_base text;
  v_candidate text;
  v_number integer := 1;
begin
  -- NFD splits an accented letter into the letter and its mark; the marks are removed.
  v_base := regexp_replace(normalize(lower(p_name), NFD), '[\u0300-\u036F]', '', 'g');
  v_base := btrim(regexp_replace(v_base, '[^a-z0-9]+', '-', 'g'), '-');
  v_base := rtrim(left(v_base, 60), '-');
  if v_base = '' then
    v_base := p_fallback;
  end if;
  v_candidate := v_base;
  while v_candidate = any (p_taken) loop
    v_number := v_number + 1;
    v_candidate := v_base || '-' || v_number;
  end loop;
  return v_candidate;
end;
$$;

-- One item as the API returns it (shared/api.ts). Money in whole centavos.
create function app.service_json(p_id bigint) returns json
language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'id', s.id,
    'version', s.version,
    'slug', s.slug,
    'name', s.name,
    'category', s.category,
    'description', s.description,
    'priceCentavos', (s.price * 100)::bigint,
    'priceIsFrom', s.price_is_from,
    'durationMinutes', s.duration_minutes,
    'earnsCommission', s.earns_commission,
    'includesVipRoom', s.includes_vip_room,
    'isActive', s.is_active,
    'includedAddonIds', coalesce(
      (select json_agg(l.addon_id order by l.addon_id)
         from app.service_included_addons l
        where l.service_id = s.id),
      '[]'::json))
  from app.services s
  where s.id = p_id;
$$;

create function app.addon_json(p_id bigint) returns json
language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'id', a.id,
    'version', a.version,
    'code', a.code,
    'name', a.name,
    'category', a.category,
    'description', a.description,
    'priceCentavos', (a.price * 100)::bigint,
    'durationMinutes', a.duration_minutes,
    'isActive', a.is_active)
  from app.addons a
  where a.id = p_id;
$$;

create function app.get_admin_catalogue() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_role('super_admin', 'admin');
  return json_build_object(
    'services', coalesce(
      (select json_agg(app.service_json(s.id) order by lower(s.name), s.id) from app.services s),
      '[]'::json),
    'addons', coalesce(
      (select json_agg(app.addon_json(a.id) order by lower(a.name), a.id) from app.addons a),
      '[]'::json));
end;
$$;

-- Adds when p_id is null, otherwise replaces. No parameter has a default, so a call that
-- leaves one out finds no function. The role is checked before the lock, so a refused
-- person never reaches it, and again after the wait.
create function app.save_service(
  p_id bigint,
  p_version integer,
  p_category text,
  p_name text,
  p_description text,
  p_price_centavos bigint,
  p_price_is_from boolean,
  p_duration_minutes integer,
  p_includes_vip_room boolean,
  p_included_addon_ids bigint[]
) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_old app.services;
  v_category text := p_category;
  v_name text := btrim(p_name);
  v_id bigint;
  v_bad bigint;
  v_names json;
begin
  perform app.require_role('super_admin', 'admin');
  perform app.lock_catalogue();
  perform app.require_role('super_admin', 'admin');

  -- Null, more than 50, a repeat or an empty entry is a broken call, never "no add-ons".
  if (cardinality(p_included_addon_ids) <= 50
      and cardinality(p_included_addon_ids)
          = (select count(distinct x.id) from unnest(p_included_addon_ids) as x(id))) is not true then
    raise exception 'Wrong add-on list.' using errcode = '22023';
  end if;

  if p_id is not null then
    select s.* into v_old from app.services s where s.id = p_id;
    if not found then
      raise exception 'Not found.' using errcode = 'PT404', detail = 'not_found';
    end if;
    if v_old.version is distinct from p_version then
      raise exception 'Changed by someone else.' using errcode = 'PT409', detail = 'stale';
    end if;
    if v_old.is_active and p_duration_minutes is null then
      raise exception 'No length.' using errcode = 'PT409', detail = 'length_missing';
    end if;
    v_category := v_old.category; -- p_category is used only when adding
  end if;

  if exists (select 1 from app.services s
             where lower(s.name) = lower(v_name) and s.id is distinct from p_id) then
    raise exception 'Name taken.' using errcode = 'PT409', detail = 'name_taken';
  end if;

  -- Unknown, nail, VIP Room and timed add-ons are refused. A switched-off one may only stay.
  select count(*), coalesce(json_agg(a.name order by a.name) filter (where a.id is not null), '[]')
    into v_bad, v_names
    from unnest(p_included_addon_ids) as x(id)
    left join app.addons a on a.id = x.id
   where (v_category = 'massage' and a.category = 'massage'
          and a.code <> 'vip-room' and a.duration_minutes = 0
          and (a.is_active or exists (
                select 1 from app.service_included_addons l
                 where l.service_id = p_id and l.addon_id = a.id))) is not true;
  if v_bad > 0 then
    raise exception 'Add-on not available.'
      using errcode = 'PT409', detail = 'addon_unavailable', hint = v_names::text;
  end if;

  if p_id is null then
    insert into app.services (slug, name, category, description, price, price_is_from,
                              duration_minutes, includes_vip_room)
    values (app.new_identifier(v_name, 'service', array(select s.slug from app.services s)),
            v_name, v_category, p_description, p_price_centavos::numeric / 100,
            p_price_is_from, p_duration_minutes, p_includes_vip_room)
    returning id into v_id;
  else
    -- Always written, so that a change of included add-ons raises the version too.
    update app.services
       set name = v_name,
           description = p_description,
           price = p_price_centavos::numeric / 100,
           price_is_from = p_price_is_from,
           duration_minutes = p_duration_minutes,
           includes_vip_room = p_includes_vip_room
     where id = p_id;
    v_id := p_id;
  end if;

  delete from app.service_included_addons l
   where l.service_id = v_id and (l.addon_id = any (p_included_addon_ids)) is not true;
  insert into app.service_included_addons (service_id, addon_id)
  select v_id, x.id from unnest(p_included_addon_ids) as x(id)
  on conflict (service_id, addon_id) do nothing;

  return app.service_json(v_id);
end;
$$;

create function app.save_addon(
  p_id bigint,
  p_version integer,
  p_category text,
  p_name text,
  p_description text,
  p_price_centavos bigint,
  p_duration_minutes integer
) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_old app.addons;
  v_name text := btrim(p_name);
  v_id bigint;
  v_names json;
begin
  perform app.require_role('super_admin', 'admin');
  perform app.lock_catalogue();
  perform app.require_role('super_admin', 'admin');

  if p_id is not null then
    select a.* into v_old from app.addons a where a.id = p_id;
    if not found then
      raise exception 'Not found.' using errcode = 'PT404', detail = 'not_found';
    end if;
    if v_old.version is distinct from p_version then
      raise exception 'Changed by someone else.' using errcode = 'PT409', detail = 'stale';
    end if;
    -- Any package, switched off ones included: an included add-on stays at 0 minutes.
    if p_duration_minutes is distinct from 0 then
      select json_agg(s.name order by s.name) into v_names
        from app.service_included_addons l
        join app.services s on s.id = l.service_id
       where l.addon_id = p_id;
      if v_names is not null then
        raise exception 'Included in a package.'
          using errcode = 'PT409', detail = 'addon_in_use', hint = v_names::text;
      end if;
    end if;
    if v_old.is_active and p_duration_minutes is null then
      raise exception 'No length.' using errcode = 'PT409', detail = 'length_missing';
    end if;
  end if;

  if exists (select 1 from app.addons a
             where lower(a.name) = lower(v_name) and a.id is distinct from p_id) then
    raise exception 'Name taken.' using errcode = 'PT409', detail = 'name_taken';
  end if;

  if p_id is null then
    insert into app.addons (code, name, category, description, price, duration_minutes)
    values (app.new_identifier(v_name, 'addon', array(select a.code from app.addons a)),
            v_name, p_category, p_description, p_price_centavos::numeric / 100,
            p_duration_minutes)
    returning id into v_id;
  else
    update app.addons
       set name = v_name,
           description = p_description,
           price = p_price_centavos::numeric / 100,
           duration_minutes = p_duration_minutes
     where id = p_id;
    v_id := p_id;
  end if;

  return app.addon_json(v_id);
end;
$$;

create function app.set_service_active(p_id bigint, p_version integer, p_is_active boolean)
returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_old app.services;
  v_names json;
begin
  perform app.require_role('super_admin', 'admin');
  perform app.lock_catalogue();
  perform app.require_role('super_admin', 'admin');

  select s.* into v_old from app.services s where s.id = p_id;
  if not found then
    raise exception 'Not found.' using errcode = 'PT404', detail = 'not_found';
  end if;
  if v_old.version is distinct from p_version then
    raise exception 'Changed by someone else.' using errcode = 'PT409', detail = 'stale';
  end if;

  if p_is_active then
    if v_old.duration_minutes is null then
      raise exception 'No length.' using errcode = 'PT409', detail = 'length_missing';
    end if;
    select json_agg(a.name order by a.name) into v_names
      from app.service_included_addons l
      join app.addons a on a.id = l.addon_id
     where l.service_id = p_id and not a.is_active;
    if v_names is not null then
      raise exception 'Add-on not available.'
        using errcode = 'PT409', detail = 'addon_unavailable', hint = v_names::text;
    end if;
  end if;

  update app.services set is_active = p_is_active where id = p_id;
  return app.service_json(p_id);
end;
$$;

create function app.set_addon_active(p_id bigint, p_version integer, p_is_active boolean)
returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_old app.addons;
  v_names json;
begin
  perform app.require_role('super_admin', 'admin');
  perform app.lock_catalogue();
  perform app.require_role('super_admin', 'admin');

  select a.* into v_old from app.addons a where a.id = p_id;
  if not found then
    raise exception 'Not found.' using errcode = 'PT404', detail = 'not_found';
  end if;
  if v_old.version is distinct from p_version then
    raise exception 'Changed by someone else.' using errcode = 'PT409', detail = 'stale';
  end if;

  if p_is_active then
    if v_old.duration_minutes is null then
      raise exception 'No length.' using errcode = 'PT409', detail = 'length_missing';
    end if;
  else
    select json_agg(s.name order by s.name) into v_names
      from app.service_included_addons l
      join app.services s on s.id = l.service_id
     where l.addon_id = p_id and s.is_active;
    if v_names is not null then
      raise exception 'Included in a package.'
        using errcode = 'PT409', detail = 'addon_in_use', hint = v_names::text;
    end if;
  end if;

  update app.addons set is_active = p_is_active where id = p_id;
  return app.addon_json(p_id);
end;
$$;

create function api.get_admin_catalogue() returns json
language sql stable security invoker set search_path = '' as $$
  select app.get_admin_catalogue();
$$;

create function api.save_service(
  p_id bigint,
  p_version integer,
  p_category text,
  p_name text,
  p_description text,
  p_price_centavos bigint,
  p_price_is_from boolean,
  p_duration_minutes integer,
  p_includes_vip_room boolean,
  p_included_addon_ids bigint[]
) returns json
language sql volatile security invoker set search_path = '' as $$
  select app.save_service(p_id, p_version, p_category, p_name, p_description, p_price_centavos,
                          p_price_is_from, p_duration_minutes, p_includes_vip_room,
                          p_included_addon_ids);
$$;

create function api.save_addon(
  p_id bigint,
  p_version integer,
  p_category text,
  p_name text,
  p_description text,
  p_price_centavos bigint,
  p_duration_minutes integer
) returns json
language sql volatile security invoker set search_path = '' as $$
  select app.save_addon(p_id, p_version, p_category, p_name, p_description, p_price_centavos,
                        p_duration_minutes);
$$;

create function api.set_service_active(p_id bigint, p_version integer, p_is_active boolean)
returns json
language sql volatile security invoker set search_path = '' as $$
  select app.set_service_active(p_id, p_version, p_is_active);
$$;

create function api.set_addon_active(p_id bigint, p_version integer, p_is_active boolean)
returns json
language sql volatile security invoker set search_path = '' as $$
  select app.set_addon_active(p_id, p_version, p_is_active);
$$;

-- Take away everything first, then give exactly what is needed.
revoke execute on function app.lock_catalogue() from public, anon, authenticated, service_role;
revoke execute on function app.new_identifier(text, text, text[]) from public, anon, authenticated, service_role;
revoke execute on function app.service_json(bigint) from public, anon, authenticated, service_role;
revoke execute on function app.addon_json(bigint) from public, anon, authenticated, service_role;
revoke execute on function app.get_admin_catalogue() from public, anon, authenticated, service_role;
revoke execute on function app.save_service(bigint, integer, text, text, text, bigint, boolean, integer, boolean, bigint[]) from public, anon, authenticated, service_role;
revoke execute on function app.save_addon(bigint, integer, text, text, text, bigint, integer) from public, anon, authenticated, service_role;
revoke execute on function app.set_service_active(bigint, integer, boolean) from public, anon, authenticated, service_role;
revoke execute on function app.set_addon_active(bigint, integer, boolean) from public, anon, authenticated, service_role;
revoke execute on function api.get_admin_catalogue() from public, anon, authenticated, service_role;
revoke execute on function api.save_service(bigint, integer, text, text, text, bigint, boolean, integer, boolean, bigint[]) from public, anon, authenticated, service_role;
revoke execute on function api.save_addon(bigint, integer, text, text, text, bigint, integer) from public, anon, authenticated, service_role;
revoke execute on function api.set_service_active(bigint, integer, boolean) from public, anon, authenticated, service_role;
revoke execute on function api.set_addon_active(bigint, integer, boolean) from public, anon, authenticated, service_role;

grant execute on function app.get_admin_catalogue() to authenticated;
grant execute on function app.save_service(bigint, integer, text, text, text, bigint, boolean, integer, boolean, bigint[]) to authenticated;
grant execute on function app.save_addon(bigint, integer, text, text, text, bigint, integer) to authenticated;
grant execute on function app.set_service_active(bigint, integer, boolean) to authenticated;
grant execute on function app.set_addon_active(bigint, integer, boolean) to authenticated;
grant execute on function api.get_admin_catalogue() to authenticated;
grant execute on function api.save_service(bigint, integer, text, text, text, bigint, boolean, integer, boolean, bigint[]) to authenticated;
grant execute on function api.save_addon(bigint, integer, text, text, text, bigint, integer) to authenticated;
grant execute on function api.set_service_active(bigint, integer, boolean) to authenticated;
grant execute on function api.set_addon_active(bigint, integer, boolean) to authenticated;
