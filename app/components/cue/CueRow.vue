<template>
  <div
      :class="{'is-standby': standby && !playing, 'is-live': playing, 'dragging': dragging, 'is-missing': !cue.exists}"
      class="box p-2 mb-1 cue-card"
      @click="emit('select')"
      @dragenter="emit('dragenter')"
      @dragover.prevent>
    <div class="is-flex is-align-items-center is-gap-1">
      <span
          class="is-draggable is-flex-shrink-0"
          draggable="true"
          @dragend="emit('dragend')"
          @dragstart="emit('dragstart')">
        <NuxtIcon class="m-0 drag-handle" name="ic:baseline-drag-indicator"/>
      </span>
      <span class="cue-number is-flex-shrink-0">{{ number }}</span>
      <button
          v-if="playing"
          class="button is-small is-danger is-flex-shrink-0"
          tabindex="-1"
          title="フェードアウトして止める（もう一度押すと即停止）"
          @click.stop="emit('fadeOut')">
        <NuxtIcon name="mdi:stop" size="18"/>
      </button>
      <button
          v-else
          :disabled="!cue.exists"
          class="button is-small is-primary is-flex-shrink-0"
          tabindex="-1"
          title="再生"
          @click.stop="emit('play')">
        <NuxtIcon name="mdi:play" size="18"/>
      </button>
      <div class="is-flex-grow-1 cue-title">
        <p :title="cue.path" class="file-name">
          <span v-if="!cue.exists" class="has-text-danger">ファイルが見つかりません：</span>{{ cue.name }}
          <span class="duration">{{ formatTimeText(cue.durationSec) }}</span>
        </p>
        <input
            :value="cue.memo"
            class="input is-small memo-input mt-1"
            placeholder="きっかけメモ（例: M1 開演）"
            type="text"
            @change="emit('update', {memo: ($event.target as HTMLInputElement).value})"
            @click.stop>
      </div>
      <span v-if="!isEditorOpen && summary" class="summary is-flex-shrink-0">
        {{ summary }}
      </span>
      <button
          :title="isEditorOpen ? '編集を閉じる' : '編集を開く'"
          class="button is-small is-ghost px-1 is-flex-shrink-0"
          tabindex="-1"
          @click.stop="toggleEditor()">
        <span>編集</span>
        <span class="icon is-small">
          <NuxtIcon :name="isEditorOpen ? 'mdi:chevron-up' : 'mdi:chevron-down'"/>
        </span>
      </button>
      <button class="delete is-flex-shrink-0" tabindex="-1" title="キューを削除" @click.stop="confirmRemove(cue.name) && emit('remove')"/>
    </div>
    <!-- 編集（普段は閉じておき、必要な時に開く） -->
    <div v-if="isEditorOpen && cue.exists" class="mt-2 is-size-7 editor" @click.stop>
      <CueClipStrip
          :cue="cue"
          :cursor-sec="cursorSec"
          :playhead-sec="playheadSec"
          @set-cursor="emit('setCursor', $event)"
          @update="emit('update', $event)"/>
    </div>
  </div>
</template>

<script lang="ts" setup>
import {computed, ref} from 'vue'
import NuxtIcon from "~/components/icon/NuxtIcon.vue";
import CueClipStrip from "~/components/cue/CueClipStrip.vue";
import type {CueItem} from "~/types/models";
import {formatTimeText} from "~/utils/cue";
import {confirmRemove} from "~/utils/confirm";

/**
 * ポン出しリストの1件。設定の変更は update イベントで親へ渡す。
 */
interface Props {
  cue: CueItem;
  number: number;
  standby: boolean;
  playing: boolean;
  dragging: boolean;
  // 鳴っている位置（鳴っていなければ null）
  playheadSec: number | null;
  // 波形上のカーソル位置（置いていなければ null）
  cursorSec: number | null;
}

const props = defineProps<Props>();

type Emits = {
  (event: "update", value: Partial<CueItem>): void;
  (event: "setCursor", value: number | null): void;
  (event: "play" | "fadeOut" | "select" | "remove" | "dragstart" | "dragenter" | "dragend"): void;
};
const emit = defineEmits<Emits>();

// 編集部分の開閉（表示上の状態なので永続化しない）
const isEditorOpen = ref(false)

// 編集を閉じたらカーソルも外す（本番で途中から鳴ってしまわないように）
function toggleEditor() {
  isEditorOpen.value = !isEditorOpen.value
  if (!isEditorOpen.value) emit("setCursor", null)
}

// 編集を閉じているときに出す、カット・フェードの要約（設定が無ければ空）
const summary = computed(() => {
  const c = props.cue
  const parts: string[] = []
  if (c.startSec > 0 || c.endTrimSec > 0) parts.push(`カット ${c.startSec} / ${c.endTrimSec}`)
  if (c.fadeInSec > 0 || c.endFadeSec > 0) parts.push(`フェード ${c.fadeInSec} / ${c.endFadeSec}`)
  return parts.join(" · ")
})
</script>

<style scoped>
.cue-card.is-standby {
  border-color: var(--pp-cyan);
  background: var(--pp-cyan-soft);
  box-shadow: inset 3px 0 0 var(--pp-cyan);
}

.cue-number {
  font-family: var(--pp-font-mono);
  font-size: 1.1rem;
  font-weight: 700;
  min-width: 2rem;
  text-align: right;
}

.cue-title {
  min-width: 0;
}

.file-name {
  font-size: 1rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.duration,
.summary {
  font-family: var(--pp-font-mono);
}

.duration {
  margin-left: 0.5em;
  font-size: 0.75rem;
  font-weight: 400;
  color: var(--pp-fog);
}

.summary {
  font-size: 0.72rem;
  color: var(--pp-fog);
  white-space: nowrap;
}

.editor {
  color: var(--pp-fog);
}
</style>
