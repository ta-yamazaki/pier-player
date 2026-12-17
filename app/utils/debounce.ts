export type Debounced<A extends unknown[]> = ((...args: A) => void) & {
  /** 待機中の呼び出しがあれば今すぐ実行する */
  flush: () => void
}

/**
 * 最後の呼び出しから ms 経ってから fn を1回だけ実行する（引数は最後の呼び出しのもの）。
 * 取りこぼしを防ぐため、画面を離れるときなどは flush で待機中のものを書き出すこと
 */
export function debounced<A extends unknown[]>(fn: (...args: A) => void, ms: number): Debounced<A> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: A | null = null

  const flush = () => {
    clearTimeout(timer)
    timer = undefined
    if (!pending) return
    const args = pending
    pending = null
    fn(...args)
  }

  const call = (...args: A) => {
    pending = args
    clearTimeout(timer)
    timer = setTimeout(flush, ms)
  }

  return Object.assign(call, {flush})
}
