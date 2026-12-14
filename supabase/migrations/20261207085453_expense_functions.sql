-- Slice 04 — chi tiêu (04-contracts §3.4), theo quy ước D10: security invoker, search_path = public, chỉ
-- service_role được EXECUTE, khóa advisory theo kèo đầu hàm, kiểm lại điều kiện trạng thái trong hàm
-- (thành viên, quyền R9, version khoản chi, giới hạn 200 khoản), trả jsonb { ok, code?, ... }.
-- Phần chia tính ở server bằng splitEqual (R3) rồi truyền vào; DB kiểm tổng = số tiền (trigger có sẵn).
-- p_shares: [{ "memberId": "<uuid>", "amountVnd": 86000 }, ...] theo thứ tự vào kèo.

-- Ảnh chụp một khoản chi cho trip_events.payload và details.current (không có số TK, IP, token).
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
    'shares', coalesce((
      select jsonb_agg(jsonb_build_object('memberId', s.member_id, 'amountVnd', s.amount_vnd)
                       order by m.join_order)
        from expense_shares s join members m on m.id = s.member_id
       where s.expense_id = e.id), '[]'::jsonb))
  from expenses e
  where e.id = p_expense_id
$$;

-- Khoản chi hiện tại cho lỗi STALE (form của máy sau hiện số mới).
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
    'version', e.version,
    'splitMemberIds', coalesce((
      select jsonb_agg(s.member_id order by m.join_order)
        from expense_shares s join members m on m.id = s.member_id
       where s.expense_id = e.id), '[]'::jsonb))
  from expenses e
  where e.id = p_expense_id
$$;

-- Mọi id người (người trả + người được chia) phải thuộc kèo; phần chia không trùng người.
create or replace function public.app_expense_members_ok(p_trip_id uuid, p_payer_id uuid, p_shares jsonb)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_typeof(p_shares) = 'array'
     and jsonb_array_length(p_shares) between 1 and 20
     and exists (select 1 from members where id = p_payer_id and trip_id = p_trip_id)
     and (select count(distinct (x->>'memberId')) from jsonb_array_elements(p_shares) x)
         = jsonb_array_length(p_shares)
     and not exists (
       select 1 from jsonb_array_elements(p_shares) x
        where not exists (select 1 from members m
                           where m.trip_id = p_trip_id and m.id::text = x->>'memberId'))
$$;

