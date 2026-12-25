-- US-38: số liệu cho trang /quan-ly của chủ dự án. Chỉ đọc. Không trả số tiền, tài khoản, nội dung khoản chi, id hay link kèo.
-- Quyền xem (mã quản trị) kiểm ở lib/admin.ts, trước khi gọi hàm này.
create function public.app_admin_overview()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with t as (
    select id, title, created_by_device_id, created_at,
           title ilike 'test%' as is_test,  -- kèo thử: vẫn liệt kê, không tính vào tổng
           status = 'closed' as closed,
           exists (select 1 from expenses e where e.trip_id = trips.id and e.deleted_at is null) as with_expense,
           exists (select 1 from payments p where p.trip_id = trips.id and p.voided_at is null) as with_payment
      from trips
  ),
  week as (select date_trunc('week', now() at time zone 'Asia/Ho_Chi_Minh') as this_week)
  select jsonb_build_object(
    'ok', true,
    'totals', (
      select jsonb_build_object(
        'trips', count(*),
        'closed', count(*) filter (where closed),
        'withExpense', count(*) filter (where with_expense),
        'withPayment', count(*) filter (where with_payment),
        'returningCreators', (select count(*) from (
          select 1 from t where not is_test group by created_by_device_id having count(*) > 1) r),
        'testTrips', (select count(*) from t where is_test))
      from t where not is_test),
    'weeks', (
      select jsonb_agg(jsonb_build_object(
               'start', to_char(w, 'DD/MM'),
               'trips', (select count(*) from t where not is_test
                          and date_trunc('week', created_at at time zone 'Asia/Ho_Chi_Minh') = w))
             order by w desc)
        from week, generate_series(this_week - interval '7 weeks', this_week, interval '1 week') w),
    'trips', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'title', x.title,
               'isTest', x.is_test,
               'createdOn', to_char(x.created_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY'),
               'stage', case when x.with_payment then 'payment' when x.with_expense then 'expense'
                             when x.closed then 'closed' else 'voting' end,
               'members', (
                 select jsonb_agg(jsonb_build_object(
                          'name', m.display_name,
                          'devices', (select count(*) from member_devices d where d.member_id = m.id))
                        order by m.join_order)
                   from members m where m.trip_id = x.id))
             order by x.created_at desc, x.id), '[]'::jsonb)
        from (select * from t order by created_at desc, id limit 100) x)
  );
$$;

revoke execute on function public.app_admin_overview() from public, anon, authenticated;
grant execute on function public.app_admin_overview() to service_role;
