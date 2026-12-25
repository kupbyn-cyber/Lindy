-- 0038 — S66: tăng tốc Tổng quan (anh Đức duyệt 25/12/2026). Kế hoạch: docs/vibe/tang-toc-tong-quan/plan.md.
-- Luật đọc của đơn, khoản thu, phiếu hoàn, phần chia thợ, sổ tiền gọi hàm kiểm quyền cho TỪNG DÒNG: khoảng 870 đơn thì
-- một lần mở Tổng quan gọi hơn 8.000 lượt hàm, càng nhiều đơn càng chậm. Viết lại để quyền được tính một lần cho cả
-- câu truy vấn rồi so cột. KHÔNG đổi ai thấy gì (K09, Q17), không đổi dữ liệu; luật ghi (insert, update) giữ nguyên.

-- Cơ sở mà người đang thao tác có quyền p_perm (cùng điều kiện với app.has_perm)
create function app.branches_with(p_perm text) returns setof uuid
language sql stable security definer set search_path = pg_catalog, public as $$
  select distinct ubr.branch_id
  from user_branch_roles ubr
  join users u on u.id = ubr.user_id
  join role_permissions rp on rp.role_id = ubr.role_id
  where ubr.user_id = app.uid()
    and ubr.revoked_at is null
    and u.is_active
    and rp.permission_code = p_perm
$$;

-- Cơ sở của người đang thao tác (cùng điều kiện với app.has_branch)
create function app.my_branches() returns setof uuid
language sql stable security definer set search_path = pg_catalog, public as $$
  select distinct ubr.branch_id
  from user_branch_roles ubr
  join users u on u.id = ubr.user_id
  where ubr.user_id = app.uid()
    and ubr.revoked_at is null
    and u.is_active
$$;

grant execute on function app.branches_with(text), app.my_branches() to app_user;

-- K09: Linh, Nhung (order.read_all) thấy mọi đơn; thợ thấy đơn mình tạo và đơn có phần mình làm
alter policy orders_read on orders using (
  branch_id in (select app.branches_with('order.read_all'))
  or (branch_id in (select app.my_branches())
      and (created_by = (select app.uid()) or app.order_has_staff(id, content_rev))));

-- Bảng con có sẵn branch_id: người thấy mọi đơn không phải hỏi lại từng đơn
alter policy payments_read on payments using (
  branch_id in (select app.branches_with('order.read_all')) or app.order_visible(order_id));
alter policy refunds_read on order_refunds using (
  branch_id in (select app.branches_with('order.read_all')) or app.order_visible(order_id));
alter policy tickets_read on order_service_tickets using (
  branch_id in (select app.branches_with('order.read_all')) or app.order_visible(order_id));

-- Bảng con không có branch_id: thấy dòng khi thấy đơn (luật orders_read ở trên áp cho câu con này)
alter policy order_items_read on order_items using (
  exists (select 1 from orders o where o.id = order_items.order_id));
alter policy order_discounts_read on order_discounts using (
  exists (select 1 from orders o where o.id = order_discounts.order_id));
alter policy order_alloc_read on order_staff_allocations using (
  exists (select 1 from orders o where o.id = order_staff_allocations.order_id));
alter policy refund_alloc_read on order_refund_allocations using (
  exists (select 1 from orders o where o.id = order_refund_allocations.order_id));

-- Q17: mỗi cơ sở chỉ vài tài khoản tiền nên hỏi quyền theo tài khoản, không theo từng bút toán
alter policy money_ledger_read on money_ledger_entries using (
  money_account_id in (select m.id from money_accounts m where app.can_view_account(m.id)));
