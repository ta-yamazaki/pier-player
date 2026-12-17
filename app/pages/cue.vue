<template>
  <div class="page-shell">
    <header class="page-head">
      <h1 class="page-title">ポン出し</h1>
      <div class="is-flex is-align-items-center is-gap-2">
        <div class="field mb-0">
          <div class="select is-small">
            <select :value="outputDeviceId" title="出力デバイス" @change="changeOutputDevice(($event.target as HTMLSelectElement).value)">
              <option value="">既定の出力デバイス</option>
              <option v-for="(device, i) in outputDevices" :key="device.deviceId" :value="device.deviceId">
                {{ device.label || `出力デバイス ${i + 1}` }}
              </option>
              <option v-if="outputDeviceMissing" :value="outputDeviceId">（未接続のデバイス）</option>
            </select>
          </div>
        </div>
        <button class="button is-small is-warning" tabindex="-1" title="Esc" @click="fadeOutAll()">全フェードアウト</button>
        <button class="button is-small is-danger" tabindex="-1" @click="stopAll()">全停止</button>
      </div>
    </header>
    <p v-if="outputDeviceMissing" class="help is-danger has-text-right mb-2">
      保存した出力デバイスが見つかりません。接続を確認してください（見つかるまでは既定のデバイスで鳴ります）。
    </p>

    <EditableTabs v-model="selectedTabId" :remove-message="removeTabMessage" :tabs="tabs"/>

    <FileDropInput accept="audio" multiple @dropped-files="addFiles"/>

    <!-- 再生中の音 -->
    <section class="box on-air-panel mt-4">
      <div class="is-flex is-align-items-center is-justify-content-space-between mb-2">
        <span :class="voices.length > 0 ? 'on-air' : 'standby'" class="chip">
          <span class="dot"/>{{ voices.length > 0 ? 'ON AIR' : 'STANDBY' }}
        </span>
        <span class="next-cue" title="Spaceで再生するキュー">
          次 <strong>{{ standbyIndex < cues.length ? standbyIndex + 1 : '--' }}</strong>
        </span>
      </div>
      <p v-if="voices.length === 0" class="note">再生中の音はありません</p>
      <div v-for="voice in voices" :key="voice.id" class="voice">
        <div class="voice-head">
          <span class="voice-name">{{ voice.name }}</span>
          <span class="voice-state">{{ stateLabel(voice.state) }}</span>
          <span class="timecode">
            {{ formatTimeText(voice.currentSec) }} / -{{ formatTimeText(Math.max(0, voice.durationSec - voice.currentSec)) }}
          </span>
          <button
class="button is-small is-warning is-light" tabindex="-1"
                  title="フェードアウトして止める（もう一度押すと即停止）" @click="fadeOutVoice(voice.id)">FO
          </button>
          <button class="button is-small is-danger" tabindex="-1" title="即停止" @click="stopVoice(voice.id)">停止</button>
        </div>
        <progress :max="voice.durationSec || 1" :value="voice.currentSec" class="progress is-small is-danger mb-0"/>
      </div>
    </section>

    <div v-if="cues.length > 0" ref="listRef">
      <CueRow
          v-for="(cue, i) in cues"
          :key="cue.id"
          :cue="cue"
          :cursor-sec="cursors[cue.id] ?? null"
          :dragging="i === dragIndex"
          :number="i + 1"
          :playhead-sec="playheadOf(cue.id)"
          :playing="isCuePlaying(cue.id)"
          :standby="i === standbyIndex"
          @dragend="dragEnd()"
          @dragenter="dragEnter(i)"
          @dragstart="dragStart(i)"
          @fade-out="fadeOutCue(cue.id)"
          @play="fire(i)"
          @remove="removeCue(i)"
          @set-cursor="setCursor(cue.id, $event)"
          @select="standbyIndex = i"
          @update="updateCue(cue, $event)"/>
    </div>
    <p v-else class="empty-state">音源ファイルをドロップしてキューを追加してください</p>

    <div class="content note mt-3">
      <p class="mb-1"><strong>キーボード操作</strong>（入力欄にカーソルがないとき）</p>
      <ul class="mt-0">
        <li><kbd>Space</kbd> … 次のキュー（水色の行）を再生して、次へ進む</li>
        <li><kbd>Enter</kbd> … 鳴っていなければ次のキューを再生、鳴っていればフェードアウトして止める（フェード中にもう一度押すと即停止）</li>
        <li><kbd>↑</kbd> <kbd>↓</kbd> … 次に再生するキューを選ぶ</li>
        <li><kbd>1</kbd>〜<kbd>9</kbd>、<kbd>0</kbd>（10番） … その番号のキューを次に再生するキューにする</li>
        <li><kbd>Esc</kbd> … 全部フェードアウトして止める（フェード中にもう一度押すと即停止）</li>
      </ul>
    </div>
  </div>
