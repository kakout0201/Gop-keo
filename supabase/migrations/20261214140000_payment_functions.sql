-- Slice 05 — tài khoản nhận tiền và trả tiền (04-contracts §3.5, §3.6), theo quy ước D10: security invoker,
-- search_path = public, chỉ service_role được EXECUTE, khóa advisory theo kèo đầu hàm, kiểm lại điều kiện trạng thái
-- trong hàm, trả jsonb { ok, code?, ... }. Không ghi số TK, tên chủ TK vào trip_events (PRD R12c).

-- R12a: máy gắn vào tên có sẵn ('claimed') phải đợi 24 giờ (theo now() của DB) mới lưu/xóa được TK.
-- Trả null nếu được làm, ngược lại jsonb lỗi.
create or replace function public.app_payout_guard(p_trip_id uuid, p_device_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_link member_devices%rowtype;
begin
  select * into v_link from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  if v_link.member_id is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  if v_link.claimed_via = 'claimed' and v_link.created_at > now() - interval '24 hours' then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'reason', 'NEW_DEVICE_COOLDOWN',
                              'allowedAt', v_link.created_at + interval '24 hours');
  end if;
  return null;
end $$;

create or replace function public.app_save_payout_account(
  p_trip_id uuid,
  p_device_id uuid,
  p_bank_bin text,
  p_bank_name text,
  p_account_number text,
  p_account_name text
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_guard jsonb;
  v_link member_devices%rowtype;
  v_is_change boolean;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  v_guard := app_payout_guard(p_trip_id, p_device_id);
  if v_guard is not null then
    return v_guard;
  end if;
  select * into v_link from member_devices where trip_id = p_trip_id and device_id = p_device_id;

  -- Đã từng lưu (kể cả đã xóa sau đó) → lần này là "đổi" (R12.2a).
  v_is_change := exists (
    select 1 from trip_events
     where trip_id = p_trip_id and kind = 'account_saved' and actor_member_id = v_link.member_id);

  insert into payout_accounts (member_id, trip_id, bank_bin, account_number, account_name, changed_at,
                               saved_by_device_id, saved_from_claimed_device)
  values (v_link.member_id, p_trip_id, p_bank_bin, p_account_number, p_account_name,
          case when v_is_change then now() end, p_device_id, v_link.claimed_via = 'claimed')
  on conflict (member_id) do update
    set bank_bin = excluded.bank_bin,
        account_number = excluded.account_number,
        account_name = excluded.account_name,
        changed_at = excluded.changed_at,
        saved_by_device_id = excluded.saved_by_device_id,
        saved_from_claimed_device = excluded.saved_from_claimed_device;

  insert into trip_events (trip_id, actor_member_id, kind, payload)
  values (p_trip_id, v_link.member_id, 'account_saved',
          jsonb_build_object('bankBin', p_bank_bin, 'bankName', p_bank_name, 'isChange', v_is_change));

  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_delete_payout_account(p_trip_id uuid, p_device_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_guard jsonb;
  v_member uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  v_guard := app_payout_guard(p_trip_id, p_device_id);
  if v_guard is not null then
    return v_guard;
  end if;
  select member_id into v_member from member_devices where trip_id = p_trip_id and device_id = p_device_id;

  delete from payout_accounts where trip_id = p_trip_id and member_id = v_member;
  if found then
    insert into trip_events (trip_id, actor_member_id, kind, payload)
    values (p_trip_id, v_member, 'account_deleted', '{}'::jsonb);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Ghi một lần chuyển (markSent: from = tôi, method 'sent'; markReceived: to = tôi, method 'received').
-- Số tiền do server tính từ kế hoạch ở money_version p_expected_money_version; version khác → STALE
-- (hai lệnh song song cho cùng dòng: lệnh sau thấy version đã tăng, I-27).
create or replace function public.app_mark_sent(
  p_trip_id uuid,
  p_device_id uuid,
  p_from_id uuid,
  p_to_id uuid,
  p_amount_vnd bigint,
  p_method text,
  p_expected_money_version bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_version bigint;
  v_payment_id uuid := gen_random_uuid();
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  select member_id into v_member from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  if v_member is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;

  if p_from_id = p_to_id
     or (select count(*) from members where trip_id = p_trip_id and id in (p_from_id, p_to_id)) <> 2 then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;

  if p_method not in ('sent', 'received')
     or (p_method = 'sent' and v_member <> p_from_id)
     or (p_method = 'received' and v_member <> p_to_id) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;

  if p_amount_vnd is null or p_amount_vnd < 1 then
    return jsonb_build_object('ok', false, 'code', 'NOTHING_TO_PAY');
  end if;

  select money_version into v_version from trips where id = p_trip_id;
  if v_version is distinct from p_expected_money_version then
    return jsonb_build_object('ok', false, 'code', 'STALE');
  end if;

  insert into payments (id, trip_id, from_member_id, to_member_id, amount_vnd, method, recorded_by_member_id)
  values (v_payment_id, p_trip_id, p_from_id, p_to_id, p_amount_vnd, p_method, v_member);

  insert into trip_events (trip_id, actor_member_id, kind, payload)
  values (p_trip_id, v_member, 'payment_recorded',
          jsonb_build_object('paymentId', v_payment_id, 'fromId', p_from_id, 'toId', p_to_id,
                             'amountVnd', p_amount_vnd, 'method', p_method));

  update trips set money_version = money_version + 1 where id = p_trip_id;

  return jsonb_build_object('ok', true, 'payment_id', v_payment_id);
end $$;

-- Hoàn tác lần chuyển do chính tôi ghi (void_reason 'undo'). Đã hủy rồi → ok (idempotent).
create or replace function public.app_void_payment(p_trip_id uuid, p_device_id uuid, p_payment_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member uuid;
  v_payment payments%rowtype;
begin
  perform pg_advisory_xact_lock(hashtext(p_trip_id::text));

  select member_id into v_member from member_devices where trip_id = p_trip_id and device_id = p_device_id;
  if v_member is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;

  select * into v_payment from payments where id = p_payment_id and trip_id = p_trip_id;
  if v_payment.id is null then
    return jsonb_build_object('ok', false, 'code', 'TRIP_NOT_FOUND');
  end if;
  if v_payment.recorded_by_member_id <> v_member then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  if v_payment.voided_at is not null then
    return jsonb_build_object('ok', true);
  end if;

  update payments
     set voided_at = now(), voided_by_member_id = v_member, void_reason = 'undo'
   where id = p_payment_id;

  insert into trip_events (trip_id, actor_member_id, kind, payload)
  values (p_trip_id, v_member, 'payment_voided',
          jsonb_build_object('paymentId', v_payment.id, 'fromId', v_payment.from_member_id,
                             'toId', v_payment.to_member_id, 'amountVnd', v_payment.amount_vnd,
                             'method', v_payment.method));

  update trips set money_version = money_version + 1 where id = p_trip_id;

  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.app_payout_guard(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.app_save_payout_account(uuid, uuid, text, text, text, text)
  from public, anon, authenticated;
revoke execute on function public.app_delete_payout_account(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.app_mark_sent(uuid, uuid, uuid, uuid, bigint, text, bigint)
  from public, anon, authenticated;
revoke execute on function public.app_void_payment(uuid, uuid, uuid) from public, anon, authenticated;

grant execute on function public.app_payout_guard(uuid, uuid) to service_role;
grant execute on function public.app_save_payout_account(uuid, uuid, text, text, text, text) to service_role;
grant execute on function public.app_delete_payout_account(uuid, uuid) to service_role;
grant execute on function public.app_mark_sent(uuid, uuid, uuid, uuid, bigint, text, bigint)
  to service_role;
grant execute on function public.app_void_payment(uuid, uuid, uuid) to service_role;
