-- 0041 — Tự huỷ ngày nghỉ đã duyệt (S85). Người nghỉ huỷ được từng ngày của đơn đã duyệt từ hôm nay trở đi, có hiệu lực
-- ngay; Nhung, Linh huỷ giúp được (có lý do). Đơn không sửa ngày: huỷ bớt ngày thì đơn gốc thành đã huỷ, phần còn lại
-- thành đơn đã duyệt mới trỏ về đơn gốc (split_from), nên bảng công, lương, màn Lịch đọc đơn đã duyệt như cũ.
-- Thông báo kết quả đơn nghỉ gửi riêng cho người xin nghỉ.
-- Chỉ thêm cột, thêm hàm và thay thân hai trigger: bản code cũ vẫn chạy được với DB này.

alter table leave_requests add column split_from uuid references leave_requests(id);

create or replace function app.leave_guard() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
declare
  v_uid uuid := app.uid();
  v_priv boolean := current_user <> 'app_user';
  v_approver boolean;
begin
  if not v_priv and v_uid is null then
    raise exception 'Thiếu danh tính người thao tác.' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if not v_priv and (new.user_id is distinct from v_uid or not app.has_perm(new.branch_id, 'attendance.own')) then
      raise exception 'Không có quyền đăng ký nghỉ.' using errcode = '42501';
    end if;
    -- Gửi lại cùng mã (bấm hai lần): để ON CONFLICT bỏ qua, không báo trùng ngày với chính đơn đó
    if exists (select 1 from leave_requests where user_id = new.user_id and create_request_id = new.create_request_id) then
      return new;
    end if;
    -- Phần còn lại của đơn vừa huỷ bớt ngày (app.leave_cancel_days): giữ nguyên trạng thái đã duyệt, người duyệt
    if v_priv and new.split_from is not null then
      if not exists (select 1 from leave_requests l where l.id = new.split_from and l.status = 'cancelled'
                     and l.branch_id = new.branch_id and l.user_id = new.user_id
                     and new.from_date >= l.from_date and new.to_date <= l.to_date) then
        raise exception 'Đơn nghỉ gốc không hợp lệ.' using errcode = 'P0001';
      end if;
      return new;
    end if;
    new.split_from := null;
    if not exists (select 1 from staff_profiles where user_id = new.user_id and branch_id = new.branch_id) then
      raise exception 'Chưa có hồ sơ nhân viên. Báo Linh thêm ngày vào làm.' using errcode = 'P0001';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('payroll:' || new.branch_id::text, 0));
    perform app._require_open(new.branch_id, new.from_date);
    -- Hai đơn song song cùng người phải chờ nhau để kiểm trùng ngày
    perform pg_advisory_xact_lock(hashtextextended('leave:' || new.branch_id::text || new.user_id::text, 0));
    if exists (select 1 from leave_requests l where l.branch_id = new.branch_id and l.user_id = new.user_id
               and l.status in ('requested', 'approved')
               and l.from_date <= new.to_date and new.from_date <= l.to_date
               and (l.start_time is null or new.start_time is null
                    or (l.start_time < new.end_time and new.start_time < l.end_time))) then
      raise exception 'Đã có đơn nghỉ trùng thời gian.' using errcode = 'P0001';
    end if;
    new.status := 'requested';
    new.requested_at := now();
    new.decided_by := null; new.decided_at := null; new.decide_note := null;
    new.cancelled_by := null; new.cancelled_at := null;
    new.version := 1;
    -- Nhung, Linh đăng ký cho mình → duyệt luôn (Q27, có audit)
    if not v_priv and app.has_perm(new.branch_id, 'attendance.approve') then
      new.status := 'approved';
      new.decided_by := v_uid;
      new.decided_at := now();
    end if;
    return new;
  end if;

  -- UPDATE ------------------------------------------------------------
  if new.id <> old.id or new.branch_id <> old.branch_id or new.user_id <> old.user_id
     or new.from_date <> old.from_date or new.to_date <> old.to_date or new.reason <> old.reason
     or new.start_time is distinct from old.start_time or new.end_time is distinct from old.end_time
     or new.split_from is distinct from old.split_from
     or new.requested_at <> old.requested_at or new.create_request_id <> old.create_request_id then
    raise exception 'Đơn nghỉ không sửa được; huỷ rồi đăng ký lại.' using errcode = '42501';
  end if;
  new.decided_by := old.decided_by; new.decided_at := old.decided_at;
  new.cancelled_by := old.cancelled_by; new.cancelled_at := old.cancelled_at;
  if new.status = old.status then
    new.decide_note := old.decide_note;
    new.version := old.version;
    return new;
  end if;
  v_approver := v_priv or app.has_perm(old.branch_id, 'attendance.approve');

  if old.status = 'requested' and new.status in ('approved', 'rejected') then
    if not v_approver then
      raise exception 'Chỉ Nhung, Linh duyệt ngày nghỉ.' using errcode = '42501';
    end if;
    if new.status = 'rejected' and char_length(btrim(coalesce(new.decide_note, ''))) = 0 then
      raise exception 'Cần ghi lý do từ chối.' using errcode = 'P0001';
    end if;
    if new.status = 'approved' then
      perform pg_advisory_xact_lock(hashtextextended('payroll:' || old.branch_id::text, 0));
      perform app._require_open(old.branch_id, old.from_date);
    end if;
    new.decided_by := coalesce(v_uid, new.decided_by);
    new.decided_at := now();

  elsif old.status in ('requested', 'approved') and new.status = 'cancelled' then
    if old.status = 'requested' and not (v_approver or old.user_id = v_uid) then
      raise exception 'Chỉ người đăng ký hoặc Nhung, Linh huỷ được đơn nghỉ.' using errcode = '42501';
    end if;
    -- app.leave_cancel_days đã tự kiểm quyền, lý do, tháng khoá theo đúng ngày được huỷ
    if old.status = 'approved' and not v_priv then
      if not v_approver then
        raise exception 'Ngày nghỉ đã duyệt: huỷ bằng nút Không nghỉ nữa.' using errcode = '42501';
      end if;
      if char_length(btrim(coalesce(new.decide_note, ''))) = 0 then
        raise exception 'Cần ghi lý do huỷ ngày nghỉ đã duyệt.' using errcode = 'P0001';
      end if;
      perform pg_advisory_xact_lock(hashtextextended('payroll:' || old.branch_id::text, 0));
      perform app._require_open(old.branch_id, old.from_date);
    end if;
    new.cancelled_by := coalesce(v_uid, new.cancelled_by);
    new.cancelled_at := now();

  else
    raise exception 'Không đổi được trạng thái đơn nghỉ như vậy.' using errcode = 'P0001';
  end if;

  new.version := old.version + 1;
  return new;
