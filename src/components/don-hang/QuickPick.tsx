// Hay dùng (S67): các dòng chạm ở đầu màn lên đơn, món bán nhiều 30 ngày gần nhất trước. Giá cố định chạm là thêm; giá khoảng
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

  if (!keys) return <div className="lo-group mx-4 h-[416px]" aria-hidden="true" />
  return (
    <div className="lo-group mx-4">
      {keys.map((k) => {
        const e = byKey.get(k)
        if (!e) return null
        const n = props.counts.get(k) ?? 0
        return (
          <button
            key={k}
            type="button"
            className="lo-row lo-row-action"
            aria-pressed={n > 0}
            disabled={props.disabled}
            onClick={() => props.onPick(e)}
          >
            <span className={cx('lo-check', n > 0 && 'is-on')} aria-hidden="true">
              {n > 0 ? <Icon name="check" size={16} /> : null}
            </span>
            <span className="body min-w-0 flex-1 break-words">
              {e.name}
              {n > 1 ? ` × ${n} dòng` : ''}
            </span>
            <span className="caption flex-none text-ink-muted">{e.price}</span>
          </button>
        )
      })}
    </div>
  )
}
