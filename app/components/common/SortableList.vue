<template>
  <div v-if="items.length > 0" class="box py-1 px-2">
    <table class="table my-2 is-fullwidth sortable-list">
      <thead v-if="$slots.head">
      <slot name="head"/>
      </thead>
      <tbody>
      <tr
          v-for="(item, i) in items"
          :key="item.id"
          :class="{
            'dragging': i === dragIndex,
            'is-standby': item.isViewed && !item.isPlaying,
            'is-live': item.isPlaying
          }">
        <td
            :class="{'is-draggable': draggable}"
            :draggable="draggable"
            class="cell-drag"
            @dragend="dragEnd()"
            @dragenter="dragEnter(i)"
            @dragstart="dragStart(i)"
            @dragover.prevent>
          <!-- 並べ替え不可のときも、行がずれないよう場所は空けたまま隠す -->
          <NuxtIcon :class="{'is-invisible': !draggable}" class="m-0 drag-handle" name="ic:baseline-drag-indicator"/>
        </td>
        <td :class="{'is-shrinkable': shrinkContent}" class="cell-content pl-0 pr-2">
          <slot :index="i" :item="item"/>
        </td>
        <td class="cell-delete mx-1 px-0">
          <button class="delete" title="削除" @click="onRemove(item, i)"/>
        </td>
      </tr>
      </tbody>
    </table>
  </div>
</template>

<script lang="ts" setup>
import {computed} from "vue";
import NuxtIcon from "~/components/icon/NuxtIcon.vue";
import {confirmRemove} from "~/utils/confirm";

/**
 * 一覧テーブルの共通コンポーネント。
 * 「ドラッグハンドル｜行コンテンツ（デフォルトslot）｜削除ボタン」の3カラム構成。
 * 行の状態表示は item.isPlaying → is-live、item.isViewed → is-standby で統一。
 * 並べ替えは items を直接並び替える。削除は確認ダイアログでOKのときだけ remove イベントを出し、親が処理する。
 */
interface Props {
  /** 表示するリスト（並べ替えで直接変更される。各要素に安定した id が必要） */
  items: any[];
  /** ドラッグ並べ替えの許可 */
  draggable?: boolean;
  /** falseを返すと並べ替えを禁止する（省略時は常に許可） */
  canDrag?: () => boolean;
  /**
   * 行コンテンツの幅をリストの幅に収める（中身の省略表示(ellipsis)を効かせる）。
   * 省略時は中身の幅に合わせて列が広がる。
   */
  shrinkContent?: boolean;
  /** 削除確認の文言（省略時は item.title / item.name を使った共通文言） */
  removeMessage?: (item: any) => string;
}

const props = withDefaults(defineProps<Props>(), {
  draggable: true,
  canDrag: undefined,
  shrinkContent: false,
  removeMessage: undefined,
});

/**
 * emits
 */
// 1つめにイベント名, ２つ目にemitする値の型
type Emits = {
  (event: "remove", index: number): void;
};
const emit = defineEmits<Emits>();

function onRemove(item: any, i: number) {
  const ok = props.removeMessage ? confirm(props.removeMessage(item)) : confirmRemove(item.title ?? item.name)
  if (ok) emit("remove", i)
}

const list = computed(() => props.items);
const {dragIndex, dragStart, dragEnter, dragEnd} = useDragSort(list, props.canDrag);
</script>

<style scoped>
/* Bulmaの .table td (vertical-align: top) より詳細度を上げて中央寄せにする */
table.sortable-list td {
  vertical-align: middle;
}

/* SVGアイコンのベースライン由来のズレを防ぐ */
td :deep(svg) {
  display: block;
}

.cell-drag,
.cell-delete {
  width: 0;
  white-space: nowrap;
  padding-left: 0.25rem;
  padding-right: 0.25rem;
}

.cell-delete {
  padding-right: 0.5rem;
}

/*
 * 自動レイアウトのテーブルは、折り返さない中身（white-space: nowrap のファイル名など）の幅まで列を広げ、
 * 親からはみ出して右端のボタンが隠れてしまう。max-width: 0 で中身の幅を列幅の計算から外し、残り幅に収める。
 */
.cell-content.is-shrinkable {
  width: 100%;
  max-width: 0;
}
</style>