end $$;

create or replace function app.leave_after() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_actor uuid := coalesce(app.uid(), new.decided_by, new.cancelled_by);
begin
  -- Phần còn lại của đơn huỷ bớt ngày: lịch sử nằm ở dòng leave.days_cancelled, không ghi như một lần duyệt mới
  if (tg_op = 'INSERT' and new.status = 'approved' and new.split_from is null) or (tg_op = 'UPDATE' and new.status <> old.status) then
    insert into audit_logs (actor_user_id, actor_label, branch_id, action, entity_type, entity_id, details)
    values (v_actor, case when v_actor is null then 'system' end, new.branch_id,
            case when v_actor = new.user_id then 'leave.self_' else 'leave.' end || new.status,
            'leave_request', new.id::text,
            jsonb_build_object('user', new.user_id, 'from', new.from_date, 'to', new.to_date, 'startTime', new.start_time, 'endTime', new.end_time, 'note', new.decide_note));
  end if;
  return null;
end $$;

-- Huỷ các ngày p_days của một đơn nghỉ đã duyệt. Trả số ngày nghỉ còn lại của đơn.
-- Người nghỉ: chỉ ngày từ hôm nay; nghỉ theo giờ thì trước giờ bắt đầu (huỷ sau là mất khoản trừ giờ, S55).
-- Nhung, Linh: mọi ngày của tháng chưa khoá lương, cần lý do khi huỷ cho người khác hoặc huỷ ngày, giờ đã qua.
create function app.leave_cancel_days(p_id uuid, p_version int, p_days date[], p_note text) returns int
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_uid uuid := app.uid();
  l leave_requests;
  v_mine boolean;
  v_approver boolean;
  v_today date;
  v_past boolean;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_days date[];
  v_left int;
  v_auto date[];
