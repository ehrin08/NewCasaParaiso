-- Migration 9: reading and saving the opening hours. The tables are closed, so these are
-- the only way in. Design: docs/decisions/0005-opening-hours-design.md, sections 2 to 4.
-- Never edit this file after it has been pushed; add a new one.

-- The only place that decides today.
create function app.manila_today() returns date
language sql stable security invoker set search_path = '' as $$
  select (now() at time zone 'Asia/Manila')::date;
$$;

-- From one Manila time of a date to another. 24:00 is the next midnight.
create function app.manila_range(p_day date, p_from time, p_to time) returns tstzrange
language sql immutable security invoker set search_path = '' as $$
  select tstzrange((p_day + p_from) at time zone 'Asia/Manila',
                   (p_day + p_to) at time zone 'Asia/Manila', '[)');
$$;

-- The open time of each date from p_from to p_to. Nothing else may work this out.
create function app.open_days(p_from date, p_to date)
returns table (day date, state text, hours tstzmultirange, reasons text[])
language plpgsql stable security invoker set search_path = '' as $$
begin
  if (p_to - p_from <= 800) is not true then -- null dates too
    raise exception 'Range too long.' using errcode = '22023';
  end if;
  return query
  select d.day,
         case when isempty(o.hours) then 'closed'
              when cut.blocks is not null then 'part_closed'
              when special.id is not null then 'special'
              else 'open' end,
         o.hours,
         case when closed.id is not null then array[closed.reason]
              when isempty(o.hours) then cut.reasons
              else array_remove(array[special.reason], null) || coalesce(cut.reasons, '{}') end
  from app.settings s
  cross join lateral (
    select p_from + n.i as day from generate_series(0, p_to - p_from) as n(i)) d
  left join lateral ( -- the oldest record gives the reason
    select r.id, r.reason from app.operating_hour_rules r
    where r.type = 'closed' and r.starts_on <= d.day and (r.ends_on >= d.day or r.ends_on is null)
    order by r.id limit 1) closed on true
  left join lateral ( -- never more than one: the constraint
    select r.id, r.reason, r.start_time, r.end_time from app.operating_hour_rules r
    where r.type = 'special_hours' and r.starts_on <= d.day
      and (r.ends_on >= d.day or r.ends_on is null)) special on true
  cross join lateral (
    select app.manila_range(d.day, coalesce(special.start_time, s.opens_at),
                            coalesce(special.end_time, s.closes_at)) as hours) base
  left join lateral ( -- only blocks that really cut something
    select range_agg(b.block) as blocks, array_agg(b.reason order by b.id) as reasons
    from (select r.id, r.reason, app.manila_range(d.day, r.start_time, r.end_time) as block
          from app.operating_hour_rules r
          where r.type = 'partial_closure' and r.starts_on <= d.day
            and (r.ends_on >= d.day or r.ends_on is null)) b
    where b.block && base.hours) cut on true
  cross join lateral (
    select case when closed.id is not null then '{}'::tstzmultirange
                else tstzmultirange(base.hours) - coalesce(cut.blocks, '{}'::tstzmultirange)
           end as hours) o
  order by d.day;
end;
$$;

-- Saves run one at a time. The wait ends after 3 seconds (55P03). Not 724011, the test run
-- lock, nor the catalogue's.
create function app.lock_hours() returns void
language plpgsql volatile security invoker set search_path = '' as $$
begin
  perform set_config('lock_timeout', '3s', true); -- this transaction only
  perform pg_advisory_xact_lock(724013); -- freed when the transaction ends
end;
$$;

-- Everything the screen shows (shared/api.ts, OpeningHours). Dates and times are plain
-- text, "13:00", and an end may be "24:00".
create function app.opening_hours_json() returns json
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_today date := app.manila_today();
  v_settings app.settings;
begin
  select s.* into v_settings from app.settings s where s.id = 1;
  if not found then
    raise exception 'The settings row is missing.';
  end if;
  return json_build_object(
    'today', v_today,
    'lastDate', (v_today + interval '2 years')::date,
    'usual', json_build_object(
      'version', v_settings.version,
      'opensAt', left(v_settings.opens_at::text, 5),
      'closesAt', left(v_settings.closes_at::text, 5),
      'cleaningGapMinutes', v_settings.turnaround_minutes),
    -- Current and coming by first date, then past ones, the latest to end first.
    'changes', coalesce(
      (select json_agg(
          json_build_object(
            'id', r.id,
            'type', r.type,
            'startsOn', r.starts_on,
            'endsOn', r.ends_on,
            'startTime', left(r.start_time::text, 5),
            'endTime', left(r.end_time::text, 5),
            'reason', r.reason,
            'action', case when r.ends_on < v_today then null
                           when r.starts_on < v_today then 'end'
                           else 'remove' end)
          order by coalesce(r.ends_on < v_today, false),
                   case when r.ends_on < v_today then r.ends_on end desc,
                   r.starts_on, r.id)
        from app.operating_hour_rules r),
      '[]'::json));
