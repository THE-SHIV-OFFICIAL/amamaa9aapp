import { NextResponse } from "next/server";
import { getMovieStreamInfo, MovieApiError } from "@/lib/movieApi";

function safeFileName(name: string | undefined | null, fallback: string): string {
  const base = (name || fallback).replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  return base || fallback;
}

/**
 * DOWNLOAD_MODE (env):
 *   "api"   -> always send the browser straight to the API's download_url (no bandwidth on our server)
 *   "proxy" -> always stream the file through our server with an attachment header
 *   "auto"  -> (default) use the API's download_url when it already answers with
 *              Content-Disposition: attachment, otherwise proxy it so the browser saves
 *              the file instead of trying to play it.
 */
async function apiServesAttachment(destination: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(destination, { method: "HEAD", redirect: "follow", signal: controller.signal, cache: "no-store" });
    if (!res.ok) return false;
    return /attachment/i.test(res.headers.get("content-disposition") ?? "");
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Streams the file through our server so the browser gets a real "attachment" response. */
async function proxyDownload(request: Request, destination: string, fileName: string) {
  const headers: Record<string, string> = { "User-Agent": "Mozilla/5.0" };
  const range = request.headers.get("range");
  if (range) headers.Range = range;

  const upstream = await fetch(destination, { headers, redirect: "follow", cache: "no-store", signal: request.signal });
  if (!upstream.ok && upstream.status !== 206) {
    return NextResponse.json({ error: "Download source unavailable." }, { status: 502 });
  }

  const out = new Headers();
  out.set("Content-Type", upstream.headers.get("content-type") || "application/octet-stream");
  // Content-Length is only trustworthy when the body is not re-encoded.
  const encoded = upstream.headers.get("content-encoding");
  for (const h of encoded ? ["content-range", "accept-ranges"] : ["content-length", "content-range", "accept-ranges"]) {
    const v = upstream.headers.get(h);
    if (v) out.set(h, v);
  }
  out.set("Content-Disposition", `attachment; filename="${fileName.replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  out.set("Cache-Control", "no-store");
  out.set("Access-Control-Expose-Headers", "Content-Disposition, Content-Length");
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

function safeDestination(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!id.trim()) return NextResponse.json({ error: "File id required" }, { status: 400 });

  const query = new URL(request.url).searchParams;
  const wantsDownload = query.get("dl") === "1";
  const wantsWatchPage = query.get("watch") === "1";
  const jsonMode = query.get("json") === "1";

  try {
    const info = await getMovieStreamInfo(id);
    if (info.success === false) {
      return NextResponse.json({ error: "Stream unavailable" }, { status: 404 });
    }

    const streamUrl = safeDestination(info.stream_url);
    const downloadUrl = safeDestination(info.download_url) ?? streamUrl;
    const watchUrl = safeDestination(info.watch_url) ?? streamUrl;
    if (jsonMode) {
      return NextResponse.json({
        success: Boolean(streamUrl),
        streamUrl,
        downloadUrl,
        watchUrl,
        fileName: info.file_name ?? null,
        size: info.size ?? null,
        sizeText: info.size_text ?? null,
      });
    }

    const destination = wantsWatchPage ? watchUrl : wantsDownload ? downloadUrl : streamUrl;
    if (!destination) {
      return NextResponse.json({ error: "Stream URL is unavailable." }, { status: 404 });
    }

    const mode = (process.env.DOWNLOAD_MODE || "auto").toLowerCase();
    const apiDirect =
      wantsDownload && !wantsWatchPage && (mode === "api" || (mode === "auto" && (await apiServesAttachment(destination))));
    if (wantsDownload && !wantsWatchPage && !apiDirect) {
      const requestedName = query.get("name")?.trim();
      const fileName = safeFileName(requestedName || info.file_name, `movie-${id}.mp4`);
      try {
        return await proxyDownload(request, destination, fileName);
      } catch {
        // fall through to a plain redirect if proxying fails
      }
    }

    return NextResponse.redirect(destination, {
      status: 302,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    const status = error instanceof MovieApiError ? error.statusCode : 502;
    const message = error instanceof MovieApiError ? error.message : "Stream service is temporarily unavailable.";
    return NextResponse.json({ error: message }, { status });
  }
}