begin
  select * into l from leave_requests where id = p_id for update;
  if not found or v_uid is null or not app.has_branch(l.branch_id) then
    raise exception 'Không tìm thấy đơn nghỉ.' using errcode = '22P02';
  end if;
  v_mine := l.user_id = v_uid and app.has_perm(l.branch_id, 'attendance.own');
  v_approver := app.has_perm(l.branch_id, 'attendance.approve');
  if not (v_mine or v_approver) then
    raise exception 'Chỉ người nghỉ hoặc Nhung, Linh huỷ được ngày nghỉ.' using errcode = '42501';
  end if;
  if l.status <> 'approved' or l.version is distinct from p_version then
    raise exception 'Đơn nghỉ vừa được cập nhật. Tải lại trang.' using errcode = 'P0001';
  end if;
  select array_agg(distinct d order by d) into v_days from unnest(p_days) d where d is not null;
  if v_days is null then
    raise exception 'Chọn ngày không nghỉ nữa.' using errcode = 'P0001';
  end if;
  if v_days[1] < l.from_date or v_days[cardinality(v_days)] > l.to_date then
    raise exception 'Có ngày không nằm trong đơn nghỉ.' using errcode = 'P0001';
  end if;

  v_today := app.branch_today(l.branch_id);
  v_past := v_days[1] < v_today
    or (l.start_time is not null and now() >= (l.from_date + l.start_time) at time zone app.branch_tz(l.branch_id));
  if v_past and not v_approver then
    raise exception '%', case when l.start_time is null then 'Ngày nghỉ đã qua không huỷ được. Báo Nhung hoặc Linh.'
                              else 'Đã tới giờ nghỉ, không tự huỷ được. Báo Nhung hoặc Linh.' end
      using errcode = '42501';
  end if;
  if v_note is null and (v_past or not v_mine) then
    raise exception 'Cần ghi lý do huỷ ngày nghỉ đã duyệt.' using errcode = 'P0001';
  end if;

  -- Khoá dòng công trước khoá lương, cùng thứ tự với lúc vào ca
  perform 1 from attendance_days where branch_id = l.branch_id and user_id = l.user_id and work_date = any(v_days)
  order by work_date for update;
  perform app._require_open(l.branch_id, v_days[1]);

  update leave_requests set status = 'cancelled', cancelled_by = v_uid, decide_note = coalesce(v_note, decide_note)
  where id = l.id;
  -- Phần còn lại: mỗi đoạn ngày liền nhau một đơn
  insert into leave_requests (branch_id, user_id, from_date, to_date, reason, status, requested_at, decided_by,
                              decided_at, decide_note, create_request_id, split_from)
  select l.branch_id, l.user_id, min(d), max(d), l.reason, 'approved', l.requested_at, l.decided_by, l.decided_at,
         l.decide_note, gen_random_uuid(), l.id
  from (select g::date as d, g::date - (row_number() over (order by g))::int as grp
        from generate_series(l.from_date, l.to_date, interval '1 day') g
        where g::date <> all (v_days)) x
  group by grp;
  v_left := (l.to_date - l.from_date + 1) - cardinality(v_days);

  insert into audit_logs (actor_user_id, branch_id, action, entity_type, entity_id, details)
  values (v_uid, l.branch_id, 'leave.days_cancelled', 'leave_request', l.id::text,
          jsonb_build_object('user', l.user_id, 'days', to_jsonb(v_days), 'left', v_left, 'note', v_note));

  -- Đã vào ca có ảnh trong ngày nghỉ rồi mới huỷ: công tự duyệt như ngày thường (S60)
  if l.start_time is null then
    with done as (
      update attendance_days a set status = 'worked', decided_by = l.user_id, decided_at = now(), auto_approved = true
      where a.branch_id = l.branch_id and a.user_id = l.user_id and a.work_date = any(v_days)
        and a.check_in_at is not null and a.status is null
        and exists (select 1 from attendance_photos p where p.attendance_day_id = a.id)
        and not exists (select 1 from shop_closed_days c where c.branch_id = a.branch_id
                        and c.closed_date = a.work_date and c.removed_at is null)
      returning a.work_date)
    select array_agg(work_date) into v_auto from done;
    if v_auto is not null then
      insert into audit_logs (actor_user_id, branch_id, action, entity_type, entity_id, details)
      select v_uid, l.branch_id, 'attendance.auto_approved', 'user', l.user_id::text,
             jsonb_build_object('date', d, 'after', 'worked', 'photo', true, 'leaveCancelled', l.id)
      from unnest(v_auto) d;
    end if;
  end if;
  return v_left;
end $$;
grant execute on function app.leave_cancel_days(uuid, int, date[], text) to app_user;

-- Báo riêng cho người xin nghỉ: đơn được duyệt, bị từ chối, hoặc Nhung, Linh huỷ giúp.
create function app.emit_leave_result(p_leave uuid, p_title text, p_body text, p_push_body text) returns uuid
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_uid uuid := app.uid();
  l leave_requests;
  v_event uuid;
  v_recipient uuid;
begin
  select * into l from leave_requests where id = p_leave;
  if not found or v_uid is null or not app.has_perm(l.branch_id, 'attendance.approve') then
    raise exception 'Không có quyền báo kết quả đơn nghỉ.' using errcode = '42501';
  end if;
  if l.user_id = v_uid then return null; end if;
  insert into notification_events (branch_id, type, actor_user_id, entity_type, entity_id, push_title, push_body, url)
  values (l.branch_id, 'leave.result', v_uid, 'leave_request', l.id, 'LINDY OS', p_push_body, '/lich/cham-cong')
  returning id into v_event;
  insert into notification_recipients (event_id, user_id, branch_id, type, title, body, url)
  select v_event, u.id, l.branch_id, 'leave.result', p_title, p_body, '/lich/cham-cong'
  from users u
  where u.id = l.user_id and u.is_active
    and exists (select 1 from user_branch_roles r where r.user_id = u.id and r.branch_id = l.branch_id
                and r.revoked_at is null)
    and coalesce((select np.enabled from notification_preferences np
                  where np.user_id = u.id and np.type = 'leave.result'), true)
  returning id into v_recipient;
  if v_recipient is null then return v_event; end if;
  insert into notification_deliveries (recipient_id, subscription_id)
  select v_recipient, ps.id from push_subscriptions ps where ps.user_id = l.user_id and ps.disabled_at is null;
  perform pg_notify('lindy_events', json_build_object(
    'kind', 'notifications', 'branchId', l.branch_id, 'userIds', array[l.user_id])::text);
  perform pg_notify('lindy_push', '');
  return v_event;
end $$;
grant execute on function app.emit_leave_result(uuid, text, text, text) to app_user;
