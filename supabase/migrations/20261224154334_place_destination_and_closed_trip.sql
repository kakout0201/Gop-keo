-- v1.5 PR 1: chỗ ở thuộc từng nơi đi, giữ thứ tự nơi đi người tạo nhập, tạo kèo đã chốt sẵn, chép tên nhóm cũ
-- (PRD R2, R13, US-33, US-36). Code đang chạy không gửi gì mới vẫn chạy đúng, nên `db push` TRƯỚC khi merge và deploy
-- (code mới đọc hai cột mới).
alter table public.place_options
  add column destination text check (char_length(btrim(destination)) between 1 and 40);
alter table public.place_options drop constraint place_options_position_check;
alter table public.place_options add constraint place_options_position_check check (position between 1 and 10);

-- 0 = kèo có từ trước: các nơi bằng nhau, xếp theo ngày như cũ.
alter table public.date_options add column position smallint not null default 0;

-- Chỗ ở có ghi nơi đi thì nơi đó phải nằm trong các lựa chọn ngày. Không ghi (code cũ, kèo một nơi) thì cho qua.
create function public.app_places_match_dates(p_date_ranges jsonb, p_places jsonb)
returns boolean
language sql
immutable
security invoker
set search_path = public
as $$
  select not exists (
    select 1 from jsonb_array_elements(p_places) p
     where p->>'destination' is not null
       and not exists (select 1 from jsonb_array_elements(p_date_ranges) r
                        where r->>'destination' = p->>'destination'));
$$;
revoke execute on function public.app_places_match_dates(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.app_places_match_dates(jsonb, jsonb) to service_role;

-- p_members: [{ "name": "Linh", "key": "linh" }]. Hai tham số mới có mặc định nên lời gọi của code cũ vẫn khớp.
drop function public.app_create_trip(text, text, text, text, jsonb, jsonb, uuid, bytea, jsonb);
create function public.app_create_trip(
  p_slug text,
  p_title text,
  p_creator_name text,
  p_name_key text,
  p_date_ranges jsonb,
  p_places jsonb,
  p_device_id uuid,
  p_ip_key_hash bytea,
  p_ip_windows jsonb,
  p_closed boolean default false,
  p_members jsonb default '[]'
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
  v_member jsonb;
  v_position int := 0;
  v_date_position int := 0;
  v_join_order int := 1;
begin
  if p_closed and (jsonb_array_length(p_date_ranges) <> 1 or jsonb_array_length(p_places) > 1
                   or p_date_ranges->0->>'destination' is not null) then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'reason', 'CLOSED');
  end if;
  if not app_places_match_dates(p_date_ranges, p_places) then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'reason', 'PLACE_DESTINATION');
  end if;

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

  -- Tên chép từ nhóm cũ (R13): chỉ là tên. Không máy gốc, không member_devices, nên ai nhận tên cũng là 'claimed' (R12).
  for v_member in select * from jsonb_array_elements(p_members) loop
    v_join_order := v_join_order + 1;
    insert into members (trip_id, display_name, name_key, join_order)
    values (v_trip_id, v_member->>'name', v_member->>'key', v_join_order);
  end loop;

  for v_range in select * from jsonb_array_elements(p_date_ranges) loop
    v_date_position := v_date_position + 1;
    insert into date_options (trip_id, destination, start_date, end_date, position)
    values (v_trip_id, v_range->>'destination', (v_range->>'start')::date, (v_range->>'end')::date, v_date_position);
  end loop;
  -- Người tạo đi được mọi ngày mình đưa ra.
  insert into date_votes (trip_id, date_option_id, member_id)
  select v_trip_id, id, v_member_id from date_options where trip_id = v_trip_id;

  for v_place in select * from jsonb_array_elements(p_places) loop
    v_position := v_position + 1;
    insert into place_options (trip_id, destination, name, price_per_night_vnd, url, position)
    values (v_trip_id, v_place->>'destination', v_place->>'name', (v_place->>'pricePerNightVnd')::bigint,
            v_place->>'url', v_position);
  end loop;

  if p_closed then
    update trips
       set status = 'closed',
           closed_date_option_id = (select id from date_options where trip_id = v_trip_id),
           closed_place_option_id = (select id from place_options where trip_id = v_trip_id),
           closed_at = now()
     where id = v_trip_id;
  end if;

  insert into trip_events (trip_id, actor_member_id, kind) values (v_trip_id, v_member_id, 'trip_created');

  return jsonb_build_object('ok', true, 'trip_id', v_trip_id, 'member_id', v_member_id);