</template>

<script lang="ts" setup>
import {nextTick, onMounted, onUnmounted, ref, toRaw, watch} from 'vue'
import EditableTabs from "~/components/common/EditableTabs.vue";
import FileDropInput from "~/components/input/FileDropInput.vue";
import CueRow from "~/components/cue/CueRow.vue";
import type {CueItem, CueTab} from "~/types/models";
import {clampCursor, cueIndexFromKey, formatTimeText, normalizeCue} from "~/utils/cue";
import {useCuePlayer, type VoiceState} from "~/composables/useCuePlayer";
import {useNotification} from "~/composables/useNotification";

const cueApi = window.cueApi
const {notifyError} = useNotification()
const {
  voices, play, fadeOutVoice, fadeOutCue, fadeOutAll, stopAll, stopVoice,
  setCueVolume, setOutputDevice, isCuePlaying,
} = useCuePlayer()

/* -------------------- タブ -------------------- */
const tabs = useStoredList<CueTab>(
    () => cueApi.getTabs(),
    (list) => cueApi.storeTabs(list),
)
const selectedTabId = ref("")
const removeTabMessage = (tab: { name: string }) =>
    `タブ「${tab.name}」を削除します。\nこのタブのキューも削除されます。よろしいですか？`

/* -------------------- キューリスト -------------------- */
const cues = ref<CueItem[]>([])
const standbyIndex = ref(0)
let loadedTabId = ""
// 編集部分の波形クリックで置いたカーソル（キューID→秒）。表示上の状態なので永続化しない
const cursors = ref<Record<string, number>>({})

function setCursor(cueId: string, sec: number | null) {
  const {[cueId]: _, ...rest} = cursors.value
  cursors.value = sec === null ? rest : {...rest, [cueId]: sec}
}

const storeCues = useDebouncedSave((tabId: string, list: CueItem[]) => cueApi.storeCues(tabId, list))

// タブを切り替えても鳴っている音は止めない（再生中パネルから止められる）
watch(selectedTabId, async (tabId) => {
  // 切り替え前のタブの保存待ちを書き出してから読み込む
  storeCues.flush()
  loadedTabId = ""
  if (!tabId) return
  const loaded = (await cueApi.getCues(tabId)).map(normalizeCue)
  if (selectedTabId.value !== tabId) return // 読み込み中に別のタブへ切り替えられた
  cues.value = loaded
  standbyIndex.value = 0
  cursors.value = {}
  loadedTabId = tabId
  fillDurations(loaded)
})

watch(cues, (list) => {
  if (!loadedTabId) return
  storeCues(loadedTabId, toRaw(list).map(c => ({...toRaw(c)})))
}, {deep: true})

const {dragIndex, dragStart, dragEnter, dragEnd} = useDragSort(cues)

// ドロップされた順にリストへ追加するため、1件ずつ直列に処理する
async function addFiles(files: File[]) {
  for (const file of files) {
    const path = window.webUtils.getPathForFile(file)
    const checked = await cueApi.checkFilePath({path, name: file.name, type: file.type, exists: true})
    const cue = normalizeCue({...checked, durationSec: await probeDuration(path)})
    cues.value.push(cue)
  }
}

function updateCue(cue: CueItem, value: Partial<CueItem>) {
  Object.assign(cue, value)
  if (value.volume !== undefined) setCueVolume(cue.id, value.volume)
  // カットを変えたら、カーソルが有効区間からはみ出さないよう収め直す
  const cursor = cursors.value[cue.id]
  if (cursor !== undefined) setCursor(cue.id, clampCursor(cursor, cue))
}

function removeCue(i: number) {
  const cue = cues.value[i]
  if (!cue) return
  fadeOutCue(cue.id)
  setCursor(cue.id, null)
  cues.value.splice(i, 1)
  if (standbyIndex.value > i) standbyIndex.value--
}

// 音源の長さを読み取る（表示用）。読めなければ undefined
function probeDuration(path: string) {
  return new Promise<number | undefined>((resolve) => {
    const audio = new Audio()
    audio.preload = "metadata"
    audio.onloadedmetadata = () => resolve(audio.duration)
    audio.onerror = () => resolve(undefined)
    audio.src = toFileUrl(path)
  })
}

async function fillDurations(list: CueItem[]) {
  for (const cue of list) {
    if (cue.durationSec || !cue.exists) continue
    const sec = await probeDuration(cue.path)
    if (sec) cue.durationSec = sec
  }
}

/* -------------------- 再生 -------------------- */
async function fire(index: number) {
  const cue = cues.value[index]
  if (!cue) return
  standbyIndex.value = index + 1
  if (!cue.exists) {
    notifyError(`ファイルが見つかりません: ${cue.name}`)
    return
  }
  try {
    // カーソルを置いていればそこから鳴らす
    await play(cue, cursors.value[cue.id])
  } catch (e) {
    console.error(e)
    notifyError(`再生できませんでした: ${cue.name}`)
  }
}

