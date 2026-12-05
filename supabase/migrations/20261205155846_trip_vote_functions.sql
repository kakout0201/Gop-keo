-- Slice 02b — tạo kèo, thành viên, vote (04-contracts §3.1–3.3), theo quy ước D10:
-- security invoker, search_path = public, chỉ service_role được EXECUTE, khóa advisory đầu hàm,
-- kiểm lại điều kiện trạng thái trong hàm, trả jsonb { ok, code?, ... }.
-- Zod ở Server Action đã kiểm định dạng; hàm SQL kiểm những gì phụ thuộc trạng thái DB.

-- Tạo kèo + người tạo + lựa chọn ngày/chỗ + sự kiện, trong 1 giao dịch.
-- p_date_ranges: [{ "start": "2026-11-14", "end": "2026-11-15" }]
-- p_places: [{ "name": "...", "pricePerNightVnd": 2800000 | null, "url": "https://..." | null }]
create or replace function public.app_create_trip(
  p_slug text,
  p_title text,
  p_creator_name text,
  p_name_key text,
  p_date_ranges jsonb,
  p_places jsonb,
  p_device_id uuid,
  p_ip_key_hash bytea,
  p_ip_windows jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_trip_id uuid := gen_random_uuid();
  v_member_id uuid := gen_random_uuid();
  v_limit jsonb;
  v_count int;
  v_range jsonb;
  v_place jsonb;
  v_position int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('create_trip:' || p_device_id::text));

  select count(*) into v_count from trips
   where created_by_device_id = p_device_id and created_at > now() - interval '24 hours';
  if v_count >= 20 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_REACHED', 'limit', 'trips_per_device');
  end if;

  v_limit := app_rate_limit_hit('create_trip:ip', p_ip_key_hash, p_ip_windows);
  if not (v_limit->>'ok')::boolean then
    return v_limit;
  end if;

  insert into trips (id, slug, title, creator_member_id, created_by_device_id)
  values (v_trip_id, p_slug, p_title, v_member_id, p_device_id);

  insert into members (id, trip_id, display_name, name_key, join_order)
  values (v_member_id, v_trip_id, p_creator_name, p_name_key, 1);

  insert into member_devices (trip_id, member_id, device_id, claimed_via)
  values (v_trip_id, v_member_id, p_device_id, 'created');

  for v_range in select * from jsonb_array_elements(p_date_ranges) loop
    insert into date_options (trip_id, start_date, end_date)
    values (v_trip_id, (v_range->>'start')::date, (v_range->>'end')::date);
  end loop;

  for v_place in select * from jsonb_array_elements(p_places) loop
    v_position := v_position + 1;
    insert into place_options (trip_id, name, price_per_night_vnd, url, position)
    values (v_trip_id, v_place->>'name', (v_place->>'pricePerNightVnd')::bigint, v_place->>'url', v_position);
  end loop;

  insert into trip_events (trip_id, actor_member_id, kind) values (v_trip_id, v_member_id, 'trip_created');

  return jsonb_build_object('ok', true, 'trip_id', v_trip_id, 'member_id', v_member_id);
end $$;

