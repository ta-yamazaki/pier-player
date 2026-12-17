import {createPlayerWindow} from "./playerWindow.js";
import {aliveOrNull} from "../utils/window.js";

let cgmWindow;

export const createCgmWindow = () => {
    // 外部サイトをロードするためNode権限を渡さず、webSecurityも有効のまま
    cgmWindow = createPlayerWindow({
        css: `
            body {
                overflow: hidden;
                -ms-overflow-style: none;
                scrollbar-width: none;
            }
            body::-webkit-scrollbar {
                display:none;
            }
            .mejs-controls:not(:hover) {
              opacity: 0 !important;
            }
        `,
    });
    return cgmWindow;
};

// 閉じた後は null（破棄済みのウィンドウを操作すると例外になるため）
export const getCgmWindow = () => aliveOrNull(cgmWindow);