create or replace function public.app_create_expense(
  p_trip_id uuid,
  p_device_id uuid,
  p_title text,
  p_amount_vnd bigint,
  p_payer_id uuid,
  p_shares jsonb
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

  select count(*) into v_count from expenses where trip_id = p_trip_id and deleted_at is null;
  if v_count >= 200 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_REACHED', 'limit', 'expenses_per_trip');
  end if;

  insert into expenses (id, trip_id, title, amount_vnd, payer_member_id, created_by_member_id, updated_by_member_id)
  values (v_expense_id, p_trip_id, p_title, p_amount_vnd, p_payer_id, v_member, v_member);

  insert into expense_shares (trip_id, expense_id, member_id, amount_vnd)
  select p_trip_id, v_expense_id, (x->>'memberId')::uuid, (x->>'amountVnd')::bigint
    from jsonb_array_elements(p_shares) x;

  insert into trip_events (trip_id, actor_member_id, kind, expense_id, payload)
  values (p_trip_id, v_member, 'expense_created', v_expense_id,
          jsonb_build_object('before', null, 'after', app_expense_snapshot(v_expense_id)));

  update trips set money_version = money_version + 1 where id = p_trip_id;

  return jsonb_build_object('ok', true, 'expense_id', v_expense_id);
end $$;

-- Kiểm chung cho sửa/xóa: thành viên → khoản thuộc kèo, chưa xóa → quyền R9 → version.
-- Trả null nếu được làm, ngược lại jsonb lỗi.
create or replace function public.app_expense_guard(
  p_trip_id uuid,
  p_member_id uuid,
  p_expense_id uuid,
  p_expected_version int
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_expense expenses%rowtype;
  v_creator uuid;
begin
  if p_member_id is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;

  select * into v_expense from expenses
   where id = p_expense_id and trip_id = p_trip_id and deleted_at is null;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;

  select creator_member_id into v_creator from trips where id = p_trip_id;
  if p_member_id <> v_creator
     and p_member_id <> v_expense.created_by_member_id
     and p_member_id <> v_expense.payer_member_id then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;

  if v_expense.version <> p_expected_version then
    return jsonb_build_object('ok', false, 'code', 'STALE', 'current', app_expense_current(p_expense_id));
  end if;

  return null;
end $$;

create or replace function public.app_update_expense(
  p_trip_id uuid,
  p_device_id uuid,
  p_expense_id uuid,
  p_expected_version int,
  p_title text,
  p_amount_vnd bigint,
  p_payer_id uuid,
  p_shares jsonb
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

  v_before := app_expense_snapshot(p_expense_id);

  update expenses
     set title = p_title,
         amount_vnd = p_amount_vnd,
         payer_member_id = p_payer_id,
         updated_by_member_id = v_member,
         version = version + 1
   where id = p_expense_id
  returning version into v_version;

  delete from expense_shares where expense_id = p_expense_id;
  insert into expense_shares (trip_id, expense_id, member_id, amount_vnd)
  select p_trip_id, p_expense_id, (x->>'memberId')::uuid, (x->>'amountVnd')::bigint
    from jsonb_array_elements(p_shares) x;

  insert into trip_events (trip_id, actor_member_id, kind, expense_id, payload)
  values (p_trip_id, v_member, 'expense_updated', p_expense_id,
          jsonb_build_object('before', v_before, 'after', app_expense_snapshot(p_expense_id)));

  update trips set money_version = money_version + 1 where id = p_trip_id;

  return jsonb_build_object('ok', true, 'expense_id', p_expense_id, 'version', v_version);
end $$;

-- Xóa mềm: khoản biến mất khỏi danh sách và số dư, vẫn còn trong hoạt động.
create or replace function public.app_delete_expense(
  p_trip_id uuid,
  p_device_id uuid,
  p_expense_id uuid,
  p_expected_version int
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_error jsonb;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  select member_id into v_member from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  v_error := app_expense_guard(p_trip_id, v_member, p_expense_id, p_expected_version);
  if v_error is not null then
    return v_error;
  end if;

  insert into trip_events (trip_id, actor_member_id, kind, expense_id, payload)
  values (p_trip_id, v_member, 'expense_deleted', p_expense_id,
          jsonb_build_object('before', app_expense_snapshot(p_expense_id), 'after', null));

  update expenses
     set deleted_at = now(), deleted_by_member_id = v_member, updated_by_member_id = v_member
   where id = p_expense_id;

  update trips set money_version = money_version + 1 where id = p_trip_id;

  return jsonb_build_object('ok', true);
end $$;

-- "Đã hiểu" (P11): ghi mốc đã đọc cho thành viên (mọi máy của người đó). Không lùi mốc, không vượt sự kiện mới nhất.
create or replace function public.app_mark_changes_seen(
  p_trip_id uuid,
  p_device_id uuid,
  p_up_to_event_id bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_up_to bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  select member_id into v_member from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  if v_member is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;

  select least(p_up_to_event_id, coalesce(max(id), 0)) into v_up_to
    from trip_events where trip_id = p_trip_id;

  insert into member_reads (member_id, trip_id, expense_events_seen_id)
  values (v_member, p_trip_id, v_up_to)
  on conflict (member_id) do update
    set expense_events_seen_id = greatest(member_reads.expense_events_seen_id, excluded.expense_events_seen_id);

  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.app_expense_snapshot(uuid) from public, anon, authenticated;
revoke execute on function public.app_expense_current(uuid) from public, anon, authenticated;
revoke execute on function public.app_expense_members_ok(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.app_create_expense(uuid, uuid, text, bigint, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.app_expense_guard(uuid, uuid, uuid, int) from public, anon, authenticated;
revoke execute on function public.app_update_expense(uuid, uuid, uuid, int, text, bigint, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.app_delete_expense(uuid, uuid, uuid, int) from public, anon, authenticated;
revoke execute on function public.app_mark_changes_seen(uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function public.app_expense_snapshot(uuid) to service_role;
grant execute on function public.app_expense_current(uuid) to service_role;
grant execute on function public.app_expense_members_ok(uuid, uuid, jsonb) to service_role;
grant execute on function public.app_create_expense(uuid, uuid, text, bigint, uuid, jsonb) to service_role;
grant execute on function public.app_expense_guard(uuid, uuid, uuid, int) to service_role;
grant execute on function public.app_update_expense(uuid, uuid, uuid, int, text, bigint, uuid, jsonb) to service_role;
grant execute on function public.app_delete_expense(uuid, uuid, uuid, int) to service_role;
grant execute on function public.app_mark_changes_seen(uuid, uuid, bigint) to service_role;
