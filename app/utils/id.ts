let seq = 0

// リスト行の :key 用の一意ID
export const newId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}`

// 既存データ（id無しで保存されたもの）にidを補完する。
// 重複したidも振り直す（以前の履歴からの追加で同じidの行ができていたため）
export const ensureIds = <T extends { id?: string }>(list: T[]): T[] => {
  const seen = new Set<string>()
  return list.map(item => {
    if (item.id && !seen.has(item.id)) {
      seen.add(item.id)
      return item
    }
    const id = newId()
    seen.add(id)
    return {...item, id}
  })
}
