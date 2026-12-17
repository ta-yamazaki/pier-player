import Store from 'electron-store';
import {ipcMain} from "electron";
import {withExistsAll} from "../utils/fileCheck.js";
import {pruneOldest} from "../utils/prune.js";
import {CgmChannels, CueChannels, FileChannels, PraiseChannels, ShowcaseChannels, TimelineChannels, VimeoChannels} from "./channels";

const store = new Store();
// 波形ピークキャッシュは大きい（最大で数MB）ため別ファイルに分ける。
// electron-store は保存のたびにファイル全体を書き直すので、同じファイルにあると他の設定の保存まで重くなる
const waveformStore = new Store({name: "waveform-peaks"});

const keys = {
    cgmList: "cgmList",
    cgmPresets: "cgmPresets",

    vimeoList: "vimeoList",

    vimeoShowcase: "vimeoShowcase", // タブ導入前の設定（移行元）
    vimeoShowcasePlayList: "vimeoShowcasePlayList", // タブ導入前の映像一覧（移行元）
    vimeoShowcaseTabs: "vimeoShowcaseTabs",

    timelineTabs: "timelineTabs",
    timelineList: "timelineList",
    timelineHistory: "timelineHistory",
    timelineWaveformPeaks: "timelineWaveformPeaks",

    praiseSetList: "praiseSetList",

    cueTabs: "cueTabs",
    cueList: "cueList", // { [tabId]: CueItem[] }
    cueOutputDevice: "cueOutputDevice",
};

// 波形ピークキャッシュの最大保持件数（1件あたり数KB。古いものから捨てる）
const maxWaveformPeaksEntries = 200;
// タイムライン履歴の最大保持件数（最後に編集・再生した日時が古いものから捨てる）
const maxTimelineHistoryEntries = 500;

// ファイルモードのタブ（getFiles/storeFiles がレンダラーから受け取れるキー）
const fileTabs = ["sunday", "wednesday", "other"];

// タイムラインのタブ導入前に保存されていたリストを引き継ぐタブのID
const defaultTimelineTabId = "default";