-- Gõ tên mới ở "Chưa thấy tên mình?". Thiết bị đang là thành viên khác trong kèo → chuyển sang tên mới.
create or replace function public.app_join_member(
  p_trip_id uuid,
  p_device_id uuid,
  p_display_name text,
  p_name_key text,
  p_ip_key_hash bytea,
  p_ip_windows jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_existing uuid;
  v_count int;
  v_limit jsonb;
  v_member_id uuid := gen_random_uuid();
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  select id into v_existing from members where trip_id = p_trip_id and name_key = p_name_key;
  if v_existing is not null then
    return jsonb_build_object('ok', false, 'code', 'NAME_TAKEN', 'member_id', v_existing);
  end if;

  select count(*) into v_count from members where trip_id = p_trip_id;
  if v_count >= 20 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_REACHED', 'limit', 'members_per_trip');
  end if;

  v_limit := app_rate_limit_hit('join_member:ip', p_ip_key_hash, p_ip_windows);
  if not (v_limit->>'ok')::boolean then
    return v_limit;
  end if;

  insert into members (id, trip_id, display_name, name_key, join_order)
  values (v_member_id, p_trip_id, p_display_name, p_name_key,
          (select coalesce(max(join_order), 0) + 1 from members where trip_id = p_trip_id));

  delete from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  insert into member_devices (trip_id, member_id, device_id, claimed_via)
  values (p_trip_id, v_member_id, p_device_id, 'created');

  insert into trip_events (trip_id, actor_member_id, kind) values (p_trip_id, v_member_id, 'member_joined');

  return jsonb_build_object('ok', true, 'member_id', v_member_id);
end $$;

-- Chạm một tên có sẵn ở "Bạn là ai?" (PRD R1, Q5, R12). Tên đã có máy khác giữ → cần xác nhận "máy mới".
-- Mọi lần gắn qua hàm này ghi claimed_via = 'claimed' (24 giờ không đổi được TK nhận tiền).
create or replace function public.app_claim_member(
  p_trip_id uuid,
  p_device_id uuid,
  p_member_id uuid,
  p_confirm_other_device boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_current uuid;
  v_others int;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  if not exists (select 1 from members where id = p_member_id and trip_id = p_trip_id) then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;

  select member_id into v_current from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  if v_current = p_member_id then
    return jsonb_build_object('ok', true, 'member_id', p_member_id, 'new_device', false);
  end if;

  select count(*) into v_others from member_devices where trip_id = p_trip_id and member_id = p_member_id;
  if v_others > 0 and not p_confirm_other_device then
    return jsonb_build_object('ok', false, 'code', 'NAME_IN_USE_ELSEWHERE');
  end if;

  delete from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  insert into member_devices (trip_id, member_id, device_id, claimed_via)
  values (p_trip_id, p_member_id, p_device_id, 'claimed');

  if v_others > 0 then
    insert into trip_events (trip_id, actor_member_id, kind) values (p_trip_id, p_member_id, 'member_new_device');
  end if;

  return jsonb_build_object('ok', true, 'member_id', p_member_id, 'new_device', v_others > 0);
end $$;

-- "· đổi": bỏ gắn tên trên máy này.
create or replace function public.app_release_claim(p_trip_id uuid, p_device_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));
  delete from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Chạm một lựa chọn (bật/tắt phiếu). Lặp lại cùng giá trị không lỗi.
create or replace function public.app_set_vote(
  p_trip_id uuid,
  p_device_id uuid,
  p_kind text,
  p_option_id uuid,
  p_on boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_status text;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  select member_id into v_member from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  if v_member is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;

  select status into v_status from trips where id = p_trip_id;
  if v_status <> 'voting' then
    return jsonb_build_object('ok', false, 'code', 'TRIP_CLOSED');
  end if;

  if p_kind = 'date' then
    if not exists (select 1 from date_options where id = p_option_id and trip_id = p_trip_id) then
      return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
    end if;
    if p_on then
      insert into date_votes (trip_id, date_option_id, member_id) values (p_trip_id, p_option_id, v_member)
      on conflict do nothing;
    else
      delete from date_votes where date_option_id = p_option_id and member_id = v_member;
    end if;
  elsif p_kind = 'place' then
    if not exists (select 1 from place_options where id = p_option_id and trip_id = p_trip_id) then
      return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
    end if;
    if p_on then
      insert into place_votes (trip_id, place_option_id, member_id) values (p_trip_id, p_option_id, v_member)
      on conflict do nothing;
    else
      delete from place_votes where place_option_id = p_option_id and member_id = v_member;
    end if;
  else
    return jsonb_build_object('ok', false, 'code', 'VALIDATION');
  end if;

  return jsonb_build_object(
    'ok', true,
    'voted_count', (select count(distinct member_id) from (
        select member_id from date_votes where trip_id = p_trip_id
        union select member_id from place_votes where trip_id = p_trip_id) v),
    'member_count', (select count(*) from members where trip_id = p_trip_id)
  );
end $$;

revoke execute on function public.app_create_trip(text, text, text, text, jsonb, jsonb, uuid, bytea, jsonb) from public, anon, authenticated;
revoke execute on function public.app_join_member(uuid, uuid, text, text, bytea, jsonb) from public, anon, authenticated;
revoke execute on function public.app_claim_member(uuid, uuid, uuid, boolean) from public, anon, authenticated;
revoke execute on function public.app_release_claim(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.app_set_vote(uuid, uuid, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.app_create_trip(text, text, text, text, jsonb, jsonb, uuid, bytea, jsonb) to service_role;
grant execute on function public.app_join_member(uuid, uuid, text, text, bytea, jsonb) to service_role;
grant execute on function public.app_claim_member(uuid, uuid, uuid, boolean) to service_role;
grant execute on function public.app_release_claim(uuid, uuid) to service_role;
grant execute on function public.app_set_vote(uuid, uuid, text, uuid, boolean) to service_role;