function go() {
  if (standbyIndex.value < cues.value.length) fire(standbyIndex.value)
}

function stateLabel(state: VoiceState) {
  return {playing: "", fadingOut: "停止中", endFading: "フェードアウト中"}[state]
}

// そのキューで最後に鳴らした音の再生位置（鳴っていなければ null）
function playheadOf(cueId: string) {
  const playing = voices.value.filter(v => v.cueId === cueId)
  return playing.length > 0 ? playing[playing.length - 1]!.currentSec : null
}

/* -------------------- キーボード -------------------- */
const listRef = ref<HTMLElement | null>(null)

// 次に再生するキューを選び、画面内に見えるようにする
async function selectStandby(index: number) {
  standbyIndex.value = index
  await nextTick()
  listRef.value?.children[index]?.scrollIntoView({block: "center", behavior: "smooth"})
}

// 文字入力を受け付ける要素にフォーカスがあるときはショートカットを無効にする
function isTextInput(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false
  if (el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true
  return el instanceof HTMLInputElement && !["range", "checkbox", "radio", "button"].includes(el.type)
}

function onKeydown(e: KeyboardEvent) {
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || isTextInput(e.target)) return

  // 押しっぱなし（キーリピート）で次々に鳴らさない
  const handled = e.repeat ? e.key === " " : handleKey(e.key)
  if (!handled) return
  e.preventDefault()
  // スライダーやボタンにフォーカスが残っていると、次のキー操作がそちらに取られるので外す
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}

function handleKey(key: string) {
  if (/^\d$/.test(key)) {
    const index = cueIndexFromKey(key, cues.value.length)
    if (index !== null) selectStandby(index)
    return true
  }
  switch (key) {
    case " ":
      go()
      return true
    case "Enter":
      // 鳴っていれば止め（フェード中にもう一度押すと即停止）、鳴っていなければ次のキューを再生
      if (voices.value.length > 0) fadeOutAll()
      else go()
      return true
    case "ArrowUp":
      selectStandby(Math.max(0, standbyIndex.value - 1))
      return true
    case "ArrowDown":
      selectStandby(Math.min(cues.value.length, standbyIndex.value + 1))
      return true
    case "Escape":
      fadeOutAll()
      return true
  }
  return false
}

/* -------------------- 出力デバイス -------------------- */
const outputDevices = ref<MediaDeviceInfo[]>([])
const outputDeviceId = ref("")
const outputDeviceMissing = ref(false)

async function refreshDevices() {
  const list = await navigator.mediaDevices.enumerateDevices()
  // "default" / "communications" はOSの既定を指す別名なので、「既定の出力デバイス」に任せる
  outputDevices.value = list.filter(d =>
      d.kind === "audiooutput" && d.deviceId !== "default" && d.deviceId !== "communications")
  await applyOutputDevice()
}

// 選択中のデバイスが見つかればそこへ、無ければ既定のデバイスで鳴らす
async function applyOutputDevice() {
  const id = outputDeviceId.value
  outputDeviceMissing.value = id !== "" && !outputDevices.value.some(d => d.deviceId === id)
  try {
    await setOutputDevice(outputDeviceMissing.value ? "" : id)
  } catch (e) {
    console.error(e)
    notifyError("出力デバイスを切り替えられませんでした")
  }
}

async function changeOutputDevice(deviceId: string) {
  outputDeviceId.value = deviceId
  cueApi.storeOutputDevice(deviceId)
  await applyOutputDevice()
}

/* -------------------- lifecycle -------------------- */
onMounted(async () => {
  window.addEventListener("keydown", onKeydown)
  navigator.mediaDevices.addEventListener("devicechange", refreshDevices)
  outputDeviceId.value = await cueApi.getOutputDevice()
  await refreshDevices()
})

onUnmounted(() => {
  window.removeEventListener("keydown", onKeydown)
  navigator.mediaDevices.removeEventListener("devicechange", refreshDevices)
})
</script>

<style scoped>
.on-air-panel {
  position: sticky;
  top: 0;
  z-index: 10;
}

.next-cue {
  font-family: var(--pp-font-mono);
  font-size: 0.8rem;
  color: var(--pp-fog);
}

.next-cue strong {
  font-size: 1.2rem;
  color: var(--pp-text);
  display: inline-block;
  min-width: 2.5em;
  text-align: center;
}

.voice + .voice {
  margin-top: 0.6rem;
}

.voice-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.25rem;
}

.voice-name {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.voice-state {
  font-size: 0.72rem;
  color: var(--pp-amber);
}

</style>
