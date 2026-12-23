-- R12: máy đã TẠO RA một tên được nhận lại tên đó mà không bị khóa 24 giờ (bấm "đổi" rồi chọn lại tên mình).
-- Máy lạ vẫn như cũ: 'claimed', khóa 24 giờ, cảnh báo 48 giờ.
-- Chữ ký 3 hàm giữ nguyên nên code cũ vẫn chạy sau khi push; create or replace giữ quyền EXECUTE đã revoke/grant.

alter table public.members
  add column created_by_device_id uuid references public.devices(id) on delete set null;

-- Mỗi máy là máy gốc của TỐI ĐA MỘT tên trong một kèo: tên đầu tiên nó tạo. Máy gõ hộ tên người khác không được
-- quay lại tên đó mà né khóa 24 giờ.
-- Dữ liệu cũ: người tạo kèo trước (máy đã tạo kèo), rồi dòng 'created' còn gắn với tên, nếu máy đó chưa là máy gốc.
-- Tên mà máy gốc đã bấm "đổi" trước đây không còn dấu vết: để null, tức là vẫn khóa 24 giờ như cũ.
update public.members m
   set created_by_device_id = t.created_by_device_id
  from public.trips t
 where t.id = m.trip_id and t.creator_member_id = m.id;

update public.members m
   set created_by_device_id = d.device_id
  from (select distinct on (trip_id, member_id) trip_id, member_id, device_id
          from public.member_devices
         where claimed_via = 'created'
         order by trip_id, member_id, created_at) d
 where d.trip_id = m.trip_id and d.member_id = m.id and m.created_by_device_id is null
   and not exists (select 1 from public.members o
                    where o.trip_id = m.trip_id and o.created_by_device_id = d.device_id);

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

  insert into members (id, trip_id, display_name, name_key, join_order, created_by_device_id)
  values (v_member_id, v_trip_id, p_creator_name, p_name_key, 1, p_device_id);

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

  insert into members (id, trip_id, display_name, name_key, join_order, created_by_device_id)
  values (v_member_id, p_trip_id, p_display_name, p_name_key,
          (select coalesce(max(join_order), 0) + 1 from members where trip_id = p_trip_id),
          -- Chỉ tên đầu tiên của máy này trong kèo; từ tên thứ hai để null (vẫn 'created' cho tới khi bấm "đổi").
          case when exists (select 1 from members
                             where trip_id = p_trip_id and created_by_device_id = p_device_id)
               then null else p_device_id end);

  delete from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  insert into member_devices (trip_id, member_id, device_id, claimed_via)
  values (p_trip_id, v_member_id, p_device_id, 'created');

  insert into trip_events (trip_id, actor_member_id, kind) values (p_trip_id, v_member_id, 'member_joined');

  return jsonb_build_object('ok', true, 'member_id', v_member_id);
end $$;

-- Chạm một tên có sẵn ở "Bạn là ai?" (PRD R1, Q5, R12). Tên đã có máy khác giữ → cần xác nhận "máy mới".
-- Máy gốc của tên → 'created'; mọi máy khác → 'claimed' (24 giờ không đổi được TK nhận tiền).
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
  v_origin_device uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  select created_by_device_id into v_origin_device from members where id = p_member_id and trip_id = p_trip_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;

  select member_id into v_current from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  if v_current = p_member_id then
    return jsonb_build_object('ok', true, 'member_id', p_member_id, 'new_device', false);
  end if;

  select count(*) into v_others from member_devices
   where trip_id = p_trip_id and member_id = p_member_id and device_id <> p_device_id;
  if v_others > 0 and not p_confirm_other_device then
    return jsonb_build_object('ok', false, 'code', 'NAME_IN_USE_ELSEWHERE');
  end if;

  delete from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  insert into member_devices (trip_id, member_id, device_id, claimed_via)
  values (p_trip_id, p_member_id, p_device_id,
          case when v_origin_device = p_device_id then 'created' else 'claimed' end);

  if v_others > 0 then
    insert into trip_events (trip_id, actor_member_id, kind) values (p_trip_id, p_member_id, 'member_new_device');
  end if;

  return jsonb_build_object('ok', true, 'member_id', p_member_id, 'new_device', v_others > 0);
end $$;
