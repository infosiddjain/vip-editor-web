import { spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { NextRequest } from "next/server";

type Job = {
  id: string;
  inputPath: string;
  outputPath: string;
  status: "converting" | "ready" | "error";
  progress: number;
  error?: string;
  createdAt: number;
};

const globalStore = globalThis as unknown as {
  __vipTranscodeJobs?: Map<string, Job>;
};
const jobs = (globalStore.__vipTranscodeJobs ??= new Map<string, Job>());

const TEMP_DIR = path.join(os.tmpdir(), "vip-editor-transcode");
const JOB_TTL_MS = 30 * 60 * 1000;

async function cleanupOldJobs() {
  const now = Date.now();
  for (const [id, job] of jobs.entries()) {
    if (now - job.createdAt > JOB_TTL_MS) {
      jobs.delete(id);
      await fsp.unlink(job.inputPath).catch(() => undefined);
      await fsp.unlink(job.outputPath).catch(() => undefined);
    }
  }
}

function findFfmpeg(): string | null {
  const envDirs = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  const candidates = [
    "/opt/homebrew/bin/ffmpeg",
    "/usr/local/bin/ffmpeg",
    "/usr/bin/ffmpeg",
    ...envDirs.map(d => path.join(d, "ffmpeg")),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function parseClockSeconds(ts: string): number {
  const parts = ts.split(":").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

function runFfmpeg(job: Job, ffmpegBin: string) {
  const proc = spawn(ffmpegBin, [
    "-y",
    "-i",
    job.inputPath,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "22",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-movflags",
    "+faststart",
    job.outputPath,
  ]);

  let totalSec = 0;
  let lastErr = "";

  proc.stderr.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    lastErr = text.slice(-400);
    const durMatch = text.match(/Duration:\s*(\d{2}:\d{2}:\d{2}(?:\.\d+)?)/);
    if (durMatch) totalSec = parseClockSeconds(durMatch[1]);
    const timeMatch = text.match(/time=(\d{2}:\d{2}:\d{2}(?:\.\d+)?)/);
    if (timeMatch && totalSec > 0) {
      job.progress = Math.min(0.98, parseClockSeconds(timeMatch[1]) / totalSec);
    }
  });

  proc.on("close", async code => {
    await fsp.unlink(job.inputPath).catch(() => undefined);
    if (code === 0 && fs.existsSync(job.outputPath)) {
      job.status = "ready";
      job.progress = 1;
    } else {
      job.status = "error";
      job.error = lastErr.trim() || `FFmpeg exited with code ${code}`;
    }
  });
}

function runAvconvert(job: Job, preset = "PresetHighestQuality", allowRetry = true) {
  const proc = spawn("/usr/bin/avconvert", [
    "--source",
    job.inputPath,
    "--output",
    job.outputPath,
    "--preset",
    preset,
    "--replace",
    "--progress",
  ]);

  let log = "";

  const handleOutput = (chunk: Buffer) => {
    const text = chunk.toString();
    log = (log + text).slice(-600);
    const pctMatch = text.match(/(\d{1,3})\s*%/);
    if (pctMatch) {
      const p = Number(pctMatch[1]) / 100;
      if (Number.isFinite(p)) job.progress = Math.min(0.98, Math.max(job.progress, p));
    }
  };

  proc.stdout.on("data", handleOutput);
  proc.stderr.on("data", handleOutput);

  proc.on("close", async code => {
    if (code === 0 && fs.existsSync(job.outputPath)) {
      await fsp.unlink(job.inputPath).catch(() => undefined);
      job.status = "ready";
      job.progress = 1;
      return;
    }
    if (allowRetry) {
      runAvconvert(job, "Preset1280x720", false);
      return;
    }
    await fsp.unlink(job.inputPath).catch(() => undefined);
    job.status = "error";
    job.error =
      `This file codec could not be converted automatically (${log.trim() || `exit ${code}`}). Install FFmpeg (brew install ffmpeg) on this machine for full MPEG-1/2, AVI, MKV, and WMV support.`;
  });
}

export async function POST(request: NextRequest) {
  await cleanupOldJobs();
  await fsp.mkdir(TEMP_DIR, { recursive: true });

  if (!request.body) {
    return Response.json({ error: "Missing video stream." }, { status: 400 });
  }

  const rawName = decodeURIComponent(request.headers.get("x-file-name") || "video.mpg");
  const extMatch = path.extname(rawName).toLowerCase().replace(/[^a-z0-9.]/g, "");
  const ext = extMatch && extMatch.length <= 8 ? extMatch : ".mpg";

  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const inputPath = path.join(TEMP_DIR, `${id}-in${ext}`);
  const outputPath = path.join(TEMP_DIR, `${id}-out.mp4`);

  try {
    const nodeReadable = Readable.fromWeb(
      request.body as unknown as import("node:stream/web").ReadableStream<Uint8Array>,
    );
    await pipeline(nodeReadable, fs.createWriteStream(inputPath));
  } catch {
    await fsp.unlink(inputPath).catch(() => undefined);
    return Response.json({ error: "Failed to receive video file." }, { status: 500 });
  }

  const job: Job = {
    id,
    inputPath,
    outputPath,
    status: "converting",
    progress: 0.02,
    createdAt: Date.now(),
  };
  jobs.set(id, job);

  const ffmpegBin = findFfmpeg();
  if (ffmpegBin) {
    runFfmpeg(job, ffmpegBin);
  } else if (process.platform === "darwin" && fs.existsSync("/usr/bin/avconvert")) {
    runAvconvert(job);
  } else {
    await fsp.unlink(inputPath).catch(() => undefined);
    job.status = "error";
    job.error = "No local video converter (FFmpeg or macOS avconvert) is available on the server.";
  }

  return Response.json({ jobId: id });
}

function nodeFileStreamToWeb(filePath: string, start?: number, end?: number): ReadableStream<Uint8Array> {
  let pos = start ?? 0;
  let fh: fsp.FileHandle | null = null;
  const CHUNK = 256 * 1024;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (!fh) {
          fh = await fsp.open(filePath, "r");
        }
        if (end !== undefined && pos > end) {
          await fh.close().catch(() => undefined);
          fh = null;
          controller.close();
          return;
        }
        const len = end !== undefined ? Math.min(CHUNK, end - pos + 1) : CHUNK;
        const buf = Buffer.allocUnsafe(len);
        const { bytesRead } = await fh.read(buf, 0, len, pos);
        if (bytesRead <= 0) {
          await fh.close().catch(() => undefined);
          fh = null;
          controller.close();
          return;
        }
        pos += bytesRead;
        controller.enqueue(new Uint8Array(buf.buffer, buf.byteOffset, bytesRead));
      } catch (err) {
        await fh?.close().catch(() => undefined);
        fh = null;
        controller.error(err);
      }
    },
    async cancel() {
      await fh?.close().catch(() => undefined);
      fh = null;
    },
  });
}

