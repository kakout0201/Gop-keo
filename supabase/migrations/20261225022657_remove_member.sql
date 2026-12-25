-- v1.5.1 PR 2: xóa một tên bấm nhầm hoặc người không đi nữa khỏi kèo (PRD R1, R9, R12; US-37).
-- Code mới gọi hàm mới, nên `db push` TRƯỚC khi merge. Code đang chạy không gọi tới, push trước không ảnh hưởng gì.

alter table public.trip_events drop constraint trip_events_kind_check;
alter table public.trip_events add constraint trip_events_kind_check check (kind in (
    'trip_created','trip_updated','trip_closed','trip_reopened','trip_pin_updated',
    'member_joined','member_new_device','member_renamed','member_removed',
    'expense_created','expense_updated','expense_deleted',
    'payment_recorded','payment_voided','payment_disputed',
    'account_saved','account_deleted',
    'plan_item_deleted'));

-- Khoản đã xóa không còn tính tiền (lịch sử nằm ở trip_events), nên gỡ được phần chia của người bị xóa tên.
-- Khoản đang mở vẫn kiểm y như cũ.
create or replace function public.check_expense_shares_sum() returns trigger
language plpgsql set search_path = public as $$
declare
  v_expense_id uuid := coalesce(new.expense_id, old.expense_id);
  v_amount bigint;
  v_sum bigint;
  v_count int;
begin
  select amount_vnd into v_amount from public.expenses where id = v_expense_id and deleted_at is null;
  if v_amount is null then
    return null;  -- khoản chi đã xóa (mềm, hoặc cứng do cascade)
  end if;
  select coalesce(sum(amount_vnd), 0), count(*) into v_sum, v_count
    from public.expense_shares where expense_id = v_expense_id;
  if v_count = 0 or v_sum <> v_amount then
    raise exception 'expense % shares sum % <> amount %', v_expense_id, v_sum, v_amount
      using errcode = '23514';
  end if;
  return null;
end $$;

-- Ai xóa được: người tạo kèo, hoặc máy đã tạo ra tên đó. Tên người tạo kèo thì không ai xóa được.
-- Dính tiền thì không xóa: phải giữ đúng ai trả, ai chia, ai chuyển, ai đã ghi khoản chi.
create function public.app_remove_member(p_trip_id uuid, p_device_id uuid, p_member_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_me member_devices%rowtype;
  v_target members%rowtype;
  v_creator uuid;
  v_reason text;
  v_row record;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  select * into v_me from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  select * into v_target from members where id = p_member_id and trip_id = p_trip_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;
  select creator_member_id into v_creator from trips where id = p_trip_id;
  if p_member_id = v_creator then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'reason', 'CREATOR');
  end if;
  if v_target.created_by_device_id is distinct from p_device_id then
    if v_me.member_id <> v_creator then
      return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
    end if;
    -- R12: máy lạ nhận tên người tạo rồi xóa "Linh" để lập "Linh" giả thì cũng phải đợi 24 giờ như khi đổi tài khoản.
    if v_me.claimed_via = 'claimed' and v_me.created_at > now() - interval '24 hours' then
      return jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'reason', 'NEW_DEVICE');
    end if;
  end if;

  v_reason := case
    when exists (select 1 from expenses e
                  where e.trip_id = p_trip_id and e.deleted_at is null
                    and (e.payer_member_id = p_member_id
                         or exists (select 1 from expense_shares s
                                     where s.expense_id = e.id and s.member_id = p_member_id)))
      then 'IN_EXPENSE'
    -- Kể cả lần chuyển đã hoàn tác: vẫn là lịch sử tiền giữa hai người.
    when exists (select 1 from payments
                  where trip_id = p_trip_id
                    and p_member_id in (from_member_id, to_member_id, recorded_by_member_id, voided_by_member_id))
      then 'PAYMENT'
    when exists (select 1 from expenses
                  where trip_id = p_trip_id
                    and p_member_id in (payer_member_id, created_by_member_id, updated_by_member_id, deleted_by_member_id))
      or exists (select 1 from trip_events
                  where trip_id = p_trip_id and actor_member_id = p_member_id and kind like 'expense\_%')
      then 'WROTE_EXPENSE'
    -- Tài khoản của ai thì chỉ người đó xóa được (R9, R12).
    when exists (select 1 from payout_accounts where trip_id = p_trip_id and member_id = p_member_id)
      then 'HAS_ACCOUNT'
  end;
  if v_reason is not null then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'reason', v_reason, 'name', v_target.display_name);
  end if;

  delete from expense_shares where trip_id = p_trip_id and member_id = p_member_id;  -- chỉ còn khoản đã xóa
  -- Dòng hoạt động cũ vẫn phải thấy được là ai làm (R12.3): giữ id trong payload, tên nằm ở event member_removed bên dưới.
  update trip_events
     set actor_member_id = null, payload = payload || jsonb_build_object('actorId', p_member_id)
   where trip_id = p_trip_id and actor_member_id = p_member_id;
  delete from members where id = p_member_id;  -- máy đang gắn, lượt chọn, mốc đã xem: xóa theo; việc được giao: để trống

  -- Dồn số thứ tự (đi lên nên không đụng unique) để xóa rồi thêm nhiều lần không vượt 20; thứ tự mọi người giữ nguyên.
  for v_row in select id from members
                where trip_id = p_trip_id and join_order > v_target.join_order order by join_order loop
    update members set join_order = join_order - 1 where id = v_row.id;
  end loop;

  insert into trip_events (trip_id, actor_member_id, kind, payload)
  values (p_trip_id, nullif(v_me.member_id, p_member_id), 'member_removed',
          jsonb_build_object('name', v_target.display_name, 'memberId', p_member_id));
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.app_remove_member(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.app_remove_member(uuid, uuid, uuid) to service_role;
