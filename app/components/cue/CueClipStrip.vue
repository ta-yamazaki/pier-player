<template>
  <div class="clip-strip">

    <!-- タイムルーラー -->
    <div class="clip-ruler">
      <template v-if="duration">
        <span
            v-for="t in ticks"
            :key="t"
            :style="{left: pct(t)}"
            class="clip-tick"
        >{{ minSecColonFrom(t) }}</span>
      </template>
      <span v-else class="clip-loading">尺を読み込み中…</span>
    </div>

    <!-- クリップ本体（px⇔秒変換の基準要素） -->
    <div
        ref="bodyRef"
        :class="{'is-disabled': !duration, 'is-seekable': duration}"
        class="clip-body"
        title="クリックした位置から再生（カーソル）"
        @pointerdown="dragCursor">
      <!-- Aトラック（音声フェード、背景に波形） -->
      <div class="clip-track audio">
        <div class="clip-wave">
          <TimelineWaveform
              v-if="waveVisible && waveformPeaksHydrated"
              :key="waveKey"
              :file-path="cue.path"
              :height="36"
              :hover="false"
          />
        </div>
        <svg v-if="duration" class="clip-fade" preserveAspectRatio="none" viewBox="0 0 100 100">
          <polygon :points="fadeInPoints()"/>
          <polygon :points="fadeOutPoints()"/>
        </svg>
        <span class="clip-track-label">A</span>
        <button
            v-if="duration"
            :style="{left: pct(effStart + displayVal('fadeInSec'))}"
            class="clip-fade-knob"
            data-handle
            draggable="false"
            tabindex="-1"
            title="音声フェードイン"
            type="button"
            @pointerdown="dragFade($event, 'fadeInSec', 'in')"
        />
        <button
            v-if="duration"
            :style="{left: pct(effEnd - displayVal('endFadeSec'))}"
            class="clip-fade-knob"
            data-handle
            draggable="false"
            tabindex="-1"
            title="音声フェードアウト"
            type="button"
            @pointerdown="dragFade($event, 'endFadeSec', 'out')"
        />
      </div>

      <!-- トリムで捨てる領域 -->
      <template v-if="duration">
        <div :style="{width: pct(displayVal('startSec'))}" class="clip-trim-shade left"/>
        <div :style="{width: pct(displayVal('endTrimSec'))}" class="clip-trim-shade right"/>
        <!-- トリムハンドル（クリップ両端） -->
        <div
            :style="{left: pct(effStart)}"
            class="clip-trim-handle"
            data-handle
            draggable="false"
            title="冒頭カット"
            @pointerdown="dragTrim($event, 'startSec')"
        />
        <div
            :style="{left: pct(effEnd)}"
            class="clip-trim-handle"
            data-handle
            draggable="false"
            title="末尾カット"
            @pointerdown="dragTrim($event, 'endTrimSec')"
        />
        <!-- カーソル（再生するとここから鳴る） -->
        <div v-if="cursorSec !== null" :style="{left: pct(cursorSec)}" class="clip-cursor"/>
        <!-- プレイヘッド -->
        <div v-if="playheadSec !== null" :style="{left: pct(playheadSec)}" class="clip-playhead"/>
      </template>
    </div>

    <!-- 音量・全体時間・波形再取得 -->
    <div class="clip-values">
      <span class="clip-group clip-gain" title="音量（%）">
        <NuxtIcon name="mdi:volume-high"/>
        <input
            :style="{background: sliderBackground()}"
            :value="cue.volume"
            max="100" min="0" step="1" tabindex="-1" type="range"
            @input="emit('update', {volume: Number(($event.target as HTMLInputElement).value)})">
        <span class="clip-gain-value">{{ cue.volume }}%</span>
      </span>
      <span class="clip-values-right">
        <span v-if="cursorSec !== null" class="clip-cursor-value" title="再生するとカーソル位置から鳴ります">
          カーソル {{ formatTimeText(cursorSec) }}
          <button
