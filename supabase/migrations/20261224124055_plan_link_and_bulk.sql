-- v1.4 PR 3 — lịch trình: ghim một link tham khảo, và thêm nhiều mục một lúc (PRD R18, US-34, US-35).
-- Chỉ thêm cột và hàm nên code đang chạy không bị ảnh hưởng: `db push` TRƯỚC khi merge và deploy.
alter table public.trips
  add column plan_url text check (plan_url ~ '^https://' and char_length(plan_url) <= 500);

-- Mọi thành viên đã chọn tên. p_url null = bỏ link. Link không đổi thì không ghi hoạt động.
create function public.app_set_plan_url(p_trip_id uuid, p_device_id uuid, p_url text)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  v_member := app_member_of_device(p_trip_id, p_device_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  update trips set plan_url = p_url where id = p_trip_id and plan_url is distinct from p_url;
  -- Mỗi người tối đa một dòng hoạt động trong 10 phút, để đổi link liên tục không đẩy mất cảnh báo khác (R12).
  if found and not exists (
    select 1 from trip_events
     where trip_id = p_trip_id and actor_member_id = v_member and kind = 'trip_pin_updated'
       and payload ? 'plan' and created_at > now() - interval '10 minutes'
  ) then
    insert into trip_events (trip_id, actor_member_id, kind, payload)
    values (p_trip_id, v_member, 'trip_pin_updated', jsonb_build_object('plan', true));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Thêm cả loạt vào một ngày, được hết hoặc không được gì. p_items: [{ "time": "07:00" | null, "title": "..." }]
create function public.app_add_plan_items(p_trip_id uuid, p_device_id uuid, p_day_no int, p_items jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  if app_member_of_device(p_trip_id, p_device_id) is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  -- Mạng rớt sau khi đã lưu thì người dùng bấm lại: loạt y hệt vừa thêm trong 10 phút coi như xong.
  if not exists (
    select 1 from jsonb_array_elements(p_items) i
     where not exists (
       select 1 from plan_items
        where trip_id = p_trip_id and day_no = p_day_no and title = i->>'title'
          and start_time is not distinct from (i->>'time')::time
          and created_at > now() - interval '10 minutes')
  ) then
    return jsonb_build_object('ok', true);
  end if;
  if (select count(*) from plan_items where trip_id = p_trip_id) + jsonb_array_length(p_items) > 100 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_REACHED', 'limit', 'plan_items_per_trip');
  end if;
  -- Mục chưa có giờ xếp theo created_at: lệch nhau 1 micro giây để giữ đúng thứ tự dòng đã gõ.
  insert into plan_items (trip_id, day_no, start_time, title, created_at)
  select p_trip_id, p_day_no, (e.item->>'time')::time, e.item->>'title', now() + e.n * interval '1 microsecond'
    from jsonb_array_elements(p_items) with ordinality e(item, n);
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.app_set_plan_url(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.app_add_plan_items(uuid, uuid, int, jsonb) from public, anon, authenticated;
grant execute on function public.app_set_plan_url(uuid, uuid, text) to service_role;
grant execute on function public.app_add_plan_items(uuid, uuid, int, jsonb) to service_role;
