// Phiếu lương một người (Đợt 4B, UI10; PRD §9.1): đủ tham số để tự kiểm, hoa hồng theo đơn (dòng dời từ tháng khác ghi
// rõ — D04, Q34), thưởng thêm / khấu trừ (Linh, tháng chưa khoá), tạm ứng, đã trả, Trả lương (Linh, tháng đã khoá).
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useRef, useState } from 'react'
import {
  Button,
  Cell,
  ConfirmDialog,
  Money,
  MoneyInput,
  Note,
  Section,
  SegmentedControl,
  StatusChip,
  TextField,
  useToast,
} from '~/components/ui'
import { api, errorText } from '~/lib/api'
import { formatVND } from '~/lib/money'
import { groupByDay, orderNote } from '~/lib/payslip-days'
import { LABEL_TONE } from '~/lib/status-tone'
import { formatDateTimeShort, formatIsoDate, formatYearMonth, toLocalDate, weekdayShort } from '~/lib/time'
import type { Payslip as Slip } from '~/server/payroll/service'

const pct = (bps: number) => `${(bps / 100).toLocaleString('vi-VN')}%`

function Row(props: { label: ReactNode; value: number; strong?: boolean; hint?: string }) {
  return (
    <div className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2">
        <span className={props.strong ? 'body-strong' : 'body'}>{props.label}</span>
        <Money
          value={props.value}
          sign={!props.strong && props.label !== 'Lương cứng' && props.value !== 0}
          tone={props.value < 0 ? 'negative' : undefined}
          className={props.strong ? 'body-strong' : undefined}
        />
      </div>
      {props.hint ? <span className="caption text-ink-muted">{props.hint}</span> : null}
    </div>
  )
}

export function Payslip(props: { month: string; userId: string }) {
  const qc = useQueryClient()
  const key = ['payroll', 'slip', props.month, props.userId]
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<Slip>(`/api/payroll?view=slip&month=${props.month}&userId=${props.userId}`),
  })
  const d = q.data
  if (q.isError) return <Note tone="danger">{errorText(q.error)}</Note>
  if (!d) return <p className="body m-0 text-ink-muted">Đang tải…</p>
  const l = d.line
  const set = (next: Slip) => {
    qc.setQueryData(key, next)
    void qc.invalidateQueries({ queryKey: ['payroll', 'month'] })
    void qc.invalidateQueries({ queryKey: ['orders', 'overview'] })
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-2 px-1">
        <span className="flex min-w-0 flex-col">
          <span className="caption text-ink-muted">
            {l.name}, {d.locked ? 'lương' : 'tạm tính'} tháng {formatYearMonth(d.month)}
          </span>
          <span className="lo-money hero-money">{formatVND(l.grossPay)}</span>
        </span>
        <Button onClick={() => window.print()}>In</Button>
      </div>
      <section className="lo-card flex flex-col gap-1">
        <span className="caption text-ink-muted">
          Tháng {l.daysInMonth} ngày · nghỉ được hưởng {l.leaveAllowance} · công chuẩn {l.standardDays} ·
          lương ngày {formatVND(Math.round(l.baseSalary / l.standardDays))}
        </span>
        <span className="caption text-ink-muted">
          Ngày vắng {l.absentDays}
          {l.closedDays ? ` · quán đóng cửa ${l.closedDays} (không tính nghỉ)` : ''}
          {l.pendingDays ? ` · ${l.pendingDays} ngày chưa duyệt (tạm coi là đi làm)` : ''}
        </span>
        <Row label="Lương cứng" value={l.baseSalary} />
        <Row
          label="Điều chỉnh theo ngày công"
          value={l.attendanceAdjustment}
          hint={`(${l.leaveAllowance} − ${l.absentDays}) × lương ngày`}
        />
        <Row
          label={`Hoa hồng ${pct(l.commissionBps)}`}
          value={l.commission}
          hint={`Cơ sở hoa hồng ${formatVND(l.commissionBase)}`}
        />
        {l.managerKpi ? (
          <Row
            label={`Thưởng KPI quản lý ${pct(l.kpiBps)}`}
            value={l.kpiBonus}
            hint={`Doanh thu tính KPI ${formatVND(l.shopRevenue ?? 0)} (không gồm hàng bán)`}
          />
        ) : null}
        {l.bonus ? <Row label="Thưởng thêm" value={l.bonus} /> : null}
        {l.hourlyLeaveMinutes ? (
          <Row
            label="Trừ nghỉ theo giờ"
            value={-l.hourlyLeaveDeduction}
            hint={`${l.hourlyLeaveMinutes} phút · lương cứng / công chuẩn / 12 giờ`}
          />
        ) : null}
        {l.deduction > l.hourlyLeaveDeduction ? (
          <Row label="Khấu trừ" value={-(l.deduction - l.hourlyLeaveDeduction)} />
        ) : null}
        {l.carryIn ? <Row label="Tạm ứng vượt lương tháng trước" value={-l.carryIn} /> : null}
        <div className="border-t border-line pt-1">
          <Row label="Lương phải trả" value={l.grossPay} strong />
        </div>
        {l.advances ? <Row label="Tạm ứng đã nhận" value={-l.advances} /> : null}
        {l.carriedOut ? (
          <Note tone="warning">
            Tạm ứng nhiều hơn lương {formatVND(l.carriedOut)}: trừ vào lương tháng sau.
          </Note>
        ) : null}
        {l.paid ? <Row label="Đã trả" value={-l.paid} /> : null}
        <div className="border-t border-line pt-1">
          <Row label={d.locked ? 'Còn phải trả' : 'Còn phải trả (tạm tính)'} value={l.remaining} strong />
        </div>
        <span className="caption text-ink-muted">
          {d.locked
            ? 'Bảng lương đã khoá.'
            : 'Chưa khoá: số tự cập nhật theo đơn đã xác nhận và công đã duyệt.'}{' '}
          Nhận lương: {l.payMethod === 'cash' ? 'tiền mặt' : 'chuyển khoản'}.
        </span>
      </section>

      {d.can.pay ? <PayButton d={d} onDone={set} /> : null}

      <OrdersByDay orders={d.orders} />

      {d.adjustments.length || d.can.adjust ? <Adjustments d={d} onDone={set} /> : null}

      {d.advances.length ? (
        <section className="flex flex-col gap-1">
          <h3 className="heading m-0 px-1">Tạm ứng trừ vào tháng này</h3>
          {d.advances.map((a) => (
            <div key={a.id} className="flex items-baseline justify-between gap-2">
              <span className="body">
                {formatDateTimeShort(a.paidAt)} · {a.reason}
              </span>
              <Money value={a.amount} size="sm" />
            </div>
          ))}
        </section>
      ) : null}

      {d.payouts.length ? (
        <section className="flex flex-col gap-1">
          <h3 className="heading m-0 px-1">Đã trả lương</h3>
          {d.payouts.map((p) => (
            <div key={p.id} className="flex items-baseline justify-between gap-2">
              <span className="body">
                {formatDateTimeShort(p.paidAt)} · {p.accountName}
              </span>
              <Money value={p.amount} size="sm" />
            </div>
          ))}
        </section>
      ) : null}
    </div>
  )
}

