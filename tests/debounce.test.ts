import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {debounced} from '../app/utils/debounce'

describe('debounced', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('連続した呼び出しをまとめ、最後の引数で1回だけ実行する', () => {
        const fn = vi.fn()
        const d = debounced(fn, 300)
        d(1)
        d(2)
        vi.advanceTimersByTime(299)
        expect(fn).not.toHaveBeenCalled()
        d(3)
        vi.advanceTimersByTime(300)
        expect(fn).toHaveBeenCalledTimes(1)
        expect(fn).toHaveBeenCalledWith(3)
    })

    it('flush で待機中の呼び出しをすぐ実行し、二重には実行しない', () => {
        const fn = vi.fn()
        const d = debounced(fn, 300)
        d('a')
        d.flush()
        expect(fn).toHaveBeenCalledWith('a')
        vi.advanceTimersByTime(1000)
        expect(fn).toHaveBeenCalledTimes(1)
    })

    it('待機中の呼び出しが無ければ flush しても何もしない', () => {
        const fn = vi.fn()
        debounced(fn, 300).flush()
        expect(fn).not.toHaveBeenCalled()
    })
})
