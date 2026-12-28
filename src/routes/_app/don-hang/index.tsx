// UI03 — Danh sách đơn (PRD §6.4): lọc ngày, trạng thái, tìm tên/SĐT/mã đơn; tổng doanh thu đơn đã xác nhận.
// K09: thợ chỉ thấy đơn mình tạo và đơn có phần mình làm, tổng chỉ có phần của mình.
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import {
  cx,
  Icon,
  IconButton,
  Money,
  Note,
  ScreenHeader,
  SegmentedControl,
  StatusChip,
} from '~/components/ui'
import { api, errorText } from '~/lib/api'
import {
  ORDER_FILTERS,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  type OrderFilterValue,
  type OrderList,
  type OrderListItem,
  PAYMENT_LABEL,
  PAYMENT_TONE,
  useOrders,
} from '~/lib/orders'
import { addDays, formatIsoDate, isIsoDate, toLocalDate } from '~/lib/time'

// xl: chỉ đơn cần Linh xem lại (P31, K18, K15), trong 31 ngày gần nhất
type Search = { d?: string; loc?: OrderFilterValue; xl?: boolean }

export const Route = createFileRoute('/_app/don-hang/')({
  validateSearch: (s: Record<string, unknown>): Search => ({
    d: typeof s.d === 'string' && isIsoDate(s.d) ? s.d : undefined,
    loc: ORDER_FILTERS.some((f) => f.value === s.loc) ? (s.loc as OrderFilterValue) : undefined,
    xl: s.xl === true || s.xl === 'true' ? true : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => {
    if (typeof window === 'undefined') return
    const today = toLocalDate(new Date())
    const params = deps.xl
      ? { from: today, to: today, filter: 'all' as OrderFilterValue, review: true }
      : { from: deps.d ?? today, to: deps.d ?? today, filter: deps.loc ?? 'all', q: undefined }
    const qs = new URLSearchParams({ from: params.from, to: params.to, filter: params.filter })
    if (params.review) qs.set('review', '1')
    void context.queryClient.prefetchQuery({
      queryKey: ['orders', 'list', params],
      queryFn: () => api<OrderList>(`/api/orders?${qs.toString()}`),
    })
  },
  head: () => ({ meta: [{ title: 'Đơn hàng · LINDY OS' }] }),
  component: OrdersPage,
})

function OrdersPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: '/don-hang/' })
  const today = toLocalDate(new Date())
  const date = search.d ?? today
  const filter = search.loc ?? 'all'
  const [searchOpen, setSearchOpen] = useState(false)
  const [q, setQ] = useState('')
  const [qd, setQd] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setQd(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])
  const review = !!search.xl
  const list = useOrders(
    review
      ? { from: today, to: today, filter: 'all', review: true }
      : { from: date, to: date, filter, q: qd || undefined },
  )
  // P41: Đang làm, Chờ xác nhận, Cần xem lại xem mọi ngày (server bỏ lọc ngày)
  const allDates = review || filter === 'in_progress' || filter === 'awaiting_confirmation'
  const go = (patch: Partial<Search>) =>
    navigate({ search: (prev: Search) => ({ ...prev, ...patch }), replace: true })
  const dayChoice = date === today ? 'today' : date === addDays(today, -1) ? 'yesterday' : 'other'
  const s = list.data?.summary
  const counts = list.data?.counts

  return (
    <section className="flex flex-col gap-3">
      <ScreenHeader
        title="Đơn hàng"
        actions={
          <>
            <IconButton
              label={searchOpen ? 'Đóng tìm kiếm' : 'Tìm tên, SĐT, mã đơn'}
              onClick={() => {
                setSearchOpen((x) => !x)
                setQ('')
              }}
            >
              <Icon name={searchOpen ? 'x' : 'search'} size={24} />
            </IconButton>
            {/* Lịch chọn ngày của máy nằm dưới biểu tượng: chạm là mở, không cần ô nhập riêng */}
            <span className="lo-icon-btn relative overflow-hidden">
              <Icon name="calendar" size={24} />
              <input
                type="date"
                aria-label="Chọn ngày"
                className="lo-date-cover"
                max={today}
                value={date}
                onChange={(e) =>
                  e.target.value && go({ d: e.target.value === today ? undefined : e.target.value })
                }
              />
            </span>
          </>
        }
      />
      <div className="flex flex-col gap-3 px-4">
        <SegmentedControl
          ariaLabel="Ngày"
          options={[
            { value: 'today', label: 'Hôm nay' },
            { value: 'yesterday', label: 'Hôm qua' },
            ...(dayChoice === 'other' ? [{ value: 'other', label: formatIsoDate(date).slice(0, 5) }] : []),
          ]}
          value={dayChoice}
          onChange={(v) => v !== 'other' && go({ d: v === 'today' ? undefined : addDays(today, -1) })}
        />
        {searchOpen ? (
          <input
            className="lo-input input-text"
            placeholder="Tên, SĐT, #mã"
            aria-label="Tìm tên, SĐT, mã đơn"
            value={q}
            enterKeyHint="search"
            // biome-ignore lint/a11y/noAutofocus: mở ô tìm thì gõ ngay
            autoFocus
            onChange={(e) => setQ(e.target.value)}
          />
        ) : null}
        {/* Lọc một chạm, có số đơn (S74): trạng thái không có đơn nào thì ẩn. Đang tìm thì số không còn đúng nên bỏ */}
        <fieldset className="lo-chips -mx-4 m-0 min-w-0 border-0 px-4 py-0">
          <legend className="sr-only">Lọc trạng thái</legend>
          {ORDER_FILTERS.filter((f) => f.value === 'all' || f.value === filter || counts?.[f.value]).map(
            (f) => (
              <button
                key={f.value}
                type="button"
                className={cx('lo-toggle', 'label', 'shrink-0', f.value === filter && 'is-on')}
                aria-pressed={f.value === filter}
                onClick={() => go({ loc: f.value === 'all' ? undefined : f.value })}
              >
                {f.label}
                {counts && !qd && !review ? ` · ${counts[f.value]}` : ''}
              </button>
            ),
          )}
        </fieldset>
      </div>

      {review ? (
        <div className="px-4">
          <Note>
            Đơn cần Linh xem lại, mọi ngày.{' '}
            <button type="button" className="lo-link" onClick={() => go({ xl: undefined })}>
              Bỏ lọc
            </button>
          </Note>
        </div>
      ) : null}

      {allDates && !review ? (
        <div className="px-4">
          <Note>Đang xem mọi ngày, mới nhất trước.</Note>
        </div>
      ) : null}

      {s && !allDates ? <DaySummary s={s} all={!!list.data?.revenueAll} /> : null}

      {list.isError ? (
        <div className="px-4">
          <Note tone="danger">{errorText(list.error)}</Note>
        </div>
      ) : null}
      <div className="lo-group mx-4">
        {list.isLoading ? (
          <div aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="lo-row">
                <span className="lo-row-main flex flex-col gap-1.5">
                  <span className="h-4 w-36 rounded bg-surface-sunken" />
                  <span className="h-3.5 w-48 rounded bg-surface-sunken" />
                </span>
                <span className="h-4 w-20 rounded bg-surface-sunken" />
              </div>
            ))}
          </div>
        ) : null}
        {list.data && list.data.items.length === 0 ? (
          <p className="body m-0 px-4 py-3 text-ink-muted">Không có đơn nào.</p>
        ) : null}
        {list.data?.items.map((o) => (
          <OrderRow key={o.id} o={o} showDate={allDates} />
        ))}
      </div>
    </section>
  )
}