/** Ngày mở sẵn khi vào phiếu, và số đơn hiện trước khi bấm xem hết */
const OPEN_DAYS = 2
const OPEN_ROWS = 3

/** Đơn gom theo ngày (S79). Ngày cũ thu gọn còn tổng ngày; bản in bung hết để đối chiếu. */
function OrdersByDay(props: { orders: Slip['orders'] }) {
  const days = groupByDay(props.orders)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  if (days.length === 0)
    return <p className="body m-0 text-ink-muted">Chưa có đơn đã xác nhận trong tháng.</p>
  const today = toLocalDate(new Date())
  return (
    <div className="flex flex-col gap-5">
      <p className="caption m-0 px-1 text-ink-muted">
        Số tiền là phần doanh thu trong từng đơn, chưa nhân % hoa hồng.
      </p>
      {days.map((d, k) => {
        const recent = k < OPEN_DAYS
        const all = open[d.date] ?? false
        const rows = all ? d.orders : recent ? d.orders.slice(0, OPEN_ROWS) : []
        const left = d.orders.length - rows.length
        const toggle = () => setOpen((o) => ({ ...o, [d.date]: !all }))
        return (
          <Section
            key={d.date}
            title={
              d.date === today ? 'Hôm nay' : `${weekdayShort(d.date)} ${formatIsoDate(d.date).slice(0, 5)}`
            }
            side={formatVND(d.total)}
          >
            {d.orders.map((o, i) => (
              <div
                key={`${o.orderId}-${o.moved}`}
                className={i < rows.length ? 'contents' : 'hidden print:contents'}
              >
                <Cell
                  to="/don-hang/$id"
                  params={{ id: o.orderId }}
                  title={o.customerName}
                  sub={`#${String(o.code).padStart(4, '0')} ${orderNote(o)}`.trim()}
                  side={<Money value={o.base} tone={o.base < 0 ? 'negative' : undefined} />}
                />
              </div>
            ))}
            {left > 0 || all ? (
              <div className="no-print contents">
                <Cell
                  title={all ? 'Thu gọn' : recent ? `${left} đơn nữa` : `${left} đơn`}
                  expanded={all}
                  onClick={toggle}
                />
              </div>
            ) : null}
          </Section>
        )
      })}
    </div>
  )
}

