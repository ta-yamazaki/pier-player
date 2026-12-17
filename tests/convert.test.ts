import {describe, expect, it, vi} from 'vitest'
import {
    createLineSplitter,
    isValidSemitones,
    normalizeArgs,
    outputPathFor,
    parseIntegratedLoudness,
    parseProgressSeconds,
} from '../electron/utils/convert.js'

describe('outputPathFor', () => {
    it('元の名前の後ろに付けて同じフォルダに出す', () => {
        expect(outputPathFor('/music/song.mp3', '_key2')).toBe('/music/song_key2.mp3')
    })

    it('フォルダ名に拡張子と同じ文字列があっても、ファイル名だけを変える', () => {
        expect(outputPathFor('/a.mp3集/a.mp3', '_key-1')).toBe('/a.mp3集/a_key-1.mp3')
    })

    it('拡張子が無いファイルや、拡張子の指定にも対応する', () => {
        expect(outputPathFor('/music/song', '_normalized')).toBe('/music/song_normalized')
        expect(outputPathFor('/movie/a.wmv', '_converted', '.mp4')).toBe('/movie/a_converted.mp4')
    })
})

describe('parseProgressSeconds', () => {
    it('out_time_ms（マイクロ秒）を秒にする', () => {
        expect(parseProgressSeconds('out_time_ms=1500000')).toBe(1.5)
    })

    it('N/A・負の値・他の行は null', () => {
        expect(parseProgressSeconds('out_time_ms=N/A')).toBeNull()
        expect(parseProgressSeconds('out_time_ms=-1')).toBeNull()
        expect(parseProgressSeconds('out_time=00:00:01.5')).toBeNull()
    })
})

describe('createLineSplitter', () => {
    it('塊をまたいだ行をつなげてから渡す', () => {
        const onLine = vi.fn()
        const split = createLineSplitter(onLine)
        split('frame=1\nout_time')
        split('_ms=2000000\r\nprogress=continue\n')
        expect(onLine.mock.calls.map(c => c[0])).toEqual(['frame=1', 'out_time_ms=2000000', 'progress=continue'])
    })
})

describe('parseIntegratedLoudness', () => {
    const summary = `[Parsed_ebur128_0 @ 0x1] Summary:

  Integrated loudness:
    I:         -16.4 LUFS
    Threshold: -26.6 LUFS
`

    it('Summary の統合ラウドネスを読む（途中経過の I: は無視）', () => {
        const progress = '[Parsed_ebur128_0 @ 0x1] t: 1.0 M: -20.0 S: -20.0 I: -30.0 LUFS LRA: 0.0 LU\n'
        expect(parseIntegratedLoudness(progress + summary)).toBe(-16.4)
    })

    it('Summary が無ければ null', () => {
        expect(parseIntegratedLoudness('t: 1.0 I: -30.0 LUFS')).toBeNull()
    })
})

describe('isValidSemitones', () => {
    it('±12 の整数だけを受け付ける', () => {
        expect(isValidSemitones(3)).toBe(true)
        expect(isValidSemitones(-12)).toBe(true)
        expect(isValidSemitones(13)).toBe(false)
        expect(isValidSemitones(1.5)).toBe(false)
        expect(isValidSemitones(NaN)).toBe(false)
    })
})

describe('normalizeArgs', () => {
    it('出力ファイルを最後に置く', () => {
        const args = normalizeArgs('/in.mp4', '/out.mp4', {isVideo: true})
        expect(args.at(-1)).toBe('/out.mp4')
        expect(args).toContain('copy')
    })

    it('音声ファイルではコーデックを強制しない', () => {
        expect(normalizeArgs('/in.m4a', '/out.m4a')).not.toContain('-c:a')
    })
})
