-- 0040 — S84 (anh duyệt 28/12/2026). File sao lưu Linh tải về còn kèm token_hash của trạm in bill, trái S65.
-- Chỉ thay thân app.backup_dump (cùng chữ ký), không đổi bảng, không đụng dữ liệu. Khôi phục từ file mới thì trạm in phải
-- kết nối lại bằng mã mới.

create or replace function app.backup_dump() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_uid uuid := app.uid();
  v_tables jsonb := '{}'::jsonb;
  v_counts jsonb := '{}'::jsonb;
  v_rows jsonb;
  v_version text;
  r record;
begin
  if v_uid is not null then
    if not exists (select 1 from user_branch_roles ubr join users u on u.id = ubr.user_id
                   join role_permissions rp on rp.role_id = ubr.role_id
                   where ubr.user_id = v_uid and ubr.revoked_at is null and u.is_active
                     and rp.permission_code = 'data.export') then
      raise exception 'Chỉ chủ quán tải bản sao lưu.' using errcode = '42501';
    end if;
  elsif session_user = 'lindy_app' then
    raise exception 'Thiếu danh tính người thao tác.' using errcode = '42501';
  end if;

  for r in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and c.relname not in ('user_credentials', 'sessions', 'login_attempts', 'push_subscriptions',
                            'notification_deliveries', 'schema_migrations', 'attendance_photos',
                            'mcp_oauth_clients', 'mcp_oauth_grants', 'mcp_oauth_codes', 'mcp_oauth_tokens',
                            'mcp_write_intents')
    order by c.relname
  loop
    -- Mã xác thực đã băm không vào file sao lưu, ở bảng nào cũng vậy (trạm in bill: print_stations.token_hash)
    execute format('select coalesce(jsonb_agg(to_jsonb(t) - ''{token_hash,password_hash}''::text[]), ''[]''::jsonb) from public.%I t',
                   r.relname) into v_rows;
    v_tables := v_tables || jsonb_build_object(r.relname, v_rows);
    v_counts := v_counts || jsonb_build_object(r.relname, jsonb_array_length(v_rows));
  end loop;
  select max(version) into v_version from schema_migrations;

  insert into audit_logs (actor_user_id, actor_label, action, entity_type, details)
  values (v_uid, case when v_uid is null then 'script' end, 'backup.downloaded', 'organization',
          jsonb_build_object('migration', v_version, 'tables', (select count(*) from jsonb_object_keys(v_counts))));

  return jsonb_build_object(
    'format', 'lindy-backup-1',
    'migration', v_version,
    'exportedAt', now(),
    'summary', jsonb_build_object(
      'counts', v_counts,
      'balances', coalesce((select jsonb_object_agg(money_account_id, s) from (
                    select money_account_id, sum(amount) as s from money_ledger_entries group by money_account_id) b),
                  '{}'::jsonb),
      'revenueByMonth', coalesce((select jsonb_object_agg(m, s) from (
                    select to_char(service_date, 'YYYY-MM') as m, sum(net_amount) as s from orders
                    where status = 'confirmed' group by 1) x), '{}'::jsonb)),
    'tables', v_tables);
end $$;
