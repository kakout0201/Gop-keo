-- Slice 07 — "Nhập số riêng" (PRD R3a, 04-contracts §3.4). amount_vnd vẫn là nguồn đúng duy nhất cho số dư;
-- fixed = true đánh dấu số người dùng tự nhập (để form sửa và lịch sử hiện lại). Khoản cũ: mọi dòng false = chia đều.
-- Chữ ký 4 hàm giữ nguyên (p_shares thêm khóa "fixed" tùy chọn), nên bản code cũ vẫn gọi được trong lúc deploy.
-- create or replace giữ nguyên quyền EXECUTE đã revoke/grant ở migration slice 04.

alter table public.expense_shares add column fixed boolean not null default false;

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
      select jsonb_agg(jsonb_build_object('memberId', s.member_id, 'amountVnd', s.amount_vnd, 'fixed', s.fixed)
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
       where s.expense_id = e.id), '[]'::jsonb),
    'fixedShares', coalesce((
      select jsonb_agg(jsonb_build_object('memberId', s.member_id, 'amountVnd', s.amount_vnd) order by m.join_order)
        from expense_shares s join members m on m.id = s.member_id
       where s.expense_id = e.id and s.fixed), '[]'::jsonb))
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
