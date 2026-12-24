-- Chưa chốt đi đâu, ngày nào thì chưa có gì để chi (PRD R2): khoản chi đầu tiên chỉ ghi được khi kèo đã chốt.
-- Kèo đang chọn mà đã có khoản chi (kèo cũ, hoặc chốt rồi mở lại) vẫn ghi tiếp được.
-- Cùng chữ ký nên quyền EXECUTE giữ nguyên. Chạy SAU khi code mới đã lên production:
-- code cũ không có câu báo cho NOT_CLOSED.
create or replace function public.app_create_expense(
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

  if not exists (select 1 from trips where id = p_trip_id and status = 'closed')
     and not exists (select 1 from expenses where trip_id = p_trip_id and deleted_at is null) then
    return jsonb_build_object('ok', false, 'code', 'NOT_CLOSED');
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
