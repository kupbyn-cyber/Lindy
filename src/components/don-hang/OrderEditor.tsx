// Màn tạo/sửa đơn (UI04, bước 2.13). Tích chọn dịch vụ, app tự điền tiền (C09); số lượng theo ngón/hình/cái;
// giá khoảng tự điền giá thấp nhất (C14); chọn thợ từng dòng, nhiều thợ nhập tay số tiền (C10); giảm giá theo
// bậc (C15, K12). Tổng tính ngay trên máy bằng cùng hàm với server; server tính lại khi lưu [P26].
// "Nháp" là đơn đang soạn trên máy, chưa lưu (K11). S62, S63: sau Làm xong người tạo sửa trong ngày, chỉ thêm được,
// không giảm thành tiền, không đổi ngày. S64: hàng bán (Kìm) không chọn thợ, không sửa giá, không nhận giảm giá.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useBlocker, useNavigate } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Button,
  ConfirmDialog,
  cx,
  Money,
  MoneyInput,
  Note,
  QuantityStepper,
  SegmentedControl,
  StatusChip,
  TextArea,
  TextField,
  useToast,
} from '~/components/ui'
import { ApiError, api } from '~/lib/api'
import { type ExtraItem, extraItems } from '~/lib/extras'
import { TICKETS_ENABLED } from '~/lib/features'
import {
  defaultStaffOf,
  evenSplit,
  isEven,
  reassignable,
  sameStaff,
  sharedStaff,
  togglePicked,
} from '~/lib/line-staff'
import { useBranch, useCan, useMe } from '~/lib/me'
import { formatVND } from '~/lib/money'
import { type DraftLine, draftMark, draftPayload } from '~/lib/order-draft'
import {
  type ComputedItem,
  collectSuggestion,
  computeOrder,
  DISCOUNT_LABEL,
  type DiscountInput,
  type ItemInput,
  levelAtLeast,
  levelOf,
  MAX_QUANTITY,
} from '~/lib/order-math'
import { LEVEL_NOTE, lookupOf, type OrderDetail, refreshHome, useCatalog, useStaff } from '~/lib/orders'
import { LABEL_TONE } from '~/lib/status-tone'
import { addDays, formatIsoDate, toLocalDate } from '~/lib/time'
import { ExtraPick, ExtraSheet } from './ExtraSheet'
import { PriceSheet, type PriceTarget } from './PriceSheet'
import {
  CustomerPicker,
  catalogEntries,
  DiscountSheet,
  type Entry,
  ExtraLineSheet,
  type Picked,
  type PickedCustomer,
  ServiceChecklist,
  ServicePicker,
} from './pickers'
import { QuickPick } from './QuickPick'

type Line = DraftLine
type Draft = { customer: PickedCustomer; serviceDate: string; items: Line[]; discounts: DiscountInput[] }

let seq = 0
const newKey = () => `l${++seq}`

function fromDetail(d: OrderDetail): Draft {
  return {
    customer: d.customer ? { id: d.customer.id, name: d.customer.name, phoneMasked: d.customer.phone } : null,
    serviceDate: d.serviceDate,
    // Đơn Đang làm đang chia đều thì sửa giá, giảm giá vẫn tự chia lại; đơn đã xong giữ số đã chốt
    items: d.input.items.map((it) => ({
      ...it,
      key: newKey(),
      even: d.status === 'in_progress' && isEven(it.staff),
    })),
    discounts: d.input.discounts,
  }
}

