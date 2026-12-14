-- Slice 03 — sửa kèo, chốt kèo, mở lại vote (04-contracts §3.1; PRD R2, R9), theo quy ước D10:
-- security invoker, search_path = public, chỉ service_role được EXECUTE, khóa advisory theo kèo đầu hàm,
-- kiểm lại quyền (người tạo) và trạng thái trong hàm, trả jsonb { ok, code? }.

-- Thành viên đang gắn với thiết bị trong kèo (null = chưa chọn tên). Hàm phụ, không cấp cho ai ngoài service_role.
create or replace function public.app_member_of_device(p_trip_id uuid, p_device_id uuid)
returns uuid
language sql
stable
security invoker
set search_path = public
as $$
  select member_id from member_devices where trip_id = p_trip_id and device_id = p_device_id
$$;

-- US-08: sửa tên kèo, lựa chọn ngày và chỗ khi đang vote.
-- p_date_ranges: [{ "start": "2026-11-14", "end": "2026-11-15" }] — lựa chọn giữ nguyên (id, phiếu) nếu start không đổi,
--   chỉ cập nhật ngày kết thúc; start mới phải từ hôm nay (giờ VN); lựa chọn bị bỏ thì xóa cùng phiếu.
-- p_places: [{ "id": uuid | null, "name": ..., "pricePerNightVnd": ..., "url": ... }] — có id = sửa chỗ cũ (giữ phiếu),
--   không id = chỗ mới; chỗ cũ không còn trong danh sách bị xóa cùng phiếu. Vị trí đánh lại liền 1..n.
create or replace function public.app_update_trip(
  p_trip_id uuid,
  p_device_id uuid,
  p_title text,
  p_date_ranges jsonb,
  p_places jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_trip trips%rowtype;
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_range jsonb;
  v_place jsonb;
  v_keep_ids uuid[];
  v_position int := 0;
  v_row record;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  v_member := app_member_of_device(p_trip_id, p_device_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  select * into v_trip from trips where id = p_trip_id;
  if v_trip.creator_member_id <> v_member then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  if v_trip.status <> 'voting' then
    return jsonb_build_object('ok', false, 'code', 'TRIP_CLOSED');
  end if;

  if jsonb_array_length(p_date_ranges) not between 1 and 10 or jsonb_array_length(p_places) > 6 then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'reason', 'COUNT');
  end if;

  -- Các khoảng ngày không chồng nhau (Zod đã kiểm; kiểm lại ở đây vì phiếu theo lựa chọn sẽ sai nếu chồng).
  if exists (
    select 1
      from jsonb_array_elements(p_date_ranges) with ordinality a(r, i)
      join jsonb_array_elements(p_date_ranges) with ordinality b(r, i) on a.i < b.i
     where daterange((a.r->>'start')::date, (a.r->>'end')::date, '[]')
        && daterange((b.r->>'start')::date, (b.r->>'end')::date, '[]')
  ) then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'reason', 'OVERLAP');
  end if;

  -- Id chỗ phải thuộc kèo này (IDOR → TRIP_NOT_FOUND) và không lặp.
  select coalesce(array_agg((e->>'id')::uuid), '{}') into v_keep_ids
    from jsonb_array_elements(p_places) e where e->>'id' is not null;
  if exists (
    select 1 from unnest(v_keep_ids) k
     where not exists (select 1 from place_options where id = k and trip_id = p_trip_id)
  ) then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;
  if cardinality(v_keep_ids) <> (select count(distinct k) from unnest(v_keep_ids) k) then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'reason', 'DUP_PLACE');
  end if;

  -- Lựa chọn ngày mới (start chưa có) không được ở quá khứ.
  if exists (
    select 1 from jsonb_array_elements(p_date_ranges) r
     where (r->>'start')::date < v_today
       and not exists (
         select 1 from date_options where trip_id = p_trip_id and start_date = (r->>'start')::date)
  ) then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'reason', 'PAST_DATE');
  end if;

  update trips set title = p_title, updated_at = now() where id = p_trip_id;

  -- Ngày: xóa lựa chọn bị bỏ (phiếu xóa theo cascade), giữ lựa chọn cùng start, thêm lựa chọn mới.
  delete from date_options
   where trip_id = p_trip_id
     and start_date not in (select (r->>'start')::date from jsonb_array_elements(p_date_ranges) r);
  for v_range in select * from jsonb_array_elements(p_date_ranges) loop
    insert into date_options (trip_id, start_date, end_date)
    values (p_trip_id, (v_range->>'start')::date, (v_range->>'end')::date)
    on conflict (trip_id, start_date) do update set end_date = excluded.end_date;
  end loop;

  -- Chỗ: xóa chỗ bị bỏ, dồn vị trí chỗ còn lại về 1..k (theo thứ tự cũ, đi lên nên không đụng unique), sửa nội dung,
  -- rồi thêm chỗ mới ở k+1...
  delete from place_options where trip_id = p_trip_id and not (id = any (v_keep_ids));
  for v_row in select id from place_options where trip_id = p_trip_id order by position loop
    v_position := v_position + 1;
    update place_options set position = v_position where id = v_row.id;
  end loop;
  for v_place in select * from jsonb_array_elements(p_places) loop
    if v_place->>'id' is not null then
      update place_options
         set name = v_place->>'name',
             price_per_night_vnd = (v_place->>'pricePerNightVnd')::bigint,
             url = v_place->>'url'
       where id = (v_place->>'id')::uuid and trip_id = p_trip_id;
    else
      v_position := v_position + 1;
      insert into place_options (trip_id, name, price_per_night_vnd, url, position)
      values (p_trip_id, v_place->>'name', (v_place->>'pricePerNightVnd')::bigint, v_place->>'url', v_position);
    end if;
  end loop;

  insert into trip_events (trip_id, actor_member_id, kind) values (p_trip_id, v_member, 'trip_updated');
  return jsonb_build_object('ok', true);
