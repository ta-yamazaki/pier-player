import path from "node:path";

/**
 * 変換結果の出力先。元ファイルと同じフォルダに「元の名前 + suffix + 拡張子」で作る。
 * `filePath.replace(ext, ...)` だと、フォルダ名に同じ文字列があるとそちらが置き換わってしまう
 * @param {string} filePath 元ファイル
 * @param {string} suffix 名前の後ろに付ける文字列（例: "_key2"）
 * @param {string} [ext] 出力の拡張子（省略時は元ファイルと同じ）
 */
export function outputPathFor(filePath, suffix, ext) {
    const parsed = path.parse(filePath);
    return path.join(parsed.dir, `${parsed.name}${suffix}${ext ?? parsed.ext}`);
}

/**
 * ffmpeg の -progress 出力の1行から、変換済みの秒数を読み取る（該当しない行や N/A は null）。
 * out_time_ms は名前に反してマイクロ秒
 */
export function parseProgressSeconds(line) {
    const match = /^out_time_ms=(-?\d+)\s*$/.exec(line);
    if (!match) return null;
    const sec = Number(match[1]) / 1_000_000;
    return sec >= 0 ? sec : null;
}

/**
 * 受け取った塊を行に分ける。行が塊をまたいで届いても、行の途中で切らずに次の塊とつなげる
 * @param {(line: string) => void} onLine
 */
export function createLineSplitter(onLine) {
    let rest = "";
    return (chunk) => {
        const lines = (rest + chunk).split(/\r?\n/);
        rest = lines.pop() ?? "";
        lines.forEach(onLine);
    };
}

/**
 * ebur128 フィルタの stderr 全体から、Summary の統合ラウドネス（I: ... LUFS）を読み取る。取れなければ null
 */
export function parseIntegratedLoudness(stderr) {
    const start = stderr.lastIndexOf("Summary:");
    if (start < 0) return null;
    const summary = stderr.slice(start);
    const match = summary.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/i);
    return match ? parseFloat(match[1]) : null;
}

/**
 * ピッチ変換の半音数として受け付けるか（整数で ±12 まで）
 */
export function isValidSemitones(semitones) {
    return Number.isInteger(semitones) && Math.abs(semitones) <= 12;
}

/**
 * ラウドネスノーマライズの ffmpeg 引数。
 * 出力ファイルより後ろに書いたオプションは ffmpeg に無視されるため、出力ファイルは必ず最後に置く。
 * 映像は再エンコードせずコピーする。音声ファイルは拡張子に合う既定のエンコーダに任せる
 * （拡張子を変えずに保存するので、MP3固定などにすると .m4a / .wav で中身と拡張子が食い違う）
 */
export function normalizeArgs(inputPath, outputPath, {isVideo = false} = {}) {
    const args = [
        "-y",
        "-i", inputPath,
        "-af", "loudnorm=I=-15:LRA=7:TP=-1.0:print_format=summary",
        "-b:a", "128k",
    ];
    if (isVideo) args.push("-c:v", "copy", "-c:a", "aac");
    args.push("-progress", "pipe:1", "-nostats", outputPath);
    return args;
}
