/**
 * 事務所の FIT の画面の「お試し」の印。cookie にお試しを選んだときのセッションの id を入れ、いまのセッションと同じときだけお試しにする
 * （ログインし直すと id が変わるので本物に戻る。本物の申込をお試しに入れてしまわないように）
 */

export const FIT_DEMO_COOKIE = "fit-demo"

/** 要求の cookie が、このセッションでお試しを選んだ印か */
export function demoChosen(headers: Headers, sessionId: string) {
  const value = headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${FIT_DEMO_COOKIE}=`))
    ?.slice(FIT_DEMO_COOKIE.length + 1)
  if (value === undefined) return false
  try {
    return decodeURIComponent(value) === sessionId
  } catch {
    return false
  }
}