export const registerStoreHandlers = () => {
    /**
     * メイン画面 ファイルモード
     */
    ipcMain.handle(FileChannels.getFiles, (_event, target) => {
        if (!fileTabs.includes(target)) throw new Error(`不正なストアキー: ${target}`);
        return withExistsAll(store.get(target, []));
    });
    ipcMain.handle(FileChannels.storeFiles, (_event, target, files) => {
        if (!fileTabs.includes(target)) throw new Error(`不正なストアキー: ${target}`);
        store.set(target, files);
    });

    /**
     * メイン画面 CGMモード
     */
    ipcMain.handle(CgmChannels.getList, () => {
        return store.get(keys.cgmList, [{path: "", title: "", isViewed: false, isPlaying: false}]);
    });
    ipcMain.handle(CgmChannels.storeList, (_event, cgmList) => {
        store.set(keys.cgmList, cgmList);
    });

    // 保存リスト（メインリストへ流し込むための保管庫）
    ipcMain.handle(CgmChannels.getPresets, () => {
        return store.get(keys.cgmPresets, []);
    });
    ipcMain.handle(CgmChannels.storePresets, (_event, presets) => {
        store.set(keys.cgmPresets, presets);
    });

    /**
     * メイン画面 Vimeoモード（個別動画）
     */
    ipcMain.handle(VimeoChannels.getList, () => {
        return store.get(keys.vimeoList, [{url: "", title: "", password: "", isViewed: false, isPlaying: false}]);
    });
    ipcMain.handle(VimeoChannels.storeList, (_event, vimeoList) => {
        store.set(keys.vimeoList, vimeoList);
    });

    /**
     * メイン画面 Vimeoモード（ショーケース）
     */
    ipcMain.handle(ShowcaseChannels.getTabs, () => {
        return loadShowcaseTabs();
    });
    ipcMain.handle(ShowcaseChannels.storeTabs, (_event, tabs) => {
        if (!Array.isArray(tabs) || tabs.length === 0) throw new Error("タブは1つ以上必要です");
        store.set(keys.vimeoShowcaseTabs, tabs);
    });

    /**
     * メイン画面 タイムラインモード
     */
    ipcMain.handle(TimelineChannels.getTabs, (_event) => {
        return loadTimelineTabs();
    });
    ipcMain.handle(TimelineChannels.storeTabs, (_event, tabs) => {
        if (!Array.isArray(tabs) || tabs.length === 0) throw new Error("タブは1つ以上必要です");
        store.set(keys.timelineTabs, tabs);

        // 削除されたタブのファイルリストは残さない
        const filesByTab = loadTimelineFilesByTab();
        const tabIds = tabs.map(tab => tab.id);
        for (const tabId of Object.keys(filesByTab)) {
            if (!tabIds.includes(tabId)) delete filesByTab[tabId];
        }
        store.set(keys.timelineList, filesByTab);
    });

    ipcMain.handle(TimelineChannels.getFiles, (_event, tabId) => {
        return withExistsAll(loadTimelineFilesByTab()[tabId] ?? []);
    });
    ipcMain.handle(TimelineChannels.storeFiles, (_event, tabId, files) => {
        assertTabId(tabId);
        if (!Array.isArray(files)) throw new Error("ファイルリストが配列ではありません");
        const filesByTab = loadTimelineFilesByTab();
        filesByTab[tabId] = files;
        store.set(keys.timelineList, filesByTab);
    });
    ipcMain.handle(TimelineChannels.storeAdditionalFiles, (_event, tabId, files) => {
        assertTabId(tabId);
        if (!Array.isArray(files)) throw new Error("ファイルリストが配列ではありません");
        const filesByTab = loadTimelineFilesByTab();
        filesByTab[tabId] = (filesByTab[tabId] ?? []).concat(files);
        store.set(keys.timelineList, filesByTab);
    });
    ipcMain.handle(TimelineChannels.getHistory, (_event) => {
        return loadMap(keys.timelineHistory);
    });
    ipcMain.handle(TimelineChannels.storeHistory, (_event, file) => {
        if (!file?.path) return;
        // リスト固有の状態（行ID・再生中フラグ・存在チェック結果）は履歴に持ち込まない
        const {id: _id, isPlaying: _isPlaying, exists: _exists, ...entry} = file;
        entry.updatedAt = new Date();

        // 別フォルダの同名ファイルを上書きしないよう、キーはファイルパスにする
        const map = loadMap(keys.timelineHistory);
        // 以前はファイル名をキーにしていたため、同じファイルの旧エントリは置き換える
        if (map.get(file.name)?.path === file.path) map.delete(file.name);
        map.set(file.path, entry);
        pruneOldest(map, maxTimelineHistoryEntries);
        store.set(keys.timelineHistory, Array.from(map.entries()));
    });

    /**
     * メイン画面 Praiseモード（チェックした曲のセットリスト）
     */
    ipcMain.handle(PraiseChannels.getSetList, () => {
        return store.get(keys.praiseSetList, []);
    });
    ipcMain.handle(PraiseChannels.storeSetList, (_event, setList) => {
        store.set(keys.praiseSetList, setList);
    });

    /**
     * メイン画面 ポン出しモード
     */
    ipcMain.handle(CueChannels.getTabs, () => {
        const tabs = store.get(keys.cueTabs, []);
        if (Array.isArray(tabs) && tabs.length > 0) return tabs;
        return [{id: "default", name: "演目1"}];
    });
    ipcMain.handle(CueChannels.storeTabs, (_event, tabs) => {
        if (!Array.isArray(tabs) || tabs.length === 0) throw new Error("タブは1つ以上必要です");
        store.set(keys.cueTabs, tabs);

        // 削除されたタブのキューは残さない
        const cuesByTab = store.get(keys.cueList, {});
        const tabIds = tabs.map(tab => tab.id);
        for (const tabId of Object.keys(cuesByTab)) {
            if (!tabIds.includes(tabId)) delete cuesByTab[tabId];
        }
        store.set(keys.cueList, cuesByTab);
    });
    ipcMain.handle(CueChannels.getCues, (_event, tabId) => {
        return withExistsAll(store.get(keys.cueList, {})[tabId] ?? []);
    });
    ipcMain.handle(CueChannels.storeCues, (_event, tabId, cues) => {
        assertTabId(tabId);
        const cuesByTab = store.get(keys.cueList, {});
        cuesByTab[tabId] = cues;
        store.set(keys.cueList, cuesByTab);
    });
    ipcMain.handle(CueChannels.getOutputDevice, () => {
        return store.get(keys.cueOutputDevice, "");
    });
    ipcMain.handle(CueChannels.storeOutputDevice, (_event, deviceId) => {
        store.set(keys.cueOutputDevice, typeof deviceId === "string" ? deviceId : "");
    });

    /**
     * タイムラインモード 波形ピークキャッシュ（キー: ファイルパス）
     */
    migrateWaveformPeaks();
    ipcMain.handle(TimelineChannels.getWaveformPeaks, (_event) => {
        return loadMap(keys.timelineWaveformPeaks, waveformStore);
    });
    ipcMain.handle(TimelineChannels.storeWaveformPeaks, (_event, path, entry) => {
        const map = loadMap(keys.timelineWaveformPeaks, waveformStore);
        map.set(path, {...entry, updatedAt: new Date()});
        pruneOldest(map, maxWaveformPeaksEntries);
        waveformStore.set(keys.timelineWaveformPeaks, Array.from(map.entries()));
    });
    ipcMain.handle(TimelineChannels.deleteWaveformPeaks, (_event, path) => {
        const map = loadMap(keys.timelineWaveformPeaks, waveformStore);
        if (!map.delete(path)) return;
        waveformStore.set(keys.timelineWaveformPeaks, Array.from(map.entries()));
    });
};

