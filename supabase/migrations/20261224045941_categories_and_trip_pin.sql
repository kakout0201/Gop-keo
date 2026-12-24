-- v1.2 PR 1 — phân loại khoản chi (PRD R16) và ghim ghi chú, album ảnh trên kèo (PRD R17).
-- Chỉ thêm cột cho phép null và tham số có mặc định, nên bản code cũ vẫn chạy trong lúc chờ merge.

-- 1. Phân loại khoản chi. null = không phân loại.
alter table public.expenses
  add column category text check (category in ('food', 'stay', 'transport', 'fun'));

create or replace function public.app_expense_snapshot(p_expense_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'title', e.title,
    'amountVnd', e.amount_vnd,
    'payerId', e.payer_member_id,
    'category', e.category,
    'shares', coalesce((
      select jsonb_agg(jsonb_build_object('memberId', s.member_id, 'amountVnd', s.amount_vnd, 'fixed', s.fixed)
                       order by m.join_order)
        from expense_shares s join members m on m.id = s.member_id
       where s.expense_id = e.id), '[]'::jsonb))
  from expenses e
  where e.id = p_expense_id
$$;

create or replace function public.app_expense_current(p_expense_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'id', e.id,
    'title', e.title,
    'amountVnd', e.amount_vnd,
    'payerId', e.payer_member_id,
    'category', e.category,
    'version', e.version,
    'splitMemberIds', coalesce((
      select jsonb_agg(s.member_id order by m.join_order)
        from expense_shares s join members m on m.id = s.member_id
       where s.expense_id = e.id), '[]'::jsonb),
    'fixedShares', coalesce((
      select jsonb_agg(jsonb_build_object('memberId', s.member_id, 'amountVnd', s.amount_vnd) order by m.join_order)
        from expense_shares s join members m on m.id = s.member_id
       where s.expense_id = e.id and s.fixed), '[]'::jsonb))
  from expenses e
  where e.id = p_expense_id
$$;

