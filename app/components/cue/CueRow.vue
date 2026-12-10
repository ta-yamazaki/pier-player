<template>
  <tr
      :class="{'is-standby': standby && !playing, 'is-live': playing, 'dragging': dragging, 'is-missing-row': !cue.exists}"
      class="cue-row"
      @click="emit('select')">
    <td
        class="cell-drag is-draggable"
        draggable="true"
        @dragend="emit('dragend')"
        @dragenter="emit('dragenter')"
        @dragstart="emit('dragstart')"
        @dragover.prevent>
      <NuxtIcon class="m-0 drag-handle" name="ic:baseline-drag-indicator"/>
    </td>
    <td class="cell-number">
      <span class="cue-number">{{ number }}</span>
    </td>
    <td class="cell-play">
      <button
          v-if="playing"
          class="button is-small is-danger"
          tabindex="-1"
          title="フェードアウト（もう一度押すと即停止）"
          @click.stop="emit('fadeOut')">
        <NuxtIcon name="mdi:stop" size="18"/>
      </button>
      <button
          v-else
          :disabled="!cue.exists"
          class="button is-small is-primary"
          tabindex="-1"
          title="再生"
          @click.stop="emit('play')">
        <NuxtIcon name="mdi:play" size="18"/>
      </button>
    </td>
    <td class="cell-name">
      <input
          :value="cue.memo"
          class="input is-small memo-input"
          placeholder="きっかけメモ（例: M1 開演）"
          type="text"
          @change="update({memo: ($event.target as HTMLInputElement).value})"
          @click.stop>
      <p :title="cue.path" class="file-name">
        <span v-if="!cue.exists" class="has-text-danger">ファイルが見つかりません：</span>{{ cue.name }}
        <span class="duration">{{ formatTimeText(cue.durationSec) }}</span>
      </p>
    </td>
    <td class="cell-volume">
      <div class="is-flex is-align-items-center is-gap-1">
        <input
            :value="cue.volume"
            class="volume-range"
            max="100"
            min="0"
            step="1"
            tabindex="-1"
            type="range"
            @click.stop
            @input="update({volume: Number(($event.target as HTMLInputElement).value)})">
        <span class="volume-value">{{ cue.volume }}%</span>
      </div>
    </td>
    <td class="cell-time">
      <input
          :value="formatTimeText(cue.startSec)"
          class="input is-small"
          title="再生開始位置（例: 1:23.5）"
          type="text"
          @change="changeStart($event)"
          @click.stop>
    </td>
    <td class="cell-sec">
      <input
:value="cue.fadeInSec" class="input is-small" min="0" step="0.5" title="フェードイン（秒）" type="number"
             @change="changeSec('fadeInSec', $event)" @click.stop>
    </td>
    <td class="cell-sec">
      <input
:value="cue.fadeOutSec" class="input is-small" min="0" step="0.5" title="停止時のフェードアウト（秒）"
             type="number" @change="changeSec('fadeOutSec', $event)" @click.stop>
    </td>
    <td class="cell-sec">
      <input
:value="cue.endFadeSec" class="input is-small" min="0" step="0.5"
             title="音源の終わりに合わせたフェードアウト（秒）。0でなし" type="number"
             @change="changeSec('endFadeSec', $event)" @click.stop>
    </td>
    <td class="cell-delete">
      <button class="delete" tabindex="-1" title="キューを削除" @click.stop="emit('remove')"/>
    </td>
  </tr>
</template>

<script lang="ts" setup>
import NuxtIcon from "~/components/icon/NuxtIcon.vue";
import type {CueItem} from "~/types/models";
import {formatTimeText, parseTimeText} from "~/utils/cue";

/**
 * ポン出しリストの1行。設定の変更は update イベントで親へ渡す。
 */
interface Props {
  cue: CueItem;
  number: number;
  standby: boolean;
  playing: boolean;
  dragging: boolean;
}

const props = defineProps<Props>();

type Emits = {
  (event: "update", value: Partial<CueItem>): void;
  (event: "play" | "fadeOut" | "select" | "remove" | "dragstart" | "dragenter" | "dragend"): void;
};
const emit = defineEmits<Emits>();

function update(value: Partial<CueItem>) {
  emit("update", value)
}

function changeStart(e: Event) {
  const input = e.target as HTMLInputElement
  const sec = parseTimeText(input.value)
  if (sec === null) {
    input.value = formatTimeText(props.cue.startSec) // 解釈できない入力は元に戻す
    return
  }
  update({startSec: sec})
  input.value = formatTimeText(sec)
}

function changeSec(key: "fadeInSec" | "fadeOutSec" | "endFadeSec", e: Event) {
  const input = e.target as HTMLInputElement
  const sec = Math.max(0, Number(input.value) || 0)
  update({[key]: sec})
  input.value = String(sec)
}
</script>

<style scoped>
.cue-row td {
  vertical-align: middle;
}

.cell-drag {
  width: 1.5rem;
  padding-left: 0.25rem;
  padding-right: 0;
}

.cell-number {
  width: 2.5rem;
  text-align: right;
}

.cue-number {
  font-family: var(--pp-font-mono);
  font-size: 1.1rem;
  font-weight: 700;
}

.cell-play {
  width: 3rem;
}

.cell-name {
  min-width: 12rem;
}

.memo-input {
  font-weight: 600;
}

.file-name {
  font-size: 0.72rem;
  color: var(--pp-fog);
  margin-top: 0.2rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 28rem;
}

.duration {
  font-family: var(--pp-font-mono);
  margin-left: 0.5em;
}

.cell-volume {
  width: 11rem;
}

.volume-range {
  width: 7rem;
}

.volume-value {
  font-family: var(--pp-font-mono);
  font-size: 0.75rem;
  width: 2.8rem;
  text-align: right;
}

.cell-time {
  width: 5.5rem;
}

.cell-sec {
  width: 4.5rem;
}

.cell-delete {
  width: 1.5rem;
}

.is-missing-row {
  opacity: 0.6;
}
</style>
