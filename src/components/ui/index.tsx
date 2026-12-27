// Thành phần giao diện viết lại từ design/design-system/components (bundle.js) cho React 19 + SSR.

import { Link } from '@tanstack/react-router'
import {
  type ButtonHTMLAttributes,
  createContext,
  type InputHTMLAttributes,
  type PointerEvent,
  type ReactNode,
  type Ref,
  type TextareaHTMLAttributes,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { formatVND } from '~/lib/money'
import type { ChipTone } from '~/lib/status-tone'
import { Icon, type IconName } from './Icon'

export type { ChipTone }
export { Icon, type IconName }

export const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' ')

// ---------------------------------------------------------------- ScreenHeader

/**
 * Đầu màn (S80). Màn chính: chữ 34px, có thể kèm một dòng phụ. Màn con (có `back`): cao 52px, dính trên cùng khi cuộn.
 */
export function ScreenHeader(props: {
  title: ReactNode
  sub?: ReactNode
  back?: { to: string; search?: Record<string, unknown>; label: string }
  actions?: ReactNode
  className?: string
}) {
  const b = props.back
  return (
    <>
      <div className={cx('lo-screen-head', b && 'has-back', props.className)}>
        {b ? (
          <Link
            to={b.to}
            search={b.search as never}
            className="lo-icon-btn no-print"
            aria-label={b.label}
            title={b.label}
          >
            <Icon name="chevron-left" size={24} />
          </Link>
        ) : null}
        <h1 className={cx('lo-screen-title', b ? 'heading' : 'screen-title')}>{props.title}</h1>
        {props.actions ? <div className="lo-screen-actions">{props.actions}</div> : null}
      </div>
      {props.sub ? <p className={cx('lo-screen-sub caption', props.className)}>{props.sub}</p> : null}
    </>
  )
}

// ---------------------------------------------------------------- Button

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Nút trong dòng danh sách: không co lại khi tên dài */
  pill?: boolean
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger'
  block?: boolean
  loading?: boolean
  loadingText?: string
  icon?: IconName
}

export function Button({
  variant = 'secondary',
  pill,
  block,
  loading,
  loadingText,
  icon,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'lo-btn',
        'button-label',
        `lo-btn-${variant}`,
        block && 'lo-btn-block',
        pill && 'lo-btn-pill',
        className,
      )}
      disabled={rest.disabled || loading}
      aria-busy={loading ? true : undefined}
    >
      {icon ? <Icon name={icon} size={20} /> : null}
      {/* Đang xử lý: giữ nguyên kích thước nút, vòng quay đè lên; chữ cho trình đọc màn hình */}
      <span className="lo-btn-text">{children}</span>
      {loading ? (
        <span className="lo-btn-spin" role="status" aria-label={loadingText ?? 'Đang lưu…'} />
      ) : null}
    </button>
  )
}

export function IconButton(
  props: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; badge?: number; children: ReactNode },
) {
  const { label, badge, children, className, ...rest } = props
  return (
    <button
      type="button"
      aria-label={badge ? `${label}, ${badge} chưa đọc` : label}
      {...rest}
      className={cx('lo-icon-btn', className)}
    >
      {children}
      {badge ? (
        <span className="lo-nav-badge" aria-hidden="true">
          {badge > 99 ? '99+' : badge}
        </span>
      ) : null}
    </button>
  )
}

// ---------------------------------------------------------------- SegmentedControl

export type SegmentOption = { value: string; label: string }