-- Thêm tham số làm đổi chữ ký: phải bỏ bản cũ, nếu không sẽ có 2 hàm trùng tên và lời gọi thiếu p_category bị mơ hồ.
-- Bỏ hàm là mất quyền đã đặt, nên revoke/grant lại ngay bên dưới (I-29).
drop function public.app_create_expense(uuid, uuid, text, bigint, uuid, jsonb);
create function public.app_create_expense(
  p_trip_id uuid,
  p_device_id uuid,
  p_title text,
  p_amount_vnd bigint,
  p_payer_id uuid,
  p_shares jsonb,
  p_category text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_expense_id uuid := gen_random_uuid();
  v_count int;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  select member_id into v_member from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  if v_member is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;

  if not app_expense_members_ok(p_trip_id, p_payer_id, p_shares) then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;

  -- Σ phần chia phải bằng số tiền: báo lỗi sạch ở đây; trigger check_expense_shares_sum vẫn là chốt cuối.
  if (select sum((x->>'amountVnd')::bigint) from jsonb_array_elements(p_shares) x) is distinct from p_amount_vnd then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION');
  end if;

  select count(*) into v_count from expenses where trip_id = p_trip_id and deleted_at is null;
  if v_count >= 200 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_REACHED', 'limit', 'expenses_per_trip');
  end if;

  insert into expenses (id, trip_id, title, amount_vnd, payer_member_id, category, created_by_member_id, updated_by_member_id)
  values (v_expense_id, p_trip_id, p_title, p_amount_vnd, p_payer_id, p_category, v_member, v_member);

  insert into expense_shares (trip_id, expense_id, member_id, amount_vnd, fixed)
  select p_trip_id, v_expense_id, (x->>'memberId')::uuid, (x->>'amountVnd')::bigint,
         coalesce((x->>'fixed')::boolean, false)
    from jsonb_array_elements(p_shares) x;

  insert into trip_events (trip_id, actor_member_id, kind, expense_id, payload)
  values (p_trip_id, v_member, 'expense_created', v_expense_id,
          jsonb_build_object('before', null, 'after', app_expense_snapshot(v_expense_id)));

  update trips set money_version = money_version + 1 where id = p_trip_id;

  return jsonb_build_object('ok', true, 'expense_id', v_expense_id);
end $$;

revoke execute on function public.app_create_expense(uuid, uuid, text, bigint, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.app_create_expense(uuid, uuid, text, bigint, uuid, jsonb, text) to service_role;

drop function public.app_update_expense(uuid, uuid, uuid, int, text, bigint, uuid, jsonb);
create function public.app_update_expense(
  p_trip_id uuid,
  p_device_id uuid,
  p_expense_id uuid,
  p_expected_version int,
  p_title text,
  p_amount_vnd bigint,
  p_payer_id uuid,
  p_shares jsonb,
  p_category text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_error jsonb;
  v_before jsonb;
  v_version int;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  select member_id into v_member from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  v_error := app_expense_guard(p_trip_id, v_member, p_expense_id, p_expected_version);
  if v_error is not null then
    return v_error;
  end if;

  if not app_expense_members_ok(p_trip_id, p_payer_id, p_shares) then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;

  -- Σ phần chia phải bằng số tiền: báo lỗi sạch ở đây; trigger check_expense_shares_sum vẫn là chốt cuối.
  if (select sum((x->>'amountVnd')::bigint) from jsonb_array_elements(p_shares) x) is distinct from p_amount_vnd then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION');
  end if;

  v_before := app_expense_snapshot(p_expense_id);

  update expenses
     set title = p_title,
         amount_vnd = p_amount_vnd,
         payer_member_id = p_payer_id,
         category = p_category,
         updated_by_member_id = v_member,
         version = version + 1
   where id = p_expense_id
  returning version into v_version;

  delete from expense_shares where expense_id = p_expense_id;
  insert into expense_shares (trip_id, expense_id, member_id, amount_vnd, fixed)
  select p_trip_id, p_expense_id, (x->>'memberId')::uuid, (x->>'amountVnd')::bigint,
         coalesce((x->>'fixed')::boolean, false)
    from jsonb_array_elements(p_shares) x;

  insert into trip_events (trip_id, actor_member_id, kind, expense_id, payload)
  values (p_trip_id, v_member, 'expense_updated', p_expense_id,
          jsonb_build_object('before', v_before, 'after', app_expense_snapshot(p_expense_id)));

  update trips set money_version = money_version + 1 where id = p_trip_id;

  return jsonb_build_object('ok', true, 'expense_id', p_expense_id, 'version', v_version);
end $$;

revoke execute on function public.app_update_expense(uuid, uuid, uuid, int, text, bigint, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.app_update_expense(uuid, uuid, uuid, int, text, bigint, uuid, jsonb, text) to service_role;

-- 2. Ghi chú và link album ảnh của kèo.
alter table public.trips
  add column pinned_note text check (char_length(pinned_note) <= 500),
  add column photo_album_url text
    check (photo_album_url ~ '^https://' and char_length(photo_album_url) <= 500);

alter table public.trip_events drop constraint trip_events_kind_check;
alter table public.trip_events add constraint trip_events_kind_check check (kind in (
    'trip_created','trip_updated','trip_closed','trip_reopened','trip_pin_updated',
    'member_joined','member_new_device',
    'expense_created','expense_updated','expense_deleted',
    'payment_recorded','payment_voided','payment_disputed',
    'account_saved','account_deleted'));

-- Mọi thành viên đã chọn tên đều sửa được. Sự kiện chỉ ghi phần nào đổi, không chép nội dung: gỡ link là gỡ hẳn.
-- p_set_* = false: giữ giá trị đang có, đọc SAU khi khóa, để hai người sửa hai ô khác nhau không đè nhau.
create function public.app_update_trip_pin(
  p_trip_id uuid,
  p_device_id uuid,
  p_pinned_note text,
  p_photo_album_url text,
  p_set_note boolean default true,
  p_set_album boolean default true
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_note_changed boolean;
  v_album_changed boolean;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  v_member := app_member_of_device(p_trip_id, p_device_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;

  select p_set_note and pinned_note is distinct from p_pinned_note,
         p_set_album and photo_album_url is distinct from p_photo_album_url
    into v_note_changed, v_album_changed
    from trips where id = p_trip_id;
  if not v_note_changed and not v_album_changed then
    return jsonb_build_object('ok', true);
  end if;

  update trips
     set pinned_note = case when p_set_note then p_pinned_note else pinned_note end,
         photo_album_url = case when p_set_album then p_photo_album_url else photo_album_url end
   where id = p_trip_id;

  insert into trip_events (trip_id, actor_member_id, kind, payload)
  values (p_trip_id, v_member, 'trip_pin_updated',
          jsonb_build_object('note', v_note_changed, 'album', v_album_changed));

  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.app_update_trip_pin(uuid, uuid, text, text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.app_update_trip_pin(uuid, uuid, text, text, boolean, boolean) to service_role;
