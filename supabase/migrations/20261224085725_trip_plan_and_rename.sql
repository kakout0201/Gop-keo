-- v1.3 PR 2 — lịch trình chuyến đi (PRD R18, US-30) và sửa tên của mình (US-31).
-- Chỉ thêm bảng, hàm và loại sự kiện, nên bản code cũ vẫn chạy trong lúc chờ merge.

-- 1. Lịch trình. day_no đếm theo ngày của chuyến đi (không lưu ngày dương lịch) nên lên được trước khi chốt ngày, và đổi
--    ngày chốt không làm hỏng lịch. 0 = việc cần chuẩn bị.
create table public.plan_items (
  id                 uuid primary key default gen_random_uuid(),
  trip_id            uuid not null references public.trips(id) on delete cascade,
  day_no             smallint not null check (day_no between 0 and 14),
  start_time         time,
  title              text not null check (char_length(btrim(title)) between 1 and 80),
  note               text check (char_length(note) <= 300),
  url                text check (url ~ '^https://' and char_length(url) <= 500),
  assignee_member_id uuid,
  done               boolean not null default false,
  version            int not null default 1,
  created_at         timestamptz not null default now(),
  foreign key (trip_id, assignee_member_id) references public.members (trip_id, id)
    on delete set null (assignee_member_id)
);
create index plan_items_trip_idx on public.plan_items (trip_id);
alter table public.plan_items enable row level security;
revoke all on public.plan_items from anon, authenticated;
grant select, insert, update, delete on public.plan_items to service_role;

alter table public.trip_events drop constraint trip_events_kind_check;
alter table public.trip_events add constraint trip_events_kind_check check (kind in (
    'trip_created','trip_updated','trip_closed','trip_reopened','trip_pin_updated',
    'member_joined','member_new_device','member_renamed',
    'expense_created','expense_updated','expense_deleted',
    'payment_recorded','payment_voided','payment_disputed',
    'account_saved','account_deleted',
    'plan_item_deleted'));

-- Thêm (p_item_id null) hoặc sửa một mục. Mọi thành viên đã chọn tên đều làm được, kèo đang vote hay đã chốt.
create function public.app_save_plan_item(
  p_trip_id uuid,
  p_device_id uuid,
  p_item_id uuid,
  p_expected_version int,
  p_day_no int,
  p_start_time time,
  p_title text,
  p_note text,
  p_url text,
  p_assignee_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_version int;
  v_id uuid := p_item_id;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  if app_member_of_device(p_trip_id, p_device_id) is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  if p_assignee_id is not null
     and not exists (select 1 from members where trip_id = p_trip_id and id = p_assignee_id) then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;

  if p_item_id is null then
    if (select count(*) from plan_items where trip_id = p_trip_id) >= 100 then
      return jsonb_build_object('ok', false, 'code', 'LIMIT_REACHED', 'limit', 'plan_items_per_trip');
    end if;
    insert into plan_items (trip_id, day_no, start_time, title, note, url, assignee_member_id)
    values (p_trip_id, p_day_no, p_start_time, p_title, p_note, p_url, p_assignee_id)
    returning id into v_id;
    return jsonb_build_object('ok', true, 'item_id', v_id);
  end if;

  select version into v_version from plan_items where id = p_item_id and trip_id = p_trip_id;
  if v_version is null then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND', 'reason', 'ITEM_GONE');
  end if;
  if v_version is distinct from p_expected_version then
    return jsonb_build_object('ok', false, 'code', 'STALE');
  end if;
  update plan_items
     set day_no = p_day_no, start_time = p_start_time, title = p_title, note = p_note, url = p_url,
         assignee_member_id = p_assignee_id, version = version + 1
   where id = p_item_id;
  return jsonb_build_object('ok', true, 'item_id', p_item_id);
end $$;

-- Đánh dấu xong / chưa xong. Không đổi version: tích một việc không làm hỏng form người khác đang sửa.
create function public.app_set_plan_item_done(p_trip_id uuid, p_device_id uuid, p_item_id uuid, p_done boolean)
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
  update plan_items set done = p_done where id = p_item_id and trip_id = p_trip_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND', 'reason', 'ITEM_GONE');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Xóa hẳn. Ghi hoạt động kèm tên mục để cả nhóm biết ai bỏ gì.
create function public.app_delete_plan_item(p_trip_id uuid, p_device_id uuid, p_item_id uuid, p_expected_version int)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_version int;
  v_title text;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  v_member := app_member_of_device(p_trip_id, p_device_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  select version, title into v_version, v_title from plan_items where id = p_item_id and trip_id = p_trip_id;
  if v_version is null then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND', 'reason', 'ITEM_GONE');
  end if;
  if v_version is distinct from p_expected_version then
    return jsonb_build_object('ok', false, 'code', 'STALE');
  end if;
  delete from plan_items where id = p_item_id;
  insert into trip_events (trip_id, actor_member_id, kind, payload)
  values (p_trip_id, v_member, 'plan_item_deleted', jsonb_build_object('title', v_title));
  return jsonb_build_object('ok', true);
end $$;

-- 2. Sửa tên của chính mình (gõ nhầm lúc vào kèo). Tên mới không được trùng người khác trong kèo (R1).
-- Chỉ máy đã tạo tên: nếu không, máy lạ nhận tên "Hùng", đổi tên đó đi rồi vào lại bằng "Hùng" mới là né được 24 giờ (R12).
create function public.app_rename_member(p_trip_id uuid, p_device_id uuid, p_display_name text, p_name_key text)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_old text;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  v_member := app_member_of_device(p_trip_id, p_device_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  if not exists (select 1 from members where id = v_member and created_by_device_id = p_device_id) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  if exists (select 1 from members where trip_id = p_trip_id and name_key = p_name_key and id <> v_member) then
    return jsonb_build_object('ok', false, 'code', 'NAME_TAKEN');
  end if;
  select display_name into v_old from members where id = v_member;
  if v_old = p_display_name then
    return jsonb_build_object('ok', true);
  end if;
  update members set display_name = p_display_name, name_key = p_name_key where id = v_member;
  insert into trip_events (trip_id, actor_member_id, kind, payload)
  values (p_trip_id, v_member, 'member_renamed', jsonb_build_object('from', v_old, 'to', p_display_name));
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.app_save_plan_item(uuid, uuid, uuid, int, int, time, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.app_set_plan_item_done(uuid, uuid, uuid, boolean) from public, anon, authenticated;
revoke execute on function public.app_delete_plan_item(uuid, uuid, uuid, int) from public, anon, authenticated;
revoke execute on function public.app_rename_member(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.app_save_plan_item(uuid, uuid, uuid, int, int, time, text, text, text, uuid) to service_role;
grant execute on function public.app_set_plan_item_done(uuid, uuid, uuid, boolean) to service_role;
grant execute on function public.app_delete_plan_item(uuid, uuid, uuid, int) to service_role;
grant execute on function public.app_rename_member(uuid, uuid, text, text) to service_role;
