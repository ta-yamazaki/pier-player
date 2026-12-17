import {describe, expect, it} from 'vitest'
import {pruneOldest} from '../electron/utils/prune.js'

describe('pruneOldest', () => {
    it('updatedAt が古いものから消して上限件数にする', () => {
        const map = new Map<string, { updatedAt?: string }>([
            ['b', {updatedAt: '2026-01-02T00:00:00Z'}],
            ['a', {updatedAt: '2026-01-01T00:00:00Z'}],
            ['c', {updatedAt: '2026-01-03T00:00:00Z'}],
        ])
        pruneOldest(map, 2)
        expect([...map.keys()].sort()).toEqual(['b', 'c'])
    })

    it('日時の無いものを最も古い扱いにする', () => {
        const map = new Map<string, { updatedAt?: string }>([
            ['new', {updatedAt: '2026-01-01T00:00:00Z'}],
            ['none', {}],
            ['broken', {updatedAt: 'xxx'}],
        ])
        pruneOldest(map, 1)
        expect([...map.keys()]).toEqual(['new'])
    })

    it('上限以下なら何もしない', () => {
        const map = new Map([['a', {}]])
        pruneOldest(map, 5)
        expect(map.size).toBe(1)
    })
})
