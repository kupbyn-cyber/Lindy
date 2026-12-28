// UI01 — Đăng nhập. Chỉ có chữ, không ảnh: tên thương hiệu lớn, hai ô gộp một khối (S83).
import { useQueryClient } from '@tanstack/react-query'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { Eye, EyeOff } from 'lucide-react'
import { type FormEvent, useRef, useState } from 'react'
import { Button, IconButton, Note } from '~/components/ui'
import { ApiError, api } from '~/lib/api'
import { retryNetworkRead } from '~/lib/network'
import { safeNext } from '~/lib/safe-next'
import { getMeFn } from '~/server/me'

type Search = { next?: string }

export const Route = createFileRoute('/dang-nhap')({
  validateSearch: (s: Record<string, unknown>): Search => ({ next: safeNext(s.next) }),
  beforeLoad: async ({ search }) => {
    const me = await retryNetworkRead(() => getMeFn())
    if (!me) return
    // Đi qua server (không qua router) vì /oauth/authorize là route server
    if (search.next && !me.mustChangePassword) {
      if (typeof window === 'undefined') throw redirect({ href: search.next })
      window.location.assign(search.next)
      return
    }
    throw redirect({ to: me.mustChangePassword ? '/doi-mat-khau' : '/' })
  },
  head: () => ({ meta: [{ title: 'Đăng nhập · LINDY OS' }] }),
  component: LoginPage,
})

function LoginPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { next } = Route.useSearch()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Mở bàn phím số vì đa số đăng nhập bằng SĐT; bàn phím số không gõ được email nên có lối đổi (S50)
  const [useEmail, setUseEmail] = useState(false)
  const idRef = useRef<HTMLInputElement>(null)
  const [showPassword, setShowPassword] = useState(false)
  const Eyes = showPassword ? EyeOff : Eye

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await api<{ mustChangePassword: boolean }>('/api/auth/login', {
        body: { identifier, password },
      })
      // Xoá cache cũ để không lẫn dữ liệu giữa hai tài khoản trên cùng máy và không kẹt ['me'] = null.
      qc.clear()
      // Còn cờ phải đổi mật khẩu thì vẫn sang đổi mật khẩu; màn Cho phép sẽ báo khi quay lại
      if (next && !res.mustChangePassword) {
        window.location.assign(next)
        return
      }
      await navigate({ to: res.mustChangePassword ? '/doi-mat-khau' : '/', replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Có lỗi xảy ra. Thử lại sau.')
      setBusy(false)
    }
  }

  return (
    <main className="lo-login">
      <p className="lo-login-brand wordmark-lg">
        <span>LINDY</span> <span>OS</span>
      </p>
      <h1 className="screen-title mt-0 mb-3">Đăng nhập</h1>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <div className="lo-group">
          <div className="lo-login-row">
            <label className="label" htmlFor="login-id">
              {useEmail ? 'Email' : 'SĐT'}
            </label>
            <input
              ref={idRef}
              id="login-id"
              className="input-text"
              name="username"
              autoComplete="username"
              inputMode={useEmail ? 'email' : 'tel'}
              autoCapitalize="none"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
          </div>
          <div className="lo-login-row">
            <label className="label" htmlFor="login-password">
              Mật khẩu
            </label>
            <input
              id="login-password"
              className="input-text"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <IconButton
              label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              onClick={() => setShowPassword((x) => !x)}
            >
              <Eyes size={24} strokeWidth={1.7} aria-hidden="true" />
            </IconButton>
          </div>
        </div>
        {error ? <Note tone="danger">{error}</Note> : null}
        <Button type="submit" variant="primary" block loading={busy} loadingText="Đang đăng nhập…">
          Đăng nhập
        </Button>
        <button
          type="button"
          className="caption lo-link self-start"
          onClick={() => {
            setUseEmail((x) => !x)
            setTimeout(() => idRef.current?.focus())
          }}
        >
          {useEmail ? 'Dùng SĐT' : 'Dùng email'}
        </button>
      </form>
      <p className="caption mt-auto mb-0 pt-6 text-ink-muted">Quên mật khẩu thì nhắn Linh đặt lại.</p>
    </main>
  )
}
