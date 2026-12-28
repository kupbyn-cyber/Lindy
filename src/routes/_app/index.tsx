// UI02 — Tổng quan, làm lại ở Đợt 6E (S14) cho mọi người. Đầu trang là các chỉ số chữ to: Linh, Nhung thấy số toàn
// quán (doanh thu hôm nay, số khách hôm nay, đã thu / còn nợ, tiền mặt và tài khoản, doanh thu tháng); thợ thấy số
// của chính mình (K09). Biểu đồ doanh thu 30 ngày. "Cần xử lý" gộp thành một thẻ đếm số việc, bấm vào mới xem.
// S73: xem Toàn quán thì Cần xử lý mở sẵn ngay dưới doanh thu, rồi chấm công, khách sắp tới, biểu đồ.
// S75: tài khoản thợ mở ra là màn Hôm nay: khách tới giờ chưa có đơn, khách sắp tới, ra ca, rồi mới tới số tiền.
// S44: Linh, Nhung cũng làm khách nên có ô chuyển Toàn quán · Cá nhân; Cá nhân hiện chỉ số và biểu đồ như màn của thợ.
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { type CSSProperties, type ReactNode, useState } from 'react'
import { Bell } from '~/components/Bell'
import { AttendanceCard, useCheckOutDue, useNeedsCheckIn } from '~/components/cong/AttendanceCard'
import { AttentionPanel, attentionGroups, useAttention } from '~/components/lich/AttentionPanel'
import { DueToday } from '~/components/lich/DueToday'
import { TodaySummary } from '~/components/lich/TodaySummary'
import { AppointmentRows } from '~/components/lich/views'
import { cx, Icon, Money, ScreenHeader, SegmentedControl } from '~/components/ui'
import { api } from '~/lib/api'
import { CASH_CLOSE_ENABLED } from '~/lib/features'
import { useCan } from '~/lib/me'
import { formatVND } from '~/lib/money'
import { formatIsoDate, formatYearMonth, toLocalDate, weekdayLong } from '~/lib/time'
import type { HomeBlock, HomeFigures, homeSummary, overview } from '~/server/reports/service'

export const Route = createFileRoute('/_app/')({
  loader: ({ context }) => {
    if (typeof window === 'undefined') return
    const qc = context.queryClient
    const perms = context.me.branches[0]?.perms ?? []
    const today = toLocalDate(new Date())
    void qc.prefetchQuery({ queryKey: ['orders', 'home'], queryFn: () => api<Summary>('/api/home') })
    void qc.prefetchQuery({
      queryKey: ['orders', 'overview', 'month'],
      queryFn: () => api<Data>('/api/overview?period=month'),
    })
    void qc.prefetchQuery({
      queryKey: ['appointments', 'list', { from: today, to: today, filter: 'active' }],
      queryFn: () => api(`/api/appointments?from=${today}&to=${today}&filter=active`),
    })
    if (perms.includes('appointments.manage_all')) {
      void qc.prefetchQuery({
        queryKey: ['appointments', 'attention'],
        queryFn: () => api('/api/appointments/attention'),
      })
    }
    if (perms.includes('attendance.own')) {
      void qc.prefetchQuery({
        queryKey: ['attendance', 'today'],
        queryFn: () => api('/api/attendance?view=today'),
      })
    }
  },
  head: () => ({ meta: [{ title: 'Tổng quan · LINDY OS' }] }),
  component: Overview,
})

type Data = Awaited<ReturnType<typeof overview>>
type Summary = Awaited<ReturnType<typeof homeSummary>>