export function SegmentedControl(props: {
  options: (string | SegmentOption)[]
  value: string
  onChange?: (v: string) => void
  ariaLabel?: string
  className?: string
}) {
  return (
    <div className={cx('lo-seg', props.className)} role="tablist" aria-label={props.ariaLabel}>
      {props.options.map((o) => {
        const v = typeof o === 'string' ? o : o.value
        const l = typeof o === 'string' ? o : o.label
        const on = v === props.value
        return (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={on}
            className={cx('lo-seg-item', 'label', on && 'is-active')}
            onClick={() => props.onChange?.(v)}
          >
            {l}
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- Money

export function Money(props: {
  value: number
  size?: 'xl' | 'md' | 'sm'
  tone?: 'muted' | 'negative' | 'positive'
  sign?: boolean
  className?: string
}) {
  const size = props.size ?? 'md'
  const style = { xl: 'display-money', md: 'amount', sm: 'label' }[size]
  return (
    <span
      className={cx(
        'lo-money',
        style,
        `lo-money-${size}`,
        props.tone && `lo-tone-${props.tone}`,
        props.className,
      )}
    >
      {formatVND(props.value, { sign: props.sign })}
    </span>
  )
}

// ---------------------------------------------------------------- SummaryCard

/** Thẻ số liệu chính (design SummaryCard): một nhãn, một số tiền lớn, vài dòng giải thích. Mỗi màn một thẻ. */
export function SummaryCard(props: {
  label: string
  value: number
  rows?: { label: string; value: number; tone?: 'muted' | 'negative' | 'positive' }[]
  footnote?: ReactNode
  className?: string
}) {
  return (
    <section className={cx('lo-card', 'flex flex-col gap-1', props.className)}>
      <span className="overline text-ink-muted">{props.label}</span>
      <Money value={props.value} size="xl" />
      {props.rows?.map((r) => (
        <div key={r.label} className="flex items-baseline justify-between gap-2">
          <span className="body text-ink-muted">{r.label}</span>
          <Money value={r.value} tone={r.tone} />
        </div>
      ))}
      {props.footnote ? (
        <p className="caption m-0 border-t border-line pt-1 text-ink-muted">{props.footnote}</p>
      ) : null}
    </section>
  )
}

// ---------------------------------------------------------------- Section, Cell

/** Nhóm trên một màn: tiêu đề, số phụ bên phải, rồi một khối dòng liền nhau (kiểu nhóm của Cài đặt iPhone). */
export function Section(props: {
  title?: ReactNode
  side?: ReactNode
  footer?: ReactNode
  tone?: 'warning'
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cx('lo-section', props.className)}>
      {props.title || props.side ? (
        <div className="lo-section-head">
          <h2 className="heading m-0">{props.title}</h2>
          {props.side ? <span className="caption text-ink-muted">{props.side}</span> : null}
        </div>
      ) : null}
      <div className={cx('lo-group', props.tone && `lo-group-${props.tone}`)}>{props.children}</div>
      {props.footer ? <div className="lo-section-foot caption">{props.footer}</div> : null}
    </section>
  )
}

/**
 * Một dòng trong Section. Có `to` hoặc `onClick` thì cả phần chữ là vùng chạm; `action` là nút riêng đứng cạnh, không
 * lồng trong vùng chạm đó.
 */
export function Cell(props: {
  lead?: ReactNode
  title: ReactNode
  sub?: ReactNode
  subTone?: 'warning' | 'danger'
  side?: ReactNode
  to?: string
  params?: Record<string, string>
  search?: Record<string, unknown>
  onClick?: () => void
  expanded?: boolean
  action?: ReactNode
}) {
  const go = !!props.to || !!props.onClick
  const body = (
    <>
      {props.lead ? <span className="lo-cell-lead amount">{props.lead}</span> : null}
      <span className="lo-cell-main">
        <span className="lo-cell-title body">{props.title}</span>
        {props.sub ? (
          <span className={cx('caption', props.subTone ? `text-${props.subTone}` : 'text-ink-muted')}>
            {props.sub}
          </span>
        ) : null}
      </span>
      {props.side ? <span className="lo-cell-side body">{props.side}</span> : null}
      {go && !props.action ? (
        <Icon
          name="chevron-right"
          size={18}
          className={cx('lo-cell-chevron', props.expanded && 'rotate-90')}
        />
      ) : null}
    </>
  )
  return (
    <div className="lo-cell">
      {props.to ? (
        <Link
          to={props.to}
          params={props.params as never}
          search={props.search as never}
          className="lo-cell-body lo-cell-tap"
        >
          {body}
        </Link>
      ) : props.onClick ? (
        <button
          type="button"
          className="lo-cell-body lo-cell-tap"
          aria-expanded={props.expanded}
          onClick={props.onClick}
        >
          {body}
        </button>
      ) : (
        <div className="lo-cell-body">{body}</div>
      )}
      {props.action ? <span className="lo-cell-action">{props.action}</span> : null}
    </div>
  )
}

// ---------------------------------------------------------------- StatusChip

/** Chỉ trình bày: nhãn và tone do nơi gọi truyền, tone lấy từ ~/lib/status-tone. */
export function StatusChip(props: { tone?: ChipTone; children: ReactNode; className?: string }) {
  return (
    <span className={cx('lo-chip', 'small', `lo-chip-${props.tone ?? 'neutral'}`, props.className)}>
      {props.children}
    </span>
  )
}

// ---------------------------------------------------------------- TextField

type FieldBase = { label: string; hint?: string; error?: string; className?: string }

export function TextField(
  props: FieldBase & InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> },
) {
  const { label, hint, error, className, id, ...rest } = props
  const autoId = useId()
  const inputId = id ?? autoId
  const msgId = `${inputId}-msg`
  return (
    <div className={cx('lo-field', error && 'has-error', className)}>
      <label className="lo-field-label label" htmlFor={inputId}>
        {label}
      </label>
      <div className="lo-field-box">
        <input
          id={inputId}
          className="lo-input input-text"
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? msgId : undefined}
          {...rest}
        />
      </div>
      {error || hint ? (
        <p id={msgId} className={cx('lo-field-msg', 'caption', error && 'is-error')}>
          {error ?? hint}
        </p>
      ) : null}
    </div>
  )
}

export function TextArea(props: FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { label, hint, error, className, id, ...rest } = props
  const autoId = useId()
  const inputId = id ?? autoId
  const msgId = `${inputId}-msg`
  return (
    <div className={cx('lo-field', error && 'has-error', className)}>
      <label className="lo-field-label label" htmlFor={inputId}>
        {label}
      </label>
      <textarea
        id={inputId}
        className="lo-input input-text"
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? msgId : undefined}
        {...rest}
      />
      {error || hint ? (
        <p id={msgId} className={cx('lo-field-msg', 'caption', error && 'is-error')}>
          {error ?? hint}
        </p>
      ) : null}
    </div>
  )
}

/** Ô nhập tiền: bàn phím số, hiện nhóm nghìn "70.000", hậu tố "đ"; giá trị là số nguyên VND. */
export function MoneyInput(
  props: FieldBase & {
    value: number | null
    onValueChange: (v: number | null) => void
    disabled?: boolean
    placeholder?: string
  },
) {
  const { label, hint, error, className } = props
  const inputId = useId()
  const msgId = `${inputId}-msg`
  const text = props.value == null ? '' : String(props.value).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return (
    <div className={cx('lo-field', 'lo-field-money', error && 'has-error', className)}>
      <label className="lo-field-label label" htmlFor={inputId}>
        {label}
      </label>
      <div className="lo-field-box">
        <input
          id={inputId}
          className="lo-input input-text"
          inputMode="numeric"
          autoComplete="off"
          value={text}
          disabled={props.disabled}
          placeholder={props.placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? msgId : undefined}
          onChange={(e) => {
            const d = e.target.value.replace(/[^\d]/g, '').slice(0, 9)
            props.onValueChange(d ? Number.parseInt(d, 10) : null)
          }}
        />
        <span className="lo-field-suffix body">đ</span>
      </div>
      {error || hint ? (
        <p id={msgId} className={cx('lo-field-msg', 'caption', error && 'is-error')}>
          {error ?? hint}
        </p>
      ) : null}
    </div>
  )
}

// ---------------------------------------------------------------- Note (dòng thông tin/cảnh báo không chặn)

/** Tăng giảm số lượng (ngón, hình, cái); gõ số được. */
export function QuantityStepper(props: {
  unit: string
  value: number
  max: number
  onChange: (n: number) => void
}) {
  const set = (n: number) => props.onChange(Math.min(props.max, Math.max(1, n)))
  return (
    <div className="lo-stepper">
      <button type="button" aria-label="Bớt" onClick={() => set(props.value - 1)}>
        <Icon name="minus" size={18} className="mx-auto" />
      </button>
      <input
        inputMode="numeric"
        aria-label={`Số ${props.unit}`}
        value={props.value}
        onChange={(e) => set(Number(e.target.value.replace(/[^\d]/g, '').slice(0, 2)) || 1)}
      />
      <button type="button" aria-label="Thêm" onClick={() => set(props.value + 1)}>
        <Icon name="plus" size={18} className="mx-auto" />
      </button>
    </div>
  )
}

export function Note(props: {
  tone?: 'info' | 'warning' | 'danger'
  children: ReactNode
  className?: string
}) {
  const tone = props.tone ?? 'info'
  return (
    <div
      className={cx('lo-note', 'caption', tone !== 'info' && `lo-note-${tone}`, props.className)}
      role="status"
    >
      {tone !== 'info' ? <Icon name="alert" size={16} /> : null}
      <span>{props.children}</span>
    </div>
  )
}

// ---------------------------------------------------------------- Sheet, ConfirmDialog

/** Kéo quá mức này, hoặc hất nhanh, thì đóng bảng */
const DRAG_CLOSE_PX = 96
const DRAG_CLOSE_SPEED = 0.6

/**
 * Kéo đầu bảng xuống để đóng (S80). Bảng luôn được trả về chỗ cũ khi thả tay: nơi gọi từ chối đóng (đang lưu) thì bảng
 * vẫn nguyên vị trí, không kẹt lệch.
 */
function useDragClose(onClose: () => void) {
  const sheet = useRef<HTMLDivElement>(null)
  const from = useRef<{ y: number; t: number } | null>(null)
  const move = (dy: number) => {
    if (sheet.current) sheet.current.style.transform = dy > 0 ? `translateY(${dy}px)` : ''
  }
  const head = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest('button, input, a')) return
      from.current = { y: e.clientY, t: e.timeStamp }
      e.currentTarget.setPointerCapture(e.pointerId)
      if (sheet.current) sheet.current.style.transition = 'none'
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (from.current) move(e.clientY - from.current.y)
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      const f = from.current
      if (!f) return
      from.current = null
      const dy = e.clientY - f.y
      if (sheet.current) sheet.current.style.transition = 'transform 160ms ease-out'
      move(0)
      if (dy > DRAG_CLOSE_PX || (dy > 24 && dy / Math.max(1, e.timeStamp - f.t) > DRAG_CLOSE_SPEED)) onClose()
    },
    onPointerCancel: () => {
      from.current = null
      move(0)
    },
  }
  return { sheet, head }
}