function Adjustments(props: { d: Slip; onDone: (s: Slip) => void }) {
  const { d } = props
  const toast = useToast()
  const [kind, setKind] = useState<'bonus' | 'deduction'>('bonus')
  const [amount, setAmount] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function add() {
    setBusy('add')
    setError(null)
    try {
      props.onDone(
        await api<Slip>('/api/payroll/adjust', {
          body: { month: d.month, userId: d.line.userId, kind, amount: amount ?? 0, reason },
        }),
      )
      toast(kind === 'bonus' ? 'Đã thêm thưởng.' : 'Đã thêm khấu trừ.')
      setAmount(null)
      setReason('')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  async function voidOne(id: string) {
    setBusy(id)
    setError(null)
    try {
      props.onDone(await api<Slip>(`/api/payroll-adjustments/${id}/void`, { body: {} }))
      toast('Đã huỷ khoản điều chỉnh.')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  const label = { bonus: 'Thưởng thêm', deduction: 'Khấu trừ', carry: 'Tạm ứng vượt lương' } as const
  return (
    <section className="flex flex-col gap-2">
      <h3 className="heading m-0 px-1">Thưởng thêm, khấu trừ</h3>
      {d.adjustments.map((a) => (
        <div key={a.id} className="flex items-center gap-2">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="body">
              {label[a.kind]}
              {a.sourceMonth ? ` tháng ${formatYearMonth(a.sourceMonth)}` : ''}: {a.reason}
            </span>
            <span className="caption text-ink-muted">{a.createdByName}</span>
          </span>
          {a.voided ? (
            <StatusChip tone={LABEL_TONE.voided}>Đã huỷ</StatusChip>
          ) : (
            <Money value={a.kind === 'bonus' ? a.amount : -a.amount} size="sm" sign />
          )}
          {d.can.adjust && !a.voided && a.kind !== 'carry' ? (
            <Button variant="quiet" loading={busy === a.id} onClick={() => void voidOne(a.id)}>
              Huỷ
            </Button>
          ) : null}
        </div>
      ))}
      {d.can.adjust ? (
        <div className="no-print flex flex-col gap-2">
          <SegmentedControl
            ariaLabel="Loại điều chỉnh"
            options={[
              { value: 'bonus', label: 'Thưởng thêm' },
              { value: 'deduction', label: 'Khấu trừ' },
            ]}
            value={kind}
            onChange={(v) => setKind(v as 'bonus' | 'deduction')}
          />
          <MoneyInput label="Số tiền" value={amount} onValueChange={setAmount} />
          <TextField
            label="Lý do"
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button loading={busy === 'add'} disabled={!amount || !reason.trim()} onClick={() => void add()}>
            Thêm
          </Button>
        </div>
      ) : null}
      {error ? <Note tone="danger">{error}</Note> : null}
    </section>
  )
}

function PayButton(props: { d: Slip; onDone: (s: Slip) => void }) {
  const { d } = props
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState<number | null>(d.line.remaining)
  const [method, setMethod] = useState<'cash' | 'transfer'>(d.line.payMethod)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const keyRef = useRef('')

  async function pay() {
    setBusy(true)
    setError(null)
    if (!keyRef.current) keyRef.current = crypto.randomUUID()
    try {
      props.onDone(
        await api<Slip>('/api/payroll/pay', {
          body: {
            month: d.month,
            userId: d.line.userId,
            amount: amount ?? 0,
            method,
            idempotencyKey: keyRef.current,
          },
        }),
      )
      keyRef.current = ''
      toast(`Đã ghi trả lương ${formatVND(amount ?? 0)} cho ${d.line.name}.`)
      setOpen(false)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button
        block
        variant="primary"
        onClick={() => {
          setAmount(d.line.remaining)
          setOpen(true)
        }}
      >
        Trả lương · còn {formatVND(d.line.remaining)}
      </Button>
      <ConfirmDialog
        open={open}
        title={`Trả lương tháng ${formatYearMonth(d.month)} cho ${d.line.name}?`}
        confirmLabel="Đã trả"
        busy={busy}
        onConfirm={() => void pay()}
        onCancel={() => setOpen(false)}
      >
        <MoneyInput label="Số tiền" value={amount} onValueChange={setAmount} />
        <SegmentedControl
          ariaLabel="Trả bằng"
          options={[
            { value: 'transfer', label: 'Chuyển khoản' },
            { value: 'cash', label: 'Tiền mặt' },
          ]}
          value={method}
          onChange={(v) => setMethod(v as 'cash' | 'transfer')}
        />
        <p className="caption m-0 text-ink-muted">
          Tiền ra khỏi {method === 'cash' ? 'Tiền mặt' : 'Tài khoản'} của quán.
        </p>
        {error ? <Note tone="danger">{error}</Note> : null}
      </ConfirmDialog>
    </>
  )
}
