// 再生中・表示中のフラグはその場限りの状態。保存されていても前回終了時の状態なので、読み込み時に落とす
export const clearPlayState = <T extends { isPlaying?: boolean, isViewed?: boolean }>(list: T[]): T[] =>
    list.map(item => ({
      ...item,
      ...('isPlaying' in item && {isPlaying: false}),
      ...('isViewed' in item && {isViewed: false}),
    }))