export function Sheet(props: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!props.open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [props.open, props.onClose])
  const drag = useDragClose(props.onClose)
  if (!props.open) return null
  return (
    <>
      <div className="lo-backdrop" onClick={props.onClose} aria-hidden="true" />
      <div ref={drag.sheet} className="lo-sheet" role="dialog" aria-modal="true" aria-label={props.title}>
        <div className="lo-sheet-head" {...drag.head}>
          <h2 className="body-strong m-0 flex-1">{props.title}</h2>
          <CloseButton onClick={props.onClose} />
        </div>
        <div className="lo-sheet-body">{props.children}</div>
        {props.footer ? <div className="lo-sheet-foot">{props.footer}</div> : null}
      </div>
    </>
  )
}

export function ConfirmDialog(props: {
  open: boolean
  title: string
  children?: ReactNode
  confirmLabel: string
  /** Còn thiếu thông tin: nút xác nhận tắt */
  confirmDisabled?: boolean
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  useEffect(() => {
    if (!props.open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [props.open, props.onCancel])
  if (!props.open) return null
  return (
    <>
      {/* Đang xử lý thì chạm nền không đóng, để không mất phản hồi của thao tác đang chạy */}
      <div className="lo-backdrop" onClick={props.busy ? undefined : props.onCancel} aria-hidden="true" />
      <div className="lo-dialog" role="alertdialog" aria-modal="true" aria-label={props.title}>
        <div className="lo-dialog-head">
          <h2 className="body-strong m-0 flex-1">{props.title}</h2>
          <CloseButton onClick={props.onCancel} />
        </div>
        {props.children}
        <Button
          block
          variant={props.danger ? 'danger' : 'primary'}
          loading={props.busy}
          disabled={props.confirmDisabled}
          onClick={props.onConfirm}
        >
          {props.confirmLabel}
        </Button>
      </div>
    </>
  )
}

/** Nút X ở góc phải trên của hộp thoại và bảng trượt (S05). */
function CloseButton(props: { onClick: () => void }) {
  return (
    <button type="button" className="lo-icon-btn lo-close" aria-label="Đóng" onClick={props.onClick}>
      <Icon name="x" size={22} />
    </button>
  )
}

// ---------------------------------------------------------------- Toast

type ToastItem = { id: number; tone: 'success' | 'error'; text: string }
const ToastCtx = createContext<(text: string, tone?: 'success' | 'error') => void>(() => {})

export function ToastProvider(props: { children: ReactNode }) {
  const [item, setItem] = useState<ToastItem | null>(null)
  const seq = useRef(0)
  const show = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    seq.current += 1
    setItem({ id: seq.current, tone, text })
  }, [])
  useEffect(() => {
    if (!item) return
    const t = setTimeout(() => setItem(null), item.tone === 'error' ? 6000 : 2500)
    return () => clearTimeout(t)
  }, [item])
  return (
    <ToastCtx.Provider value={show}>
      {props.children}
      {item ? (
        <div className="lo-toast-wrap">
          <div
            key={item.id}
            className={cx('lo-toast', 'body', `lo-toast-${item.tone}`)}
            role={item.tone === 'error' ? 'alert' : 'status'}
          >
            <Icon name={item.tone === 'error' ? 'alert' : 'check'} size={20} />
            <span>{item.text}</span>
            {item.tone === 'error' ? (
              <button type="button" className="lo-icon-btn" aria-label="Đóng" onClick={() => setItem(null)}>
                <Icon name="x" size={18} />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)
