import { useState } from "react"
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { BrandMark } from "@/components/brand"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient } from "@/lib/auth-client"
import { ACCOUNTS, APP_NAME, OFFICE_NAME, type UserRole } from "@/lib/constants"
import { getSessionFn } from "@/server/session"

/**
 * ログイン（パスワードだけ）。ふだんは事務所共通アカウント、?for=sharp なら SHARP 用アカウント。
 * そのアカウントでもうログインしていれば、開こうとしていたページ（無ければそのアカウントの最初のページ）へ
 */
export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string; for?: "sharp" } => ({
    redirect: safeRedirect(search.redirect),
    for: search.for === "sharp" ? "sharp" : undefined,
  }),
  beforeLoad: async ({ search }) => {
    const want: UserRole = search.for ?? "office"
    if ((await getSessionFn()).role === want) throw redirect({ href: search.redirect ?? ACCOUNTS[want].home })
  },
  head: () => ({ meta: [{ title: `ログイン | ${APP_NAME}` }] }),
  component: LoginPage,
})

/** ログイン後に戻すのは、このサイトの中のパスだけ（「//別のサイト」などは受け付けない） */
function safeRedirect(value: unknown) {
  return typeof value === "string" && /^\/(?![/\\])/.test(value) ? value : undefined
}

function LoginPage() {
  const router = useRouter()
  const search = Route.useSearch()
  const account = ACCOUNTS[search.for ?? "office"]
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!password) return
    setPending(true)
    setError(null)
    const { error } = await authClient.signIn.email({
      email: account.email,
      password,
      rememberMe: true,
    })
    if (error) {
      setPending(false)
      setError(
        error.status === 429
          ? "ログインの試行回数が多すぎます。1分ほど待ってからお試しください。"
          : "パスワードが正しくありません。",
      )
      return
    }
    await router.invalidate()
    await router.navigate({ href: search.redirect ?? account.home })
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,var(--brand-soft),transparent_60%)] px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <BrandMark className="size-12 rounded-xl" />
          <h1 className="mt-5 text-xl font-semibold tracking-tight">{OFFICE_NAME}</h1>
          {search.for === "sharp" && <p className="mt-1 text-sm text-muted-foreground">FIT 申請の案件表（SHARP 様用）</p>}
        </div>

        <form
          onSubmit={onSubmit}
          className="rounded-2xl border bg-card p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.12)]"
        >
          {/* パスワードマネージャー向け（画面には表示しない） */}
          <input
            type="email"
            name="username"
            autoComplete="username"
            value={account.email}
            readOnly
            hidden
          />
          <div className="space-y-2">
            <Label htmlFor="password" className="text-sm">
              パスワード
            </Label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={!!error}
                className="h-11 pr-11 text-base"
                placeholder={search.for === "sharp" ? "SHARP 様用のパスワード" : "事務所共通のパスワード"}
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
                aria-label={show ? "パスワードを隠す" : "パスワードを表示"}
              >
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <Button type="submit" className="mt-5 h-11 w-full text-base" disabled={pending || !password}>
            {pending && <Loader2 className="animate-spin" />}
            ログイン
          </Button>
          <p className="mt-4 text-center text-xs leading-relaxed text-balance text-muted-foreground">
            一度ログインすると、この端末ではログインしたままになります。
          </p>
        </form>
      </div>
    </main>
  )
}