function Overview() {
  const can = useCan()
  // S66: số tiền đầu trang tải riêng, nhẹ, hiện trước; không phải chờ lương, lãi, biểu đồ
  const s = useQuery({
    queryKey: ['orders', 'home'],
    queryFn: () => api<Summary>('/api/home'),
    placeholderData: (prev) => prev,
  })
  // Số liệu tháng cho phần dưới (thợ, cọc, lãi), quỹ, Cần xử lý; biểu đồ ở data.home
  const q = useQuery({
    queryKey: ['orders', 'overview', 'month'],
    queryFn: () => api<Data>('/api/overview?period=month'),
    placeholderData: (prev) => prev,
  })
  const d = q.data
  // S44: người xem số toàn quán chuyển được sang số của chính mình
  const both = can('revenue.read_branch')
  const canManageBooking = can('appointments.manage_all')
  // Gọi song song ngay lúc mở màn để tránh waterfall chờ overview xong mới tải việc của lịch
  useAttention(canManageBooking)
  const due = useCheckOutDue()
  const needsCheckIn = useNeedsCheckIn()
  const [view, setView] = useState<HomeFigures['scope']>('branch')
  const f = view === 'mine' && s.data?.homeMine ? s.data.homeMine : s.data?.home
  const h = view === 'mine' && d?.homeMine ? d.homeMine : d?.home
  const branchView = view === 'branch'
  const today = s.data?.date ?? d?.to
  const month = today ? today.slice(5, 7) : ''

  if (!both)
    return (
      <section className="flex flex-col gap-5 px-4">
        <div>
          <ScreenHeader
            className="-mx-4"
            title="Hôm nay"
            sub={today ? `${weekdayLong(today)} ${formatIsoDate(today).slice(0, 5)}` : ' '}
            actions={<Bell />}
          />
        </div>
        {needsCheckIn ? <AttendanceCard /> : null}
        <DueToday />
        {needsCheckIn ? null : <AttendanceCard due={due} />}
        {d ? <AttentionCard d={d} canManageBooking={can('appointments.manage_all')} /> : null}
        {s.isError || q.isError ? <LoadError queries={[s, q]} /> : null}
        {f ? <MoneyStrip f={f} myPay={d?.myPay} waitPay={q.isPending && can('payroll.read_own')} /> : null}
        {h ? <RevenueChart key={h.scope} series={h.series} mine /> : null}
      </section>
    )

  return (
    <section className="flex flex-col gap-5 px-4">
      <div>
        <ScreenHeader
          className="-mx-4"
          title="Tổng quan"
          sub={today ? `${weekdayLong(today)} ${formatIsoDate(today).slice(0, 5)}` : ' '}
          actions={<Bell />}
        />
      </div>

      <SegmentedControl
        ariaLabel="Xem doanh thu"
        options={[
          { value: 'branch', label: 'Toàn quán' },
          { value: 'mine', label: 'Cá nhân' },
        ]}
        value={view}
        onChange={(v) => setView(v as HomeFigures['scope'])}
      />

      {/* Sắp đóng cửa mà chưa ra ca: nhắc trên cùng cho mọi người (S73) */}
      {due ? <AttendanceCard due /> : null}

      {s.isError || q.isError ? <LoadError queries={[s, q]} /> : null}

      {f ? (
        <Tiles
          h={f}
          money={CASH_CLOSE_ENABLED ? d?.money : null}
          myPay={d?.myPay}
          month={month}
          closeOverdue={d?.attention.closeOverdue}
          waitMoney={CASH_CLOSE_ENABLED && q.isPending && can('money_accounts.read_balance')}
          waitPay={q.isPending && can('payroll.read_own')}
        />
      ) : s.isError ? null : (
        <TilesSkeleton />
      )}

      {branchView ? (
        <>
          {d ? (
            <AttentionCard d={d} canManageBooking={can('appointments.manage_all')} expanded />
          ) : q.isError ? null : (
            <TileSkeleton />
          )}
          {due ? null : <AttendanceCard />}
          <DueToday />
          {h ? <RevenueChart key={h.scope} series={h.series} mine={false} /> : null}
        </>
      ) : (
        <>
          {due ? null : <AttendanceCard />}
          {h ? <RevenueChart key={h.scope} series={h.series} mine={h.scope === 'mine'} /> : null}
          {d ? <AttentionCard d={d} canManageBooking={can('appointments.manage_all')} /> : null}
          <TodaySummary />
        </>
      )}

      {d?.profit != null ? (
        <Link to="/them/bao-cao" className="lo-card flex flex-col gap-1 no-underline">
          <span className="flex items-baseline justify-between gap-2">
            <span className="body">Lãi/lỗ tạm tính tháng {month}</span>
            <Money value={d.profit} tone={d.profit < 0 ? 'negative' : undefined} />
          </span>
          <span className="caption text-ink-muted">Doanh thu đến hôm nay, đã trừ lương cả tháng.</span>
        </Link>
      ) : null}

      {d?.deposits &&
      (d.deposits.held || d.deposits.pending || d.deposits.forfeited || d.deposits.received) ? (
        <section className="flex flex-col gap-2">
          <h2 className="heading m-0">Cọc Tết</h2>
          <div className="lo-card flex flex-col gap-1">
            <DepLine label="Cọc đang giữ (chưa phải doanh thu)" value={d.deposits.held} />
            {d.deposits.pending ? <DepLine label="Cọc chờ xác nhận" value={d.deposits.pending} /> : null}
            <DepLine label={`Nhận cọc tháng ${month}`} value={d.deposits.received} />
            {d.deposits.forfeited ? (
              <DepLine
                label={`Doanh thu cọc khách bỏ hẹn (${d.deposits.forfeitedByOwner.map((o) => o.name).join(', ')})`}
                value={d.deposits.forfeited}
              />
            ) : null}
          </div>
        </section>
      ) : null}

      {d?.revenue && d.byStaff.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="heading m-0">Doanh thu thợ tháng {month}</h2>
          <div className="lo-card grid grid-cols-2 gap-x-4 gap-y-1">
            {d.byStaff.map((s) => (
              <div key={s.userId} className="flex items-baseline justify-between gap-2">
                <span className="body truncate">{s.name}</span>
                <Money value={s.amount} size="sm" />
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  )
}

/** Dòng báo không tải được, bấm Thử lại chỉ tải lại phần hỏng */
function LoadError(props: { queries: { isError: boolean; refetch: () => unknown }[] }) {
  return (
    <p className="body m-0 text-danger">
      Không tải được số liệu.{' '}
      <button
        type="button"
        className="lo-link"
        onClick={() => {
          for (const x of props.queries) if (x.isError) void x.refetch()
        }}
      >
        Thử lại
      </button>
    </p>
  )
}

/** Ba số tiền của thợ, nằm dưới danh sách khách (S75) */
function MoneyStrip(props: { f: HomeFigures; myPay: Data['myPay'] | undefined; waitPay: boolean }) {
  const { f, myPay } = props
  return (
    <section className="lo-group grid grid-cols-3 gap-2 p-4">
      <Stat label="Hôm nay">
        <FitMoney value={f.today.net} max={16} />
        {f.today.open ? (
          <span className="caption text-ink-muted">+ {f.today.open} đơn chưa xong</span>
        ) : (
          <span className="caption text-ink-muted">{f.today.guests} khách</span>
        )}
      </Stat>
      <Stat label="Tháng này">
        <FitMoney value={f.month.net} max={16} />
        <span className="caption text-ink-muted">{f.month.guests} khách</span>
      </Stat>
      {myPay ? (
        <Link to="/them/luong" className="@container flex min-w-0 flex-col text-ink no-underline">
          <span className="caption text-ink-muted">Lương tạm</span>
          <FitMoney value={myPay.grossPay} max={16} />
          <span className="caption text-ink-muted">Xem phiếu ›</span>
        </Link>
      ) : props.waitPay ? (
        <Stat label="Lương tạm">
          <span className="heading">…</span>
        </Stat>
      ) : null}
    </section>
  )
}

// ---------------------------------------------------------------- Chỉ số đầu trang

function Tile(props: { label: string; children: ReactNode; sub?: ReactNode; wide?: boolean; to?: string }) {
  const body = (
    <>
      <span className="overline text-ink-muted">{props.label}</span>
      {props.children}
      {props.sub ? <span className="caption text-ink-muted">{props.sub}</span> : null}
    </>
  )
  // @container: số tiền trong ô co chữ theo bề rộng ô (FitMoney)
  const cls = cx('lo-card @container flex min-w-0 flex-col gap-1 no-underline', props.wide && 'col-span-2')
  return props.to ? (
    <Link to={props.to} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/**
 * Số tiền chữ to trong ô: tối đa `max` px, ô hẹp (máy Android rộng 360px) hay số dài thì co chữ cho vừa ô thay vì
 * tràn ra ngoài và đẩy cả trang rộng ra. Cỡ chữ tính theo bề rộng ô và số ký tự của số tiền.
 */
function FitMoney(props: { value: number; max: number; tone?: 'negative' }) {
  const style = {
    '--fit-max': `${props.max}px`,
    '--fit-chars': formatVND(props.value).length,
  } as CSSProperties
  return (
    <span className="lo-fit" style={style}>
      <Money value={props.value} size="xl" tone={props.tone} />
    </span>
  )
}

/** Số phụ trong thẻ hôm nay: nhãn trên, số dưới */
function Stat(props: { label: string; children: ReactNode }) {
  return (
    <div className="@container flex min-w-0 flex-col">
      <span className="caption text-ink-muted">{props.label}</span>
      {props.children}
    </div>
  )
}

/** Số đếm chữ to, cùng cỡ với số tiền lớn */
function Count(props: { value: number; unit: string }) {
  return (
    <span className="display-money">
      {props.value}
      <span className="body text-ink-muted"> {props.unit}</span>
    </span>
  )
}

function Tiles(props: {
  h: HomeFigures
  /** Tải sau số tiền (S66): undefined là chưa về */
  money: Data['money'] | undefined
  myPay: Data['myPay'] | undefined
  month: string
  closeOverdue: string | null | undefined
  waitMoney: boolean
  waitPay: boolean
}) {
  const { h, money, myPay, month } = props
  const openNote = h.today.open ? `+ ${h.today.open} đơn chưa xác nhận` : undefined
  if (h.scope === 'mine') {
    return (
      <div className="grid grid-cols-2 gap-3">
        <Tile label="Doanh thu của bạn hôm nay" wide sub={openNote}>
          <FitMoney value={h.today.net} max={28} />
        </Tile>
        <Tile label="Khách bạn làm hôm nay">
          <Count value={h.today.guests} unit="khách" />
        </Tile>
        <Tile label={`Doanh thu tháng ${month}`} sub={`${h.month.guests} khách`}>
          <FitMoney value={h.month.net} max={20} />
        </Tile>
        {myPay ? (
          <Tile
            label={`Lương tạm tính tháng ${formatYearMonth(myPay.month)}`}
            wide
            to="/them/luong"
            sub={`Gồm hoa hồng ${formatVND(myPay.commission)}${myPay.advances ? ` · đã tạm ứng ${formatVND(myPay.advances)}` : ''} · xem phiếu lương`}
          >
            <FitMoney value={myPay.grossPay} max={28} />
          </Tile>
        ) : props.waitPay ? (
          <TileSkeleton />
        ) : null}
      </div>
    )
  }
  return (
    <div className="grid grid-cols-2 gap-3">
      {/* Một số lớn nhất màn, các số còn lại nhỏ hơn: nhìn một cái thấy thứ bậc */}
      <Tile label="Doanh thu hôm nay" wide to="/don-hang">
        <FitMoney value={h.today.net} max={28} />
        {openNote ? <span className="caption text-ink-muted">{openNote}</span> : null}
        <div className="mt-1 grid grid-cols-3 gap-2 border-t border-line pt-2">
          <Stat label="Số khách">
            <span className="heading">{h.today.guests}</span>
          </Stat>
          <Stat label="Đã thu">
            <FitMoney value={h.today.paid ?? 0} max={16} />
          </Stat>
          <Stat label="Còn nợ">
            <FitMoney
              value={h.today.due ?? 0}
              max={16}
              tone={(h.today.due ?? 0) > 0 ? 'negative' : undefined}
            />
          </Stat>
        </div>
        <div className="flex items-baseline justify-between gap-2 border-t border-line pt-2">
          <span className="caption text-ink-muted">
            Tháng {month} · {h.month.guests} khách
          </span>
          <Money value={h.month.net} />
        </div>
      </Tile>
      {money ? (
        money.some((m) => m.balance == null) ? (
          <Tile label="Tiền trong quỹ" wide to="/them/so-tien">
            <span className="body text-ink-muted">Chưa mở sổ.</span>
          </Tile>
        ) : (
          money.map((m) => (
            <Tile key={m.id} label={m.name} to="/them/so-tien">
              <FitMoney
                value={m.balance ?? 0}
                max={20}
                tone={(m.balance ?? 0) < 0 ? 'negative' : undefined}
              />
            </Tile>
          ))
        )
      ) : props.waitMoney ? (
        <TileSkeleton />
      ) : null}
      {money && props.closeOverdue ? (
        <Link
          to="/them/chot-ngay"
          className="lo-card col-span-2 flex items-center justify-between gap-2 no-underline"
        >
          <span className="body">Chưa chốt quỹ ngày {formatIsoDate(props.closeOverdue)}</span>
          <span className="label lo-link">Chốt quỹ</span>
        </Link>
      ) : null}
    </div>
  )
}

/** Giữ chỗ cho ô tải sau, để màn không nhảy khi số về */
function TileSkeleton() {
  return <div className="lo-card col-span-2 h-[84px] bg-surface-sunken" aria-hidden="true" />
}

function TilesSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3" aria-hidden="true">
      <div className="lo-card col-span-2 h-[92px] bg-surface-sunken" />
      <div className="lo-card h-[84px] bg-surface-sunken" />
      <div className="lo-card h-[84px] bg-surface-sunken" />
    </div>
  )
}

// ---------------------------------------------------------------- Biểu đồ doanh thu 30 ngày

/** Cột doanh thu từng ngày, một màu. Chạm (hoặc trỏ chuột) vào cột để xem số của ngày đó; mặc định là hôm nay. */
function RevenueChart(props: { series: HomeBlock['series']; mine: boolean }) {
  const { series } = props
  const [sel, setSel] = useState<number | null>(null)
  const idx = sel ?? series.length - 1
  const max = Math.max(1, ...series.map((s) => s.net))
  const total = series.reduce((a, s) => a + s.net, 0)
  const top = series.reduce((b, s) => (s.net > b.net ? s : b), series[0] ?? { date: '', net: 0 })
  const cur = series[idx]
  return (
    <section className="lo-card flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="heading m-0">{props.mine ? 'Doanh thu của bạn 30 ngày' : 'Doanh thu 30 ngày'}</h2>
        <span className="caption text-ink-muted">Tổng {formatVND(total)}</span>
      </div>
      <p className="body m-0" aria-live="polite">
        {cur ? (
          <>
            <span className="text-ink-muted">
              {idx === series.length - 1 ? 'Hôm nay' : formatIsoDate(cur.date)}:{' '}
            </span>
            <span className="amount">{formatVND(cur.net)}</span>
          </>
        ) : null}
      </p>
      <div className="relative h-[112px] border-b border-line-strong">
        {/* Đường mốc cao nhất, mờ */}
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-line" />
        <span className="small absolute top-0 right-0 -translate-y-full text-ink-muted">
          {formatVND(max)}
        </span>
        {/* Cột nhỏ ~10px: vuốt ngang trên biểu đồ để chọn ngày, chạm từng cột khó trúng */}
        <fieldset
          className="absolute inset-0 m-0 flex min-w-0 touch-pan-y items-end gap-[2px] border-0 p-0"
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            const i = Math.floor(((e.clientX - r.left) / r.width) * series.length)
            setSel(Math.max(0, Math.min(series.length - 1, i)))
          }}
        >
          <legend className="sr-only">Doanh thu từng ngày</legend>
          {series.map((s, i) => (
            <button
              key={s.date}
              type="button"
              className="flex h-full min-w-0 flex-1 items-end justify-center border-0 bg-transparent p-0"
              aria-label={`${formatIsoDate(s.date)}: ${formatVND(s.net)}`}
              aria-pressed={i === idx}
              onClick={() => setSel(i)}
            >
              <span
                className={cx(
                  'block w-full max-w-[24px] rounded-t-[4px]',
                  i === idx ? 'bg-accent' : 'bg-accent/45',
                )}
                style={{ height: s.net > 0 ? `${Math.max(3, (s.net / max) * 100)}%` : 0 }}
              />
            </button>
          ))}
        </fieldset>
      </div>
      <div className="flex justify-between">
        <span className="caption text-ink-muted">
          {series[0] ? formatIsoDate(series[0].date).slice(0, 5) : ''}
        </span>
        {top.net > 0 ? (
          <span className="caption text-ink-muted">
            Cao nhất {formatIsoDate(top.date).slice(0, 5)}: {formatVND(top.net)}
          </span>
        ) : (
          <span className="caption text-ink-muted">Chưa có doanh thu</span>
        )}
        <span className="small text-ink-muted">Hôm nay</span>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- Cần xử lý

const ATTENTION_ROWS = 4

/** Một thẻ đếm số việc, bấm mới xem (S14). expanded: mở sẵn, mỗi việc một dòng (Toàn quán, S73). */
function AttentionCard(props: { d: Data; canManageBooking: boolean; expanded?: boolean }) {
  const { d } = props
  const a = d.attention
  const appt = useAttention(props.canManageBooking)
  const [open, setOpen] = useState(false)
  // Loại việc của lịch đang mở danh sách tại chỗ (chế độ mở sẵn)
  const [group, setGroup] = useState<string | null>(null)
  const links: { key: string; to: string; search?: Record<string, unknown>; text: string }[] = [
    a.awaiting
      ? {
          key: 'aw',
          to: '/don-hang',
          search: { loc: 'awaiting_confirmation' },
          text: `${a.awaiting} đơn chờ xác nhận`,
        }
      : null,
    a.ownerApproval
      ? { key: 'oa', to: '/don-hang', text: `${a.ownerApproval} đơn giảm trên 20% chờ Linh duyệt` }
      : null,
    a.myInProgress
      ? {
          key: 'mi',
          to: '/don-hang',
          search: { loc: 'in_progress' },
          text: `${a.myInProgress} đơn của bạn đang làm, chưa bấm Làm xong`,
        }
      : null,
    a.reviewTotal
      ? { key: 'rv', to: '/them/can-xem-lai', text: `${a.reviewTotal} mục cần Linh xem lại` }
      : null,
    CASH_CLOSE_ENABLED && a.closeOverdue
      ? { key: 'co', to: '/them/chot-ngay', text: `Chưa chốt quỹ ngày ${formatIsoDate(a.closeOverdue)}` }
      : null,
    a.expensesToApprove
      ? { key: 'ea', to: '/them/thu-chi', text: `${a.expensesToApprove} đề nghị chi chờ duyệt` }
      : null,
    a.expensesToPay
      ? { key: 'ep', to: '/them/thu-chi', text: `${a.expensesToPay} phiếu đã duyệt chờ chi tiền` }
      : null,
    d.money && a.tipsPending
      ? { key: 'tp', to: '/them/so-tien', text: `Tip giữ hộ chưa trả thợ: ${formatVND(a.tipsPending)}` }
      : null,
    a.pendingDays
      ? {
          key: 'pd',
          to: '/lich/cham-cong',
          search: { tab: 'bang' },
          text: `${a.pendingDays} ngày công chưa duyệt`,
        }
      : null,
    a.leavesPending
      ? {
          key: 'lp',
          to: '/lich/cham-cong',
          search: { tab: 'duyet' },
          text: `${a.leavesPending} đơn nghỉ chờ duyệt`,
        }
      : null,
    a.payrollToLock
      ? {
          key: 'pl',
          to: '/them/luong',
          search: { m: a.payrollToLock },
          text: `Bảng lương tháng ${formatYearMonth(a.payrollToLock)} chờ khoá`,
        }
      : null,
    a.payrollUnpaid
      ? { key: 'pu', to: '/them/luong', text: `${a.payrollUnpaid} phiếu lương đã khoá chưa trả đủ` }
      : null,
    a.advancesToApprove
      ? { key: 'aa', to: '/them/tam-ung', text: `${a.advancesToApprove} đề nghị tạm ứng chờ duyệt` }
      : null,
    a.advancesToPay
      ? { key: 'ap', to: '/them/tam-ung', text: `${a.advancesToPay} tạm ứng đã duyệt chờ chi` }
      : null,
    // S39: có tài khoản nhưng chưa vào ca, đăng ký nghỉ, tính lương được
    a.staffMissing.length
      ? {
          key: 'sm',
          to: '/them/nhan-vien',
          search: a.staffMissing.length === 1 ? { u: a.staffMissing[0]!.userId } : undefined,
          text:
            a.staffMissing.length === 1
              ? `${a.staffMissing[0]!.name} ${a.staffMissing[0]!.gap === 'profile' ? 'chưa có hồ sơ nhân viên' : 'chưa có chính sách lương tháng này'}`
              : `${a.staffMissing.length} người thiếu hồ sơ hoặc chính sách lương: ${a.staffMissing.map((s) => s.name).join(', ')}`,
        }
      : null,
  ].filter((x): x is NonNullable<typeof x> => !!x)
  const ad = props.canManageBooking ? appt.data : undefined
  const apptCount = ad
    ? ad.overdue.length +
      ad.customerCancel.length +
      (ad.depositsToConfirm?.length ?? 0) +
      (ad.depositsToResolve?.length ?? 0) +
      (ad.depositsToReview?.length ?? 0) +
      (ad.depositsMissing?.length ?? 0)
    : 0
  const total = links.length + apptCount
  if (props.expanded) {
    // Việc của lịch tải riêng: chờ cả hai rồi mới hiện để các dòng không chen vào giữa chừng
    if (props.canManageBooking && appt.isPending) return <TileSkeleton />
    const groups = ad ? attentionGroups(ad) : []
    const rows = [
      ...groups.map((g) => (
        <div key={g.key}>
          <button
            type="button"
            className="lo-row lo-row-action"
            aria-expanded={group === g.key}
            onClick={() => setGroup((x) => (x === g.key ? null : g.key))}
          >
            <span className="body">
              {g.items.length} {g.short.startsWith('cọc') ? '' : 'lịch '}
              {g.short}
            </span>
            <Icon
              name="chevron-right"
              size={20}
              className={cx('text-ink-muted transition-transform', group === g.key && 'rotate-90')}
            />
          </button>
          {group === g.key ? <AppointmentRows items={g.items} showDate /> : null}
        </div>
      )),
      ...links.map((l) => (
        <Link key={l.key} to={l.to} search={l.search as never} className="lo-row lo-row-action">
          <span className="body">{l.text}</span>
          <Icon name="chevron-right" size={20} className="text-ink-muted" />
        </Link>
      )),
    ]
    const shown = open ? rows : rows.slice(0, ATTENTION_ROWS)
    return (
      <section className="lo-group flex flex-col">
        <h2 className="heading m-0 px-4 pt-3 pb-1">Cần xử lý{rows.length ? ` · ${rows.length} việc` : ''}</h2>
        {rows.length === 0 ? (
          <p className="body m-0 px-4 pb-3 text-ink-muted">Không có việc cần xử lý.</p>
        ) : (
          shown
        )}
        {rows.length > shown.length ? (
          <button type="button" className="lo-tap-text lo-link label mx-auto" onClick={() => setOpen(true)}>
            Xem thêm {rows.length - shown.length} việc
          </button>
        ) : null}
      </section>
    )
  }
  if (total === 0) return null
  return (
    <section className="lo-group flex flex-col gap-2">
      <button
        type="button"
        className="flex min-h-[56px] w-full items-center gap-3 border-0 bg-transparent px-4 py-3 text-left"
        aria-expanded={open}
        onClick={() => setOpen((x) => !x)}
      >
        <span className="grid h-9 min-w-9 place-items-center rounded-[var(--radius-full)] bg-warning-soft px-2 text-warning">
          <span className="body-strong">{total}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="body-strong">Cần xử lý</span>
          <span className="caption text-ink-muted">{total} việc</span>
        </span>
        <Icon name="chevron-right" size={20} className={cx('transition-transform', open && 'rotate-90')} />
      </button>
      {open ? (
        <div className="border-t border-line">
          {links.map((l) => (
            <Link key={l.key} to={l.to} search={l.search as never} className="lo-row lo-row-action">
              <span className="body">{l.text}</span>
              <span className="label lo-link">Xem</span>
            </Link>
          ))}
          {apptCount ? (
            <div className="pt-2">
              <AttentionPanel />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function DepLine(props: { label: string; value: number }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="body text-ink-muted">{props.label}</span>
      <Money value={props.value} />
    </div>
  )
}