type Summary = NonNullable<NonNullable<ReturnType<typeof useOrders>['data']>['summary']>

/** Số của ngày đang xem: thợ một số là phần của mình; Linh, Nhung doanh thu, đã thu, còn nợ, từng thợ. */
function DaySummary(props: { s: Summary; all: boolean }) {
  const { s } = props
  const own = props.all ? null : (s.byStaff[0]?.amount ?? 0)
  return (
    <div className="flex flex-col gap-3 px-4">
      <div className="flex flex-col">
        <span className="caption text-ink-muted">
          {props.all ? 'Doanh thu' : 'Phần của bạn'}, {s.orderCount} đơn
          {s.awaitingCount ? `, ${s.awaitingCount} chờ xác nhận` : ''}
        </span>
        <Money value={own ?? s.netAmount ?? 0} size="xl" />
      </div>
      {s.netAmount != null ? (
        <div className="lo-card flex flex-col gap-1">
          <Row label="Đã thu" value={s.paidAmount ?? 0} />
          <Row label="Còn khách nợ" value={s.dueAmount ?? 0} />
          {s.discountAmount ? <Row label="Giảm giá" value={s.discountAmount} /> : null}
          {props.all && s.byStaff.length ? (
            <div className="mt-1 flex flex-col gap-1 border-t border-line pt-2">
              {s.byStaff.map((b) => (
                <Row key={b.userId} label={b.name} value={b.amount} />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function Row(props: { label: string; value: number }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="body text-ink-muted">{props.label}</span>
      <Money value={props.value} />
    </div>
  )
}

/** Một dòng đơn (S80): tên khách trước, mã đơn và giờ ở dòng phụ. Đã thu đủ là chuyện bình thường nên không gắn nhãn. */
export function OrderRow(props: { o: OrderListItem; showDate?: boolean }) {
  const o = props.o
  const chip =
    o.status !== 'confirmed' ? (
      <StatusChip tone={ORDER_STATUS_TONE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</StatusChip>
    ) : o.paymentStatus !== 'paid' ? (
      <StatusChip tone={PAYMENT_TONE[o.paymentStatus]}>{PAYMENT_LABEL[o.paymentStatus]}</StatusChip>
    ) : null
  return (
    <Link to="/don-hang/$id" params={{ id: o.id }} className="lo-row lo-row-action">
      <span className="lo-row-main">
        <span className="body lo-row-title">{o.customerName ?? 'Khách lẻ'}</span>
        <span className="lo-row-meta caption">
          {[
            `${props.showDate ? `${formatIsoDate(o.serviceDate).slice(0, 5)} ` : ''}${o.createdTime}`,
            o.staffNames.join(', '),
            o.codeLabel,
            o.needsApproval ? 'giảm chờ duyệt' : '',
            o.needsOwnerReview ? 'cần xem lại' : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      <span className="lo-row-side">
        <Money value={o.netAmount} tone={o.status === 'cancelled' ? 'muted' : undefined} />
        {chip}
      </span>
    </Link>
  )
}