export function OrderEditor(props: {
  /** Không có: tạo đơn mới. */
  order?: OrderDetail
  /** collectNow: vừa Làm xong, đơn đã xác nhận mà còn phải thu (mở hộp Ghi tiền thu một lần, S52) */
  onSaved?: (d: OrderDetail, opts?: { collectNow: boolean }) => void
  onCancel?: () => void
}) {
  const me = useMe()
  const branch = useBranch()
  const can = useCan()
  const toast = useToast()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const catalog = useCatalog()
  const staff = useStaff()
  const today = toLocalDate(new Date())
  const isEdit = !!props.order

  const [draft, setDraft] = useState<Draft>(() =>
    props.order ? fromDetail(props.order) : { customer: null, serviceDate: today, items: [], discounts: [] },
  )
  const [version, setVersion] = useState(props.order?.version ?? 1)
  // Dấu của bản đã lưu, để biết có gì chưa lưu (S69)
  const [savedMark, setSavedMark] = useState(() => draftMark(draftPayload(draft)))
  const [busy, setBusy] = useState<null | 'save' | 'done'>(null)
  const [error, setError] = useState<string | null>(null)
  const [conflict, setConflict] = useState<OrderDetail | null>(null)
  const [sheet, setSheet] = useState<null | 'services' | 'customer' | 'discount' | 'surcharge' | 'custom'>(
    null,
  )
  /** Món đang mở bảng số lượng, giá (S67) */
  const [pricing, setPricing] = useState<PriceTarget | null>(null)
  const [extra, setExtra] = useState<ExtraItem | null>(null)
  const [priceEdit, setPriceEdit] = useState<Set<string>>(new Set())
  const [adjustReason, setAdjustReason] = useState('')
  const confirmedEdit = props.order?.status === 'confirmed'
  const catalogLookup = useMemo(() => lookupOf(catalog.data), [catalog.data])
  // Dòng chia đều: tiền từng thợ luôn tính từ tiền thuần của dòng (S78)
  const items = useMemo(
    () => evenSplit(draft.items, draft.discounts, catalogLookup),
    [draft.items, draft.discounts, catalogLookup],
  )
  const payload = draftPayload({ ...draft, items })
  const dirty = draftMark(payload) !== savedMark || (confirmedEdit && !!adjustReason.trim())
  // Rời màn khi còn thay đổi chưa lưu thì hỏi lại: menu dưới, nút quay lại, vuốt quay lại (S69)
  const [askLeave, setAskLeave] = useState(false)
  const guard = dirty && !busy
  const blocker = useBlocker({
    shouldBlockFn: () => guard,
    enableBeforeUnload: () => guard,
    withResolver: true,
  })
  // Ưu đãi bù khiếu nại còn dùng được của khách đang chọn (bước 2.18); tạm ẩn cùng phiếu xử lý (S28)
  const customerId = draft.customer?.id ?? null
  const compensations = useQuery({
    queryKey: ['customers', 'compensations', customerId, props.order?.id ?? null],
    queryFn: () =>
      api<{ items: { ticketId: string; percent: number; orderCodeLabel: string }[] }>(
        `/api/customers/${customerId}/compensations${props.order ? `?excludeOrder=${props.order.id}` : ''}`,
      ),
    enabled: TICKETS_ENABLED && !!customerId,
  })
  // Mã yêu cầu sinh khi mở màn tạo đơn; mất mạng thì gửi lại cùng mã, không tạo trùng [P3]
  const requestId = useRef('')
  useEffect(() => {
    if (!isEdit) requestId.current = crypto.randomUUID()
  }, [isEdit])

  const entries = useMemo(() => catalogEntries(catalog.data), [catalog.data])
  // Món đã có ở hàng nút Làm thêm thì không lặp lại ở Hay dùng
  const quickEntries = useMemo(() => {
    const extras = new Set(extraItems(catalog.data?.services ?? []).map((x) => x.service?.id))
    return entries.filter((e) => !extras.has(e.id))
  }, [entries, catalog.data])
  const lookup = catalogLookup
  const computed = useMemo(
    () => computeOrder({ items, discounts: draft.discounts }, lookup),
    [items, draft.discounts, lookup],
  )
  const staffList = staff.data?.items ?? []
  const nameOf = (id: string) => staffList.find((s) => s.id === id)?.displayName ?? '—'
  const staffIds = staffList.map((s) => s.id)
  // Chỉ nhớ lựa chọn tay: danh sách thợ tải về sau, chưa chọn thì theo người đang lên đơn
  const [pickedStaff, setPickedStaff] = useState<string[] | null>(() => sharedStaff(draft.items))
  const defaultStaff = defaultStaffOf(staffIds, pickedStaff, me.userId)
  const [headOpen, setHeadOpen] = useState(false)
  const myLevel = levelOf(branch?.perms ?? [])
  const canPickAnyDate = can('order.confirm')
  // S63: sau Làm xong người không phải Linh, Nhung không giảm thành tiền, không đổi ngày làm dịch vụ
  const keepTotal = !!props.order && !props.order.can.reduceTotal
  const isRetail = (serviceId: string) => !!lookup.service(serviceId)?.isRetail
  /** Thợ của món thêm mới; nhiều thợ thì tự chia đều */
  const staffFor = (p?: Picked) => {
    const staff = p?.kind === 'service' && isRetail(p.id) ? [] : defaultStaff
    return { staff, by: staff, even: staff.length > 1 }
  }

  // Chọn dịch vụ ngay trong màn đơn chỉ cho đơn Đang làm; đơn đã Làm xong một chạm là đổi tiền nên giữ bảng chọn (S52)
  const inlinePicker = props.order?.status === 'in_progress'
  // Linh, Nhung hay lên đơn hộ, lịch nhiều khách có nhiều thợ: luôn thấy đủ thợ để hoa hồng vào đúng người (S52)
  const compactStaff = !can('order.confirm') && (props.order?.appointment?.guestCount ?? 1) <= 1
  const linesRef = useRef<HTMLElement>(null)

  const setItems = (fn: (items: Line[]) => Line[]) => setDraft((d) => ({ ...d, items: fn(d.items) }))
  const patchLine = (key: string, patch: Partial<ItemInput> & { even?: boolean }) =>
    setItems((items) => items.map((x) => (x.key === key ? ({ ...x, ...patch } as Line) : x)))

  function addPicked(picked: Picked[]) {
    setItems((items) => [
      ...items,
      ...picked.map(
        (p): Line =>
          p.kind === 'service'
            ? {
                key: newKey(),
                type: 'service',
                serviceId: p.id,
                quantity: 1,
                unitPrice: null,
                ...staffFor(p),
              }
            : { key: newKey(), type: 'combo', comboId: p.id, ...staffFor(p) },
      ),
    ])
  }

  const entryOf = (l: Line) =>
    l.type === 'service' ? `s:${l.serviceId}` : l.type === 'combo' ? `c:${l.comboId}` : null
  const pickedCounts = new Map<string, number>()
  for (const l of draft.items) {
    const k = entryOf(l)
    if (k) pickedCounts.set(k, (pickedCounts.get(k) ?? 0) + 1)
  }

  /** Dòng còn nguyên mặc định: chưa sửa giá, số lượng, thợ, chưa có khoản giảm. Bỏ dòng này không mất gì. */
  function pristine(line: Line, index: number) {
    const mine = defaultStaffOf(staffIds, null, me.userId)
    const expected = line.type === 'service' && isRetail(line.serviceId) ? [] : (line.by ?? mine)
    const same = sameStaff(line.staff, expected) && (line.staff.length < 2 || !!line.even)
    const noDiscount = !draft.discounts.some((x) => x.scope === index)
    if (line.type === 'service')
      return (
        same &&
        noDiscount &&
        // Đơn tải lại từ server luôn kèm giá đã lưu
        (line.unitPrice == null || line.unitPrice === lookup.service(line.serviceId)?.priceMin) &&
        line.quantity === 1 &&
        !line.belowReason
      )
    return same && noDiscount
  }

  /** Mở bảng số lượng, giá. Có `line` là sửa dòng đó, không thêm dòng thứ hai. */
  function askPrice(e: Entry, line?: Line) {
    const s = lookup.service(e.id)
    if (!s) return
    setPricing({
      id: s.id,
      name: s.name,
      unit: s.unit,
      min: s.priceMin,
      max: s.priceMax,
      retail: s.isRetail,
      line:
        line?.type === 'service'
          ? { key: line.key, quantity: line.quantity, unitPrice: line.unitPrice ?? null }
          : undefined,
    })
  }

  function toggleEntry(e: Entry) {
    const lines = draft.items.flatMap((l, i) => (entryOf(l) === e.key ? [{ l, i }] : []))
    const only = lines.length === 1 ? lines[0] : undefined
    if (e.ask && lines.length <= 1) return askPrice(e, only?.l)
    if (lines.length === 0) return addPicked([{ kind: e.kind, id: e.id }])
    if (only && pristine(only.l, only.i)) return removeLine(only.i)
    if (lines.length > 1) return toast(`${e.name} có ${lines.length} dòng. Sửa ở phần Trong đơn.`, 'error')
    toast('Dòng này đã sửa. Bỏ bằng nút X trên dòng.', 'error')
  }

  // Món đang mang thợ khác thợ mặc định: chỉ đổi khi bấm nút, không tự đổi (hoa hồng đi theo thợ của dòng)
  const others = reassignable(draft.items, defaultStaff)
  function applyStaff() {
    setItems((items) => items.map((l, i) => (others.includes(i) ? { ...l, ...staffFor() } : l)))
  }

  function removeLine(index: number) {
    setDraft((d) => ({
      ...d,
      items: d.items.filter((_, i) => i !== index),
      // Giảm của dòng bị bỏ thì bỏ theo; dòng sau dồn lên một vị trí
      discounts: d.discounts
        .filter((x) => x.scope !== index)
        .map((x) => (typeof x.scope === 'number' && x.scope > index ? { ...x, scope: x.scope - 1 } : x)),
    }))
  }

  function toggleStaff(line: Line, userId: string) {
    const on = line.staff.some((s) => s.userId === userId)
    const next = on
      ? line.staff.filter((s) => s.userId !== userId)
      : [...line.staff, { userId, amount: null }]
    // Thêm, bớt thợ của dòng thì chia đều lại; muốn khác thì bấm Sửa tiền
    patchLine(line.key, { staff: next.map((s) => ({ userId: s.userId })), even: next.length > 1 })
  }

  async function save(markDone: boolean) {
    if (computed.errors.length > 0) return setError(computed.errors[0]!)
    if (confirmedEdit && !adjustReason.trim()) return setError('Cần ghi lý do sửa đơn đã xác nhận.')
    if (markDone && computed.doneProblems.length > 0) return setError(computed.doneProblems[0]!)
    setBusy(markDone ? 'done' : 'save')
    setError(null)
    try {
      let d: OrderDetail
      if (isEdit && props.order) {
        d = await api<OrderDetail>(`/api/orders/${props.order.id}`, {
          method: 'PUT',
          body: {
            version,
            ...payload,
            ...(confirmedEdit ? { adjustReason: adjustReason.trim() } : {}),
          },
        })
      } else {
        const res = await api<{ order: OrderDetail }>('/api/orders', {
          body: { createRequestId: requestId.current, ...payload },
        })
        d = res.order
      }
      if (markDone && d.status === 'in_progress') {
        d = await api<OrderDetail>(`/api/orders/${d.id}/done`, { body: { version: d.version } })
      }
      qc.setQueryData(['orders', 'detail', d.id], d)
      refreshHome(qc)
      await qc.invalidateQueries({ queryKey: ['orders', 'list'] })
      if (markDone && d.appointment) await qc.invalidateQueries({ queryKey: ['appointments'] })
      // Đơn đã xác nhận mà còn phải thu: mở hộp Ghi tiền thu luôn, không hiện thông báo vì sẽ đè nút Lưu của hộp.
      // Đơn còn giảm giá chờ duyệt thì không: số tiền chưa chốt (S52)
      const collectNow =
        markDone && d.status === 'confirmed' && d.can.recordPayment && collectSuggestion(d) > 0
      // S41: Làm xong là xác nhận luôn; còn giảm giá chờ duyệt thì báo chờ ai
      if (!collectNow) {
        toast(
          !markDone
            ? `Đã lưu đơn ${d.codeLabel}.`
            : d.status === 'confirmed'
              ? `Đã xong, đã xác nhận bill ${d.codeLabel}.`
              : `Đã bấm Làm xong đơn ${d.codeLabel}.${d.can.confirmBlocked ? ` ${d.can.confirmBlocked}` : ''}`,
        )
      }
      if (isEdit) {
        setVersion(d.version)
        setSavedMark(draftMark(payload))
        props.onSaved?.(d, { collectNow })
      } else {
        await navigate({ to: '/don-hang/$id', params: { id: d.id }, replace: true })
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.data) setConflict(e.data as OrderDetail)
      else setError(e instanceof Error ? e.message : 'Có lỗi xảy ra. Thử lại sau.')
    } finally {
      setBusy(null)
    }
  }

  const lineNames = draft.items.map((_, i) => computed.items[i]?.name || `Dòng ${i + 1}`)
  // S64: giảm giá chỉ áp được cho dòng không phải hàng bán
  const discountLines = lineNames.flatMap((label, index) =>
    computed.items[index]?.isRetail ? [] : [{ index, label }],
  )
  const belowOld =
    keepTotal && computed.errors.length === 0 && computed.netAmount < (props.order?.netAmount ?? 0)
  const customerName = draft.customer?.name ?? props.order?.guestLabel ?? 'Khách lẻ'
  const dayName =
    draft.serviceDate === today
      ? 'Hôm nay'
      : draft.serviceDate === addDays(today, -1)
        ? 'Hôm qua'
        : formatIsoDate(draft.serviceDate)
  const defaultName = defaultStaff.length ? defaultStaff.map((s) => nameOf(s.userId)).join(', ') : 'chưa chọn'
  // Dòng tóm tắt trên thanh nút (S67): có món mà còn lỗi thì nói lỗi, để biết vì sao nút tắt
  const problem = draft.items.length > 0 ? (computed.errors[0] ?? computed.doneProblems[0]) : undefined
  const summary =
    draft.items.length === 0
      ? 'Chưa có món nào'
      : `${draft.items.length} món: ${draft.items
          .map((l, i) => {
            const c = computed.items[i]
            const many = l.type === 'service' && c && c.unit !== 'lần' ? ` × ${l.quantity} ${c.unit}` : ''
            return `${lineNames[i]}${many}`
          })
          .join(', ')}`
  const awaiting = props.order?.status === 'awaiting_confirmation'
  const levelNote = LEVEL_NOTE[computed.requiredLevel]
  const selfApproves = levelNote && levelAtLeast(myLevel, computed.requiredLevel)

  return (
    <div className="flex flex-col gap-4">
      {conflict ? (
        <div className="flex flex-col gap-2 px-4">
          <Note tone="warning">
            Đơn {conflict.codeLabel} vừa được sửa ở nơi khác. Chọn tải bản mới hoặc giữ nội dung đang sửa.
          </Note>
          <div className="flex gap-2">
            <Button
              block
              onClick={() => {
                const fresh = fromDetail(conflict)
                setDraft(fresh)
                setSavedMark(draftMark(draftPayload(fresh)))
                setAdjustReason('')
                setVersion(conflict.version)
                setConflict(null)
              }}
            >
              Tải bản mới
            </Button>
            <Button
              block
              onClick={() => {
                setVersion(conflict.version)
                setConflict(null)
              }}
            >
              Sửa tiếp
            </Button>
          </div>
        </div>
      ) : null}

      {/* Khách, ngày, thợ: đơn Đang làm gọn một dòng để món hay dùng nằm ngay màn đầu (S67) */}
      <div className="flex flex-col gap-3 px-4">
        {inlinePicker ? (
          // Tên khách đã ở tiêu đề màn
          <div className="-my-2 flex items-center justify-between gap-3">
            <span className="caption text-ink-muted">Làm {dayName.toLowerCase()}</span>
            <Button
              variant="quiet"
              className="-mr-2"
              aria-expanded={headOpen}
              onClick={() => setHeadOpen((v) => !v)}
            >
              {headOpen ? 'Đóng' : 'Đổi khách, ngày'}
            </Button>
          </div>
        ) : null}
        {!inlinePicker || headOpen ? (
          <>
            <div className="lo-card flex items-center justify-between gap-3">
              <span className="flex min-w-0 flex-col">
                <span className="caption text-ink-muted">Khách</span>
                <span className="body-strong truncate">{customerName}</span>
                {draft.customer?.phoneMasked ? (
                  <span className="caption text-ink-muted">{draft.customer.phoneMasked}</span>
                ) : null}
              </span>
              <Button variant="quiet" onClick={() => setSheet('customer')}>
                {draft.customer ? 'Đổi' : 'Chọn khách'}
              </Button>
            </div>
            {keepTotal ? (
              <div className="flex items-center justify-between gap-2">
                <span className="label">Ngày làm dịch vụ</span>
                <span className="body">{formatIsoDate(draft.serviceDate)}</span>
              </div>
            ) : canPickAnyDate ? (
              <TextField
                label="Ngày làm dịch vụ"
                type="date"
                max={today}
                value={draft.serviceDate}
                onChange={(e) => e.target.value && setDraft((d) => ({ ...d, serviceDate: e.target.value }))}
              />
            ) : (
              <div className="lo-field">
                <span className="lo-field-label label">Ngày làm dịch vụ</span>
                <SegmentedControl
                  ariaLabel="Ngày làm dịch vụ"
                  options={[
                    { value: today, label: 'Hôm nay' },
                    { value: addDays(today, -1), label: 'Hôm qua' },
                  ]}
                  value={draft.serviceDate}
                  onChange={(v) => setDraft((d) => ({ ...d, serviceDate: v }))}
                />
              </div>
            )}
          </>
        ) : null}
        {inlinePicker ? (
          <div className="flex flex-col gap-2">
            <h2 className="heading m-0 flex items-baseline justify-between gap-2">
              Ai làm?
              {defaultStaff.length > 1 ? (
                <span className="caption text-ink-muted">chia đều món chọn tiếp</span>
              ) : null}
            </h2>
            <div className="lo-chips -mx-4 px-4">
              {staffList.map((x) => {
                const on = defaultStaff.some((s) => s.userId === x.id)
                return (
                  <button
                    key={x.id}
                    type="button"
                    className={cx('lo-toggle', 'label', 'shrink-0', on && 'is-on')}
                    aria-pressed={on}
                    onClick={() =>
                      setPickedStaff(togglePicked(defaultStaff, x.id, !pickedStaff && can('order.confirm')))
                    }
                  >
                    {x.displayName}
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}
      </div>

      {inlinePicker ? (
        <>
          <section className="flex flex-col gap-2">
            <h2 className="heading m-0 px-4">Hay dùng</h2>
            <QuickPick
              entries={quickEntries}
              counts={pickedCounts}
              disabled={!staff.data}
              onPick={toggleEntry}
            />
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="heading m-0 px-4">Làm thêm</h2>
            <ExtraPick
              catalog={catalog.data}
              lines={draft.items}
              disabled={!staff.data}
              onPick={setExtra}
              onOther={() => setSheet('custom')}
            />
          </section>
          <section className="flex flex-col gap-2" aria-label="Tìm dịch vụ">
            <ServiceChecklist
              catalog={catalog.data}
              counts={pickedCounts}
              disabled={!staff.data}
              onToggle={toggleEntry}
              onAddAgain={(e) => (e.ask ? askPrice(e) : addPicked([{ kind: e.kind, id: e.id }]))}
            />
            <Button className="mx-4" icon="plus" onClick={() => setSheet('surcharge')}>
              Phụ thu
            </Button>
          </section>
        </>
      ) : null}

      {/* Dòng đơn */}
      <section ref={linesRef} className="lo-order-lines flex flex-col gap-2">
        <h2 className="heading m-0 px-4">{inlinePicker ? 'Trong đơn' : 'Dịch vụ'}</h2>
        {!catalog.data ? <p className="body m-0 px-4 text-ink-muted">Đang tải danh mục…</p> : null}
        {draft.items.length === 0 && catalog.data ? (
          <p className="body m-0 px-4 text-ink-muted">Chưa có dịch vụ.</p>
        ) : null}
        {inlinePicker && pickedStaff && others.length > 0 ? (
          <Button className="mx-4" onClick={applyStaff}>
            Áp {defaultName} cho {others.length} món đã chọn
          </Button>
        ) : null}
        {items.map((line, i) => (
          <LineCard
            key={line.key}
            index={i}
            line={line}
            c={computed.items[i]}
            staff={staffList}
            nameOf={nameOf}
            priceEditing={priceEdit.has(line.key)}
            onPriceEdit={() => setPriceEdit((s) => new Set(s).add(line.key))}
            onPatch={(patch) => patchLine(line.key, patch)}
            onToggleStaff={(uid) => toggleStaff(line, uid)}
            onSplitEven={() => patchLine(line.key, { even: true })}
            compactStaff={compactStaff}
            onRemove={() => removeLine(i)}
          />
        ))}
        {inlinePicker ? null : (
          <div className="grid grid-cols-[2fr_1fr_1fr] gap-2 px-4">
            <Button variant="primary" icon="plus" onClick={() => setSheet('services')}>
              Thêm dịch vụ
            </Button>
            <Button onClick={() => setSheet('surcharge')}>Phụ thu</Button>
            <Button onClick={() => setSheet('custom')}>Khác</Button>
          </div>
        )}
      </section>

      {/* Giảm giá */}
      <section className="flex flex-col gap-2 px-4">
        <h2 className="heading m-0">Giảm giá</h2>
        {draft.discounts.map((d, k) => {
          const amount = computed.errors.length === 0 ? computed.discounts[k]?.amount : undefined
          const label =
            d.kind === 'manual'
              ? `${d.percent ? `${d.percent}%` : formatVND(d.amount ?? 0)} · ${d.reason ?? ''}`
              : d.kind === 'complaint_compensation'
                ? `Ưu đãi bù khiếu nại ${d.percent}%`
                : DISCOUNT_LABEL[d.kind]
          return (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: khoản giảm không có mã riêng; vị trí là định danh (server lưu theo vị trí)
              key={`${k}-${d.kind}-${String(d.scope)}`}
              className="lo-card flex items-center justify-between gap-2"
            >
              <span className="flex min-w-0 flex-col">
                <span className="body truncate">{label}</span>
                <span className="caption text-ink-muted">
                  {d.scope === 'order' ? 'Cả bill' : `Dòng ${d.scope + 1}: ${lineNames[d.scope] ?? ''}`}
                </span>
              </span>
              <span className="flex items-center gap-1">
                {amount != null ? <Money value={-amount} size="sm" tone="negative" /> : null}
                <button
                  type="button"
                  className="lo-icon-btn"
                  aria-label="Bỏ khoản giảm"
                  onClick={() =>
                    setDraft((x) => ({ ...x, discounts: x.discounts.filter((_, j) => j !== k) }))
                  }
                >
                  <X size={18} strokeWidth={1.7} aria-hidden="true" />
                </button>
              </span>
            </div>
          )
        })}
        {(compensations.data?.items ?? [])
          .filter((c) => !draft.discounts.some((d) => d.ticketId === c.ticketId))
          .map((c) => (
            <Note key={c.ticketId} tone="warning">
              Khách có ưu đãi bù khiếu nại {c.percent}% (phiếu từ đơn {c.orderCodeLabel}), quán chịu, dùng một
              lần.{' '}
              <button
                type="button"
                className="lo-link font-semibold"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    discounts: [
                      ...d.discounts,
                      {
                        scope: 'order',
                        kind: 'complaint_compensation',
                        percent: c.percent,
                        ticketId: c.ticketId,
                      },
                    ],
                  }))
                }
              >
                Áp ưu đãi
              </button>
            </Note>
          ))}
        <Button icon="plus" disabled={discountLines.length === 0} onClick={() => setSheet('discount')}>
          Thêm giảm giá
        </Button>
      </section>

      {/* Tổng */}
      <section className="mx-4 lo-card flex flex-col gap-1">
        <div className="flex justify-between">
          <span className="body text-ink-muted">Tổng giá gốc</span>
          <Money value={computed.grossAmount} />
        </div>
        {computed.discountAmount > 0 ? (
          <div className="flex justify-between">
            <span className="body text-ink-muted">Giảm giá</span>
            <Money value={-computed.discountAmount} tone="negative" />
          </div>
        ) : null}
        <div className="flex items-baseline justify-between border-t border-line pt-1">
          <span className="body-strong">Thành tiền</span>
          <Money value={computed.netAmount} className="body-strong" />
        </div>
        {levelNote ? (
          <Note tone={selfApproves ? 'info' : 'warning'}>
            {selfApproves ? `${levelNote} Bạn lưu là đã duyệt mức này.` : levelNote}
          </Note>
        ) : null}
      </section>

      {confirmedEdit ? (
        <div className="flex flex-col gap-2 px-4">
          <TextArea
            label="Lý do sửa đơn đã xác nhận (bắt buộc)"
            value={adjustReason}
            maxLength={500}
            onChange={(e) => setAdjustReason(e.target.value)}
          />
          <Note>
            Doanh thu ngày {props.order ? formatIsoDate(props.order.serviceDate) : ''} đổi theo.{' '}
            {keepTotal
              ? 'Chỉ thêm được, không giảm thành tiền; cần giảm thì nhờ Nhung hoặc Linh.'
              : 'Thành tiền mới không được nhỏ hơn số đã thu.'}
          </Note>
        </div>
      ) : null}

      <div className="flex flex-col gap-2 px-4">
        {computed.errors.slice(0, 3).map((e) => (
          <Note key={e} tone="danger">
            {e}
          </Note>
        ))}
        {belowOld ? (
          <Note tone="danger">
            Thành tiền giảm từ {formatVND(props.order?.netAmount ?? 0)} xuống {formatVND(computed.netAmount)},
            cần Nhung hoặc Linh sửa.
          </Note>
        ) : null}
        {error ? <Note tone="danger">{error}</Note> : null}
      </div>

      {isEdit && props.onCancel ? (
        <button
          type="button"
          className="lo-tap-text lo-link label mx-auto"
          disabled={!!busy}
          onClick={() => (dirty ? setAskLeave(true) : props.onCancel?.())}
        >
          {inlinePicker ? 'Xem đơn, huỷ đơn' : 'Bỏ sửa'}
        </button>
      ) : null}

      <div className={cx('lo-actionbar', inlinePicker && 'has-total')}>
        {inlinePicker ? (
          <button
            type="button"
            className="lo-actionbar-total"
            aria-label={`Trong đơn: ${problem ?? summary}`}
            disabled={draft.items.length === 0}
            onClick={() => linesRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })}
          >
            <span className="lo-money title2">{formatVND(computed.netAmount)}</span>
            <span className={cx('small', problem ? 'text-danger' : 'text-ink-muted')}>
              {problem ?? summary}
            </span>
          </button>
        ) : null}
        <Button
          block={!inlinePicker}
          variant={awaiting || confirmedEdit ? 'primary' : 'secondary'}
          loading={busy === 'save'}
          disabled={!!busy || computed.errors.length > 0 || !catalog.data || belowOld}
          onClick={() => void save(false)}
        >
          Lưu
        </Button>
        {!isEdit || props.order?.status === 'in_progress' ? (
          <Button
            block={!inlinePicker}
            variant="primary"
            loading={busy === 'done'}
            disabled={
              !!busy || computed.errors.length > 0 || computed.doneProblems.length > 0 || !catalog.data
            }
            onClick={() => void save(true)}
          >
            Làm xong
          </Button>
        ) : null}
      </div>

      <ConfirmDialog
        open={askLeave || blocker.status === 'blocked'}
        title="Bỏ thay đổi chưa lưu?"
        confirmLabel="Bỏ, không lưu"
        danger
        onConfirm={() => {
          if (blocker.status === 'blocked') return blocker.proceed()
          setAskLeave(false)
          props.onCancel?.()
        }}
        onCancel={() => {
          blocker.reset?.()
          setAskLeave(false)
        }}
      >
        <p className="body m-0">
          Món, giá, thợ vừa đổi trên đơn này sẽ mất. Muốn giữ thì đóng hộp này rồi bấm Lưu.
        </p>
      </ConfirmDialog>
      <ServicePicker
        open={sheet === 'services'}
        catalog={catalog.data}
        onClose={() => setSheet(null)}
        onAdd={addPicked}
      />
      <PriceSheet
        target={pricing}
        onClose={() => setPricing(null)}
        onSave={(x) => {
          if (pricing?.line) patchLine(pricing.line.key, x)
          else if (pricing)
            setItems((items) => [
              ...items,
              {
                key: newKey(),
                type: 'service',
                serviceId: pricing.id,
                ...x,
                ...staffFor({ kind: 'service', id: pricing.id }),
              },
            ])
        }}
        onRemove={() => {
          const i = draft.items.findIndex((l) => l.key === pricing?.line?.key)
          if (i >= 0) removeLine(i)
        }}
      />
      <ExtraSheet
        item={extra}
        onClose={() => setExtra(null)}
        onAdd={(x) => setItems((items) => [...items, { key: newKey(), ...x, ...staffFor() }])}
      />
      <CustomerPicker
        open={sheet === 'customer'}
        onClose={() => setSheet(null)}
        onPick={(c) =>
          // Đổi khách thì bỏ ưu đãi bù khiếu nại của khách cũ
          setDraft((d) => ({
            ...d,
            customer: c,
            discounts: d.discounts.filter(
              (x) => x.kind !== 'complaint_compensation' || c?.id === d.customer?.id,
            ),
          }))
        }
      />
      <DiscountSheet
        open={sheet === 'discount'}
        lines={discountLines}
        onClose={() => setSheet(null)}
        onApply={(x) => setDraft((d) => ({ ...d, discounts: [...d.discounts, x] }))}
      />
      <ExtraLineSheet
        open={sheet === 'surcharge' || sheet === 'custom'}
        type={sheet === 'custom' ? 'custom' : 'surcharge'}
        onClose={() => setSheet(null)}
        onAdd={(x) =>
          setItems((items) => [
            ...items,
            { key: newKey(), type: sheet === 'custom' ? 'custom' : 'surcharge', ...x, ...staffFor() },
          ])
        }
      />
    </div>
  )
}

