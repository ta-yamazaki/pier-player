/**
 * アプリ全体で使うドメイン型
 */

// ファイル再生モードのファイル情報
export interface FileMeta {
  id?: string // リスト行の :key 用（追加・読込時に付与）
  path: string
  name: string
  type: string
  exists: boolean
  isPlaying?: boolean
}

// タイムラインモードのタブ（タブごとにファイルリストを持つ）
export interface TimelineTab {
  id: string
  name: string
}

// タイムラインモードのファイル情報（再生調整パラメータ付き）
export interface TimelineFileMeta extends FileMeta {
  startTrimSec: number
  endTrimSec: number
  startFadeSec: number // 映像フェード（ウィンドウopacity）
  endFadeSec: number
  startAudioFadeSec: number // 音声フェード（GainNodeランプ）
  endAudioFadeSec: number
  gain: number
  continuousPlay: boolean
  key: number
  updatedAt?: string | Date
  durationSec?: number // メディア実尺のキャッシュ（クリップストリップ描画用、メタデータ読込時に確定）
}

// CGM映像
export interface CgmItem {
  id?: string
  path: string
  title: string
  isViewed: boolean
  isPlaying: boolean
}

// CGM映像の保存リスト（メインリストへ追加するためのストック）
export interface CgmPreset {
  id?: string
  path: string
  title: string
}

// Vimeo個別動画
export interface VimeoItem {
  id?: string
  url?: string
  playerUrl?: string
  title: string
  password?: string
  isViewed: boolean
  isPlaying: boolean
}

// Vimeoショーケース内の動画
export interface ShowcaseItem {
  id?: string
  title: string
  isViewed: boolean
  isPlaying: boolean
  /**
   * Vimeoの動画ID。ショーケースページを ?video=<clipId> で開いて映像を指定する。
   * 映像一覧を取得し直していない既存データでは undefined になり、再生できない。
   */
  clipId?: string
}

// Vimeoショーケース設定
export interface Showcase {
  rawUrl: string
  password: string
}

// Vimeoショーケースのタブ（タブごとにショーケース設定と映像一覧を持つ）
export interface ShowcaseTab extends Showcase {
  id: string
  name: string
  playList: ShowcaseItem[]
}

// ポン出しモードのタブ（演目ごとにキューリストを持つ）
export interface CueTab {
  id: string
  name: string
}

// ポン出しのキュー（音源ファイル＋再生設定）
export interface CueItem extends FileMeta {
  id: string
  memo: string // きっかけ等のメモ
  volume: number // 音量 0〜100（%）
  startSec: number // 冒頭カット（再生開始位置）
  endTrimSec: number // 末尾カット（終わりから何秒手前で止めるか）
  fadeInSec: number // フェードイン（冒頭カット位置から）
  fadeOutSec: number // 停止ボタン・Escで止めるときのフェードアウト（画面では編集しない）
  endFadeSec: number // フェードアウト（末尾カット位置で0になる。0で無効）
  durationSec?: number // 音源の長さ（追加時に読み取ったキャッシュ）
}