class="delete is-small" tabindex="-1" title="カーソルを外す（頭から再生）" type="button"
                  @click="emit('setCursor', null)"/>
        </span>
        <span v-if="duration" class="clip-values-total">
          全体 {{ minSecColonFrom(duration) }}（有効 {{ minSecColonFrom(effectiveLen) }}）
        </span>
        <span
            class="is-clickable clip-wave-refresh"
            title="波形を再取得（同じ場所のファイルを差し替えた場合に）"
            @click="refreshWaveform"
        >
          <NuxtIcon name="mdi:refresh"/>
        </span>
      </span>
    </div>

    <!-- 数値入力（ドラッグと併用） -->
    <div class="clip-values">
      <span class="clip-group" title="カット（秒）">
        <NuxtIcon name="mdi:content-cut"/>
        <label>冒頭</label>
        <input
            :class="{'is-dragging': activeKey === 'startSec'}"
            :value="displayVal('startSec')"
            class="input editInput is-small px-1 py-0"
            min="0" step="0.1" title="冒頭カット（秒）" type="number"
            @change="commitInput('startSec', $event)">
        <label>末尾</label>
        <input
            :class="{'is-dragging': activeKey === 'endTrimSec'}"
            :value="displayVal('endTrimSec')"
            class="input editInput is-small px-1 py-0"
            min="0" step="0.1" title="末尾カット（秒）" type="number"
            @change="commitInput('endTrimSec', $event)">
      </span>
      <span class="clip-group" title="音声フェード（秒）">
        <span class="clip-group-label">音声</span>
        <svg class="fade-ico" viewBox="0 0 12 12"><polygon points="0,12 12,12 12,0"/></svg>
        <input
            :class="{'is-dragging': activeKey === 'fadeInSec'}"
            :value="displayVal('fadeInSec')"
            class="input editInput is-small px-1 py-0"
            min="0" step="0.1" title="音声フェードイン（秒）" type="number"
            @change="commitInput('fadeInSec', $event)">
        <svg class="fade-ico" viewBox="0 0 12 12"><polygon points="0,0 0,12 12,12"/></svg>
        <input
            :class="{'is-dragging': activeKey === 'endFadeSec'}"
            :value="displayVal('endFadeSec')"
            class="input editInput is-small px-1 py-0"
            min="0" step="0.1" title="音声フェードアウト（秒）" type="number"
            @change="commitInput('endFadeSec', $event)">
      </span>
    </div>
  </div>
</template>

<script lang="ts" setup>
import {computed, onMounted, onUnmounted, reactive, ref} from 'vue'
import NuxtIcon from "~/components/icon/NuxtIcon.vue";
import TimelineWaveform from "~/components/timeline/TimelineWaveform.vue";
import type {CueItem} from "~/types/models";
import {clampCursor, formatTimeText} from "~/utils/cue";
import {clampEndTrim, clampFade, clampStartTrim, roundSec, rulerTicks, toSec} from "~/utils/clip";
import {dropWaveformPeaks, hydrateWaveformPeaksCache, waveformPeaksHydrated} from "~/utils/waveformPeaks";
import "@/assets/css/timeline.css"

/**
 * ポン出しキューの編集ストリップ（タイムラインのクリップストリップと同じ見た目・操作）。
 * 冒頭カット＝startSec（再生開始位置）、末尾カット＝endTrimSec。変更は update イベントで親へ渡す。
 */
interface Props {
  cue: CueItem;
  // 鳴っている位置（鳴っていなければ null）
  playheadSec: number | null;
  // 波形クリックで置いたカーソル位置（置いていなければ null）
  cursorSec: number | null;
}

const props = defineProps<Props>();
const emit = defineEmits<{ update: [value: Partial<CueItem>], setCursor: [sec: number | null] }>();

type ClipKey = 'startSec' | 'endTrimSec' | 'fadeInSec' | 'endFadeSec'
const FADE_KEYS = ['fadeInSec', 'endFadeSec'] as const

const bodyRef = ref<HTMLElement | null>(null)
const duration = computed(() => {
  const d = toSec(props.cue.durationSec)
  return d > 0 ? d : null
})
const {activeKey, startDrag} = useClipDrag(bodyRef, duration)

// ドラッグ中のプレビュー値（親へは pointerup で初めて渡す）
const previews = reactive<Record<ClipKey, number | null>>({
  startSec: null,
  endTrimSec: null,
  fadeInSec: null,
  endFadeSec: null,
})

// 画面近傍にある間だけ波形をマウントする
const waveVisible = ref(false)
const waveKey = ref(0)
let waveObserver: IntersectionObserver | null = null

onMounted(() => {
  hydrateWaveformPeaksCache()
  waveObserver = new IntersectionObserver((entries) => {
    waveVisible.value = entries[0]?.isIntersecting ?? true
  }, {rootMargin: '300px 0px'})
  if (bodyRef.value) waveObserver.observe(bodyRef.value)
})

onUnmounted(() => {
  waveObserver?.disconnect()
  waveObserver = null
})

const ticks = computed(() => duration.value ? rulerTicks(duration.value) : [])

// 有効区間（全尺座標）。ドラッグ中はプレビュー値で描画する
const effStart = computed(() => displayVal('startSec'))
const effEnd = computed(() => (duration.value ?? 0) - displayVal('endTrimSec'))
const effectiveLen = computed(() => Math.max(0, effEnd.value - effStart.value))

