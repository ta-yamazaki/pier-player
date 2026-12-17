import path from "path";
import {ipcMain} from 'electron';
import {execFile, spawn} from "child_process";
import {ConvertChannels} from "./channels";
import {
    createLineSplitter,
    isValidSemitones,
    normalizeArgs,
    outputPathFor,
    parseIntegratedLoudness,
    parseProgressSeconds,
} from "../utils/convert.js";
const ffprobePath = require('ffprobe-static');
const ffmpegPath = require('ffmpeg-static');

// ffprobeでメディアの長さ（秒）を取得する
function getDuration(filePath) {
    return new Promise((resolve, reject) => {
        execFile(ffprobePath.path, [
            "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            filePath
        ], (err, stdout) => {
            if (err) return reject(err);
            resolve(parseFloat(stdout.trim())); // 秒数
        });
    });
}

/**
 * ffmpegを実行する共通ヘルパー
 * @param {string[]} args ffmpegの引数（進捗が必要なら "-progress", "pipe:1" を含めること）
 * @param {object} [callbacks]
 * @param {(seconds: number) => void} [callbacks.onProgress] out_time_ms を秒に変換して通知
 * @param {(text: string) => void} [callbacks.onStderr] stderr出力の通知
 */
function runFfmpeg(args, {onProgress, onStderr} = {}) {
    return new Promise((resolve, reject) => {
        const ff = spawn(ffmpegPath, args);

        ff.stdout.setEncoding("utf8");
        // 複数行まとめて来ることも、1行が塊をまたいで来ることもある
        const splitLines = createLineSplitter((line) => {
            const sec = parseProgressSeconds(line);
            if (sec !== null) onProgress?.(sec);
        });
        ff.stdout.on("data", (data) => splitLines(data.toString()));

        ff.stderr.on("data", (data) => {
            if (onStderr) onStderr(data.toString());
        });

        ff.on("error", reject);
        ff.on("close", (code) => {
            if (code === 0) resolve();
            else reject(new Error(`FFmpeg exited with code ${code}`));
        });
    });
}

export const registerConvertHandlers = () => {
    ipcMain.handle(ConvertChannels.convertPitch, async (event, filePath, rawSemitones) => {
        const semitones = Number(rawSemitones);
        if (!isValidSemitones(semitones) || semitones === 0) throw new Error(`不正な半音数: ${rawSemitones}`);

        const totalDuration = await getDuration(filePath); // 全体秒数
        event.sender.send(ConvertChannels.totalDuration, {totalDuration});

        const outputFile = outputPathFor(filePath, `_key${semitones}`);

        // ピッチ変更係数（半音変換 → 倍率）
        const pitchFactor = Math.pow(2, semitones / 12);

        const args = [
            '-y', // 既存ファイルを自動上書き
            "-i", filePath,
            "-c:v", "copy",
            "-af", `rubberband=pitch=${pitchFactor}`,
            "-progress", "pipe:1",
            "-nostats",
            outputFile
        ];

        await runFfmpeg(args, {
            onProgress: (sec) => event.sender.send(ConvertChannels.convertProgress, {seconds: sec}),
            onStderr: (text) => console.error("FFmpeg stderr:", text),
        });
        return {outputFile};
    });

    // MP4以外の映像（WMV/MOV/MKV/AVIなど）を再生モードで扱える H.264 + AAC の MP4 に変換する
    ipcMain.handle(ConvertChannels.convertVideo, async (event, filePath) => {
        const totalDuration = await getDuration(filePath);
        event.sender.send(ConvertChannels.totalDuration, {totalDuration});

        // 元ファイルは上書きせず別名で保存する
        const outputFile = outputPathFor(filePath, "_converted", ".mp4");
        if (path.resolve(outputFile) === path.resolve(filePath)) {
            throw new Error("変換元と出力先が同じファイルです");
        }

        const args = [
            "-y",
            "-i", filePath,
            "-map", "0:v:0",
            "-map", "0:a:0?", // 音声がない映像も許容
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-crf", "20",
            "-pix_fmt", "yuv420p", // Chromiumで確実にデコードできる形式
            "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", // yuv420pは縦横が偶数である必要がある
            "-c:a", "aac",
            "-b:a", "192k",
            "-movflags", "+faststart",
            "-progress", "pipe:1",
            "-nostats",
            outputFile
        ];

        await runFfmpeg(args, {
            onProgress: (sec) => event.sender.send(ConvertChannels.convertVideoProgress, {seconds: sec}),
            onStderr: (text) => console.error("FFmpeg stderr:", text),
        });
        return {outputFile};
    });

    ipcMain.handle(ConvertChannels.getLoudness, async (_event, filePath) => {
        const args = [
            '-hide_banner',
            '-nostats',
            '-i', filePath,
            '-filter_complex', 'ebur128=peak=true',
            '-f', 'null', '-'
        ];

        // ラウドネスはエラー出力のSummaryに出てくる。Summaryが複数の塊に分かれて届くこともあるので、全部ためてから読む
        let stderr = "";
        try {
            await runFfmpeg(args, {onStderr: (text) => stderr += text});
        } catch {
            // 値が取れていれば終了コードは問わない
        }

        const loudness = parseIntegratedLoudness(stderr);
        if (loudness === null) throw new Error("ラウドネス値を取得できませんでした");
        return loudness;
    });

    ipcMain.handle(ConvertChannels.normalize, async (event, originalPath, isVideo) => {
        // 元ファイルは上書きせず別名で保存する（convert-pitchと同様）
        const outputPath = outputPathFor(originalPath, "_normalized");
        // ffmpeg loudnorm 1パス設定
        const args = normalizeArgs(originalPath, outputPath, {isVideo});

        await runFfmpeg(args, {
            onProgress: (sec) => event.sender.send(ConvertChannels.normalizeProgress, {seconds: sec}),
        });

        return {outputFile: outputPath};
    });
};
