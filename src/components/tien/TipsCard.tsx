// Thẻ trả tip giữ hộ cũ, dùng ở Chốt quỹ và Sổ tiền: ẩn Chốt quỹ (S71) thì vẫn còn chỗ trả nốt tip ghi trước S27.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button, ConfirmDialog, Money, useToast } from '~/components/ui'
import { api, errorText } from '~/lib/api'
import { formatVND } from '~/lib/money'
import type { tipSummary } from '~/server/orders/tips'

type Tips = Awaited<ReturnType<typeof tipSummary>>

/**
 * Tip giữ hộ chưa trả (Q15): Nhung trả tiền mặt cho từng thợ, app ghi tiền ra khỏi quỹ tiền mặt. Từ S27 app không ghi
 * tip mới; thẻ chỉ hiện khi còn tip ghi từ trước chưa trả, trả hết thì tự ẩn.
 */
export function TipsCard() {
  const qc = useQueryClient()
  const toast = useToast()
  const [pay, setPay] = useState<{ staffUserId: string; name: string; amount: number; key: string } | null>(
    null,
  )
  const [busy, setBusy] = useState(false)
  const q = useQuery({ queryKey: ['money', 'tips'], queryFn: () => api<Tips>('/api/tips') })
  if (!q.data || q.data.holding.length === 0) return null

  async function run() {
    if (!pay) return
    setBusy(true)
    try {
      await api('/api/tips', { body: { staffUserId: pay.staffUserId, idempotencyKey: pay.key } })
      await qc.invalidateQueries({ queryKey: ['money'] })
      toast(`Đã ghi trả tip ${formatVND(pay.amount)} cho ${pay.name}.`)
      setPay(null)
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-1">
      <h2 className="overline m-0 px-4 text-ink-muted">Tip giữ hộ chờ trả thợ</h2>
      <div className="mx-4 lo-card flex flex-col gap-2">
        {q.data.holding.map((h) => (
          <div key={h.staffUserId} className="flex items-center justify-between gap-2">
            <span className="body">
              {h.name} <span className="caption text-ink-muted">· {h.count} khoản</span>
            </span>
            <span className="flex items-center gap-2">
              <Money value={h.amount} />
              {q.data.can.pay ? (
                <Button
                  variant="quiet"
                  onClick={() =>
                    setPay({
                      staffUserId: h.staffUserId,
                      name: h.name,
                      amount: h.amount,
                      key: crypto.randomUUID(),
                    })
                  }
                >
                  Trả tiền mặt
                </Button>
              ) : null}
            </span>
          </div>
        ))}
        <p className="caption m-0 text-ink-muted">Trả xong, tiền ra khỏi quỹ tiền mặt trước khi đếm két.</p>
        <ConfirmDialog
          open={!!pay}
          title={pay ? `Trả ${formatVND(pay.amount)} tip cho ${pay.name}?` : ''}
          confirmLabel="Đã trả tiền mặt"
          busy={busy}
          onConfirm={() => void run()}
          onCancel={() => setPay(null)}
        ></ConfirmDialog>
      </div>
    </section>
  )
}