end $$;
revoke execute on function public.app_create_trip(text, text, text, text, jsonb, jsonb, uuid, bytea, jsonb, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.app_create_trip(text, text, text, text, jsonb, jsonb, uuid, bytea, jsonb, boolean, jsonb) to service_role;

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
  v_keep_dates uuid[];
  v_position int := 0;
  v_date_position int := 0;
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

  if jsonb_array_length(p_date_ranges) not between 1 and 10 or jsonb_array_length(p_places) > 10 then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'reason', 'COUNT');
  end if;
  if not app_places_match_dates(p_date_ranges, p_places) then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'reason', 'PLACE_DESTINATION');
  end if;

  -- Các khoảng ngày của cùng một nơi không chồng nhau (Zod đã kiểm; kiểm lại ở đây vì phiếu theo lựa chọn sẽ sai nếu chồng).
  if exists (
    select 1
      from jsonb_array_elements(p_date_ranges) with ordinality a(r, i)
      join jsonb_array_elements(p_date_ranges) with ordinality b(r, i) on a.i < b.i
     where a.r->>'destination' is not distinct from b.r->>'destination'
       and daterange((a.r->>'start')::date, (a.r->>'end')::date, '[]')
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

  -- Id lựa chọn ngày cũng vậy, và phải đúng ngày bắt đầu đang có: phiếu là cho ngày đó, không dời sang ngày khác được.
  select coalesce(array_agg((e->>'id')::uuid), '{}') into v_keep_dates
    from jsonb_array_elements(p_date_ranges) e where e->>'id' is not null;
  if exists (
    select 1 from jsonb_array_elements(p_date_ranges) r
     where r->>'id' is not null
       and not exists (
         select 1 from date_options
          where id = (r->>'id')::uuid and trip_id = p_trip_id and start_date = (r->>'start')::date)
  ) then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;
  if cardinality(v_keep_dates) <> (select count(distinct k) from unnest(v_keep_dates) k) then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'reason', 'OVERLAP');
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

  -- Ngày: có id = lựa chọn cũ (giữ phiếu, kể cả khi đổi tên nơi đi); không id thì khớp theo nơi đi + ngày bắt đầu.
  -- Xóa lựa chọn bị bỏ (phiếu xóa theo cascade).
  delete from date_options d
   where d.trip_id = p_trip_id
     and not (d.id = any (v_keep_dates))
     and not exists (
       select 1 from jsonb_array_elements(p_date_ranges) r
        where r->>'id' is null
          and (r->>'start')::date = d.start_date
          and r->>'destination' is not distinct from d.destination);
  -- Tên tạm (id, 36 ký tự) để đổi chéo tên hai nơi cùng ngày không đụng unique giữa chừng.
  update date_options set destination = id::text where trip_id = p_trip_id and id = any (v_keep_dates);
  for v_range in select * from jsonb_array_elements(p_date_ranges) loop
    v_date_position := v_date_position + 1;
    if v_range->>'id' is not null then
      update date_options
         set destination = v_range->>'destination',
             end_date = (v_range->>'end')::date,
             position = v_date_position
       where id = (v_range->>'id')::uuid and trip_id = p_trip_id;
    else
      insert into date_options (trip_id, destination, start_date, end_date, position)
      values (p_trip_id, v_range->>'destination', (v_range->>'start')::date, (v_range->>'end')::date, v_date_position)
      on conflict (trip_id, destination, start_date)
      do update set end_date = excluded.end_date, position = excluded.position;
    end if;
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
             destination = v_place->>'destination',
             price_per_night_vnd = (v_place->>'pricePerNightVnd')::bigint,
             url = v_place->>'url'
       where id = (v_place->>'id')::uuid and trip_id = p_trip_id;
    else
      v_position := v_position + 1;
      insert into place_options (trip_id, destination, name, price_per_night_vnd, url, position)
      values (p_trip_id, v_place->>'destination', v_place->>'name', (v_place->>'pricePerNightVnd')::bigint,
              v_place->>'url', v_position);
    end if;
  end loop;

  insert into trip_events (trip_id, actor_member_id, kind) values (p_trip_id, v_member, 'trip_updated');
  return jsonb_build_object('ok', true);
end $$;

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
  v_destination text;
  v_place_destination text;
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

  select destination into v_destination from date_options where id = p_date_option_id and trip_id = p_trip_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;
  if p_place_option_id is null then
    -- Kèo chọn giữa nhiều nơi thì được chốt mà chưa chọn chỗ ở.
    if v_destination is null and exists (select 1 from place_options where trip_id = p_trip_id) then
      return jsonb_build_object('ok', false, 'code', 'VALIDATION');
    end if;
  else
    select destination into v_place_destination from place_options where id = p_place_option_id and trip_id = p_trip_id;
    if not found then
      return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
    end if;
    -- Không đi nơi này mà ở nơi kia. null = chỗ ở của kèo tạo trước v1.5, chưa rõ thuộc nơi nào.
    if v_place_destination is not null and v_place_destination is distinct from v_destination then
      return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'reason', 'PLACE_DESTINATION');
    end if;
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

-- Tên chép sẵn (R13) có máy nhận lần đầu: ghi "đã vào kèo" như người gõ tên mới, để cả nhóm thấy nếu ai đó nhận nhầm (R12).
-- Còn lại y như bản 20261223170359.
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
  elsif v_origin_device is null and not exists (
    select 1 from trip_events
     where trip_id = p_trip_id and actor_member_id = p_member_id and kind = 'member_joined'
  ) then
    insert into trip_events (trip_id, actor_member_id, kind) values (p_trip_id, p_member_id, 'member_joined');
  end if;

  return jsonb_build_object('ok', true, 'member_id', p_member_id, 'new_device', v_others > 0);
end $$;