/* -------------------- 値の表示と確定 -------------------- */
function displayVal(key: ClipKey): number {
  return previews[key] ?? toSec(props.cue[key])
}

function clampFor(key: ClipKey, v: number, dur: number): number {
  if (key === 'startSec') return clampStartTrim(v, dur, props.cue.endTrimSec)
  if (key === 'endTrimSec') return clampEndTrim(v, dur, props.cue.startSec)
  return clampFade(v, dur, props.cue.startSec, props.cue.endTrimSec)
}

function commitValue(key: ClipKey, value: number) {
  const patch: Partial<CueItem> = {[key]: value}
  // トリムで有効区間が縮んだ場合、フェードが区間外にはみ出さないよう追従させる
  const dur = duration.value
  if ((key === 'startSec' || key === 'endTrimSec') && dur) {
    const start = key === 'startSec' ? value : props.cue.startSec
    const endTrim = key === 'endTrimSec' ? value : props.cue.endTrimSec
    for (const k of FADE_KEYS) {
      const clamped = clampFade(props.cue[k], dur, start, endTrim)
      if (clamped !== toSec(props.cue[k])) patch[k] = clamped
    }
  }
  emit('update', patch)
  previews[key] = null
}

function commitInput(key: ClipKey, e: Event) {
  const input = e.target as HTMLInputElement
  const dur = duration.value
  let v = Math.max(0, toSec(input.value))
  if (dur) v = clampFor(key, v, dur)
  commitValue(key, roundSec(v))
  // クランプで値が変わらなかった場合もDOMの表示を確定値に戻す
  input.value = String(displayVal(key))
}

/* -------------------- ドラッグ -------------------- */
function dragTrim(e: PointerEvent, key: 'startSec' | 'endTrimSec') {
  startDrag(e, key, {
    // 右端は「終端からの距離」
    toValue: (rawSec) => clampFor(key, key === 'startSec' ? rawSec : duration.value! - rawSec, duration.value!),
    onPreview: (v) => {
      previews[key] = v
    },
    onCommit: (v) => commitValue(key, v),
  })
}

function dragFade(e: PointerEvent, key: 'fadeInSec' | 'endFadeSec', edge: 'in' | 'out') {
  startDrag(e, key, {
    toValue: (rawSec) => {
      const dur = duration.value!
      const sec = edge === 'in'
          ? rawSec - toSec(props.cue.startSec)
          : (dur - toSec(props.cue.endTrimSec)) - rawSec
      return clampFor(key, sec, dur)
    },
    onPreview: (v) => {
      previews[key] = v
    },
    onCommit: (v) => commitValue(key, v),
  })
}

// 波形（ハンドル以外）を押した位置にカーソルを置く。押したままドラッグで動かせる
function dragCursor(e: PointerEvent) {
  if (!duration.value || e.button !== 0) return
  if ((e.target as HTMLElement).closest('[data-handle]')) return
  const setCursor = (v: number) => emit('setCursor', v)
  startDrag(e, 'cursor', {
    toValue: (rawSec) => clampCursor(rawSec, props.cue) ?? rawSec,
    onPreview: setCursor,
    onCommit: setCursor,
  })
}

/* -------------------- 描画 -------------------- */
function xPct(sec: number): number {
  const dur = duration.value
  if (!dur) return 0
  return Math.min(Math.max(sec / dur * 100, 0), 100)
}

function pct(sec: number): string {
  return `${xPct(sec)}%`
}

// フェードイン: 斜辺（区間左下→フェード終了点上）より外側を塗る三角形
function fadeInPoints(): string {
  const x0 = xPct(effStart.value)
  const x1 = xPct(effStart.value + displayVal('fadeInSec'))
  return `${x0},100 ${x0},0 ${x1},0`
}

// フェードアウト: 斜辺（フェード開始点上→区間右下）より外側を塗る三角形
function fadeOutPoints(): string {
  const x2 = xPct(effEnd.value - displayVal('endFadeSec'))
  const x3 = xPct(effEnd.value)
  return `${x2},0 ${x3},0 ${x3},100`
}

function sliderBackground() {
  const ratio = props.cue.volume
  return `linear-gradient(90deg, var(--pp-cyan) ${ratio}%, hsl(214, 30%, 88%) ${ratio}%)`
}

function refreshWaveform() {
  dropWaveformPeaks(props.cue.path)
  waveKey.value++
}
</script>

<style scoped>
.clip-body.is-seekable {
  cursor: pointer;
}

.clip-cursor {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 5;
  width: 2px;
  background: var(--pp-cyan);
  pointer-events: none;
}

.clip-cursor-value {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  margin-right: 0.75rem;
  font-family: var(--pp-font-mono);
  color: var(--pp-cyan);
}
</style>
