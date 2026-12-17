import {describe, expect, it} from 'vitest'
import {clearPlayState} from '../app/utils/playState'

describe('clearPlayState', () => {
    it('保存されていた再生中・表示中フラグを落とす', () => {
        expect(clearPlayState([{id: 'a', isPlaying: true, isViewed: true}]))
            .toEqual([{id: 'a', isPlaying: false, isViewed: false}])
    })

    it('元から持っていないフラグは足さない', () => {
        expect(clearPlayState([{id: 'a', isPlaying: true}])).toEqual([{id: 'a', isPlaying: false}])
        expect(clearPlayState([{id: 'b'}])).toEqual([{id: 'b'}])
    })
})
