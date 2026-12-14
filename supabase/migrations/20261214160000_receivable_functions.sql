-- Slice 06 — phía người được nợ (04-contracts §3.6, PRD R6, US-19, US-21), theo quy ước D10.
-- markReceived dùng lại app_mark_sent (slice 05) với p_method = 'received' (hàm đó đã kiểm người gọi = người nhận
-- và money_version). Ở đây chỉ thêm app_dispute_payment.

-- "Chưa nhận được": chỉ người nhận của lần chuyển method 'sent' chưa hủy. Đã hủy (bất kể lý do) → ok.
create or replace function public.app_dispute_payment(p_trip_id uuid, p_device_id uuid, p_payment_id uuid)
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
  if v_payment.to_member_id <> v_member or v_payment.method <> 'sent' then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  if v_payment.voided_at is not null then
    return jsonb_build_object('ok', true);
  end if;

  update payments
     set voided_at = now(), voided_by_member_id = v_member, void_reason = 'disputed'
   where id = p_payment_id;

  insert into trip_events (trip_id, actor_member_id, kind, payload)
  values (p_trip_id, v_member, 'payment_disputed',
          jsonb_build_object('paymentId', v_payment.id, 'fromId', v_payment.from_member_id,
                             'toId', v_payment.to_member_id, 'amountVnd', v_payment.amount_vnd,
                             'method', v_payment.method, 'markedAt', v_payment.created_at));

  update trips set money_version = money_version + 1 where id = p_trip_id;

  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.app_dispute_payment(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.app_dispute_payment(uuid, uuid, uuid) to service_role;
