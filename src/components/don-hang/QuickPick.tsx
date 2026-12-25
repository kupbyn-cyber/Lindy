// Hay dùng (S67): các ô chạm ở đầu màn lên đơn, món bán nhiều 30 ngày gần nhất trước. Giá cố định chạm là thêm; giá khoảng
// hoặc tính theo ngón thì màn cha mở bảng số lượng, giá.
import { useEffect, useMemo, useState } from 'react'
import { cx, Icon } from '~/components/ui'
import { usePopular } from '~/lib/orders'
import { pickPopular } from '~/lib/popular'
import type { Entry } from './pickers'

export function QuickPick(props: {
  entries: Entry[]
  counts: Map<string, number>
  disabled?: boolean
  onPick: (e: Entry) => void
}) {
  const popular = usePopular()
  // Chốt thứ tự một lần khi mở màn: số liệu tải lại giữa chừng không làm ô đổi chỗ dưới ngón tay
  const [keys, setKeys] = useState<string[] | null>(null)
  const ready = props.entries.length > 0 && !popular.isPending
  useEffect(() => {
    if (!ready || keys) return
    const rank = (popular.data?.items ?? []).map((x) => x.key)
    setKeys(pickPopular(props.entries, rank).map((e) => e.key))
  }, [ready, keys, popular.data, props.entries])
  const byKey = useMemo(() => new Map(props.entries.map((e) => [e.key, e])), [props.entries])

  if (!keys) {
    return (
      <div className="grid grid-cols-2 gap-2 px-4" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div key={i} className="h-[62px] rounded-[var(--radius-md)] bg-surface-sunken" />
        ))}
      </div>
    )
  }
  return (
    <div className="grid grid-cols-2 gap-2 px-4">
      {keys.map((k) => {
        const e = byKey.get(k)
        if (!e) return null
        const n = props.counts.get(k) ?? 0
        return (
          <button
            key={k}
            type="button"
            className={cx('lo-pick', n > 0 && 'is-on')}
            aria-pressed={n > 0}
            disabled={props.disabled}
            onClick={() => props.onPick(e)}
          >
            <span className="body-strong pr-5 break-words">{e.name}</span>
            <span className="caption text-ink-muted">
              {e.price}
              {n > 1 ? ` · ${n} dòng` : ''}
            </span>
            {n > 0 ? <Icon name="check" size={18} className="absolute top-2 right-2" /> : null}
          </button>
        )
      })}
    </div>
  )
}
