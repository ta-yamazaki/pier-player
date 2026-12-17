/**
 * updatedAt が古いエントリから削除して max 件以下に抑える（map を直接変更する）
 * @param {Map<string, {updatedAt?: string | Date}>} map
 * @param {number} max
 */
export function pruneOldest(map, max) {
    if (map.size <= max) return;
    const oldestFirst = Array.from(map.entries())
        .sort(([, a], [, b]) => timeOf(a) - timeOf(b));
    for (const [key] of oldestFirst.slice(0, map.size - max)) map.delete(key);
}

// 日時が無い・読めないものは最も古い扱い
const timeOf = (value) => {
    const time = new Date(value?.updatedAt ?? 0).getTime();
    return Number.isNaN(time) ? 0 : time;
};
