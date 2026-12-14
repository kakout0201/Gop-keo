-- Bước 17 (security-auditor LOW): hàm trigger chưa đặt search_path. Không phải security definer nên rủi ro thấp,
-- nhưng cố định search_path để thống nhất với các hàm app_* (kiến trúc D10). Không đổi logic.
alter function public.check_expense_shares_sum() set search_path = public;
alter function public.check_expense_amount_change() set search_path = public;
alter function public.touch_updated_at() set search_path = public;
