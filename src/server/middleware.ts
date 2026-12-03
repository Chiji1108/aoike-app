import { createMiddleware, createServerOnlyFn } from "@tanstack/react-start"
import { getRequestHeaders } from "@tanstack/react-start/server"
import { getAuth } from "@/lib/auth"
import type { UserRole } from "@/lib/constants"

export class SignedOutError extends Error {
  constructor() {
    super("ログインが必要です")
  }
}

/** 要求が、決めた役割のどれかでログインしているか確かめる。していなければ SignedOutError を投げる */
const requireRole = createServerOnlyFn(async (headers: Headers, roles: readonly UserRole[]) => {
  const session = await getAuth().api.getSession({ headers })
  if (!session || !(roles as readonly string[]).includes(session.user.role)) throw new SignedOutError()
  return { ...session, user: { ...session.user, role: session.user.role as UserRole } }
})

/**
 * 要求が事務所アカウントでログインしているか確かめる。していなければ SignedOutError を投げる。
 * SHARP 用アカウントは、勤怠や工事経歴書・FIT の事務所の画面などの事務所のデータには入れない
 */
export const requireSession = createServerOnlyFn((headers: Headers) => requireRole(headers, ["office"]))

/** 事務所アカウントでのログインが必要なサーバー関数に付けるミドルウェア */
export const authMiddleware = createMiddleware({ type: "function" }).server(async ({ next }) =>
  next({ context: { session: await requireSession(getRequestHeaders()) } }),
)

/** SHARP 用の画面（/sharp）のサーバー関数に付けるミドルウェア。SHARP 用アカウントと、見え方を確かめる事務所アカウントが使える */
export const sharpMiddleware = createMiddleware({ type: "function" }).server(async ({ next }) =>
  next({ context: { session: await requireRole(getRequestHeaders(), ["sharp", "office"]) } }),
)
