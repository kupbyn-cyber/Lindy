-- 0041 — Mở rộng tối ưu luật đọc RLS (như 0038_rls_nhanh.sql) cho 18 bảng nóng còn lại và thêm 2 index phủ.
-- Mọi hàm kiểm quyền được tính một lần cho cả câu truy vấn (InitPlan) thay vì gọi theo từng dòng.
-- KHÔNG đổi ai thấy gì (mọi quyền giữ nguyên 100%), KHÔNG đổi dữ liệu, KHÔNG dùng pg_trgm hay CONCURRENTLY.

-- Cơ sở mà người đang thao tác có ít nhất một quyền trong p_perms (cùng điều kiện với app.has_perm)
create function app.branches_with_any(p_perms text[]) returns setof uuid
language sql stable security definer set search_path = pg_catalog, public as $$
  select distinct ubr.branch_id
  from user_branch_roles ubr
  join users u on u.id = ubr.user_id
  join role_permissions rp on rp.role_id = ubr.role_id
  where ubr.user_id = app.uid()
    and ubr.revoked_at is null
    and u.is_active
    and rp.permission_code = any(p_perms)
$$;

grant execute on function app.branches_with_any(text[]) to app_user;

-- Lịch hẹn & cọc
alter policy appt_read on appointments using (
  branch_id in (select app.branches_with('appointments.read_branch')));
alter policy deposits_read on appointment_deposits using (
  branch_id in (select app.branches_with('appointments.read_branch')));

-- Nhân viên, chấm công, ảnh vào ca, đơn nghỉ (của mình; người duyệt công / xem lương toàn quán thấy cả cơ sở)
alter policy staff_profiles_read on staff_profiles using (
  branch_id in (select app.branches_with_any(array['attendance.approve', 'payroll.read_all_branch']))
  or (user_id = (select app.uid()) and branch_id in (select app.my_branches())));
alter policy attendance_read on attendance_days using (
  branch_id in (select app.branches_with_any(array['attendance.approve', 'payroll.read_all_branch']))
  or (user_id = (select app.uid()) and branch_id in (select app.my_branches())));
alter policy attendance_photos_read on attendance_photos using (
  branch_id in (select app.branches_with_any(array['attendance.approve', 'payroll.read_all_branch']))
  or (user_id = (select app.uid()) and branch_id in (select app.my_branches())));
alter policy leave_read on leave_requests using (
  branch_id in (select app.branches_with_any(array['attendance.approve', 'payroll.read_all_branch']))
  or (user_id = (select app.uid()) and branch_id in (select app.my_branches())));

-- Chính sách lương: chỉ mình hoặc payroll.read_all_branch (KHÔNG có attendance.approve)
alter policy staff_policy_read on staff_policy_versions using (
  branch_id in (select app.branches_with('payroll.read_all_branch'))
  or (user_id = (select app.uid()) and branch_id in (select app.my_branches())));

-- Bảng lương: mình phải có payroll.read_own; toàn cơ sở (và dòng staff_user_id null) cần payroll.read_all_branch
alter policy payroll_rev_read on payroll_revenue_entries using (
  branch_id in (select app.branches_with('payroll.read_all_branch'))
  or (staff_user_id = (select app.uid()) and branch_id in (select app.branches_with('payroll.read_own'))));
alter policy payroll_adjustments_read on payroll_adjustments using (
  branch_id in (select app.branches_with('payroll.read_all_branch'))
  or (user_id = (select app.uid()) and branch_id in (select app.branches_with('payroll.read_own'))));
alter policy payroll_lines_read on payroll_lines using (
  branch_id in (select app.branches_with('payroll.read_all_branch'))
  or (user_id = (select app.uid()) and branch_id in (select app.branches_with('payroll.read_own'))));
alter policy payroll_payouts_read on payroll_payouts using (
  branch_id in (select app.branches_with('payroll.read_all_branch'))
  or (user_id = (select app.uid()) and branch_id in (select app.branches_with('payroll.read_own'))));

-- Tạm ứng (của mình hoặc 3 quyền đọc cả cơ sở)
alter policy advances_read on employee_advances using (
  branch_id in (select app.branches_with_any(array['advance.approve', 'cashbook.manage', 'payroll.read_all_branch']))
  or (user_id = (select app.uid()) and branch_id in (select app.my_branches())));

-- Phiếu chi (người đề nghị hoặc 4 quyền đọc cả cơ sở)
alter policy expenses_read on expense_requests using (
  branch_id in (select app.branches_with_any(array[
    'expense.approve_within_limit', 'expense.approve_above_limit', 'cashbook.manage', 'review_queue.read']))
  or (requested_by = (select app.uid()) and branch_id in (select app.my_branches())));

-- Sổ tiền: chỉ người có money_accounts.read_balance
alter policy vouchers_read on cash_vouchers using (
  branch_id in (select app.branches_with('money_accounts.read_balance')));
alter policy transfers_read on cash_transfers using (
  branch_id in (select app.branches_with('money_accounts.read_balance')));
alter policy reconciliations_read on money_ledger_reconciliations using (
  branch_id in (select app.branches_with('money_accounts.read_balance')));
alter policy day_closes_read on cash_day_closes using (
  branch_id in (select app.branches_with('money_accounts.read_balance')));

-- Thông báo người nhận
alter policy recipients_user_read on notification_recipients using (
  user_id = (select app.uid()) and branch_id in (select app.my_branches()));

-- Index phủ cho totals() (Index-Only Scan theo branch_id, service_date, kèm id)
create index orders_confirmed_date_idx
  on orders(branch_id, service_date)
  include (id, net_amount, gross_amount, discount_amount)
  where status = 'confirmed';

-- Index phủ cho lateral lookup nghỉ cả ngày đã duyệt trong app.attendance_grid()
create index leave_requests_approved_full_idx
  on leave_requests(branch_id, user_id, from_date, to_date)
  include (id)
  where status = 'approved' and start_time is null;
