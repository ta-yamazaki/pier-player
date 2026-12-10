<template>
  <div class="page-shell">
    <header class="page-head">
      <h1 class="page-title">動画変換</h1>
    </header>
    <p class="note mb-3">
      WMV・MOV・MKV・WebM・AVI などの映像を、再生モードで使える MP4 に変換します。
    </p>
    <FileDropInput :loading="loading" accept="convertibleVideo" @dropped-file="selectFile"/>
    <div v-if="file.path" class="my-5">
      <div class="box p-4">
        <p class="eyebrow">Source</p>
        <div class="is-size-5 mt-1">
          <NuxtIconVideo class="mr-3"/>
          <b>{{ file.name }}</b>
        </div>

        <button
            :class="{'is-loading': loading}"
            :disabled="loading"
            class="button is-fullwidth is-primary mt-4"
            @click="convertFile">
          MP4に変換
        </button>
      </div>
    </div>
    <div class="my-5">
      <div v-if="loading || (!converted && totalDuration)">
        <progress
            :max="totalDuration || undefined"
            :value="totalDuration ? progress : undefined"
            class="progress is-primary"/>
        <span class="timecode">{{ percent.toFixed(0) }} %</span>
        <p class="note">※動画の長さによっては数分かかります。</p>
      </div>
      <template v-if="converted">
        <div class="result-panel mb-2">
          <p class="eyebrow" style="color: var(--pp-amber)">Output</p>
          <div class="is-size-5 mt-1">
            <NuxtIconVideo class="mr-3"/>
            <b>{{ convertedFilename }}</b>
          </div>
          <a class="is-size-7" @click="openFolder()">フォルダを開く →</a>
        </div>
        <p class="note">※元のファイルと同じフォルダ内に生成されています。</p>
        <p class="note">
          変換したファイルを
          <NuxtLink to="/">ファイル再生</NuxtLink> や
          <NuxtLink to="/timeline">タイムライン</NuxtLink>
          にドラッグ＆ドロップしてください。
        </p>
      </template>
    </div>
  </div>
</template>
<script lang="ts" setup>
import {onMounted, onUnmounted} from "vue";
import FileDropInput from "~/components/input/FileDropInput.vue";
import NuxtIconVideo from "~/components/icon/NuxtIconVideo.vue";
import {useNotification} from "~/composables/useNotification";

const {notify, notifyError} = useNotification()

/**
 * state
 */
const file = ref({path: "", name: ""});
const totalDuration = ref(0);
const progress = ref(0);
const percent = ref(0);
const loading = ref(false);
const converted = ref("");
const convertApi = window.convertApi;
const commonApi = window.commonApi;

/**
 * lifecycle
 */
let unsubscribes: (() => void)[] = [];

onMounted(() => {
  unsubscribes = [
    commonApi.getTotalDuration((data: any) => {
      totalDuration.value = data.totalDuration;
    }),
    convertApi.onConvertVideoProgress((data: any) => {
      if (totalDuration.value <= 0) return
      const sec = data.seconds;
      progress.value = sec;
      percent.value = Math.min(100, (sec / totalDuration.value) * 100);
    }),
  ];
});

onUnmounted(() => {
  unsubscribes.forEach((off) => off());
  unsubscribes = [];
});

/**
 * computed
 */
const convertedFilename = computed(() => converted.value.split(/[\\/]/).pop())

/**
 * methods
 */
const resetProgress = () => {
  totalDuration.value = 0
  progress.value = 0
  percent.value = 0
}

const selectFile = (selected: File) => {
  resetProgress()
  file.value = {path: window.webUtils.getPathForFile(selected), name: selected.name}
  converted.value = ""
};

function convertFile() {
  if (!file.value.path) return;

  resetProgress()
  loading.value = true
  converted.value = ""

  convertApi.convertVideo(file.value.path)
      .then((res: any) => {
        converted.value = res.outputFile
        progress.value = totalDuration.value;
        percent.value = 100;
        notify("動画の変換が完了しました。");
      })
      .catch((err: any) => {
        resetProgress()
        notifyError("変換できませんでした。");
        console.error("変換失敗:", err);
      })
      .finally(() => {
        loading.value = false
      });
}

const openFolder = () => {
  commonApi.openFolder(converted.value);
};
</script>
