// UI15 — Màn lịch chính (module §7.1): Ngày / Tuần / Danh sách, lọc trạng thái, tìm tên hoặc SĐT, Cần xử lý.
// Đợt 6B: vuốt ngang đổi ngày/tuần, trục giờ phóng to bằng hai ngón (S10); nút "+" tạo lịch giữ nguyên (S11).
// S32: đầu màn Ngày là thẻ ngày · số lịch, người nghỉ, Cần xử lý (DayHeader); bỏ dòng hướng dẫn thao tác.
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ListFilter, Search as SearchIcon, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AppointmentForm } from '~/components/lich/AppointmentForm'
import { DayHeader } from '~/components/lich/DayHeader'
import { AppointmentRows, DateStrip, DayTimeline, GroupedList, WeekList } from '~/components/lich/views'
import { Button, Icon, IconButton, Note, ScreenHeader, SegmentedControl } from '~/components/ui'
import { api, errorText } from '~/lib/api'
import {
  FILTERS,
  type Filter,
  type ListItem,
  type Settings,
  useAppointments,
  useBookingSettings,
} from '~/lib/appointments'
import { useCan } from '~/lib/me'
import { addDays, formatIsoDate, isIsoDate, startOfWeek, toLocalDate } from '~/lib/time'

type View = 'ngay' | 'tuan' | 'ds'
type Search = { view?: View; d?: string; loc?: Filter }

