// Chi tiết và xác nhận đơn (UI05, bước 2.14): dòng đơn, chia thợ, giảm giá, khoản thu, hạn bảo hành, lịch sử thao tác.
// Nút hiện theo quyền; server vẫn kiểm lại. Nhãn "vượt khoảng", "nhập tay", "giảm chờ duyệt" để Nhung xem khi xác nhận [P28].
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  Button,
  ConfirmDialog,
  cx,
  Money,
  MoneyInput,
  Note,
  SegmentedControl,
  StatusChip,
  TextArea,
  useToast,
} from '~/components/ui'
import { ApiError, api, errorText } from '~/lib/api'
import { TICKETS_ENABLED } from '~/lib/features'
import { formatVND } from '~/lib/money'
import { collectSuggestion, DISCOUNT_LABEL } from '~/lib/order-math'
import {
  LEVEL_NOTE,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  type OrderDetail,
  PAYMENT_LABEL,
  PAYMENT_TONE,
  refreshHome,
} from '~/lib/orders'
import { LABEL_TONE } from '~/lib/status-tone'
import { formatDateTimeShort, formatIsoDate } from '~/lib/time'
import type { PrintJobView } from '~/server/print/service'
import { Attachments } from '../tien/Attachments'
import { PhotoSheet, type PhotoSheetHandle } from './PhotoSheet'
import { CAUSE_LABEL, OUTCOME_LABEL, TicketSheet } from './TicketSheet'
import { TransferQr } from './TransferQr'

type Dialog =
  | null
  | { kind: 'confirm' }
  | { kind: 'cancel' }
  | { kind: 'payment' }
  | { kind: 'void'; paymentId: string; amount: number }
  | { kind: 'approve' }
  | { kind: 'voidTicket'; ticketId: string }
  | { kind: 'refund' }

