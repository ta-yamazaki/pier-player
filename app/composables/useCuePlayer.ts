import {markRaw, onUnmounted, ref} from 'vue'
import type {CueItem} from '~/types/models'
import {endFadeRemaining, fadeInFrom} from '~/utils/cue'
import {toFileUrl} from '~/utils/media'
import {newId} from '~/utils/id'

/**
 * ポン出しの再生エンジン。
 * 1回の再生（ボイス）ごとに <audio> → フェード用Gain → 音量用Gain → 出力 をつなぐ。
 * 一度に鳴らせるのは1つだけで、新しく鳴らすと鳴っている音は即停止する。フェードは AudioParam のランプで行うので、
 * ウィンドウが裏に回って描画が止まっていても正確に効く。
 */

export type VoiceState = "playing" | "fadingOut" | "endFading"

// 画面表示用（リアクティブ）
export interface Voice {
  id: string
  cueId: string
  name: string
  state: VoiceState
  currentSec: number
  durationSec: number
  fadeOutSec: number
}

// 再生に使うWeb Audioの部品（リアクティブにしない）
interface VoiceNodes {
  audio: HTMLAudioElement
  source: MediaElementAudioSourceNode
  fade: GainNode
  level: GainNode
  endFadeSec: number
  endTrimSec: number
  // 末尾カット位置での停止を予約済みか
  endScheduled: boolean
  disposeTimer?: ReturnType<typeof setTimeout>
}

// 再生中にフェードを途中で切り替えたときに、プツッとならないよう最低限かける秒数
const MIN_RAMP_SEC = 0.03
// 末尾カット位置の何秒前から停止を予約するか（timeupdate の間隔 約0.25秒より長く）
const END_SCHEDULE_AHEAD_SEC = 0.6