export const Route = createFileRoute('/_app/lich/')({
  validateSearch: (s: Record<string, unknown>): Search => ({
    view: s.view === 'tuan' || s.view === 'ds' ? s.view : undefined,
    d: typeof s.d === 'string' && isIsoDate(s.d) ? s.d : undefined,
    loc: FILTERS.some((f) => f.value === s.loc) ? (s.loc as Filter) : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => {
    if (typeof window === 'undefined') return
    const today = toLocalDate(new Date())
    const view: View = deps.view ?? 'ngay'
    const date = deps.d ?? today
    const filter: Filter = deps.loc ?? 'active'
    const range =
      view === 'tuan'
        ? { from: startOfWeek(date), to: addDays(startOfWeek(date), 6) }
        : view === 'ds'
          ? { from: date, to: addDays(date, 13) }
          : { from: date, to: date }
    const params = { ...range, filter, q: undefined }
    const qs = new URLSearchParams({ from: range.from, to: range.to, filter })
    void context.queryClient.prefetchQuery({
      queryKey: ['appointments', 'list', params],
      queryFn: () => api<{ items: ListItem[]; settings: Settings }>(`/api/appointments?${qs.toString()}`),
    })
    void context.queryClient.prefetchQuery({
      queryKey: ['booking-settings'],
      queryFn: () => api<Settings>('/api/booking-settings'),
      staleTime: 5 * 60_000,
    })
  },
  head: () => ({ meta: [{ title: 'Lịch hẹn · LINDY OS' }] }),
  component: SchedulePage,
})

function SchedulePage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: '/lich/' })
  const can = useCan()
  const today = toLocalDate(new Date())
  const view: View = search.view ?? 'ngay'
  const date = search.d ?? today
  const filter: Filter = search.loc ?? 'active'
  const [form, setForm] = useState<{ date: string; startTime: string } | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [q, setQ] = useState('')
  const [qDebounced, setQDebounced] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])

  const range =
    view === 'tuan'
      ? { from: startOfWeek(date), to: addDays(startOfWeek(date), 6) }
      : view === 'ds'
        ? { from: date, to: addDays(date, 13) }
        : { from: date, to: date }
  const list = useAppointments({ ...range, filter, q: searchOpen && qDebounced ? qDebounced : undefined })
  const settings = useBookingSettings()
  const items = list.data?.items ?? []

  const go = (patch: Partial<Search>) =>
    navigate({ search: (prev: Search) => ({ ...prev, ...patch }), replace: true })

  const canCreate = can('appointments.create')
  const showResults = searchOpen && !!qDebounced

  return (
    <section className={`flex flex-col gap-3 ${view === 'ngay' && !showResults ? 'lo-day-screen' : ''}`}>
      <ScreenHeader
        title="Lịch"
        actions={
          <>
            <IconButton
              label={searchOpen ? 'Đóng tìm kiếm' : 'Tìm theo tên hoặc SĐT'}
              onClick={() => setSearchOpen((x) => !x)}
            >
              {searchOpen ? <X size={24} strokeWidth={1.7} /> : <SearchIcon size={24} strokeWidth={1.7} />}
            </IconButton>
            {/* Lọc trạng thái: ô chọn của máy nằm dưới biểu tượng */}
            <span className="lo-icon-btn relative overflow-hidden">
              <ListFilter size={24} strokeWidth={1.7} aria-hidden="true" />
              {filter !== 'active' ? <span className="lo-dot" aria-hidden="true" /> : null}
              <select
                className="lo-date-cover"
                aria-label="Lọc trạng thái"
                value={filter}
                onChange={(e) =>
                  go({ loc: e.target.value === 'active' ? undefined : (e.target.value as Filter) })
                }
              >
                {FILTERS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </span>
            {canCreate ? (
              <IconButton
                label="Tạo lịch"
                className="lo-icon-btn-primary"
                onClick={() => setForm({ date, startTime: date === today ? nextQuarter() : '09:00' })}
              >
                <Icon name="plus" size={22} strokeWidth={2} />
              </IconButton>
            ) : null}
          </>
        }
      />

      {searchOpen ? (
        <div className="px-4">
          <input
            className="lo-input input-text"
            placeholder="Tên hoặc SĐT khách"
            aria-label="Tìm theo tên hoặc SĐT"
            value={q}
            maxLength={100}
            // biome-ignore lint/a11y/noAutofocus: mở ô tìm thì gõ ngay
            autoFocus
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      ) : null}

      {showResults ? (
        <>
          <p className="caption m-0 px-4 text-ink-muted">Kết quả tìm “{qDebounced}”</p>
          <AppointmentRows items={items} showDate empty="Không tìm thấy lịch nào." />
        </>
      ) : (
        <>
          <div className="flex flex-col gap-2 px-4">
            <SegmentedControl
              ariaLabel="Cách xem"
              options={[
                { value: 'ngay', label: 'Ngày' },
                { value: 'tuan', label: 'Tuần' },
                { value: 'ds', label: 'Danh sách' },
              ]}
              value={view}
              onChange={(v) => go({ view: v === 'ngay' ? undefined : (v as View) })}
            />
            {filter !== 'active' ? (
              <Note>
                Chỉ xem lịch {FILTERS.find((f) => f.value === filter)?.label.toLowerCase()}.{' '}
                <button type="button" className="lo-link" onClick={() => go({ loc: undefined })}>
                  Bỏ lọc
                </button>
              </Note>
            ) : null}
          </div>

          {view === 'ngay' ? (
            <DateStrip value={date} today={today} onChange={(d) => go({ d: d === today ? undefined : d })} />
          ) : (
            <div className="flex items-center justify-between px-2">
              <Button variant="quiet" onClick={() => go({ d: addDays(date, view === 'tuan' ? -7 : -14) })}>
                ← Trước
              </Button>
              <span className="label text-ink-muted">
                {formatIsoDate(range.from).slice(0, 5)} – {formatIsoDate(range.to)}
              </span>
              <Button variant="quiet" onClick={() => go({ d: addDays(date, view === 'tuan' ? 7 : 14) })}>
                Sau →
              </Button>
            </div>
          )}

          {list.isError ? <p className="body px-4 text-danger">{errorText(list.error)}</p> : null}

          {view === 'ngay' ? (
            <>
              <DayHeader
                date={date}
                count={list.isLoading ? null : items.length}
                showAttention={can('appointments.manage_all') && date === today}
              />
              <DayTimeline
                date={date}
                items={items}
                openTime={settings.data?.openTime ?? '09:00'}
                closeTime={settings.data?.closeTime ?? '21:00'}
                onCreateAt={(t) => canCreate && setForm({ date, startTime: t })}
                onSwipe={(dir) => {
                  const d = addDays(date, dir)
                  go({ d: d === today ? undefined : d })
                }}
              />
            </>
          ) : view === 'tuan' ? (
            <WeekList
              weekStart={range.from}
              today={today}
              items={items}
              loading={list.isLoading}
              compact={filter === 'active'}
              onSwipe={(dir) => go({ d: addDays(date, 7 * dir) })}
            />
          ) : (
            <GroupedList items={items} from={range.from} to={range.to} />
          )}
        </>
      )}

      <AppointmentForm
        open={!!form}
        initial={form ?? undefined}
        defaultDurationMin={settings.data?.defaultDurationMin ?? 120}
        serviceChips={settings.data?.serviceChips ?? []}
        depositSeason={settings.data?.depositSeason}
        onClose={() => setForm(null)}
      />
    </section>
  )
}

/** Mốc 15 phút kế tiếp tính từ bây giờ (giờ Việt Nam). */
function nextQuarter() {
  const now = new Date()
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now)
  const [h, m] = p.split(':').map(Number) as [number, number]
  const t = Math.min(Math.ceil((h * 60 + m) / 15) * 15, 23 * 60)
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
