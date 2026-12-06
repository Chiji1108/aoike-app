import { Outlet, createFileRoute, redirect } from "@tanstack/react-router"
import { getSessionFn } from "@/server/session"

export const Route = createFileRoute("/_authed")({
  beforeLoad: async ({ location }) => {
    const { userId, role } = await getSessionFn()
    // ログインしたら、開こうとしていたページに戻す
    if (!userId) throw redirect({ to: "/login", search: { redirect: location.href } })
    // SHARP 用アカウントは事務所の画面に入れない（SHARP の画面へ）
    if (role === "sharp") throw redirect({ to: "/sharp" })
    if (role !== "office") throw redirect({ to: "/login" })
    return { userId }
  },
  component: Outlet,
})
