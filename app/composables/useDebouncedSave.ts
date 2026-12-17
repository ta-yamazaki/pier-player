import {onUnmounted} from 'vue'
import {debounced} from '~/utils/debounce'

// 入力1文字・スライダー1目盛りごとにストア（JSONファイル全体）を書き直さないよう、まとめてから保存する
const SAVE_DELAY_MS = 300

/**
 * 保存処理を間引く。コンポーネントの破棄時とウィンドウを閉じる直前には、待機中の保存を書き出す
 */
export function useDebouncedSave<A extends unknown[]>(save: (...args: A) => void) {
  const save$ = debounced(save, SAVE_DELAY_MS)
  window.addEventListener('beforeunload', save$.flush)
  onUnmounted(() => {
    window.removeEventListener('beforeunload', save$.flush)
    save$.flush()
  })
  return save$
}
