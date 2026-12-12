import {describe, expect, it} from 'vitest'
import {clampCursor, cueIndexFromKey, endFadeRemaining, fadeInFrom, formatTimeText, normalizeCue, parseTimeText} from '../app/utils/cue'

const file = {path: "C:\\a.mp3", name: "a.mp3", type: "audio/mpeg", exists: true}

describe('normalizeCue', () => {
    it('未設定の項目に既定値を入れ、idを採番する', () => {
        const cue = normalizeCue(file)
        expect(cue.id).toBeTruthy()
        expect(cue).toMatchObject({memo: "", volume: 100, startSec: 0, endTrimSec: 0, fadeInSec: 0, fadeOutSec: 2, endFadeSec: 0})
    })

    it('保存済みの値とidは保持する', () => {
        const cue = normalizeCue({...file, id: "x", volume: 40, fadeOutSec: 5, memo: "開演"})
        expect(cue).toMatchObject({id: "x", volume: 40, fadeOutSec: 5, memo: "開演"})
    })

    it('範囲外・不正な値を補正する', () => {
        const cue = normalizeCue({...file, volume: 150, startSec: -3, endTrimSec: -1, fadeInSec: NaN, endFadeSec: "x" as unknown as number})
        expect(cue.volume).toBe(100)
        expect(cue.startSec).toBe(0)
        expect(cue.endTrimSec).toBe(0)
        expect(cue.fadeInSec).toBe(0)
        expect(cue.endFadeSec).toBe(0)
    })
})

describe('parseTimeText', () => {
    it('秒・分:秒・時:分:秒を読める', () => {
        expect(parseTimeText("83.5")).toBe(83.5)
        expect(parseTimeText("1:23.5")).toBe(83.5)
        expect(parseTimeText("1:02:03")).toBe(3723)
        expect(parseTimeText(" ")).toBe(0)
    })

    it('解釈できない入力は null', () => {
        expect(parseTimeText("abc")).toBeNull()
        expect(parseTimeText("1.5:00")).toBeNull()
        expect(parseTimeText("-1")).toBeNull()
        expect(parseTimeText("1:2:3:4")).toBeNull()
    })
})

describe('formatTimeText', () => {
    it('m:ss（小数があれば .s）にする', () => {
        expect(formatTimeText(0)).toBe("0:00")
        expect(formatTimeText(83.5)).toBe("1:23.5")
        expect(formatTimeText(59.96)).toBe("1:00")
        expect(formatTimeText(undefined)).toBe("-:--")
    })
})

describe('endFadeRemaining', () => {
    it('終わりのフェード範囲に入ったら残り秒数を返す', () => {
        expect(endFadeRemaining(55, 60, 5)).toBe(5)
        expect(endFadeRemaining(58, 60, 5)).toBe(2)
        expect(endFadeRemaining(61, 60, 5)).toBe(0)
    })

    it('範囲外・無効なら null', () => {
        expect(endFadeRemaining(50, 60, 5)).toBeNull()
        expect(endFadeRemaining(58, 60, 0)).toBeNull()
        expect(endFadeRemaining(58, NaN, 5)).toBeNull()
    })
})

describe('cueIndexFromKey', () => {
    it('1〜9は1始まりの番号、0は10番', () => {
        expect(cueIndexFromKey("1", 12)).toBe(0)
        expect(cueIndexFromKey("9", 12)).toBe(8)
        expect(cueIndexFromKey("0", 12)).toBe(9)
    })

    it('範囲外・数字以外は null', () => {
        expect(cueIndexFromKey("4", 3)).toBeNull()
        expect(cueIndexFromKey("0", 9)).toBeNull()
        expect(cueIndexFromKey("12", 20)).toBeNull()
        expect(cueIndexFromKey("a", 3)).toBeNull()
    })
})

describe('fadeInFrom', () => {
    it('頭から鳴らすときはフェードインをそのままかける', () => {
        expect(fadeInFrom(0, 4)).toEqual({gain: 0, rampSec: 4})
    })

    it('フェードインの途中からなら、その時点の音量から残りをランプする', () => {
        expect(fadeInFrom(1, 4)).toEqual({gain: 0.25, rampSec: 3})
    })

    it('フェードインを過ぎた位置やフェードインなしならランプしない', () => {
        expect(fadeInFrom(5, 4)).toEqual({gain: 1, rampSec: 0})
        expect(fadeInFrom(0, 0)).toEqual({gain: 1, rampSec: 0})
    })
})

describe('clampCursor', () => {
    const cue = {startSec: 2, endTrimSec: 3, durationSec: 20}

    it('有効区間の中に収める', () => {
        expect(clampCursor(10, cue)).toBe(10)
        expect(clampCursor(1, cue)).toBe(2)
        expect(clampCursor(19, cue)).toBe(17)
    })

    it('尺が分からなければ null', () => {
        expect(clampCursor(10, {...cue, durationSec: undefined})).toBeNull()
    })
})
