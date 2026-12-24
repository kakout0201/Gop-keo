-- v1.4 PR 2 — nhóm phân vân nhiều nơi: mỗi lựa chọn ngày có thể kèm nơi đi (PRD R2, US-33).
-- null = kèo chỉ chọn ngày, như trước. Ba hàm giữ nguyên chữ ký và quyền; code cũ không gửi "destination"/"id" vẫn chạy
-- đúng, nên `db push` TRƯỚC khi merge và deploy (code mới đọc cột destination).
alter table public.date_options
  add column destination text check (char_length(btrim(destination)) between 1 and 40);

-- Hai nơi được trùng ngày; cùng một nơi (hoặc cùng không ghi nơi) thì không.
alter table public.date_options drop constraint date_options_trip_id_start_date_key;
alter table public.date_options
  add constraint date_options_trip_destination_start_key unique nulls not distinct (trip_id, destination, start_date);

-- p_date_ranges: [{ "destination": "Đà Lạt" | null, "start": "2027-01-09", "end": "2027-01-10" }]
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
    insert into date_options (trip_id, destination, start_date, end_date)
    values (v_trip_id, v_range->>'destination', (v_range->>'start')::date, (v_range->>'end')::date);
  end loop;

  for v_place in select * from jsonb_array_elements(p_places) loop
    v_position := v_position + 1;
    insert into place_options (trip_id, name, price_per_night_vnd, url, position)
    values (v_trip_id, v_place->>'name', (v_place->>'pricePerNightVnd')::bigint, v_place->>'url', v_position);
  end loop;

  insert into trip_events (trip_id, actor_member_id, kind) values (v_trip_id, v_member_id, 'trip_created');

  return jsonb_build_object('ok', true, 'trip_id', v_trip_id, 'member_id', v_member_id);
end $$;

-- p_date_ranges: [{ "id": uuid | null, "destination": ... | null, "start": ..., "end": ... }]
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
    if v_range->>'id' is not null then
      update date_options
         set destination = v_range->>'destination',
             end_date = (v_range->>'end')::date
       where id = (v_range->>'id')::uuid and trip_id = p_trip_id;
    else
      insert into date_options (trip_id, destination, start_date, end_date)
      values (p_trip_id, v_range->>'destination', (v_range->>'start')::date, (v_range->>'end')::date)
      on conflict (trip_id, destination, start_date) do update set end_date = excluded.end_date;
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
    -- Kèo chọn giữa nhiều nơi: chỗ ở đã đưa ra có thể thuộc nơi khác, nên được chốt mà chưa chọn chỗ ở.
    if exists (select 1 from place_options where trip_id = p_trip_id)
       and not exists (select 1 from date_options where id = p_date_option_id and destination is not null) then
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
