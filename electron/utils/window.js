// 破棄済みのウィンドウは操作すると例外になるため、生きているときだけ返す
export const aliveOrNull = (win) => (win && !win.isDestroyed()) ? win : null;