end;
$$;

-- For End and Remove that changed nothing. It is a repeat, and fine, only when this person
-- did it already.
create function app.require_own_repeat(p_id bigint, p_action text) returns void
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_by uuid;
begin
  select h.changed_by into v_by from app.hours_history h
   where h.rule_id = p_id and h.action = p_action
   order by h.id desc limit 1;
  if not found then
    raise exception 'No longer as shown.' using errcode = 'PT409', detail = 'out_of_date';
  end if;
  if (v_by = auth.uid()) is not true then -- null counts as someone else
    raise exception 'Changed by someone else.' using errcode = 'PT409', detail = 'stale';
  end if;
end;
$$;

create function app.get_opening_hours() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_role('super_admin', 'admin');
  return app.opening_hours_json();
end;
$$;

-- The days of the month of p_month, from today on.
create function app.get_opening_days(p_month date) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date;
  v_first date;
begin
  perform app.require_role('super_admin', 'admin');
  if (isfinite(p_month) and p_month between date '2026-01-01' and date '2099-12-31') is not true then
    raise exception 'Wrong month.' using errcode = 'PT422', detail = 'wrong_range';
  end if;
  if not exists (select 1 from app.settings) then
    raise exception 'The settings row is missing.';
  end if;
  v_today := app.manila_today();
  v_first := date_trunc('month', p_month::timestamp)::date;
  return json_build_object(
    'today', v_today,
    'days', coalesce(
      (select json_agg(
          json_build_object(
            'date', o.day,
            'state', o.state,
            'open', coalesce(
              (select json_agg(
                  json_build_object(
                    'from', to_char(lower(w.piece) at time zone 'Asia/Manila', 'HH24:MI'),
                    -- Midnight at the end of the date is on the next one.
                    'to', case when (upper(w.piece) at time zone 'Asia/Manila')::date > o.day
                               then '24:00'
                               else to_char(upper(w.piece) at time zone 'Asia/Manila', 'HH24:MI')
                          end)
                  order by w.piece)
                from unnest(o.hours) as w(piece)),
              '[]'::json),
            'reasons', to_json(o.reasons))
          order by o.day)
        -- A past month gives a range that runs backwards, and so no days.
        from app.open_days(greatest(v_first, v_today),
                           (v_first + interval '1 month')::date - 1) o),
      '[]'::json));
end;
$$;

-- Whether a part-day closure would close any open time. Anyone signed in can call it, so
-- the range is checked before open_days reads it.
create function app.check_part_closure(
  p_starts_on date,
  p_ends_on date,
  p_start_time time,
  p_end_time time
) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date;
  v_last date;
begin
  perform app.require_role('super_admin', 'admin');
  if (isfinite(p_starts_on)
      and (p_ends_on is null or (isfinite(p_ends_on) and p_ends_on >= p_starts_on))
      and p_end_time > p_start_time) is not true then
    raise exception 'Wrong range.' using errcode = 'PT422', detail = 'wrong_range';
  end if;
  v_today := app.manila_today();
  v_last := (v_today + interval '2 years')::date;
  if p_starts_on < v_today then
    raise exception 'Past.' using errcode = 'PT422', detail = 'past_date';
  elsif p_starts_on > v_last then
    raise exception 'Too far.' using errcode = 'PT422', detail = 'first_too_far';
  elsif p_ends_on > v_last then
    raise exception 'Too far.' using errcode = 'PT422', detail = 'last_too_far';
  end if;
  if not exists (select 1 from app.settings) then
    raise exception 'The settings row is missing.';
  end if;
  -- Until further notice: no change starts or ends after v_last, so every later day is like
  -- the one after it.
  return json_build_object('closesOpenTime', exists (
    select 1 from app.open_days(p_starts_on, coalesce(p_ends_on, v_last + 1)) o
     where o.hours && tstzmultirange(app.manila_range(o.day, p_start_time, p_end_time))));
end;
$$;

create function app.save_usual_hours(
  p_version integer,
  p_opens_at time,
  p_closes_at time,
  p_turnaround_minutes integer
) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_old app.settings;
  v_log app.hours_history;
