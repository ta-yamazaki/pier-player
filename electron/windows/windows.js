import {createMainWindow} from "./mainWindow.js";

// 再生用ウィンドウ（サブ・CGM・Vimeo・タイムライン）は開くたびに作り直すので、起動時には作らない
export const createWindows = () => {
    createMainWindow();
};

export const initMainWindow = () => {
    createMainWindow();
};
