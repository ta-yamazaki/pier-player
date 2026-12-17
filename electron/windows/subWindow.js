import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {MAIN_DIST, VITE_PUBLIC} from "../utils/path.js";
import {isVideoType} from "../utils/media.js";
import {createPlayerWindow} from "./playerWindow.js";
import {FileChannels} from "../ipc/channels";
import {aliveOrNull} from "../utils/window.js";

let subWindow;

export const createSubWindow = () => {
    subWindow = createPlayerWindow({
        preload: path.join(MAIN_DIST, '/subReceiver.js'),
        startTransparent: true,
        disableWebSecurity: true, // ローカルファイルの再生に必要
    });
    return subWindow;
};

export const loadSubWindow = async (subWindow, fileMeta) => {
    if (process.env.VITE_DEV_SERVER_URL) {
        await subWindow.loadURL(path.join(process.env.VITE_DEV_SERVER_URL, 'sub/player.html'))
    } else {
        await subWindow.loadFile(path.join(VITE_PUBLIC, 'sub', 'player.html'))
    }
    // 読み込み中に閉じられた
    if (subWindow.isDestroyed()) return;

    if (isVideoType(fileMeta.type)) {
        subWindow.showInactive();
        subWindow.moveTop();
    }
    subWindow.setTitle(fileMeta.name);
    subWindow.setOpacity(1);
    subWindow.webContents.send(FileChannels.subWindowShow, {
        path: fileMeta.path,
        // パスのままだと「#」「%」を含むファイル名が再生できないため、URLにして渡す
        src: pathToFileURL(fileMeta.path).href,
        type: fileMeta.type,
    });
};

// 閉じた後は null（破棄済みのウィンドウを操作すると例外になるため）
export const getSubWindow = () => aliveOrNull(subWindow);
