// Bảng chọn số lượng, giá cho món giá khoảng hoặc tính theo ngón, hình, cái (S67): chạm món là hỏi ngay, không tự thêm
// 1 ngón giá thấp nhất. Giá ngoài khoảng vẫn nhập được ở "Số khác"; luật duyệt, lý do ở dòng đơn giữ nguyên (C14, K12).
import { useEffect, useState } from 'react'
import { Button, cx, MoneyInput, Note, QuantityStepper, Sheet } from '~/components/ui'
import { amountSteps } from '~/lib/extras'
import { formatVND } from '~/lib/money'
import { MAX_QUANTITY } from '~/lib/order-math'

export type PriceTarget = {
  id: string
  name: string
  unit: string
  min: number
  max: number
  /** Hàng bán (S64): chỉ chọn số lượng, không sửa giá */
  retail: boolean
  /** Đang sửa dòng có sẵn trong đơn */
  line?: { key: string; quantity: number; unitPrice: number | null }
}
export type PricedLine = { quantity: number; unitPrice: number | null }

export function PriceSheet(props: {
  target: PriceTarget | null
  onClose: () => void
  onSave: (line: PricedLine) => void
  onRemove: () => void
}) {
  const t = props.target
  const [quantity, setQuantity] = useState(1)
  const [price, setPrice] = useState<number | null>(null)
  const [other, setOther] = useState(false)
  useEffect(() => {
    if (!t) return
    const now = t.line?.unitPrice ?? t.min
    setQuantity(t.line?.quantity ?? 1)
    setPrice(now)
    setOther(!amountSteps(t.min, t.max).includes(now))
  }, [t])
  if (!t) return null
  const perUnit = t.unit !== 'lần'
  const total = (price ?? 0) * (perUnit ? quantity : 1)

  return (
    <Sheet
      open
      title={t.name}
      onClose={props.onClose}
      footer={
        <>
          {t.line ? (
            <Button
              variant="danger"
              className="shrink-0"
              onClick={() => {
                props.onRemove()
                props.onClose()
              }}
            >
              Bỏ món
            </Button>
          ) : null}
          <Button
            block
            variant="primary"
            disabled={!price}
            onClick={() => {
              props.onSave({
                quantity: perUnit ? quantity : 1,
                unitPrice: t.retail || price === t.min ? null : price,
              })
              props.onClose()
            }}
          >
            {t.line ? 'Cập nhật' : 'Thêm'}
            {total > 0 ? ` · ${formatVND(total)}` : ''}
          </Button>
        </>
      }
    >
      {perUnit ? <QuantityPick unit={t.unit} value={quantity} onChange={setQuantity} /> : null}
      {t.retail ? null : (
        <AmountPick
          label={perUnit ? `Giá mỗi ${t.unit}` : 'Giá'}
          steps={amountSteps(t.min, t.max)}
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
      )}
      {price != null && price < t.min ? (
        <Note tone="warning">Thấp hơn giá quán {formatVND(t.min)}: cần ghi lý do ở dòng trong đơn.</Note>
      ) : price != null && price > t.max ? (
        <Note tone="warning">Cao hơn khoảng giá quán {formatVND(t.max)}.</Note>
      ) : null}
    </Sheet>
  )
}

/** Số lượng: mức hay gặp chạm nhanh, thêm bớt từng đơn vị. */
export function QuantityPick(props: { unit: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="lo-field">
      <span className="lo-field-label label">Số {props.unit}</span>
      <div className="flex flex-wrap items-center gap-2">
        <QuantityStepper unit={props.unit} value={props.value} max={MAX_QUANTITY} onChange={props.onChange} />
        {props.unit === 'ngón'
          ? [2, 5, 10].map((n) => (
              <button
                key={n}
                type="button"
                className={cx('lo-toggle', 'label', props.value === n && 'is-on')}
                aria-pressed={props.value === n}
                onClick={() => props.onChange(n)}
              >
                {n}
              </button>
            ))
          : null}
      </div>
    </div>
  )
}

/** Hàng mức tiền chạm nhanh, ô cuối là Số khác. */
export function AmountPick(props: {
  label: string
  steps: number[]
  value: number | null
  other: boolean
  onPick: (v: number) => void
  onOther: () => void
  onType: (v: number | null) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="lo-field">
        <span className="lo-field-label label">{props.label}</span>
        <div className="grid grid-cols-4 gap-2">
          {props.steps.map((s) => {
            const on = !props.other && props.value === s
            return (
              <button
                key={s}
                type="button"
                className={cx('lo-toggle', 'label', 'px-1!', on && 'is-on')}
                aria-pressed={on}
                aria-label={formatVND(s)}
                onClick={() => props.onPick(s)}
              >
                {s % 1000 === 0 ? `${s / 1000}k` : formatVND(s)}
              </button>
            )
          })}
          <button
            type="button"
            className={cx('lo-toggle', 'label', 'px-1!', props.other && 'is-on')}
            aria-pressed={props.other}
            onClick={props.onOther}
          >
            Số khác
          </button>
        </div>
      </div>
      {props.other ? (
        <MoneyInput label={`${props.label} khác`} value={props.value} onValueChange={props.onType} />
      ) : null}
    </div>
  )
}