async function serveVideoFile(request: NextRequest, id: string, headOnly = false) {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    return new Response("Invalid id", { status: 400 });
  }
  const job = jobs.get(id);
  if (!job || job.status !== "ready" || !fs.existsSync(job.outputPath)) {
    return new Response("Not found", { status: 404 });
  }

  const stat = await fsp.stat(job.outputPath);
  const total = stat.size;
  const range = request.headers.get("range");
  const etag = `"${job.id}-${total}"`;

  if (range) {
    const match = range.match(/bytes=(\d*)-(\d*)/);
    let start = match?.[1] ? Number(match[1]) : 0;
    let end = match?.[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
    if (!match?.[1] && match?.[2]) {
      // Suffix-byte-range-spec: bytes=-N
      const suffixLen = Number(match[2]);
      start = Math.max(0, total - suffixLen);
      end = total - 1;
    }

    if (Number.isNaN(start) || Number.isNaN(end) || start >= total || start > end) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${total}` },
      });
    }

    const chunkSize = end - start + 1;
    const headers = {
      "Content-Range": `bytes ${start}-${end}/${total}`,
      "Accept-Ranges": "bytes",
      "Content-Length": String(chunkSize),
      "Content-Type": "video/mp4",
      "Cache-Control": "private, max-age=3600",
      ETag: etag,
    };

    if (headOnly) return new Response(null, { status: 206, headers });
    return new Response(nodeFileStreamToWeb(job.outputPath, start, end), {
      status: 206,
      headers,
    });
  }

  const headers = {
    "Accept-Ranges": "bytes",
    "Content-Length": String(total),
    "Content-Type": "video/mp4",
    "Cache-Control": "private, max-age=3600",
    ETag: etag,
  };
  if (headOnly) return new Response(null, { status: 200, headers });
  return new Response(nodeFileStreamToWeb(job.outputPath), {
    status: 200,
    headers,
  });
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const jobId = sp.get("job");
  if (jobId) {
    const job = jobs.get(jobId);
    if (!job) {
      return Response.json({ status: "error", error: "Job expired or not found." }, { status: 404 });
    }
    return Response.json(
      {
        status: job.status,
        progress: job.progress,
        url: job.status === "ready" ? `/api/transcode?id=${job.id}` : undefined,
        error: job.error,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const id = sp.get("id");
  if (id) {
    return serveVideoFile(request, id, false);
  }

  return Response.json({ error: "Missing query parameter." }, { status: 400 });
}

export async function HEAD(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return new Response(null, { status: 400 });
  return serveVideoFile(request, id, true);
}