begin
  perform app.require_role('super_admin', 'admin');
  perform app.lock_hours();
  perform app.require_role('super_admin', 'admin');

  select s.* into v_old from app.settings s where s.id = 1;
  if not found then
    raise exception 'The settings row is missing.';
  end if;
  if v_old.version is distinct from p_version then
    -- A repeat after a lost answer: this person's save made the version that is stored.
    -- "version - 1", because adding one to what was sent can overflow.
    if v_old.version - 1 = p_version
       and (v_old.opens_at, v_old.closes_at, v_old.turnaround_minutes)
           is not distinct from (p_opens_at, p_closes_at, p_turnaround_minutes) then
      select h.* into v_log from app.hours_history h
       where h.rule_id is null order by h.id desc limit 1;
      if v_log.details ->> 'version' = v_old.version::text and v_log.changed_by = auth.uid() then
        return app.opening_hours_json();
      end if;
    end if;
    raise exception 'Changed by someone else.' using errcode = 'PT409', detail = 'stale';
  end if;

  update app.settings
     set opens_at = p_opens_at,
         closes_at = p_closes_at,
         turnaround_minutes = p_turnaround_minutes
   where id = 1;
  return app.opening_hours_json();
end;
$$;

create function app.add_hour_rule(
  p_request_key uuid,
  p_type text,
  p_starts_on date,
  p_ends_on date,
  p_start_time time,
  p_end_time time,
  p_reason text
) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_reason text := btrim(p_reason);
  v_log app.hours_history;
  v_first app.operating_hour_rules;
  v_today date;
  v_last date;
begin
  perform app.require_role('super_admin', 'admin');
  perform app.lock_hours();
  perform app.require_role('super_admin', 'admin');

  -- The history, not the rule: it still knows a change that was ended or removed.
  select h.* into v_log from app.hours_history h
   where h.action = 'insert' and h.rule_id is not null
     and h.details ->> 'request_key' = p_request_key::text;
  if found then
    v_first := jsonb_populate_record(null::app.operating_hour_rules, v_log.details);
    if (v_log.changed_by = auth.uid()) is not true -- null counts as someone else
       or (v_first.type, v_first.starts_on, v_first.ends_on,
           v_first.start_time, v_first.end_time, v_first.reason)
          is distinct from
          (p_type, p_starts_on, p_ends_on, p_start_time, p_end_time, v_reason) then
      raise exception 'Already added.' using errcode = 'PT409', detail = 'already_added';
    end if;
    if not exists (select 1 from app.operating_hour_rules r
                   where r.id = v_log.rule_id and r.ends_on is not distinct from p_ends_on) then
      raise exception 'No longer as shown.' using errcode = 'PT409', detail = 'out_of_date';
    end if;
    return app.opening_hours_json(); -- a repeat: already done
  end if;

  v_today := app.manila_today();
  v_last := (v_today + interval '2 years')::date;
  if p_starts_on < v_today then
    raise exception 'Past.' using errcode = 'PT422', detail = 'past_date';
  elsif p_starts_on > v_last then
    raise exception 'Too far.' using errcode = 'PT422', detail = 'first_too_far';
  elsif p_ends_on > v_last then
    raise exception 'Too far.' using errcode = 'PT422', detail = 'last_too_far';
  end if;

  -- Only to give a clear reason: the constraint holds the rule.
  if p_type = 'special_hours' and exists (
       select 1 from app.operating_hour_rules r
        where r.type = 'special_hours'
          and (p_ends_on is null or r.starts_on <= p_ends_on)
          and (r.ends_on is null or r.ends_on >= p_starts_on)) then
    raise exception 'Overlap.' using errcode = 'PT409', detail = 'hours_overlap';
  end if;

  insert into app.operating_hour_rules
    (request_key, type, starts_on, ends_on, start_time, end_time, reason, created_by)
  values (p_request_key, p_type, p_starts_on, p_ends_on, p_start_time, p_end_time, v_reason,
          auth.uid());
  return app.opening_hours_json();
end;
$$;

-- A change that has started keeps its past: its last day becomes yesterday.
create function app.end_hour_rule(p_id bigint) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_today date;
begin
  perform app.require_role('super_admin', 'admin');
  perform app.lock_hours();
  perform app.require_role('super_admin', 'admin');

  v_today := app.manila_today();
  update app.operating_hour_rules r set ends_on = v_today - 1
   where r.id = p_id and r.starts_on < v_today and (r.ends_on >= v_today or r.ends_on is null);
  if not found then
    perform app.require_own_repeat(p_id, 'update');
  end if;
  return app.opening_hours_json();
end;
$$;

-- Only a change that starts today or later. After midnight this must not become an "End".
create function app.remove_hour_rule(p_id bigint) returns json
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform app.require_role('super_admin', 'admin');
  perform app.lock_hours();
  perform app.require_role('super_admin', 'admin');

  delete from app.operating_hour_rules r
   where r.id = p_id and r.starts_on >= app.manila_today();
  if not found then
    perform app.require_own_repeat(p_id, 'delete');
  end if;
  return app.opening_hours_json();