// タブ未保存（タブ導入前のデータ）なら、以前の設定と映像一覧を引き継ぐタブを1つ返す
function loadShowcaseTabs() {
    const tabs = store.get(keys.vimeoShowcaseTabs, []);
    if (Array.isArray(tabs) && tabs.length > 0) return tabs;

    const showcase = store.get(keys.vimeoShowcase, {rawUrl: "", password: ""});
    const playList = store.get(keys.vimeoShowcasePlayList, [{title: "", isViewed: false, isPlaying: false}]);
    return [{id: "default", name: "タブ1", rawUrl: showcase.rawUrl ?? "", password: showcase.password ?? "", playList}];
}

// タブ未保存（タブ導入前のデータ）なら、既存リストを引き継ぐ既定タブを1つ返す
function loadTimelineTabs() {
    const tabs = store.get(keys.timelineTabs, []);
    if (Array.isArray(tabs) && tabs.length > 0) return tabs;
    return [{id: defaultTimelineTabId, name: "タブ1"}];
}

// タブ導入前の形式（ファイルの配列）は、既定タブのリストとして読み込む
function loadTimelineFilesByTab() {
    const stored = store.get(keys.timelineList, {});
    if (Array.isArray(stored)) return {[defaultTimelineTabId]: stored};
    return stored;
}

// タブIDはオブジェクトのキーに使うため、空文字や __proto__ などは受け付けない
function assertTabId(tabId) {
    if (typeof tabId !== "string" || tabId === "" || tabId in Object.prototype) {
        throw new Error(`不正なタブID: ${tabId}`);
    }
}

function loadMap(storeKey, targetStore = store) {
    const raw = targetStore.get(storeKey, []);
    return new Map(raw);
}

// 以前はメインのストアに保存していた波形ピークキャッシュを、専用ファイルへ移す
function migrateWaveformPeaks() {
    if (!store.has(keys.timelineWaveformPeaks)) return;
    if (!waveformStore.has(keys.timelineWaveformPeaks)) {
        waveformStore.set(keys.timelineWaveformPeaks, store.get(keys.timelineWaveformPeaks));
    }
    store.delete(keys.timelineWaveformPeaks);
}
