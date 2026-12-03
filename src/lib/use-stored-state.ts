import { useEffect, useState } from "react"

type Updater<T> = T | ((old: T) => T)

/**
 * 表示する列・列の幅は端末ごとに覚える（localStorage が使えなければ毎回はじめから）。
 * 読むのは描いたあと（サーバーで描いた画面と食い違わないように）
 */
export function useStoredState<T>(key: string, initial: T) {
  const [state, setState] = useState<T>(initial)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key)
      if (saved) setState(JSON.parse(saved) as T)
    } catch {
      /* 使えない環境では覚えない */
    }
  }, [key])
  const update = (updater: Updater<T>) =>
    setState((old) => {
      const next = typeof updater === "function" ? (updater as (old: T) => T)(old) : updater
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        /* 使えない環境では覚えない */
      }
      return next
    })
  return [state, update] as const
}
