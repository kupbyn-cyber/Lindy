// Khai bù giờ ra ca (S76): ngày đã qua mà quên bấm Ra ca thì chính người đó chọn giờ. Không cần duyệt, không đổi công,
// lương; ở mọi nơi hiện giờ này đều ghi rõ là khai bù. Server và DB kiểm lại.
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button, cx, Note, Sheet, TextField, useToast } from '~/components/ui'
import { api, errorText } from '~/lib/api'
import { useBookingSettings } from '~/lib/appointments'
import { formatIsoDate, toLocalTime, weekdayShort } from '~/lib/time'
import type { MyToday } from '~/server/attendance/service'

export function DeclareOutSheet(props: {
  date: string
  checkIn: string
  /** Giờ đã khai lần trước, khi sửa lại */
  current?: string | null
  onClose: () => void
}) {
  const qc = useQueryClient()
  const toast = useToast()
  const close = useBookingSettings().data?.closeTime
  const [time, setTime] = useState(props.current ? toLocalTime(props.current) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const day = `${weekdayShort(props.date)} ${formatIsoDate(props.date).slice(0, 5)}`

  async function save() {
    setBusy(true)
    setError(null)
    try {
      const next = await api<MyToday>('/api/attendance/declare-out', { body: { date: props.date, time } })
      qc.setQueryData(['attendance', 'today'], next)
      void qc.invalidateQueries({ queryKey: ['attendance'] })
      toast(`Đã ghi ra ca ${day} lúc ${time} (khai bù).`)
      props.onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      title={`Giờ ra ca ${day}`}
      onClose={props.onClose}
      footer={
        <Button block variant="primary" loading={busy} disabled={!time} onClick={() => void save()}>
          Lưu giờ ra ca
        </Button>
      }
    >
      <p className="body m-0 text-ink-muted">
        Vào ca {toLocalTime(props.checkIn)}. Giờ khai được ghi là khai bù, không ảnh hưởng công và lương.
      </p>
      {close ? (
        <div className="flex gap-2">
          <button
            type="button"
            className={cx('lo-toggle', 'label', time === close && 'is-on')}
            aria-pressed={time === close}
            onClick={() => setTime(close)}
          >
            Lúc đóng cửa {close}
          </button>
        </div>
      ) : null}
      <TextField label="Giờ ra ca" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      {error ? <Note tone="danger">{error}</Note> : null}
    </Sheet>
  )
}
