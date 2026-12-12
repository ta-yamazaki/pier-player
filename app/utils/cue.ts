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

/**
 * 途中から鳴らすときのフェードイン。フェードインの途中から始めたら、その時点の音量から残りをランプする
 * @param offsetSec 開始位置（冒頭カット位置）からどれだけ進んだ位置から鳴らすか
 * @returns 鳴らし始めの音量（0〜1）と、1まで上げるのにかける秒数（0ならランプなし）
 */
export function fadeInFrom(offsetSec: number, fadeInSec: number): { gain: number, rampSec: number } {
    if (!(fadeInSec > 0) || offsetSec >= fadeInSec) return {gain: 1, rampSec: 0}
    const offset = Math.max(0, offsetSec)
    return {gain: offset / fadeInSec, rampSec: fadeInSec - offset}
}

/**
 * 波形上のカーソル位置を、有効区間（冒頭カット〜末尾カット）の中に収める
 * @returns 収めた秒数。尺が分からなければ null
 */
export function clampCursor(sec: number, cue: Pick<CueItem, "startSec" | "endTrimSec" | "durationSec">): number | null {
    const dur = cue.durationSec
    if (typeof dur !== "number" || !Number.isFinite(dur) || dur <= 0) return null
    const end = Math.max(cue.startSec, dur - cue.endTrimSec)
    return Math.min(Math.max(sec, cue.startSec), end)
}