end;
$$;

create function api.get_opening_hours() returns json
language sql stable security invoker set search_path = '' as $$
  select app.get_opening_hours();
$$;

create function api.get_opening_days(p_month date) returns json
language sql stable security invoker set search_path = '' as $$
  select app.get_opening_days(p_month);
$$;

create function api.check_part_closure(
  p_starts_on date,
  p_ends_on date,
  p_start_time time,
  p_end_time time
) returns json
language sql stable security invoker set search_path = '' as $$
  select app.check_part_closure(p_starts_on, p_ends_on, p_start_time, p_end_time);
$$;

create function api.save_usual_hours(
  p_version integer,
  p_opens_at time,
  p_closes_at time,
  p_turnaround_minutes integer
) returns json
language sql volatile security invoker set search_path = '' as $$
  select app.save_usual_hours(p_version, p_opens_at, p_closes_at, p_turnaround_minutes);
$$;

create function api.add_hour_rule(
  p_request_key uuid,
  p_type text,
  p_starts_on date,
  p_ends_on date,
  p_start_time time,
  p_end_time time,
  p_reason text
) returns json
language sql volatile security invoker set search_path = '' as $$
  select app.add_hour_rule(p_request_key, p_type, p_starts_on, p_ends_on, p_start_time,
                           p_end_time, p_reason);
$$;

create function api.end_hour_rule(p_id bigint) returns json
language sql volatile security invoker set search_path = '' as $$
  select app.end_hour_rule(p_id);
$$;

create function api.remove_hour_rule(p_id bigint) returns json
language sql volatile security invoker set search_path = '' as $$
  select app.remove_hour_rule(p_id);
$$;

-- Take away everything first, then give exactly what is needed.
revoke execute on function app.manila_today() from public, anon, authenticated, service_role;
revoke execute on function app.manila_range(date, time, time) from public, anon, authenticated, service_role;
revoke execute on function app.open_days(date, date) from public, anon, authenticated, service_role;
revoke execute on function app.lock_hours() from public, anon, authenticated, service_role;
revoke execute on function app.opening_hours_json() from public, anon, authenticated, service_role;
revoke execute on function app.require_own_repeat(bigint, text) from public, anon, authenticated, service_role;
revoke execute on function app.get_opening_hours() from public, anon, authenticated, service_role;
revoke execute on function app.get_opening_days(date) from public, anon, authenticated, service_role;
revoke execute on function app.check_part_closure(date, date, time, time) from public, anon, authenticated, service_role;
revoke execute on function app.save_usual_hours(integer, time, time, integer) from public, anon, authenticated, service_role;
revoke execute on function app.add_hour_rule(uuid, text, date, date, time, time, text) from public, anon, authenticated, service_role;
revoke execute on function app.end_hour_rule(bigint) from public, anon, authenticated, service_role;
revoke execute on function app.remove_hour_rule(bigint) from public, anon, authenticated, service_role;
revoke execute on function api.get_opening_hours() from public, anon, authenticated, service_role;
revoke execute on function api.get_opening_days(date) from public, anon, authenticated, service_role;
revoke execute on function api.check_part_closure(date, date, time, time) from public, anon, authenticated, service_role;
revoke execute on function api.save_usual_hours(integer, time, time, integer) from public, anon, authenticated, service_role;
revoke execute on function api.add_hour_rule(uuid, text, date, date, time, time, text) from public, anon, authenticated, service_role;
revoke execute on function api.end_hour_rule(bigint) from public, anon, authenticated, service_role;
revoke execute on function api.remove_hour_rule(bigint) from public, anon, authenticated, service_role;

grant execute on function app.get_opening_hours() to authenticated;
grant execute on function app.get_opening_days(date) to authenticated;
grant execute on function app.check_part_closure(date, date, time, time) to authenticated;
grant execute on function app.save_usual_hours(integer, time, time, integer) to authenticated;
grant execute on function app.add_hour_rule(uuid, text, date, date, time, time, text) to authenticated;
grant execute on function app.end_hour_rule(bigint) to authenticated;
grant execute on function app.remove_hour_rule(bigint) to authenticated;
grant execute on function api.get_opening_hours() to authenticated;
grant execute on function api.get_opening_days(date) to authenticated;
grant execute on function api.check_part_closure(date, date, time, time) to authenticated;
grant execute on function api.save_usual_hours(integer, time, time, integer) to authenticated;
grant execute on function api.add_hour_rule(uuid, text, date, date, time, time, text) to authenticated;
grant execute on function api.end_hour_rule(bigint) to authenticated;
grant execute on function api.remove_hour_rule(bigint) to authenticated;
