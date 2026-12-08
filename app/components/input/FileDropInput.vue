<template>
  <div v-if="loading" class="dropArea loading">
    <NuxtIcon name="mdi:tray-arrow-down" size="20"/>
    <span class="drop-main">ここにファイルをドラッグ＆ドロップ</span>
  </div>
  <template v-else>
    <div
        :class="{'enter': isEnter}"
        class="dropArea"
        @dragenter="dragDropEnter()"
        @dragleave="dragDropLeave()"
        @dragover.prevent
        @drop.prevent="droppedFile($event)"
    >
      <NuxtIcon name="mdi:tray-arrow-down" size="20"/>
      <span class="drop-main">ここにファイルをドラッグ＆ドロップ</span>
    </div>
    <p class="help is-danger">{{ disallowedFileTypeMessage }}</p>
  </template>
  <p v-if="accept === 'playable'" class="help">
    ※映像は MP4 のみ対応しています。それ以外の映像は
    <NuxtLink to="/convert/video">動画変換</NuxtLink>
    から MP4 に変換してください。
  </p>
</template>

<script lang="ts" setup>
import {ref} from 'vue'
import NuxtIcon from "~/components/icon/NuxtIcon.vue";

/**
 * Props
 */
interface Props {
  loading?: boolean;
  multiple?: boolean;
  /**
   * 受け付けるファイル
   * - media: 動画・音源すべて
   * - playable: 音源＋MP4映像（再生モード用）
   * - convertibleVideo: 変換元になる映像（拡張子でも判定）
   * - audio: 音源のみ（ポン出し用）
   */
  accept?: "media" | "playable" | "convertibleVideo" | "audio";
}

const props = withDefaults(defineProps<Props>(), {
  accept: "media",
})

const acceptRules: Record<NonNullable<Props["accept"]>, { test: (f: File) => boolean, message: string }> = {
  media: {
    test: (f) => isAllowedMediaType(f.type),
    message: "動画か音源ファイルのみ追加可能です。",
  },
  playable: {
    test: (f) => isPlayableMedia(f),
    message: "MP4の動画か音源ファイルのみ追加可能です。MP4以外の映像は動画変換をご利用ください。",
  },
  convertibleVideo: {
    test: (f) => isConvertibleVideo(f),
    message: "動画ファイルのみ追加可能です。",
  },
  audio: {
    test: (f) => isAudioType(f.type),
    message: "音源ファイルのみ追加可能です。",
  },
}

/**
 * emits
 */
type Emits = {
  (event: "droppedFile", value: File): void;
  (event: "droppedFiles", value: File[]): void;
};
const emit = defineEmits<Emits>();

const isEnter = ref(false)
const disallowedFileTypeMessage = ref("")

/* -------------------- DnD -------------------- */
function dragDropEnter() {
  isEnter.value = true
}

function dragDropLeave() {
  isEnter.value = false
}

function droppedFile(e: DragEvent) {
  disallowedFileTypeMessage.value = ""
  isEnter.value = false
  const dropped = Array.from(e.dataTransfer?.files ?? [])
  if (dropped.length === 0) return

  const rule = acceptRules[props.accept]
  const allowed = dropped.filter(rule.test)
  if (allowed.length < dropped.length) {
    disallowedFileTypeMessage.value = rule.message
  }
  if (allowed.length === 0) return

  if (props.multiple) {
    emit("droppedFiles", allowed)
  } else {
    emit("droppedFile", allowed[0])
  }
}
</script>

<style scoped>
.dropArea {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.2rem;
  width: 100%;
  margin: auto;
  height: 4rem;
  border: 1.5px dashed hsla(190, 90%, 31%, 0.35);
  border-radius: 12px;
  background-color: hsla(190, 90%, 31%, 0.04);
  color: var(--pp-cyan);
  transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

/* 子要素で dragleave が誤発火しないように */
.dropArea > * {
  pointer-events: none;
}

.drop-main {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--pp-text);
}

.dropArea.enter {
  border-color: var(--pp-cyan);
  background-color: var(--pp-cyan-soft);
  box-shadow: 0 0 0 4px hsla(190, 90%, 31%, 0.12);
}

.dropArea.loading {
  opacity: 0.45;
}
</style>
