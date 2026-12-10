import type {CueItem, FileMeta} from "~/types/models";
import {newId} from "./id";

// ポン出しモードの純粋関数（Nuxtのauto-importで各コンポーネントから直接利用可能）

export const CUE_DEFAULTS = {
    memo: "",
    volume: 100,
    startSec: 0,
    endTrimSec: 0,
    fadeInSec: 0,
    fadeOutSec: 2,
    endFadeSec: 0,
} as const

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

// 数値として扱えない値は既定値にする
const numberOr = (v: unknown, fallback: number) => {
    const n = typeof v === "number" ? v : Number(v)
    return Number.isFinite(n) ? n : fallback
}

// 保存データや新規ファイルから、設定値が揃ったキューを作る
export function normalizeCue(raw: Partial<CueItem> & FileMeta): CueItem {
    return {
        ...raw,
        id: raw.id || newId(),
        memo: typeof raw.memo === "string" ? raw.memo : CUE_DEFAULTS.memo,
        volume: clamp(numberOr(raw.volume, CUE_DEFAULTS.volume), 0, 100),
        startSec: Math.max(0, numberOr(raw.startSec, CUE_DEFAULTS.startSec)),
        endTrimSec: Math.max(0, numberOr(raw.endTrimSec, CUE_DEFAULTS.endTrimSec)),
        fadeInSec: Math.max(0, numberOr(raw.fadeInSec, CUE_DEFAULTS.fadeInSec)),
        fadeOutSec: Math.max(0, numberOr(raw.fadeOutSec, CUE_DEFAULTS.fadeOutSec)),
        endFadeSec: Math.max(0, numberOr(raw.endFadeSec, CUE_DEFAULTS.endFadeSec)),
    }
}

/**
 * 「1:23.5」「83.5」「1:02:03」のような入力を秒数にする。
 * 解釈できなければ null
 */
export function parseTimeText(text: string): number | null {
    const trimmed = text.trim()
    if (trimmed === "") return 0
    const parts = trimmed.split(":")
    if (parts.length > 3) return null
    if (!parts.every(p => /^\d+(\.\d+)?$/.test(p))) return null
    // 秒以外（時・分）に小数は付けられない
    if (parts.slice(0, -1).some(p => p.includes("."))) return null
    return parts.reduce((total, p) => total * 60 + Number(p), 0)
}

// 秒数を「m:ss」または小数ありなら「m:ss.s」にする
export function formatTimeText(sec: number | null | undefined): string {
    if (typeof sec !== "number" || !Number.isFinite(sec) || sec < 0) return "-:--"
    const tenths = Math.round(sec * 10)
    const m = Math.floor(tenths / 600)
    const s = Math.floor((tenths % 600) / 10)
    const t = tenths % 10
    return `${m}:${String(s).padStart(2, "0")}${t ? `.${t}` : ""}`
}

/**
 * 再生中の残り時間が「終わりに合わせたフェードアウト」の範囲に入ったか
 * @returns 入っていればフェードにかける秒数（残り時間）、まだなら null
 */
export function endFadeRemaining(currentSec: number, durationSec: number, endFadeSec: number): number | null {
    if (!(endFadeSec > 0) || !Number.isFinite(durationSec) || durationSec <= 0) return null
    const remaining = durationSec - currentSec
    if (remaining > endFadeSec) return null
    return Math.max(0, remaining)
}

// 数字キー（1〜9、0＝10番）からリストの位置を求める。数字以外・範囲外なら null
export function cueIndexFromKey(key: string, length: number): number | null {
    if (!/^\d$/.test(key)) return null
    const index = key === "0" ? 9 : Number(key) - 1
    return index < length ? index : null
}