end $$;

-- US-06: chốt kèo với đúng 1 ngày, và 1 chỗ nếu kèo có chỗ.
create or replace function public.app_close_trip(
  p_trip_id uuid,
  p_device_id uuid,
  p_date_option_id uuid,
  p_place_option_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_trip trips%rowtype;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  v_member := app_member_of_device(p_trip_id, p_device_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  select * into v_trip from trips where id = p_trip_id;
  if v_trip.creator_member_id <> v_member then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  if v_trip.status <> 'voting' then
    return jsonb_build_object('ok', false, 'code', 'TRIP_CLOSED');
  end if;

  if not exists (select 1 from date_options where id = p_date_option_id and trip_id = p_trip_id) then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;
  if p_place_option_id is null then
    if exists (select 1 from place_options where trip_id = p_trip_id) then
      return jsonb_build_object('ok', false, 'code', 'VALIDATION');
    end if;
  elsif not exists (select 1 from place_options where id = p_place_option_id and trip_id = p_trip_id) then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;

  update trips
     set status = 'closed',
         closed_date_option_id = p_date_option_id,
         closed_place_option_id = p_place_option_id,
         closed_at = now(),
         updated_at = now()
   where id = p_trip_id;

  insert into trip_events (trip_id, actor_member_id, kind, payload)
  values (p_trip_id, v_member, 'trip_closed',
          jsonb_build_object('dateOptionId', p_date_option_id, 'placeOptionId', p_place_option_id));
  return jsonb_build_object('ok', true);
end $$;

-- US-07 [Q7]: mở lại vote. Phiếu giữ nguyên, gỡ ngày/chỗ đã chốt. Kèo đang vote (bấm hai lần) → ok, không ghi gì.
create or replace function public.app_reopen_voting(p_trip_id uuid, p_device_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_trip trips%rowtype;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  v_member := app_member_of_device(p_trip_id, p_device_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  select * into v_trip from trips where id = p_trip_id;
  if v_trip.creator_member_id <> v_member then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  if v_trip.status = 'voting' then
    return jsonb_build_object('ok', true, 'changed', false);
  end if;

  update trips
     set status = 'voting',
         closed_date_option_id = null,
         closed_place_option_id = null,
         closed_at = null,
         updated_at = now()
   where id = p_trip_id;

  insert into trip_events (trip_id, actor_member_id, kind) values (p_trip_id, v_member, 'trip_reopened');
  return jsonb_build_object('ok', true, 'changed', true);
end $$;

revoke execute on function public.app_member_of_device(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.app_update_trip(uuid, uuid, text, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.app_close_trip(uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.app_reopen_voting(uuid, uuid) from public, anon, authenticated;
grant execute on function public.app_member_of_device(uuid, uuid) to service_role;
grant execute on function public.app_update_trip(uuid, uuid, text, jsonb, jsonb) to service_role;
grant execute on function public.app_close_trip(uuid, uuid, uuid, uuid) to service_role;
grant execute on function public.app_reopen_voting(uuid, uuid) to service_role;
