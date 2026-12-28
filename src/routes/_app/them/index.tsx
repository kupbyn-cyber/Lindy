// Của tôi (S80): tab cuối của thợ, mỗi mục hiện sẵn số liệu để khỏi phải bấm vào mới biết. Linh, Nhung có thêm các nhóm
// quản lý ở dưới và tab tên là Thêm.
// Thêm (S40): mục chia nhóm theo việc — Hằng ngày, Tiền và báo cáo, Nhân sự, Cài đặt quán, Dữ liệu, Cá nhân. Mục và nhóm
// hiện theo quyền (server, DB kiểm lại). Mục có việc chờ hiện số, lấy lại số của thẻ Cần xử lý ở Tổng quan.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Cell, ConfirmDialog, ScreenHeader, Section, StatusChip } from '~/components/ui'
import { api } from '~/lib/api'
import { canDeclareOut } from '~/lib/attendance'
import { CASH_CLOSE_ENABLED } from '~/lib/features'
import { useBranch, useCan, useMe } from '~/lib/me'
import { formatVND } from '~/lib/money'
import { disableThisDevice } from '~/lib/push-client'
import { LABEL_TONE } from '~/lib/status-tone'
import { formatIsoDate, toLocalDate } from '~/lib/time'
import type { myMonth } from '~/server/attendance/service'
import type { listExpenses } from '~/server/expenses/service'
import type { listAdvances } from '~/server/payroll/advances'
import type { overview } from '~/server/reports/service'

export const Route = createFileRoute('/_app/them/')({
  head: () => ({ meta: [{ title: 'Thêm · LINDY OS' }] }),
  component: MorePage,
})

type Overview = Awaited<ReturnType<typeof overview>>
type MyMonth = Awaited<ReturnType<typeof myMonth>>
type Advances = Awaited<ReturnType<typeof listAdvances>>
type Expenses = Awaited<ReturnType<typeof listExpenses>>
type Item = {
  to: string
  search?: Record<string, unknown>
  label: string
  hint?: string
  show: boolean
  /** Số liệu hiện sẵn bên phải (S80) */
  value?: string | null
  /** Có việc chờ: hiện chip thay số liệu */
  badge?: string | number | null
}

function Group(props: { title: string; items: Item[] }) {
  const items = props.items.filter((i) => i.show)
  if (items.length === 0) return null
  return (
    <Section title={props.title}>
      {items.map((i) => (
        <Cell
          key={i.to}
          to={i.to}
          search={i.search}
          title={i.label}
          sub={i.hint}
          side={
            i.badge ? (
              <StatusChip tone={LABEL_TONE.pendingCount}>{i.badge}</StatusChip>
            ) : (
              (i.value ?? undefined)
            )
          }
        />
      ))}
    </Section>
  )
}

const sum = (...n: number[]) => n.reduce((a, b) => a + b, 0) || null

