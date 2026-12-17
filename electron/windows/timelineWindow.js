import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {MAIN_DIST, VITE_PUBLIC} from "../utils/path.js";
import {isVideoType} from "../utils/media.js";
import {createPlayerWindow} from "./playerWindow.js";
import {TimelineChannels} from "../ipc/channels";
import {aliveOrNull} from "../utils/window.js";

let timelineWindow;

export const createTimelineWindow = () => {
    timelineWindow = createPlayerWindow({
        preload: path.join(MAIN_DIST, '/timelineReceiver.js'),
        startTransparent: true,
        disableWebSecurity: true, // ローカルファイルの再生に必要
    });
    return timelineWindow;
};

export const loadTimelineWindow = async (timelineWindow, fileMeta) => {
    if (process.env.VITE_DEV_SERVER_URL) {
        await timelineWindow.loadURL(path.join(process.env.VITE_DEV_SERVER_URL, 'timeline/player.html'))
        timelineWindow.webContents.openDevTools()
    } else {
        await timelineWindow.loadFile(path.join(VITE_PUBLIC, 'timeline', 'player.html'))
    }
    // 読み込み中に閉じられた
    if (timelineWindow.isDestroyed()) return;

    if (isVideoType(fileMeta.type)) {
        timelineWindow.showInactive();
        timelineWindow.moveTop();
    }

    timelineWindow.setTitle(fileMeta.name);
    timelineWindow.setOpacity(1);
    timelineWindow.webContents.send(TimelineChannels.windowShow, {
        // パスのままだと「#」「%」を含むファイル名が再生できないため、URLにして渡す
        file: {...fileMeta, src: pathToFileURL(fileMeta.path).href}
    });
};

// 再生終了後にデスクトップが見えないよう、黒画面だけのウィンドウを表示する
export const loadBlackoutWindow = async (blackoutWindow) => {
    if (process.env.VITE_DEV_SERVER_URL) {
        await blackoutWindow.loadURL(path.join(process.env.VITE_DEV_SERVER_URL, 'timeline/blackout.html'))
    } else {
        await blackoutWindow.loadFile(path.join(VITE_PUBLIC, 'timeline', 'blackout.html'))
    }
    if (blackoutWindow.isDestroyed()) return;

    blackoutWindow.showInactive();
    blackoutWindow.moveTop();
    blackoutWindow.setTitle('');
    blackoutWindow.setOpacity(1);
};

// 閉じた後は null（破棄済みのウィンドウを操作すると例外になるため）
export const getTimelineWindow = () => aliveOrNull(timelineWindow);
