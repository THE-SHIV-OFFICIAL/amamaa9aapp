import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { getMovieStreamInfo, MovieApiError } from "@/lib/movieApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 3600;

type RouteContext = { params: Promise<{ id: string }> };

function resolveFfmpegBin(): string {
  if (process.env.FFMPEG_PATH && existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  for (const p of [
    "/usr/bin/ffmpeg",
    "/usr/local/bin/ffmpeg",
    "/nix/var/nix/profiles/default/bin/ffmpeg",
    "/root/.nix-profile/bin/ffmpeg",
  ]) {
    if (existsSync(p)) return p;
  }
  return "ffmpeg";
}

function buildFfmpegArgs(source: string, start: number, transcodeVideo: boolean): string[] {
  return [
    "-hide_banner",
    "-loglevel",
    "error",
    "-nostdin",
    "-user_agent",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "-reconnect",
    "1",
    "-reconnect_streamed",
    "1",
    "-reconnect_delay_max",
    "5",
    "-analyzeduration",
    "10000000",
    "-probesize",
    "10000000",
    "-fflags",
    "+genpts+discardcorrupt",
    ...(start > 0 ? ["-ss", String(start)] : []),
    "-i",
    source,
    "-map",
    "0:v:0",
    "-map",
    "0:a:0?",
    ...(transcodeVideo
      ? ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "26", "-pix_fmt", "yuv420p"]
      : ["-c:v", "copy"]),
    "-c:a",
    "aac",
    "-ac",
    "2",
    "-b:a",
    "192k",
    "-ar",
    "48000",
    "-sn",
    "-dn",
    "-movflags",
    "frag_keyframe+empty_moov+default_base_moof",
    "-f",
    "mp4",
    "pipe:1",
  ];
}

async function startFfmpeg(bin: string, args: string[]) {
  const proc = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
  let errText = "";
  proc.stderr?.on("data", (d: Buffer) => {
    if (errText.length < 1000) errText += d.toString();
  });

  const first = await new Promise<{ ok: true } | { ok: false; reason: "missing" | "failed" }>((resolve) => {
    const timer = setTimeout(() => resolve({ ok: false, reason: "failed" }), 12_000);
    const done = (res: { ok: true } | { ok: false; reason: "missing" | "failed" }) => {
      clearTimeout(timer);
      resolve(res);
    };
    proc.once("error", (e: NodeJS.ErrnoException) => done({ ok: false, reason: e.code === "ENOENT" ? "missing" : "failed" }));
    proc.once("close", () => done({ ok: false, reason: "failed" }));
    proc.stdout.once("readable", () => done({ ok: true }));
  });

  return { proc, first, errText };
}

/**
 * "Fix sound": streams the movie with its audio converted to AAC stereo 48kHz.
 * Retries with ultrafast H.264 transcode if stream-copy into fragmented MP4 fails.
 */
export async function GET(request: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!id.trim()) return NextResponse.json({ error: "File id required" }, { status: 400 });
  const start = Math.max(0, Math.floor(Number(new URL(request.url).searchParams.get("start")) || 0));

  let source: string | null = null;
  try {
    const info = await getMovieStreamInfo(id);
    const candidate = info.stream_url ?? info.download_url;
    source = candidate && /^https?:\/\//i.test(candidate) ? candidate : null;
  } catch (error) {
    const status = error instanceof MovieApiError ? error.statusCode : 502;
    return NextResponse.json({ error: "Stream unavailable" }, { status });
  }
  if (!source) return NextResponse.json({ error: "Stream URL is unavailable." }, { status: 404 });

  const bin = resolveFfmpegBin();
  let attempt = await startFfmpeg(bin, buildFfmpegArgs(source, start, false));

  if (!attempt.first.ok && attempt.first.reason !== "missing") {
    try { attempt.proc.kill("SIGKILL"); } catch {}
    attempt = await startFfmpeg(bin, buildFfmpegArgs(source, start, true));
  }

  if (!attempt.first.ok) {
    try { attempt.proc.kill("SIGKILL"); } catch {}
    return NextResponse.json(
      {
        error:
          attempt.first.reason === "missing"
            ? "Audio converter (ffmpeg) is not installed on the server."
            : "Audio conversion failed.",
      },
      { status: attempt.first.reason === "missing" ? 501 : 502 },
    );
  }

  const { proc } = attempt;
  const stop = () => {
    try { proc.kill("SIGKILL"); } catch {}
  };
  request.signal.addEventListener("abort", stop);
  proc.stdout.once("close", stop);

  return new Response(Readable.toWeb(proc.stdout) as ReadableStream, {
    headers: {
      "Content-Type": "video/mp4",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