export function OrderView(props: {
  order: OrderDetail
  onEdit: () => void
  /** Vừa Làm xong ở màn sửa đơn: mở hộp Ghi tiền thu một lần (S52) */
  collectNow?: boolean
  onCollectStarted?: () => void
}) {
  const d = props.order
  const c = d.can
  const qc = useQueryClient()
  const toast = useToast()
  const [photoOpen, setPhotoOpen] = useState(false)
  const photo = useRef<PhotoSheetHandle>(null)
  const canPhoto = d.status === 'awaiting_confirmation' || d.status === 'confirmed'
  // In bill qua trạm in (Đợt 7, S36): ai xem được đơn đã bấm Làm xong đều in được; nhận tiền → in bill → chụp ảnh
  const canPrint = canPhoto
  const [printing, setPrinting] = useState(false)
  const [printedNow, setPrintedNow] = useState(false)
  const printed = !!d.billPrintedAt || printedNow

  async function printBill() {
    setPrinting(true)
    try {
      let job = await api<PrintJobView>(`/api/orders/${d.id}/print-bill`, {
        body: { idempotencyKey: crypto.randomUUID() },
      })
      // Trạm in hỏi app mỗi 2 giây; chờ tối đa 30 giây
      const until = Date.now() + 30_000
      while ((job.status === 'queued' || job.status === 'printing') && Date.now() < until) {
        await new Promise((r) => setTimeout(r, 1500))
        job = await api<PrintJobView>(`/api/print/jobs/${job.id}`)
      }
      if (job.status === 'printed') {
        setPrintedNow(true)
        toast('Đã in bill.')
        void qc.invalidateQueries({ queryKey: ['orders', 'detail', d.id] })
      } else if (job.status === 'queued' || job.status === 'printing')
        toast('Trạm in chưa phản hồi. Kiểm tra MacBook trạm in đang bật và có mạng.', 'error')
      else toast(`Chưa in được: ${job.error ?? 'máy in báo lỗi'}`, 'error')
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setPrinting(false)
    }
  }
  const [dialog, setDialog] = useState<Dialog>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [amount, setAmount] = useState<number | null>(null)
  // null: chưa chọn cách thu. Thu tiền phải chạm chọn, không điền sẵn (S70)
  const [method, setMethod] = useState<'cash' | 'transfer' | null>(null)
  const [payKey, setPayKey] = useState('')
  const [ticketOpen, setTicketOpen] = useState(false)
  const [showHistory, setShowHistory] = useState(false)

  const open = (x: Dialog) => {
    setText('')
    setError(null)
    if (x?.kind === 'payment') {
      setAmount(collectSuggestion(d) || null)
      setMethod(null)
    }
    if (x?.kind === 'refund') {
      setAmount(null)
      setMethod('cash')
    }
    // Mã thu tiền, phiếu hoàn sinh khi mở; bấm lưu hai lần chỉ ra một khoản (test 17)
    setPayKey(crypto.randomUUID())
    setDialog(x)
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: mở một lần khi có cờ
  useEffect(() => {
    if (!props.collectNow) return
    open({ kind: 'payment' })
    props.onCollectStarted?.()
  }, [props.collectNow])

  async function run(direct?: Exclude<Dialog, null>) {
    const action = direct ?? dialog
    if (!action) return
    if ((action.kind === 'payment' || action.kind === 'refund') && !method) return
    setBusy(true)
    setError(null)
    try {
      let next: OrderDetail
      let done = ''
      switch (action.kind) {
        case 'confirm':
          next = await api(`/api/orders/${d.id}/confirm`, { body: { version: d.version } })
          done = `Đã xác nhận bill ${d.codeLabel}.`
          break
        case 'approve':
          next = await api(`/api/orders/${d.id}/approve-discounts`, { body: { version: d.version } })
          done = 'Đã duyệt giảm giá.'
          break
        case 'cancel':
          next = await api(`/api/orders/${d.id}/cancel`, { body: { version: d.version, reason: text } })
          done = `Đã huỷ đơn ${d.codeLabel}.`
          break
        case 'payment':
          next = await api(`/api/orders/${d.id}/payments`, {
            body: { idempotencyKey: payKey, amount: amount ?? 0, method },
          })
          done = `Đã ghi thu ${formatVND(amount ?? 0)}.`
          break
        case 'refund':
          next = await api(`/api/orders/${d.id}/refunds`, {
            body: { idempotencyKey: payKey, amount: amount ?? 0, method, reason: text },
          })
          done = `Đã ghi hoàn ${formatVND(amount ?? 0)}.`
          void qc.invalidateQueries({ queryKey: ['money'] })
          break
        case 'void':
          next = await api(`/api/payments/${action.paymentId}/void`, { body: { reason: text } })
          done = 'Đã huỷ khoản thu.'
          break
        case 'voidTicket':
          next = await api(`/api/tickets/${action.ticketId}/void`, { body: { reason: text } })
          done = 'Đã huỷ phiếu xử lý.'
          break
      }
      qc.setQueryData(['orders', 'detail', d.id], next)
      refreshHome(qc)
      await qc.invalidateQueries({ queryKey: ['orders', 'list'] })
      if (d.appointment) await qc.invalidateQueries({ queryKey: ['appointments'] })
      toast(done)
      // Xác nhận xong mà còn phải thu → mở luôn ô ghi tiền (Nhung xác nhận bill và ghi thanh toán)
      if (action.kind === 'confirm' && collectSuggestion(next) > 0 && next.can.recordPayment) {
        setAmount(collectSuggestion(next))
        setMethod(null)
        setPayKey(crypto.randomUUID())
        setDialog({ kind: 'payment' })
      } else {
        setDialog(null)
      }
    } catch (e) {
      // Không có hộp (xác nhận thẳng, S48) thì lỗi báo bằng thông báo để không mất
      const say = (m: string) => (direct ? toast(m, 'error') : setError(m))
      if (e instanceof ApiError && e.status === 409 && e.data) {
        qc.setQueryData(['orders', 'detail', d.id], e.data as OrderDetail)
        say('Đơn vừa được người khác sửa. Đã tải bản mới nhất, xem lại rồi thao tác.')
      } else say(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  // S48: Xác nhận bill bấm là xong. Đơn còn giảm giá chờ duyệt thì xác nhận chính là duyệt giảm giá: vẫn hỏi lại.
  function confirmBill() {
    if (levelNote && !d.approval?.valid) open({ kind: 'confirm' })
    else void run({ kind: 'confirm' })
  }

  async function markDone() {
    setBusy(true)
    try {
      const next = await api<OrderDetail>(`/api/orders/${d.id}/done`, { body: { version: d.version } })
      qc.setQueryData(['orders', 'detail', d.id], next)
      refreshHome(qc)
      await qc.invalidateQueries({ queryKey: ['orders', 'list'] })
      if (d.appointment) await qc.invalidateQueries({ queryKey: ['appointments'] })
      // Đơn đã xác nhận mà còn phải thu: mở hộp Ghi tiền thu luôn (S52); đơn chờ duyệt giảm thì số tiền chưa chốt
      if (next.status === 'confirmed' && next.can.recordPayment && collectSuggestion(next) > 0) {
        setText('')
        setError(null)
        setAmount(collectSuggestion(next))
        setMethod(null)
        setPayKey(crypto.randomUUID())
        setDialog({ kind: 'payment' })
      } else {
        // S41: Làm xong là xác nhận luôn; còn giảm giá chờ duyệt thì báo chờ ai
        toast(
          next.status === 'confirmed'
            ? `Đã xong, đã xác nhận bill ${d.codeLabel}.`
            : `Đã bấm Làm xong đơn ${d.codeLabel}.${next.can.confirmBlocked ? ` ${next.can.confirmBlocked}` : ''}`,
        )
      }
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function reviewTicket(ticketId: string) {
    try {
      const next = await api<OrderDetail>(`/api/tickets/${ticketId}/review`, { body: {} })
      qc.setQueryData(['orders', 'detail', d.id], next)
      await qc.invalidateQueries({ queryKey: ['orders', 'list'] })
      await qc.invalidateQueries({ queryKey: ['orders', 'overview'] })
      toast('Đã đánh dấu xem lại phiếu.')
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  async function reviewRefund(refundId: string) {
    try {
      const next = await api<OrderDetail>(`/api/refunds/${refundId}/review`, { body: {} })
      qc.setQueryData(['orders', 'detail', d.id], next)
      await qc.invalidateQueries({ queryKey: ['orders', 'list'] })
      void qc.invalidateQueries({ queryKey: ['orders', 'overview'] })
      toast('Đã đánh dấu xem lại phiếu hoàn.')
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  async function markReviewed() {
    try {
      const next = await api<OrderDetail>(`/api/orders/${d.id}/review`, { body: {} })
      qc.setQueryData(['orders', 'detail', d.id], next)
      await qc.invalidateQueries({ queryKey: ['orders', 'list'] })
      toast('Đã đánh dấu xem lại.')
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }

  const levelNote = LEVEL_NOTE[d.requiredLevel]
  const discountsOnLine = (pos: number) => d.discounts.filter((x) => x.scope === pos)

  // Bố cục nút (S30): nút chính theo trạng thái nằm cố định ngay trên menu dưới; chụp ảnh, sửa đơn gọn hai cột;
  // hoàn tiền, huỷ đơn thành chữ nhỏ ở cuối, tách xa nút chính.
  const payDue = c.recordPayment && d.dueAmount > 0
  const approveFirst = c.approveDiscount && !c.confirm
  // Đã thu đủ: nút chính là In bill; in xong thì In lại + Chụp ảnh thành phẩm (S36)
  const printInBar = !c.done && !payDue && canPrint && d.dueAmount === 0 && (c.confirm || !approveFirst)
  const photoInBar = printInBar && printed && !c.confirm
  const hasBar = c.done || approveFirst || c.confirm || payDue || printInBar
  const canRefund = c.refund && d.refundable > 0
  const canCancel = c.cancel && (d.status !== 'confirmed' || d.refundable === 0)
  const printInGrid = canPrint && !printInBar
  const secondary = [
    canPhoto && !photoInBar ? 'photo' : null,
    printInGrid ? 'print' : null,
    c.edit ? 'edit' : null,
    c.markReviewed ? 'reviewed' : null,
  ].filter(Boolean)

  return (
    <section className="flex flex-col gap-3">
      <div className="px-4">
        <div className="flex flex-wrap items-center gap-1">
          <StatusChip tone={ORDER_STATUS_TONE[d.status]}>{ORDER_STATUS_LABEL[d.status]}</StatusChip>
          {d.status === 'confirmed' || d.status === 'awaiting_confirmation' ? (
            <StatusChip tone={PAYMENT_TONE[d.paymentStatus]}>{PAYMENT_LABEL[d.paymentStatus]}</StatusChip>
          ) : null}
          {d.hasOutOfRange ? <StatusChip tone={LABEL_TONE.outOfRange}>Vượt khoảng giá</StatusChip> : null}
          {d.hasCustomLines ? <StatusChip tone={LABEL_TONE.customLine}>Có dòng nhập tay</StatusChip> : null}
          {levelNote && !d.approval?.valid && d.status !== 'cancelled' ? (
            <StatusChip tone={LABEL_TONE.discountPending}>Giảm chờ duyệt</StatusChip>
          ) : null}
          {d.needsOwnerReview && !d.reviewedByName ? (
            <StatusChip tone={LABEL_TONE.needsReview}>Cần xem lại</StatusChip>
          ) : null}
        </div>
      </div>

      <div className="border-t border-line bg-surface-raised">
        <Info label="Khách">
          {d.customer ? (
            <>
              {d.customer.name}
              {d.customer.phone ? (
                <a href={`tel:${d.customer.phone}`} className="lo-link ml-2">
                  {d.customer.phone}
                </a>
              ) : null}
            </>
          ) : (
            (d.guestLabel ?? 'Khách lẻ')
          )}
        </Info>
        <Info label="Ngày làm">{formatIsoDate(d.serviceDate)}</Info>
        {d.appointment ? (
          <Info label="Từ lịch">
            {d.appointment.guestNo && d.appointment.guestCount > 1
              ? `Khách ${d.appointment.guestNo}/${d.appointment.guestCount} · `
              : ''}
            <Link to="/lich/$id" params={{ id: d.appointment.id }} className="lo-link">
              {d.appointment.startTime} {formatIsoDate(d.appointment.date)}
            </Link>
          </Info>
        ) : null}
        {d.warrantyUntil ? (
          <Info label="Bảo hành">
            đến {formatIsoDate(d.warrantyUntil)}{' '}
            <span className={d.warrantyActive ? 'text-success' : 'text-ink-muted'}>
              ({d.warrantyActive ? 'còn hạn' : 'hết hạn'})
            </span>
          </Info>
        ) : null}
      </div>

      <div className="border-t border-line">
        {d.items.length === 0 ? (
          <p className="body m-0 px-4 py-2 text-ink-muted">Đơn chưa có dịch vụ.</p>
        ) : null}
        {d.items.map((it) => (
          <div
            key={it.position}
            className="flex flex-col gap-1 border-b border-line bg-surface-raised px-4 py-2"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="body min-w-0 break-words">
                {it.name}
                {it.quantity > 1 ? ` × ${it.quantity} ${it.unit}` : ''}
              </span>
              <Money value={it.netAmount} />
            </div>
            <span className="caption text-ink-muted">
              {it.staff.length > 0
                ? it.staff
                    .map((s) =>
                      it.staff.length > 1 ? `${s.name} ${formatVND(s.allocatedNetAmount)}` : s.name,
                    )
                    .join(' · ')
                : it.isRetail
                  ? 'Hàng bán, không chia thợ'
                  : (it.unallocatedReason ?? 'Chưa chọn thợ')}
              {it.discountAmount > 0 ? ` · gốc ${formatVND(it.grossAmount)}` : ''}
            </span>
            {it.outOfRange ? (
              <span className="caption text-warning">
                Vượt khoảng {formatVND(it.listMin)}–{formatVND(it.listMax)}
              </span>
            ) : null}
            {it.type === 'custom' ? <span className="caption text-warning">Dịch vụ nhập tay</span> : null}
            {discountsOnLine(it.position).map((x) => (
              <span key={`${x.kind}-${x.amount}`} className="caption text-ink-muted">
                {x.kind === 'below_list'
                  ? `Giá thấp hơn: ${x.reason}`
                  : x.kind === 'manual'
                    ? x.reason
                    : DISCOUNT_LABEL[x.kind]}
                {' · '}−{formatVND(x.amount)}
              </span>
            ))}
          </div>
        ))}
      </div>

      <div className="mx-4 lo-card flex flex-col gap-1">
        {d.discounts
          .filter((x) => x.scope === 'order')
          .map((x) => (
            <div key={`${x.kind}-${x.amount}`} className="flex justify-between gap-2">
              <span className="body text-ink-muted">
                {x.kind === 'manual'
                  ? `Giảm: ${x.reason}`
                  : x.kind === 'complaint_compensation'
                    ? `Ưu đãi bù khiếu nại ${x.percent}%`
                    : DISCOUNT_LABEL[x.kind]}{' '}
                (cả bill)
              </span>
              <Money value={-x.amount} tone="negative" />
            </div>
          ))}
        {d.discountAmount > 0 ? (
          <div className="flex justify-between">
            <span className="body text-ink-muted">Tổng giá gốc</span>
            <Money value={d.grossAmount} tone="muted" />
          </div>
        ) : null}
        <div className="flex items-baseline justify-between">
          <span className="body-strong">Thành tiền</span>
          <Money value={d.netAmount} className="body-strong" />
        </div>
        {d.paidAmount > 0 ? (
          <div className="flex justify-between">
            <span className="body text-ink-muted">Đã thu</span>
            <Money value={d.paidAmount} />
          </div>
        ) : null}
        {d.refundedAmount > 0 ? (
          <div className="flex justify-between">
            <span className="body text-ink-muted">Đã hoàn (trừ vào doanh thu)</span>
            <Money value={-d.refundedAmount} tone="negative" />
          </div>
        ) : null}
        {d.status !== 'cancelled' && d.status !== 'in_progress' ? (
          <div className="flex justify-between">
            <span className="body text-ink-muted">Còn phải thu</span>
            <Money value={d.dueAmount} tone={d.dueAmount > 0 ? 'negative' : undefined} />
          </div>
        ) : null}
        {d.depositAvailable > 0 && d.status !== 'cancelled' ? (
          <Note>
            Lịch có cọc {formatVND(d.depositAvailable)} chưa trừ. Tự trừ khi Làm xong hoặc xác nhận bill.
          </Note>
        ) : null}
        {d.depositPending > 0 && d.dueAmount > 0 && d.status !== 'cancelled' ? (
          <Note>Cọc {formatVND(d.depositPending)} đang chờ xác nhận. Xác nhận xong tự trừ vào bill.</Note>
        ) : null}
        {levelNote ? (
          <Note tone={d.approval?.valid ? 'info' : 'warning'}>
            {d.approval?.valid ? `Giảm giá đã được ${d.approval.byName} duyệt.` : levelNote}
          </Note>
        ) : null}
      </div>

      {d.payments.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h2 className="overline m-0 px-4 text-ink-muted">Tiền thu</h2>
          <div className="border-t border-line">
            {d.payments.map((p) => (
              <div key={p.id} className="lo-row">
                <span className="lo-row-main">
                  <span className={p.voided ? 'body text-ink-muted line-through' : 'body'}>
                    {p.method === 'deposit'
                      ? 'Trừ cọc của lịch'
                      : p.method === 'cash'
                        ? 'Tiền mặt'
                        : 'Chuyển khoản'}
                  </span>
                  <span className="lo-row-meta caption">
                    {formatDateTimeShort(p.receivedAt)} · {p.recordedByName}
                    {p.voided ? ` · đã huỷ: ${p.voidReason}` : ''}
                  </span>
                </span>
                <span className="lo-row-side">
                  <Money value={p.amount} tone={p.voided ? 'muted' : undefined} />
                  {!p.voided && c.voidPayment ? (
                    <button
                      type="button"
                      className="caption lo-tap-text text-danger"
                      onClick={() => open({ kind: 'void', paymentId: p.id, amount: p.amount })}
                    >
                      Huỷ khoản này
                    </button>
                  ) : null}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {d.refunds.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h2 className="overline m-0 px-4 text-ink-muted">Phiếu hoàn</h2>
          <div className="border-t border-line">
            {d.refunds.map((r) => (
              <div
                key={r.id}
                className="flex flex-col gap-1 border-b border-line bg-surface-raised px-4 py-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="body-strong">
                    Hoàn {formatVND(r.amount)} · {r.method === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'}
                  </span>
                  <span className="caption text-ink-muted">{formatDateTimeShort(r.refundedAt)}</span>
                </div>
                <span className="body break-words">{r.reason}</span>
                <span className="caption text-ink-muted">
                  {r.refundedByName} · {r.accountName}
                  {r.allocations.length
                    ? ` · trừ ${r.allocations.map((a) => `${a.name} ${formatVND(a.amount)}`).join(', ')}`
                    : ''}
                </span>
                {r.revenueDate !== d.serviceDate ? (
                  <span className="caption text-ink-muted">
                    Tháng làm dịch vụ đã khoá lương: giảm doanh thu, hoa hồng ngày{' '}
                    {formatIsoDate(r.revenueDate)}.
                  </span>
                ) : null}
                {r.needsOwnerReview ? (
                  <span className="flex items-center gap-2">
                    <StatusChip tone={LABEL_TONE.needsReview}>Cần Linh xem lại</StatusChip>
                    {c.reviewTicket ? (
                      <button
                        type="button"
                        className="caption lo-tap-text lo-link"
                        onClick={() => void reviewRefund(r.id)}
                      >
                        Đã xem
                      </button>
                    ) : null}
                  </span>
                ) : null}
                <Attachments ownerType="refund" ownerId={r.id} />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Phiếu xử lý tạm ẩn trong bản này (S28); bật lại ở ~/lib/features */}
      {TICKETS_ENABLED && d.status === 'confirmed' && (d.tickets.length > 0 || c.createTicket) ? (
        <section className="flex flex-col gap-1">
          <h2 className="overline m-0 px-4 text-ink-muted">Bảo hành, xử lý khiếu nại</h2>
          <div className="border-t border-line">
            {d.tickets.map((t) => (
              <div
                key={t.id}
                className="flex flex-col gap-0.5 border-b border-line bg-surface-raised px-4 py-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className={t.voided ? 'body text-ink-muted line-through' : 'body-strong'}>
                    {OUTCOME_LABEL[t.outcome]}
                    {t.compensationPercent ? ` ${t.compensationPercent}%` : ''}
                  </span>
                  <span className="caption text-ink-muted">{formatDateTimeShort(t.createdAt)}</span>
                </div>
                <span className="body break-words">{t.issue}</span>
                <span className="caption text-ink-muted">
                  {CAUSE_LABEL[t.cause]} · {t.withinWarranty ? 'trong hạn' : 'hết hạn'} · {t.createdByName}
                  {t.repairedByName ? ` · thợ sửa ${t.repairedByName}` : ''}
                  {t.note ? ` · ${t.note}` : ''}
                </span>
                {t.usedBy ? (
                  <Link to="/don-hang/$id" params={{ id: t.usedBy.id }} className="caption lo-link">
                    Đã dùng ở đơn {t.usedBy.codeLabel}
                  </Link>
                ) : null}
                {t.voided ? <span className="caption text-ink-muted">Đã huỷ: {t.voidReason}</span> : null}
                {t.needsOwnerReview ? (
                  <span className="flex items-center gap-2">
                    <StatusChip tone={LABEL_TONE.needsReview}>Cần Linh xem lại</StatusChip>
                    {c.reviewTicket ? (
                      <button
                        type="button"
                        className="caption lo-tap-text lo-link"
                        onClick={() => void reviewTicket(t.id)}
                      >
                        Đã xem
                      </button>
                    ) : null}
                  </span>
                ) : null}
                {t.reviewedByName ? (
                  <span className="caption text-ink-muted">{t.reviewedByName} đã xem lại</span>
                ) : null}
                {!t.voided && !t.usedBy && c.createTicket ? (
                  <button
                    type="button"
                    className="caption lo-tap-text self-start text-danger"
                    onClick={() => open({ kind: 'voidTicket', ticketId: t.id })}
                  >
                    Huỷ phiếu
                  </button>
                ) : null}
              </div>
            ))}
          </div>
          {c.createTicket ? (
            <div className="px-4 pt-1">
              <Button block onClick={() => setTicketOpen(true)}>
                Lập phiếu xử lý
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="flex flex-col gap-2 px-4">
        {d.status === 'in_progress' && !c.edit ? (
          <Note>Chỉ {d.createdByName}, Nhung, Linh sửa được đơn này.</Note>
        ) : null}
        {c.done
          ? d.doneProblems.map((p) => (
              <Note key={p} tone="warning">
                {p}
              </Note>
            ))
          : null}
        {c.confirmBlocked ? <Note tone="warning">{c.confirmBlocked}</Note> : null}
        {secondary.length > 0 ? (
          <div
            className={cx(
              'grid gap-2',
              secondary.length >= 3 ? 'grid-cols-3' : secondary.length === 2 ? 'grid-cols-2' : 'grid-cols-1',
            )}
          >
            {canPhoto && !photoInBar ? (
              <Button onClick={() => photo.current?.openCamera()}>Chụp ảnh</Button>
            ) : null}
            {printInGrid ? (
              <Button loading={printing} loadingText="Đang in…" onClick={() => void printBill()}>
                {printed ? 'In lại bill' : 'In bill'}
              </Button>
            ) : null}
            {c.edit ? <Button onClick={props.onEdit}>Sửa đơn</Button> : null}
            {c.markReviewed ? <Button onClick={() => void markReviewed()}>Đã xem lại</Button> : null}
          </div>
        ) : null}
        {canPhoto ? (
          <button
            type="button"
            className="caption lo-tap-text lo-link self-start"
            onClick={() => photo.current?.openLibrary()}
          >
            Chọn ảnh có sẵn
          </button>
        ) : null}
        {canRefund || canCancel ? (
          <div className="flex items-center justify-between gap-3">
            {canRefund ? (
              <button
                type="button"
                className="label min-h-[44px] border-0 bg-transparent p-0 text-ink-muted"
                onClick={() => open({ kind: 'refund' })}
              >
                Hoàn tiền cho khách
              </button>
            ) : (
              <span />
            )}
            {canCancel ? (
              <button
                type="button"
                className="label min-h-[44px] border-0 bg-transparent p-0 text-danger"
                onClick={() => open({ kind: 'cancel' })}
              >
                Huỷ đơn
              </button>
            ) : null}
          </div>
        ) : null}
        {c.cancel && d.status === 'confirmed' && d.refundable > 0 ? (
          <p className="caption m-0 text-ink-muted">
            Muốn huỷ đơn đã xác nhận: hoàn hết tiền đã thu ({formatVND(d.refundable)}) trước.
          </p>
        ) : null}
      </div>

      <div className="border-t border-line bg-surface-raised">
        <Info label="Người tạo">
          {d.createdByName} <span className="text-ink-muted">· {formatDateTimeShort(d.createdAt)}</span>
        </Info>
        {d.doneByName && d.doneAt ? (
          <Info label="Làm xong">
            {d.doneByName} <span className="text-ink-muted">· {formatDateTimeShort(d.doneAt)}</span>
          </Info>
        ) : null}
        {d.confirmedByName && d.confirmedAt ? (
          <Info label="Xác nhận">
            {d.confirmedByName} <span className="text-ink-muted">· {formatDateTimeShort(d.confirmedAt)}</span>
          </Info>
        ) : null}
        {d.status === 'cancelled' ? (
          <Info label="Lý do huỷ">
            {d.cancelReason} <span className="text-ink-muted">({d.cancelledByName})</span>
          </Info>
        ) : null}
        {d.adjustedByName && d.adjustedAt ? (
          <Info label="Sửa sau xác nhận">
            {d.adjustedByName} <span className="text-ink-muted">· {formatDateTimeShort(d.adjustedAt)}</span>
            {d.adjustReason ? <span className="block caption">“{d.adjustReason}”</span> : null}
          </Info>
        ) : null}
        {d.reviewedByName ? <Info label="Đã xem lại">{d.reviewedByName}</Info> : null}
      </div>

      <div className="px-4">
        <Button variant="quiet" onClick={() => setShowHistory((x) => !x)}>
          {showHistory ? 'Ẩn lịch sử thao tác' : 'Xem lịch sử thao tác'}
        </Button>
      </div>
      {showHistory ? <History id={d.id} /> : null}

      {/* Thanh nút dính đáy, ngay trên menu dưới (dùng chung kiểu với màn sửa đơn) */}
      {hasBar ? (
        <div className="lo-actionbar">
          {c.done ? (
            <Button
              variant="primary"
              block
              loading={busy && !dialog}
              disabled={d.doneProblems.length > 0}
              onClick={() => void markDone()}
            >
              Làm xong
            </Button>
          ) : (
            <>
              {approveFirst ? (
                <Button variant="primary" block onClick={() => open({ kind: 'approve' })}>
                  Duyệt giảm giá
                </Button>
              ) : null}
              {payDue ? (
                <Button
                  variant={c.confirm || approveFirst ? 'secondary' : 'primary'}
                  block
                  onClick={() => open({ kind: 'payment' })}
                >
                  {c.confirm || approveFirst || collectSuggestion(d) === 0
                    ? 'Ghi tiền thu'
                    : `Ghi tiền thu ${formatVND(collectSuggestion(d))}`}
                </Button>
              ) : null}
              {printInBar ? (
                <Button
                  variant={c.confirm || printed ? 'secondary' : 'primary'}
                  block
                  loading={printing}
                  loadingText="Đang in…"
                  onClick={() => void printBill()}
                >
                  {printed ? 'In lại bill' : 'In bill'}
                </Button>
              ) : null}
              {photoInBar ? (
                <Button variant="primary" block icon="camera" onClick={() => photo.current?.openCamera()}>
                  Chụp ảnh
                </Button>
              ) : null}
              {c.confirm ? (
                <Button variant="primary" block loading={busy && !dialog} onClick={confirmBill}>
                  Xác nhận bill
                </Button>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {TICKETS_ENABLED ? (
        <TicketSheet open={ticketOpen} order={d} onClose={() => setTicketOpen(false)} />
      ) : null}
      <PhotoSheet
        ref={photo}
        open={photoOpen && canPhoto}
        order={d}
        onPicked={() => setPhotoOpen(true)}
        onClose={() => setPhotoOpen(false)}
      />

      <ConfirmDialog
        open={!!dialog}
        title={
          dialog?.kind === 'confirm'
            ? `Xác nhận bill ${d.codeLabel}?`
            : dialog?.kind === 'approve'
              ? 'Duyệt mức giảm giá này?'
              : dialog?.kind === 'cancel'
                ? `Huỷ đơn ${d.codeLabel}?`
                : dialog?.kind === 'payment'
                  ? 'Ghi tiền thu'
                  : dialog?.kind === 'voidTicket'
                    ? 'Huỷ phiếu xử lý?'
                    : dialog?.kind === 'refund'
                      ? `Hoàn tiền đơn ${d.codeLabel}`
                      : 'Huỷ khoản thu?'
        }
        confirmLabel={
          dialog?.kind === 'confirm'
            ? 'Xác nhận'
            : dialog?.kind === 'approve'
              ? 'Duyệt'
              : dialog?.kind === 'cancel'
                ? 'Huỷ đơn'
                : dialog?.kind === 'payment'
                  ? 'Lưu'
                  : dialog?.kind === 'voidTicket'
                    ? 'Huỷ phiếu'
                    : dialog?.kind === 'refund'
                      ? 'Hoàn tiền'
                      : 'Huỷ khoản thu'
        }
        danger={
          dialog?.kind === 'cancel' ||
          dialog?.kind === 'void' ||
          dialog?.kind === 'voidTicket' ||
          dialog?.kind === 'refund'
        }
        busy={busy}
        confirmDisabled={dialog?.kind === 'payment' && !method}
        onConfirm={() => void run()}
        onCancel={() => setDialog(null)}
      >
        {dialog?.kind === 'confirm' ? (
          <p className="body m-0 text-ink-muted">
            Thành tiền {formatVND(d.netAmount)}, gốc {formatVND(d.grossAmount)}. Xác nhận là đồng ý mức giảm
            giá trên đơn.
          </p>
        ) : null}
        {dialog?.kind === 'cancel' && d.status === 'confirmed' ? (
          <Note tone="warning">
            Đơn đã xác nhận: huỷ thì bỏ khỏi doanh thu ngày {formatIsoDate(d.serviceDate)}.
            {c.markReviewed || c.reviewTicket ? '' : ' Linh sẽ xem lại.'}
          </Note>
        ) : null}
        {dialog?.kind === 'refund' ? (
          <>
            <p className="body m-0 text-ink-muted">
              Hoàn tối đa {formatVND(d.refundable)}. Doanh thu đơn và phần của thợ giảm theo tỷ lệ.
            </p>
            <SegmentedControl
              ariaLabel="Hoàn bằng"
              className="w-full"
              options={[
                { value: 'cash', label: 'Tiền mặt' },
                { value: 'transfer', label: 'Chuyển khoản' },
              ]}
              value={method ?? ''}
              onChange={(v) => setMethod(v as 'cash' | 'transfer')}
            />
            <MoneyInput label="Số tiền hoàn" value={amount} onValueChange={setAmount} />
          </>
        ) : null}
        {dialog?.kind === 'cancel' ||
        dialog?.kind === 'void' ||
        dialog?.kind === 'voidTicket' ||
        dialog?.kind === 'refund' ? (
          <TextArea
            label="Lý do (bắt buộc)"
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
          />
        ) : null}
        {dialog?.kind === 'void' ? (
          <p className="body m-0 text-ink-muted">
            Khoản {formatVND(dialog.amount)} sẽ không tính vào tiền đã thu.
          </p>
        ) : null}
        {dialog?.kind === 'payment' ? (
          <>
            <p className="body m-0 text-ink-muted">Còn phải thu {formatVND(d.dueAmount)}.</p>
            {d.depositPending > 0 ? (
              <Note tone="warning">
                {collectSuggestion(d) > 0
                  ? `Cọc ${formatVND(d.depositPending)} đang chờ xác nhận, nên chỉ cần thu ${formatVND(collectSuggestion(d))}.`
                  : `Cọc ${formatVND(d.depositPending)} đang chờ xác nhận, đủ trả phần còn lại.`}
              </Note>
            ) : null}
            <div className="lo-field">
              <span className="lo-field-label label">Khách trả bằng gì?</span>
              <SegmentedControl
                ariaLabel="Khách trả bằng gì"
                className="w-full"
                options={[
                  { value: 'transfer', label: 'Chuyển khoản' },
                  { value: 'cash', label: 'Tiền mặt' },
                ]}
                value={method ?? ''}
                onChange={(v) => setMethod(v as 'cash' | 'transfer')}
              />
            </div>
            <MoneyInput label="Số tiền" value={amount} onValueChange={setAmount} />
            {method === 'transfer' ? <TransferQr order={d} amount={amount} /> : null}
          </>
        ) : null}
        {error ? <Note tone="danger">{error}</Note> : null}
      </ConfirmDialog>
    </section>
  )
}

const AUDIT_LABEL: Record<string, string> = {
  created: 'Tạo đơn',
  created_from_appointment: 'Tạo đơn từ lịch',
  updated: 'Sửa đơn',
  adjusted: 'Sửa đơn đã xác nhận',
  done: 'Làm xong',
  confirmed: 'Xác nhận bill',
  cancelled: 'Huỷ đơn',
  discount_approved: 'Duyệt giảm giá',
  reviewed: 'Đã xem lại',
  payment_recorded: 'Ghi tiền thu',
  payment_voided: 'Huỷ khoản thu',
  ticket_created: 'Lập phiếu xử lý',
  ticket_voided: 'Huỷ phiếu xử lý',
  deposit_applied: 'Trừ cọc của lịch',
  tip_recorded: 'Ghi tip giữ hộ',
  refunded: 'Hoàn tiền',
}

type AuditItem = {
  id: string
  action: string
  actorName: string | null
  beforeJson: { net?: number; lines?: string[] } | null
  afterJson: { net?: number; lines?: string[]; amount?: number } | null
  reason: string | null
  occurredAt: string
}

function History(props: { id: string }) {
  const q = useQuery({
    queryKey: ['orders', 'audit', props.id],
    queryFn: () => api<{ items: AuditItem[] }>(`/api/orders/${props.id}/audit`),
  })
  if (q.isLoading) return <p className="body px-4 text-ink-muted">Đang tải…</p>
  if (q.isError) return <p className="body px-4 text-danger">{errorText(q.error)}</p>
  return (
    <div className="border-t border-line">
      {q.data?.items.map((a) => (
        <div key={a.id} className="border-b border-line bg-surface-raised px-4 py-2">
          <div className="flex justify-between gap-2">
            <span className="body-strong">{AUDIT_LABEL[a.action] ?? a.action}</span>
            <span className="caption text-ink-muted">{formatDateTimeShort(a.occurredAt)}</span>
          </div>
          <div className="caption text-ink-muted">{a.actorName ?? 'Hệ thống'}</div>
          {a.beforeJson?.net != null && a.afterJson?.net != null && a.beforeJson.net !== a.afterJson.net ? (
            <div className="caption">
              Thành tiền: {formatVND(a.beforeJson.net)} → {formatVND(a.afterJson.net)}
            </div>
          ) : null}
          {a.afterJson?.lines?.length && a.action !== 'created' ? (
            <div className="caption text-ink-muted">Sau: {a.afterJson.lines.join('; ')}</div>
          ) : null}
          {a.afterJson?.amount != null ? (
            <div className="caption">{formatVND(a.afterJson.amount)}</div>
          ) : null}
          {a.reason ? <div className="caption">“{a.reason}”</div> : null}
        </div>
      ))}
    </div>
  )
}

function Info(props: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-line px-4 py-2">
      <span className="label w-24 flex-none pt-0.5 text-ink-muted">{props.label}</span>
      <span className="body min-w-0 flex-1 break-words">{props.children}</span>
    </div>
  )
}
