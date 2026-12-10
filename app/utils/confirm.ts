/**
 * 一覧の行を×ボタンで消すときの簡易確認。
 * label（曲名・ファイル名など）があれば名前を出して聞く。
 */
export function confirmRemove(label?: string): boolean {
  const target = label ? `「${label}」を` : "この項目を"
  return confirm(`${target}一覧から削除しますか？`)
}
