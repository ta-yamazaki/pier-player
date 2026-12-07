// MIMEタイプ判定（Nuxtのauto-importで各コンポーネントから直接利用可能）
export const isVideoType = (type: string | undefined | null) => /video\/.*/.test(type ?? "")

export const isAudioType = (type: string | undefined | null) => /audio\/.*/.test(type ?? "")

export const isAllowedMediaType = (type: string | undefined | null) =>
    isVideoType(type) || isAudioType(type)

type FileLike = { name: string, type?: string | null }

const extensionOf = (name: string) => {
    const dot = name.lastIndexOf(".")
    return dot < 0 ? "" : name.slice(dot + 1).toLowerCase()
}

// 再生モードで扱える映像（MP4のみ）
const MP4_EXTENSIONS = ["mp4", "m4v"]
export const isMp4Video = (file: FileLike) =>
    isVideoType(file.type) && MP4_EXTENSIONS.includes(extensionOf(file.name))

// 再生モードに追加できるファイル（音源すべて＋MP4映像）
export const isPlayableMedia = (file: FileLike) =>
    isAudioType(file.type) || isMp4Video(file)

// 動画変換ページで受け付ける映像。
// MKVなどはWindowsで File.type が空になることがあるため拡張子でも判定する
const CONVERTIBLE_VIDEO_EXTENSIONS = [
    "wmv", "mov", "mkv", "webm", "avi", "mp4", "m4v", "flv", "mpg", "mpeg", "ts", "m2ts", "mts", "3gp", "asf", "vob",
]
export const isConvertibleVideo = (file: FileLike) =>
    isVideoType(file.type) || CONVERTIBLE_VIDEO_EXTENSIONS.includes(extensionOf(file.name))