// ---------------------------------------------------------------- Một dòng đơn

function LineCard(props: {
  index: number
  line: Line
  c: ComputedItem | undefined
  staff: { id: string; displayName: string }[]
  nameOf: (id: string) => string
  priceEditing: boolean
  onPriceEdit: () => void
  onPatch: (patch: Partial<ItemInput> & { even?: boolean }) => void
  onToggleStaff: (userId: string) => void
  onSplitEven: () => void
  compactStaff: boolean
  onRemove: () => void
}) {
  const { line, c } = props
  // Một thợ, người thường lên đơn cho chính mình: chỉ hiện tên, bấm Đổi thợ mới hiện danh sách
  const [staffOpen, setStaffOpen] = useState(false)
  const staffCollapsed = props.compactStaff && line.staff.length === 1 && !staffOpen
  if (!c) return null
  const isService = line.type === 'service'
  const retail = c.isRetail
  const perUnit = isService && c.unit !== 'lần'
  const priceShown = isService ? (line.unitPrice ?? c.listMin) : c.unitPrice
  const multi = line.staff.length > 1
  const allocated = multi ? line.staff.reduce((a, s) => a + (s.amount ?? 0), 0) : 0

  return (
    <div className="mx-4 lo-card flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 flex-col">
          <span className="body-strong break-words">
            {props.index + 1}. {c.name || '—'}
          </span>
          {/* Giá cố định chưa sửa thì dòng giá bên dưới đã nói đủ */}
          {retail ? (
            <span className="caption text-ink-muted">
              Hàng bán {formatVND(c.listMin)}/{c.unit} · không giảm giá, không chia thợ
            </span>
          ) : isService && c.priceMode !== 'custom' && !perUnit && !props.priceEditing ? null : (
            <span className="caption text-ink-muted">
              {line.type === 'combo'
                ? 'Combo · giá niêm yết'
                : line.type === 'surcharge'
                  ? 'Phụ thu'
                  : line.type === 'custom'
                    ? 'Dịch vụ nhập tay'
                    : c.priceMode === 'custom'
                      ? `Khoảng ${formatVND(c.listMin)}–${formatVND(c.listMax)}${perUnit ? `/${c.unit}` : ''}`
                      : `Niêm yết ${formatVND(c.listMin)}${perUnit ? `/${c.unit}` : ''}`}
            </span>
          )}
        </span>
        <button
          type="button"
          className="lo-icon-btn -mt-2 -mr-2"
          aria-label="Bỏ dòng"
          onClick={props.onRemove}
        >
          <X size={20} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>

      {isService ? (
        <div className={cx('grid items-end gap-2', perUnit ? 'grid-cols-[auto_1fr]' : 'grid-cols-1')}>
          {perUnit ? (
            <div className="lo-field">
              <span className="lo-field-label label">Số {c.unit}</span>
              <QuantityStepper
                unit={c.unit}
                value={line.quantity}
                max={MAX_QUANTITY}
                onChange={(quantity) => props.onPatch({ quantity })}
              />
            </div>
          ) : null}
          {retail ? (
            <span className="body justify-self-end">{formatVND(c.grossAmount)}</span>
          ) : c.priceMode === 'custom' || props.priceEditing ? (
            <MoneyInput
              label={perUnit ? `Giá mỗi ${c.unit}` : 'Giá'}
              value={priceShown}
              onValueChange={(v) => props.onPatch({ unitPrice: v })}
            />
          ) : (
            <div className="flex items-center justify-between">
              <span className="body">{formatVND(priceShown)}</span>
              <Button variant="quiet" onClick={props.onPriceEdit}>
                Sửa giá
              </Button>
            </div>
          )}
        </div>
      ) : null}

      {(line.type === 'surcharge' || line.type === 'custom') && (
        <div className="grid grid-cols-[1fr_1fr] gap-2">
          <TextField
            label="Tên"
            value={line.name}
            maxLength={100}
            onChange={(e) => props.onPatch({ name: e.target.value })}
          />
          <MoneyInput
            label="Số tiền"
            value={line.amount}
            onValueChange={(v) => props.onPatch({ amount: v ?? 0 })}
          />
        </div>
      )}

      {c.belowAmount > 0 && isService ? (
        <TextField
          label="Lý do giá thấp hơn (cần Nhung duyệt)"
          value={line.belowReason ?? ''}
          maxLength={200}
          error={!line.belowReason?.trim() ? 'Cần ghi lý do.' : undefined}
          onChange={(e) => props.onPatch({ belowReason: e.target.value })}
        />
      ) : null}
      {c.outOfRange ? (
        <span>
          <StatusChip tone={LABEL_TONE.outOfRange}>Vượt khoảng giá</StatusChip>
        </span>
      ) : null}

      <div className={cx('flex flex-col gap-2', retail && 'hidden')}>
        {staffCollapsed ? (
          <div className="flex items-center justify-between gap-2">
            <span className="label">
              Thợ: <span className="body-strong">{props.nameOf(line.staff[0]!.userId)}</span>
            </span>
            <Button variant="quiet" onClick={() => setStaffOpen(true)}>
              Đổi thợ
            </Button>
          </div>
        ) : (
          <span className="label">Thợ làm</span>
        )}
        <div className={cx('flex flex-wrap gap-2', staffCollapsed && 'hidden')}>
          {props.staff.map((s) => {
            const on = line.staff.some((x) => x.userId === s.id)
            return (
              <button
                key={s.id}
                type="button"
                className={cx('lo-toggle', 'label', on && 'is-on')}
                aria-pressed={on}
                onClick={() => props.onToggleStaff(s.id)}
              >
                {s.displayName}
              </button>
            )
          })}
        </div>
        {line.staff.length === 0 ? <span className="caption text-danger">Chưa chọn thợ.</span> : null}
        {multi && line.even ? (
          <div className="flex items-center justify-between gap-2">
            <span className="body min-w-0">
              Chia đều:{' '}
              {line.staff.map((s) => `${props.nameOf(s.userId)} ${formatVND(s.amount ?? 0)}`).join(', ')}
            </span>
            <Button
              variant="quiet"
              className="shrink-0"
              onClick={() => props.onPatch({ staff: line.staff, even: false })}
            >
              Sửa tiền
            </Button>
          </div>
        ) : multi ? (
          <div className="flex flex-col gap-2">
            {line.staff.map((s) => (
              <MoneyInput
                key={s.userId}
                label={`Phần của ${props.nameOf(s.userId)}`}
                value={s.amount ?? null}
                onValueChange={(v) =>
                  props.onPatch({
                    staff: line.staff.map((x) => (x.userId === s.userId ? { ...x, amount: v } : x)),
                    even: false,
                  })
                }
              />
            ))}
            <div className="flex items-center justify-between gap-2">
              <span className={cx('caption', allocated === c.netAmount ? 'text-ink-muted' : 'text-danger')}>
                Đã chia {formatVND(allocated)} / {formatVND(c.netAmount)}
              </span>
              <Button variant="quiet" onClick={props.onSplitEven}>
                Chia đều
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex items-baseline justify-between border-t border-line pt-2">
        <span className="caption text-ink-muted">
          {c.discountAmount > 0
            ? `Gốc ${formatVND(c.grossAmount)} · giảm ${formatVND(c.discountAmount)}`
            : 'Thành tiền'}
        </span>
        <Money value={c.netAmount} />
      </div>
    </div>
  )
}