function MorePage() {
  const me = useMe()
  const branch = useBranch()
  const can = useCan()
  const qc = useQueryClient()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  // Cùng khoá với Tổng quan: đã mở Tổng quan thì số có sẵn, không tải lại
  const q = useQuery({
    queryKey: ['orders', 'overview', 'month'],
    queryFn: () => api<Overview>('/api/overview?period=month'),
    staleTime: 60_000,
  })
  const a = q.data?.attention

  async function logout() {
    setBusy(true)
    // Đăng xuất: gỡ đăng ký push của máy này [P21]
    await disableThisDevice().catch(() => {})
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {})
    qc.clear()
    window.location.assign('/dang-nhap')
  }

  const readsAllPay = can('payroll.read_all_branch')
  const manager = can('revenue.read_branch')
  const month = toLocalDate(new Date()).slice(0, 7)
  const own = can('attendance.own')
  // Cùng khoá với các màn chi tiết: mở màn đó ra là có số ngay
  const mine = useQuery({
    queryKey: ['attendance', 'me', month],
    queryFn: () => api<MyMonth>(`/api/attendance?view=me&month=${month}`),
    enabled: own,
    staleTime: 60_000,
  })
  const advances = useQuery({
    queryKey: ['money', 'advances', 'all'],
    queryFn: () => api<Advances>('/api/advances?filter=all'),
    enabled: can('advance.request'),
    staleTime: 60_000,
  })
  const expenses = useQuery({
    queryKey: ['money', 'expenses', 'mine-pending'],
    queryFn: () => api<Expenses>('/api/expenses?filter=pending'),
    enabled: !manager && can('expense.request'),
    staleTime: 60_000,
  })
  const m = mine.data
  const missingOut =
    m && !m.exempt
      ? m.days.filter((d) => canDeclareOut(d, m.today, m.lockedUntil) && !d.declaredOut).length
      : 0
  const limit = advances.data?.limit
  const myLeaves = m?.leaves.filter((l) => l.status === 'requested').length ?? 0
  const myExpenses = expenses.data?.items.filter((e) => e.mine).length ?? 0
  const pay = q.data?.myPay

  return (
    <section className="flex flex-col gap-5 px-4 pb-4">
      <div>
        <ScreenHeader
          className="-mx-4"
          title={manager ? 'Thêm' : 'Của tôi'}
          sub={[me.displayName, branch?.roleName].filter(Boolean).join(', ')}
        />
      </div>

      {manager ? (
        <Group
          title="Việc của quán"
          items={[
            {
              to: '/them/chot-ngay',
              label: 'Chốt quỹ',
              show: CASH_CLOSE_ENABLED && can('cashbook.manage'),
              badge: a?.closeOverdue ? `Chưa chốt ${formatIsoDate(a.closeOverdue).slice(0, 5)}` : null,
            },
            {
              to: '/them/thu-chi',
              label: 'Thu chi',
              show: can('expense.request'),
              badge: a ? sum(a.expensesToApprove, a.expensesToPay) : null,
            },
            {
              to: '/lich/cham-cong',
              search: { tab: 'duyet' },
              label: 'Duyệt công, nghỉ',
              show: can('attendance.approve'),
              badge: a ? sum(a.pendingDays, a.leavesPending) : null,
            },
            {
              to: '/them/can-xem-lai',
              label: 'Cần xem lại',
              show: can('review_queue.read'),
              badge: a?.reviewTotal || null,
            },
          ]}
        />
      ) : null}

      <Group
        title={manager ? 'Công và lương của bạn' : 'Công và lương'}
        items={[
          {
            to: '/them/luong',
            label: readsAllPay ? 'Lương của bạn' : `Lương tháng ${Number(month.slice(5))}`,
            // Linh, Nhung vào bảng lương cả quán ở nhóm Tiền và báo cáo
            show: can('payroll.read_own') && !readsAllPay,
            value: pay ? formatVND(pay.grossPay) : null,
          },
          {
            to: '/lich/cham-cong',
            label: 'Chấm công',
            show: own,
            value: m ? `${m.counts.worked} ngày${missingOut ? `, thiếu ${missingOut} ra ca` : ''}` : null,
          },
          {
            to: '/them/tam-ung',
            label: 'Tạm ứng',
            hint: can('advance.approve') ? 'Duyệt, chi tạm ứng' : undefined,
            show: can('advance.request') || can('advance.approve'),
            badge: a ? sum(a.advancesToApprove, a.advancesToPay) : null,
            value: limit?.baseSalary != null ? `Còn ${formatVND(limit.available)}` : null,
          },
        ]}
      />

      {manager ? (
        <Group
          title="Tiền và báo cáo"
          items={[
            {
              to: '/them/so-tien',
              label: 'Sổ tiền',
              hint: 'Số dư tiền mặt, tài khoản',
              show: can('money_accounts.read_balance'),
            },
            {
              to: '/them/bao-cao',
              label: 'Báo cáo doanh thu',
              hint: 'Theo ngày, tháng, thợ',
              show: can('revenue.read_branch'),
            },
            {
              to: '/them/luong',
              label: 'Lương',
              hint: 'Bảng lương, phiếu lương',
              show: readsAllPay,
              badge: a?.payrollToLock ? 'Chờ khoá' : a?.payrollUnpaid || null,
            },
          ]}
        />
      ) : (
        <Group
          title="Gửi duyệt"
          items={[
            {
              to: '/lich/cham-cong',
              label: 'Xin nghỉ',
              show: own,
              value: myLeaves ? `${myLeaves} chờ duyệt` : null,
            },
            {
              to: '/them/thu-chi',
              label: 'Đề nghị chi',
              show: can('expense.request'),
              value: myExpenses ? `${myExpenses} chờ duyệt` : null,
            },
          ]}
        />
      )}

      <Group
        title="Nhân sự"
        items={[
          {
            to: '/them/nhan-vien',
            label: 'Nhân viên',
            hint: 'Ngày vào làm, lương cứng',
            show: readsAllPay || can('payroll.edit'),
            badge: a?.staffMissing.length || null,
          },
          {
            to: '/them/tai-khoan',
            label: 'Tài khoản',
            hint: 'Mật khẩu, vai trò, khoá',
            show: can('users.manage'),
          },
        ]}
      />

      <Group
        title="Cài đặt quán"
        items={[
          {
            to: '/them/danh-muc',
            label: 'Danh mục dịch vụ',
            hint: 'Dịch vụ, combo, giá',
            show: can('catalog.manage'),
          },
          {
            to: '/them/cai-dat-lich',
            label: 'Cài đặt lịch',
            hint: 'Giờ mở cửa, chip dịch vụ, cọc, ngày đóng cửa',
            show: can('booking_settings.manage'),
          },
          {
            to: '/them/may-in',
            label: 'Máy in bill',
            hint: 'Nội dung bill, trạm in',
            show: can('print.manage'),
          },
        ]}
      />

      <Group
        title="Dữ liệu"
        items={[
          {
            to: '/them/xuat-du-lieu',
            label: 'Xuất dữ liệu',
            hint: 'Tải CSV, XLSX, sao lưu',
            show: can('data.export'),
          },
          {
            to: '/them/nhap-du-lieu-cu',
            label: 'Nhập dữ liệu cũ',
            hint: 'Doanh thu cũ từ Sheets',
            show: can('legacy.import'),
          },
          {
            to: '/them/du-lieu-thu',
            label: 'Dữ liệu dùng thử',
            hint: 'Nạp, xoá để dùng thật',
            show: can('users.manage'),
          },
        ]}
      />

      <Group
        title="Máy này"
        items={[
          { to: '/them/thong-bao', label: 'Thông báo', show: true },
          { to: '/them/doi-mat-khau', label: 'Đổi mật khẩu', show: true },
        ]}
      />

      <div className="lo-group">
        <button
          type="button"
          className="lo-row lo-row-action body justify-center! text-danger!"
          onClick={() => setConfirm(true)}
        >
          Đăng xuất
        </button>
      </div>
      <ConfirmDialog
        open={confirm}
        title="Đăng xuất khỏi máy này?"
        confirmLabel="Đăng xuất"
        danger
        busy={busy}
        onConfirm={() => void logout()}
        onCancel={() => setConfirm(false)}
      ></ConfirmDialog>
    </section>
  )
}
