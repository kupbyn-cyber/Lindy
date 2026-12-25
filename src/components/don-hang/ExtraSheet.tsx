// Món làm thêm (S68): Đá, Sticker, Nhũ… chọn bằng nút, chọn mức tiền, không gõ chữ. Cả bộ hoặc từng ngón.
import { useEffect, useMemo, useState } from 'react'
import { Button, cx, Note, SegmentedControl, Sheet } from '~/components/ui'
import {
  type ExtraItem,
  type ExtraLine,
  type ExtraMode,
  eachUnit,
  extraCount,
  extraItems,
  extraLine,
  extraSteps,
} from '~/lib/extras'
import { formatVND } from '~/lib/money'
import type { Catalog } from '~/lib/orders'
import { AmountPick, QuantityPick } from './PriceSheet'

export function ExtraPick(props: {
  catalog: Catalog | undefined
  lines: { type: string; serviceId?: string; name?: string }[]
  disabled?: boolean
  onPick: (item: ExtraItem) => void
  onOther: () => void
}) {
  const items = useMemo(() => (props.catalog ? extraItems(props.catalog.services) : []), [props.catalog])
  return (
    <div className="flex flex-wrap gap-2 px-4">
      {items.map((item) => {
        const n = extraCount(item, props.lines)
        return (
          <button
            key={item.label}
            type="button"
            className={cx('lo-toggle', 'label', n > 0 && 'is-on')}
            aria-pressed={n > 0}
            disabled={props.disabled}
            onClick={() => props.onPick(item)}
          >
            {item.label}
            {n > 0 ? ` · ${n}` : ''}
          </button>
        )
      })}
      <button type="button" className="lo-toggle label" onClick={props.onOther}>
        Khác…
      </button>
    </div>
  )
}

export function ExtraSheet(props: {
  item: ExtraItem | null
  onClose: () => void
  onAdd: (line: ExtraLine) => void
}) {
  const item = props.item
  const [mode, setMode] = useState<ExtraMode>('set')
  const [quantity, setQuantity] = useState(1)
  const [price, setPrice] = useState<number | null>(null)
  const [other, setOther] = useState(false)
  useEffect(() => {
    if (!item) return
    setMode('set')
    setQuantity(1)
    setPrice(null)
    setOther(false)
  }, [item])
  if (!item) return null
  const unit = eachUnit(item)
  const result = price ? extraLine(item, { mode, quantity, price }) : null
  const total = (price ?? 0) * (mode === 'each' ? quantity : 1)

  return (
    <Sheet
      open
      title={item.label}
      onClose={props.onClose}
      footer={
        <Button
          block
          variant="primary"
          disabled={!result || !('line' in result)}
          onClick={() => {
            if (!result || !('line' in result)) return
            props.onAdd(result.line)
            props.onClose()
          }}
        >
          Thêm{total > 0 ? ` · ${formatVND(total)}` : ''}
        </Button>
      }
    >
      <SegmentedControl
        ariaLabel="Cách tính tiền"
        options={[
          { value: 'set', label: 'Cả bộ' },
          { value: 'each', label: `Từng ${unit}` },
        ]}
        value={mode}
        onChange={(v) => {
          setMode(v as ExtraMode)
          setPrice(null)
          setOther(false)
        }}
      />
      {mode === 'each' ? <QuantityPick unit={unit} value={quantity} onChange={setQuantity} /> : null}
      <AmountPick
        label={mode === 'each' ? `Giá mỗi ${unit}` : 'Số tiền cả bộ'}
        steps={extraSteps(item, mode)}
        value={price}
        other={other}
        onPick={(v) => {
          setOther(false)
          setPrice(v)
        }}
        onOther={() => {
          setOther(true)
          setPrice(null)
        }}
        onType={setPrice}
      />
      {result && 'below' in result ? (
        <Note tone="warning">Thấp hơn giá quán {formatVND(result.below)}. Chọn mức cao hơn.</Note>
      ) : null}
    </Sheet>
  )
}
