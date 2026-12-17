import {nextTick, onMounted, ref, type Ref, toRaw, watch} from 'vue'
import {useDebouncedSave} from '~/composables/useDebouncedSave'

/**
 * electron-store と同期するリスト
 * マウント時に load で読み込み、変更を検知して save で永続化する（連続した変更はまとめて保存する）
 */
export function useStoredList<T>(
    load: () => Promise<T[]>,
    save: (list: T[]) => void,
): Ref<T[]> {
  const list = ref<T[]>([]) as Ref<T[]>
  const saveLater = useDebouncedSave(save)

  // 読み込みが終わるまでは保存しない（空のリストで保存済みデータを上書きしないため）
  let loaded = false

  onMounted(async () => {
    list.value = await load()
    // 読み込んだ値の代入で発火する watch は保存不要なので、それを流してから保存を有効にする
    await nextTick()
    loaded = true
  })

  watch(list, (newVal) => {
    if (loaded) saveLater(toRaw(newVal))
  }, {deep: true})

  return list
}
