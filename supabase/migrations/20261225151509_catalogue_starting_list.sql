-- Migration 7: the starting list (docs/requirements/catalogue.md, section 4). The owner
-- confirmed the prices on 2026-12-25.
-- Design: docs/decisions/0004-catalogue-design.md, section 4.
-- Never edit this file after it has been pushed; add a new one.
--
-- One "do" block and nothing else, so it happens completely or not at all. It adds only
-- what is missing, so an item that was edited or switched off since is left alone.

do $$
declare
  -- What each package includes, by identifier and code.
  v_wanted constant jsonb := '{
    "tethys-flow": ["ventosa", "hot-compress"],
    "hestia-warmth": ["ventosa", "hot-compress", "hot-stone"],
    "aurora-breeze": ["ventosa", "hot-compress", "hot-stone"]
  }';
  v_added bigint[];
  v_wrong text;
begin
  perform app.lock_catalogue();

  insert into app.addons (code, name, category, price, duration_minutes, is_active)
  values
    ('ventosa', 'Ventosa', 'massage', 200.00, 0, true),
    ('hot-compress', 'Hot Compress', 'massage', 200.00, 0, true),
    ('hot-stone', 'Hot Stone', 'massage', 200.00, 0, true),
    ('back-massage-30', '30-Minute Back Massage', 'massage', 299.00, 30, true),
    ('vip-room', 'VIP Room', 'massage', 200.00, 0, true),
    ('removal-other-art-addon', 'Removal, other''s art', 'nails', 200.00, null, false),
    ('removal-own-art-addon', 'Removal, own art', 'nails', 150.00, null, false)
  on conflict do nothing;

  with added as (
    insert into app.services (slug, name, category, description, price, price_is_from,
                              duration_minutes, includes_vip_room, is_active)
    values
      ('gaia-touch', 'GAIA TOUCH', 'massage',
       'Signature Full Body Massage with Swedish, Shiatsu, and Traditional Hilot techniques.',
       499.00, false, 60, false, true),
      ('tethys-flow', 'TETHYS FLOW', 'massage',
       'Signature Full Body Massage with Ventosa and Hot Compress.',
       649.00, false, 60, false, true),
      ('hestia-warmth', 'HESTIA WARMTH', 'massage',
       'Full Body Massage with Ventosa, Hot Stone and Hot Compress for deeper body relief.',
       749.00, false, 90, false, true),
      ('aurora-breeze', 'AURORA BREEZE', 'massage',
       'Extended Full Body Massage package with add-ons and VIP Room access.',
       849.00, false, 120, true, true),
      ('back-massage', '30-Minute Back Massage', 'massage',
       'A focused 30-minute massage for the back, shoulders and neck.',
       299.00, false, 30, false, true),
      ('foot-spa', 'Foot spa', 'nails', null, 399.00, false, null, false, false),
      ('manicure', 'Manicure', 'nails', null, 189.00, false, null, false, false),
      ('pedicure', 'Pedicure', 'nails', null, 189.00, false, 30, false, false),
      ('gel-polish-plain', 'Gel Polish Plain', 'nails', null, 499.00, true, null, false, false),
      ('soft-gel-extension-plain', 'Soft Gel Extension Plain', 'nails', null,
       599.00, false, null, false, false),
      ('removal-other-art', 'Removal, other''s art', 'nails', null,
       200.00, false, null, false, false),
      ('removal-own-art', 'Removal, own art', 'nails', null, 150.00, false, null, false, false)
    on conflict do nothing
    returning id
  )
  select coalesce(array_agg(id), '{}') into v_added from added;

  -- Only for services added just now: a second run must not put back a removed add-on.
  insert into app.service_included_addons (service_id, addon_id)
  select s.id, a.id
  from app.services s
  cross join lateral jsonb_array_elements_text(v_wanted -> s.slug) as w(code)
  join app.addons a on a.code = w.code
  where s.id = any (v_added);

  -- Every service added just now has exactly its listed add-ons, all on. Otherwise undo it all.
  select string_agg(s.slug, ', ') into v_wrong
  from app.services s
  where s.id = any (v_added)
    and (select coalesce(array_agg(a.code order by a.code) filter (where a.is_active), '{}')
         from app.service_included_addons l join app.addons a on a.id = l.addon_id
         where l.service_id = s.id)
        is distinct from
        (select coalesce(array_agg(w.code order by w.code), '{}')
         from jsonb_array_elements_text(v_wanted -> s.slug) as w(code));
  if v_wrong is not null then
    raise exception 'Included add-ons are not as listed: %', v_wrong;
  end if;
end $$;
