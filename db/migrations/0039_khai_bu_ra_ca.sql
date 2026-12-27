-- 0039 — S76, S77 (anh duyệt 28/12/2026). Brief, kế hoạch: docs/vibe/hom-nay-cua-tho/.
-- 1. Quên bấm Ra ca thì hôm sau tự khai giờ. Giờ khai để cột riêng, giờ máy chủ (check_out_at) không bị sửa.
-- 2. Người không phải chấm công (Linh): ngày không vào ca tính là đi làm, không treo chờ duyệt, không chặn khoá lương.
-- Chỉ thêm cột, thêm hàm và thay thân app.attendance_grid (cùng chữ ký): bản code cũ vẫn chạy được với DB này.

alter table attendance_days
  add column declared_out_at timestamptz,   -- giờ ra ca do chính người đó khai lại
  add column declared_at timestamptz,       -- lúc khai
  add constraint attendance_days_declared_check check (
    (declared_out_at is null) = (declared_at is null)
    and (declared_out_at is null
         or (check_in_at is not null and check_out_at is null and declared_out_at > check_in_at)));

-- Khai giờ ra ca của chính mình cho một ngày đã qua. Khai lại được tới khi tháng khoá lương; mỗi lần có lịch sử.
create function app.attendance_declare_out(p_branch uuid, p_date date, p_time time) returns uuid
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_uid uuid := app.uid();
  v_row attendance_days;
  v_at timestamptz;
begin
  if v_uid is null or not app.has_perm(p_branch, 'attendance.own') then
    raise exception 'Không có quyền chấm công.' using errcode = '42501';
  end if;
  if p_date is null or p_time is null then
    raise exception 'Chọn giờ ra ca.' using errcode = 'P0001';
  end if;
  if p_date >= app.branch_today(p_branch) then
    raise exception 'Hôm nay thì bấm Ra ca. Khai bù chỉ cho ngày đã qua.' using errcode = 'P0001';
  end if;
  perform app._require_open(p_branch, p_date);
  select * into v_row from attendance_days
  where branch_id = p_branch and user_id = v_uid and work_date = p_date for update;
  if not found or v_row.check_in_at is null then
    raise exception 'Ngày này chưa vào ca, không khai giờ ra được.' using errcode = 'P0001';
  end if;
  if v_row.check_out_at is not null then
    raise exception 'Ngày này đã có giờ ra ca.' using errcode = 'P0001';
  end if;
  v_at := (p_date + p_time) at time zone app.branch_tz(p_branch);
  if v_at <= v_row.check_in_at then
    raise exception 'Giờ ra ca phải sau giờ vào ca.' using errcode = 'P0001';
  end if;
  update attendance_days set declared_out_at = v_at, declared_at = now() where id = v_row.id;
  insert into audit_logs (actor_user_id, branch_id, action, entity_type, entity_id, details)
  values (v_uid, p_branch, 'attendance.out_declared', 'user', v_uid::text,
          jsonb_build_object('date', p_date, 'before', v_row.declared_out_at, 'after', v_at));
  return v_row.id;
end $$;
grant execute on function app.attendance_declare_out(uuid, date, time) to app_user;

-- ---------------------------------------------------------------- Không phải chấm công

alter table staff_profiles add column attendance_exempt boolean not null default false;

-- Quyết định của chủ: Linh (vai trò Chủ) không chấm công
update staff_profiles sp set attendance_exempt = true
where exists (select 1 from user_branch_roles ubr join roles r on r.id = ubr.role_id
              where ubr.user_id = sp.user_id and ubr.branch_id = sp.branch_id and ubr.revoked_at is null
                and r.code = 'owner');

create function app.staff_attendance_exempt(p_branch uuid, p_user uuid, p_exempt boolean) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_uid uuid := app.uid();
  v_old boolean;
begin
  if v_uid is null or not app.has_perm(p_branch, 'payroll.edit') then
    raise exception 'Chỉ chủ quán sửa hồ sơ nhân viên.' using errcode = '42501';
  end if;
  select attendance_exempt into v_old from staff_profiles
  where user_id = p_user and branch_id = p_branch for update;
  if not found then
    raise exception 'Lưu hồ sơ nhân viên trước.' using errcode = 'P0001';
  end if;
  if p_exempt is null or p_exempt = v_old then
    return;
  end if;
  update staff_profiles set attendance_exempt = p_exempt, updated_by = v_uid, updated_at = now()
  where user_id = p_user and branch_id = p_branch;
  insert into audit_logs (actor_user_id, branch_id, action, entity_type, entity_id, details)
  values (v_uid, p_branch, 'staff.attendance_exempt', 'user', p_user::text,
          jsonb_build_object('before', v_old, 'after', p_exempt));
end $$;
grant execute on function app.staff_attendance_exempt(uuid, uuid, boolean) to app_user;

-- Như bản 0033, thêm một nhánh: người không phải chấm công thì ngày chưa quyết là 'worked' thay 'pending'.
-- Công thức lương (app._payroll_rows) chỉ coi out, leave, unexcused là vắng nên tiền lương không đổi.
create or replace function app.attendance_grid(p_branch uuid, p_from date, p_to date)
returns table (user_id uuid, work_date date, status text, check_in_at timestamptz, check_out_at timestamptz,
               note text, decided_status text, leave_id uuid, closed_reason text)
language sql stable set search_path = pg_catalog, public as $$
  with t as (select app.branch_today(p_branch) as today),
  days as (
    select sp.user_id, sp.start_date, sp.end_date, sp.attendance_exempt, g::date as d
    from staff_profiles sp cross join generate_series(p_from, p_to, interval '1 day') g
    where sp.branch_id = p_branch)
  select x.user_id, x.d,
    case when x.d < x.start_date or (x.end_date is not null and x.d > x.end_date) then 'out'
         when c.id is not null then 'closed'
         when a.status is not null then a.status
         when l.id is not null then 'leave'
         when x.d > (select today from t) then 'future'
         when x.attendance_exempt then 'worked'
         else 'pending' end,
    a.check_in_at, a.check_out_at, a.note, a.status, l.id, c.reason
  from days x
  left join shop_closed_days c on c.branch_id = p_branch and c.closed_date = x.d and c.removed_at is null
  left join attendance_days a on a.branch_id = p_branch and a.user_id = x.user_id and a.work_date = x.d
  left join lateral (select lr.id from leave_requests lr
                     where lr.branch_id = p_branch and lr.user_id = x.user_id and lr.status = 'approved'
                       and lr.start_time is null and x.d between lr.from_date and lr.to_date
                     limit 1) l on true
  order by x.user_id, x.d
$$;