export function useCuePlayer() {
  const voices = ref<Voice[]>([])
  const nodes = new Map<string, VoiceNodes>()
  let context: AudioContext | null = null
  let sinkId = ""
  let frame = 0

  /* -------------------- AudioContext / 出力デバイス -------------------- */
  async function ensureContext() {
    if (!context) {
      context = new AudioContext({latencyHint: "interactive"})
      if (sinkId) await applySink(context, sinkId)
    }
    if (context.state === "suspended") await context.resume()
    return context
  }

  async function applySink(ctx: AudioContext, deviceId: string) {
    // AudioContext.setSinkId は型定義が古い環境向けに any 経由で呼ぶ
    const target = ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> }
    if (!target.setSinkId) throw new Error("この環境では出力デバイスを切り替えられません")
    await target.setSinkId(deviceId)
  }

  /** 出力デバイスを切り替える（再生中の音もそのまま切り替わる）。"" はOSの既定 */
  async function setOutputDevice(deviceId: string) {
    sinkId = deviceId
    if (context) await applySink(context, deviceId)
  }

  /* -------------------- 再生 -------------------- */
  /**
   * キューを鳴らす。一度に鳴らすのは1つだけなので、鳴っている音はすべて止めてから鳴らす
   * @param fromSec 鳴らし始める位置（省略時は開始位置＝冒頭カット位置）
   */
  async function play(cue: CueItem, fromSec?: number) {
    const ctx = await ensureContext()
    stopAll()

    const audio = new Audio()
    audio.preload = "auto"
    audio.src = toFileUrl(cue.path)

    const source = ctx.createMediaElementSource(audio)
    const fade = ctx.createGain()
    const level = ctx.createGain()
    level.gain.value = cue.volume / 100
    source.connect(fade).connect(level).connect(ctx.destination)

    const voice: Voice = {
      id: newId(),
      cueId: cue.id,
      name: cue.memo ? `${cue.memo}（${cue.name}）` : cue.name,
      state: "playing",
      currentSec: fromSec ?? cue.startSec,
      durationSec: cue.durationSec ?? NaN,
      fadeOutSec: cue.fadeOutSec,
    }
    const voiceNodes: VoiceNodes = markRaw({
      audio, source, fade, level,
      endFadeSec: cue.endFadeSec,
      endTrimSec: cue.endTrimSec,
      endScheduled: false,
    })
    nodes.set(voice.id, voiceNodes)
    voices.value.push(voice)

    try {
      await waitForMetadata(audio)
      // 読み込み中に止められた（次のキューが鳴らされたなど）。
      // ここでフェードインを設定すると、止めるためのランプが上書きされて一瞬鳴ってしまう
      const v = findVoice(voice.id)
      if (!nodes.has(voice.id) || !v || v.state !== "playing") return
      v.durationSec = endOf(voiceNodes)
      const startAt = Math.min(Math.max(fromSec ?? cue.startSec, cue.startSec), audio.duration)
      if (startAt > 0) audio.currentTime = startAt

      const now = ctx.currentTime
      const fadeIn = fadeInFrom(startAt - cue.startSec, cue.fadeInSec)
      fade.gain.setValueAtTime(fadeIn.gain, now)
      if (fadeIn.rampSec > 0) fade.gain.linearRampToValueAtTime(1, now + fadeIn.rampSec)

      audio.addEventListener("timeupdate", () => checkEndFade(voice.id))
      audio.addEventListener("ended", () => dispose(voice.id))
      await audio.play()
      startTicker()
    } catch (e) {
      dispose(voice.id)
      throw e
    }
  }

  function waitForMetadata(audio: HTMLAudioElement) {
    return new Promise<void>((resolve, reject) => {
      if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) return resolve()
      audio.addEventListener("loadedmetadata", () => resolve(), {once: true})
      audio.addEventListener("error", () => reject(new Error("音源ファイルを読み込めませんでした")), {once: true})
    })
  }

  // 鳴り終わる位置（末尾カットを除いた位置）
  function endOf(n: VoiceNodes) {
    return Math.max(0, n.audio.duration - n.endTrimSec)
  }

  // 終わりに合わせたフェードアウトと、末尾カット位置での停止（timeupdate は裏に回っても発火する）
  function checkEndFade(voiceId: string) {
    const voice = findVoice(voiceId)
    const n = nodes.get(voiceId)
    if (!voice || !n || voice.state === "fadingOut") return
    const end = endOf(n)

    if (voice.state === "playing") {
      const remaining = endFadeRemaining(n.audio.currentTime, end, n.endFadeSec)
      if (remaining !== null) {
        voice.state = "endFading"
        rampTo(n.fade, 0, Math.max(remaining, MIN_RAMP_SEC))
      }
    }

    // 末尾カットがあるときは、カット位置で無音になるようAudioParamで予約してから捨てる
    if (n.endTrimSec <= 0 || n.endScheduled) return
    const remaining = end - n.audio.currentTime
    if (remaining > END_SCHEDULE_AHEAD_SEC) return
    n.endScheduled = true
    const param = n.fade.gain
    const endTime = n.fade.context.currentTime + Math.max(remaining, MIN_RAMP_SEC)
    if (voice.state === "playing") {
      // フェードアウト無しなら、プツッとならない最小限のランプで切る
      const rampStart = Math.max(n.fade.context.currentTime, endTime - MIN_RAMP_SEC)
      if (typeof param.cancelAndHoldAtTime === "function") param.cancelAndHoldAtTime(rampStart)
      else param.setValueAtTime(param.value, rampStart)
      param.linearRampToValueAtTime(0, endTime)
    }
    clearTimeout(n.disposeTimer)
    n.disposeTimer = setTimeout(() => dispose(voiceId), Math.max(remaining, 0) * 1000 + 50)
  }

  /* -------------------- 停止・フェードアウト -------------------- */
  /**
   * フェードアウトして止める。
   * すでにフェードアウト中のものをもう一度止めると即停止する（2度押しで強制停止）。
   * @param sec 省略時はキューに設定したフェードアウト秒数
   */
  function fadeOutVoice(voiceId: string, sec?: number) {
    const voice = findVoice(voiceId)
    if (!voice) return
    if (voice.state === "fadingOut") return stopVoice(voiceId, MIN_RAMP_SEC)
    stopVoice(voiceId, sec ?? voice.fadeOutSec)
  }

  function stopVoice(voiceId: string, sec: number) {
    const voice = findVoice(voiceId)
    const n = nodes.get(voiceId)
    if (!voice || !n) return
    voice.state = "fadingOut"
    const rampSec = Math.max(sec, MIN_RAMP_SEC)
    rampTo(n.fade, 0, rampSec)
    clearTimeout(n.disposeTimer)
    n.disposeTimer = setTimeout(() => dispose(voiceId), rampSec * 1000 + 50)
  }

  /** キューの鳴っている音をすべてフェードアウト */
  function fadeOutCue(cueId: string) {
    voices.value.filter(v => v.cueId === cueId).forEach(v => fadeOutVoice(v.id))
  }

  /** 鳴っている音をすべて、それぞれのフェードアウト秒数で止める（フェード中のものは即停止） */
  function fadeOutAll() {
    voices.value.map(v => v.id).forEach(id => fadeOutVoice(id))
  }

  /** 鳴っている音をすべて即停止 */
  function stopAll() {
    voices.value.map(v => v.id).forEach(id => stopVoice(id, MIN_RAMP_SEC))
  }

  /** キューの音量を変えたとき、鳴っている音にもすぐ反映する */
  function setCueVolume(cueId: string, volume: number) {
    if (!context) return
    for (const voice of voices.value) {
      if (voice.cueId !== cueId) continue
      const n = nodes.get(voice.id)
      n?.level.gain.setTargetAtTime(volume / 100, context.currentTime, 0.02)
    }
  }

  function isCuePlaying(cueId: string) {
    return voices.value.some(v => v.cueId === cueId)
  }

  /* -------------------- 内部 -------------------- */
  // 現在の値からランプを始める（フェードイン途中で止めても音量が跳ねない）
  function rampTo(gain: GainNode, value: number, sec: number) {
    const param = gain.gain
    const now = gain.context.currentTime
    if (typeof param.cancelAndHoldAtTime === "function") {
      param.cancelAndHoldAtTime(now)
    } else {
      const current = param.value
      param.cancelScheduledValues(now)
      param.setValueAtTime(current, now)
    }
    param.linearRampToValueAtTime(value, now + sec)
  }

  function dispose(voiceId: string) {
    const n = nodes.get(voiceId)
    if (n) {
      clearTimeout(n.disposeTimer)
      n.audio.pause()
      n.audio.removeAttribute("src")
      n.audio.load()
      n.source.disconnect()
      n.level.disconnect()
      nodes.delete(voiceId)
    }
    voices.value = voices.value.filter(v => v.id !== voiceId)
  }

  function findVoice(voiceId: string) {
    return voices.value.find(v => v.id === voiceId)
  }

  // 経過時間の表示更新（表示用なので描画が止まっている間は止まってよい）
  function startTicker() {
    if (frame) return
    const tick = () => {
      for (const voice of voices.value) {
        const n = nodes.get(voice.id)
        if (n) voice.currentSec = n.audio.currentTime
      }
      frame = voices.value.length > 0 ? requestAnimationFrame(tick) : 0
    }
    frame = requestAnimationFrame(tick)
  }

  onUnmounted(() => {
    cancelAnimationFrame(frame)
    frame = 0
    Array.from(nodes.keys()).forEach(dispose)
    context?.close()
    context = null
  })

  return {
    voices,
    play,
    fadeOutVoice,
    fadeOutCue,
    fadeOutAll,
    stopAll,
    stopVoice: (voiceId: string) => stopVoice(voiceId, MIN_RAMP_SEC),
    setCueVolume,
    setOutputDevice,
    isCuePlaying,
  }
}
