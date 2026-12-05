-- Slice 02a — hàm SQL hạ tầng (kiến trúc D8, D10).
-- Quy ước mọi hàm app_*: security invoker, search_path = public, chỉ service_role được EXECUTE,
-- khóa advisory đầu hàm, kiểm lại điều kiện trạng thái bên trong hàm, trả jsonb { ok, code?, ... }.

-- Postgres mặc định cấp EXECUTE cho PUBLIC trên mọi hàm mới. Gỡ cho các hàm đã có (trigger của init)
-- và cho mọi hàm tạo sau này trong schema public, để anon/authenticated không gọi được hàm nào (I-29).
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- Đếm + chèn một lần gọi có giới hạn tần suất. p_windows: [{ "seconds": 3600, "max": 10 }, ...].
-- Vượt bất kỳ cửa sổ nào → { ok: false, code: 'RATE_LIMITED', retry_after_sec }. Không vượt → chèn 1 dòng.
create or replace function public.app_rate_limit_hit(p_bucket text, p_key_hash bytea, p_windows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_window jsonb;
  v_count int;
begin
  perform pg_advisory_xact_lock(hashtext(p_bucket || ':' || encode(p_key_hash, 'hex')));

  for v_window in select * from jsonb_array_elements(p_windows) loop
    select count(*) into v_count
      from rate_limit_hits
     where bucket = p_bucket
       and key_hash = p_key_hash
       and created_at > now() - make_interval(secs => (v_window->>'seconds')::int);
    if v_count >= (v_window->>'max')::int then
      return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED',
                                'retry_after_sec', (v_window->>'seconds')::int);
    end if;
  end loop;

  insert into rate_limit_hits (bucket, key_hash) values (p_bucket, p_key_hash);

  -- Dọn dòng cũ hơn 7 ngày của cùng bucket, tối đa 500 dòng mỗi lần.
  delete from rate_limit_hits
   where id in (select id from rate_limit_hits
                 where bucket = p_bucket and created_at < now() - interval '7 days'
                 limit 500);

  return jsonb_build_object('ok', true);
end $$;

-- Tạo thiết bị mới (cookie gk_device). Kiểm giới hạn 'create_device:ip' trong cùng giao dịch.
create or replace function public.app_create_device(p_token_hash bytea, p_ip_key_hash bytea, p_windows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_limit jsonb;
  v_id uuid;
begin
  if octet_length(p_token_hash) <> 32 then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION');
  end if;

  v_limit := app_rate_limit_hit('create_device:ip', p_ip_key_hash, p_windows);
  if not (v_limit->>'ok')::boolean then
    return v_limit;
  end if;

  insert into devices (token_hash) values (p_token_hash) returning id into v_id;
  return jsonb_build_object('ok', true, 'device_id', v_id);
end $$;

revoke execute on function public.app_rate_limit_hit(text, bytea, jsonb) from public, anon, authenticated;
revoke execute on function public.app_create_device(bytea, bytea, jsonb) from public, anon, authenticated;
grant execute on function public.app_rate_limit_hit(text, bytea, jsonb) to service_role;
grant execute on function public.app_create_device(bytea, bytea, jsonb) to service_role;
