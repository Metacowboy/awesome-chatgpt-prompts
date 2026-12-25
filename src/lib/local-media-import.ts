import fsp from "fs/promises";
import path from "path";
import crypto from "crypto";

/**
 * Downloads externally hosted media (example images, reference images, prompt media)
 * into the local storage directory so the app never hotlinks third-party CDNs.
 *
 * Stored at: <LOCAL_STORAGE_DIR>/prompt-media/imported/<sha1-of-url>.<ext>
 * Public URL: /api/media/prompt-media/imported/<sha1-of-url>.<ext>
 */

const IMPORT_FOLDER = "prompt-media/imported";
const IMPORT_URL_PREFIX = `/api/media/${IMPORT_FOLDER}/`;

const CONTENT_TYPE_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "audio/mpeg": ".mp3",
  "audio/wav": ".wav",
  "audio/ogg": ".ogg",
};

const ALLOWED_EXT = new Set(Object.values(CONTENT_TYPE_EXT));
const MAX_IMPORT_BYTES = 300 * 1024 * 1024; // 300 MB safety cap

function storageBaseDir(): string {
  return process.env.LOCAL_STORAGE_DIR || path.join(process.cwd(), "uploads");
}

function extFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    const ext = path.extname(pathname);
    if (ALLOWED_EXT.has(ext)) return ext;
  } catch {
    // ignore malformed URLs
  }
  return "";
}

/** Detect the media type from the first bytes when the server sends a generic type (e.g. .bin) */
function extFromMagicBytes(buf: Buffer): string {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return ".png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ".jpg";
  if (buf.length >= 6 && buf.subarray(0, 4).toString("ascii") === "GIF8") return ".gif";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF") {
    const form = buf.subarray(8, 12).toString("ascii");
    if (form === "WEBP") return ".webp";
    if (form === "WAVE") return ".wav";
  }
  if (buf.length >= 12 && buf.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii").toLowerCase();
    if (brand === "avif" || brand === "avis") return ".avif";
    if (brand.startsWith("qt")) return ".mov";
    return ".mp4";
  }
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return ".webm";
  if (buf.length >= 3 && buf.subarray(0, 3).toString("ascii") === "ID3") return ".mp3";
  if (buf.length >= 4 && buf.subarray(0, 4).toString("ascii") === "OggS") return ".ogg";
  return "";
}

export function isExternalMediaUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

export function isLocalMediaUrl(url: string): boolean {
  return url.startsWith("/api/media/");
}

/**
 * Ensures the given URL is served from local storage.
 * - Local URLs are returned unchanged.
 * - External URLs are downloaded once and rewritten to their local media URL.
 * Throws if the download fails so callers can reject the write instead of hotlinking.
 */
export async function importMediaToLocal(url: string): Promise<string> {
  const trimmed = url.trim();
  if (!trimmed || isLocalMediaUrl(trimmed) || !isExternalMediaUrl(trimmed)) {
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Invalid media URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Invalid media URL protocol");
  }

  const hash = crypto.createHash("sha1").update(trimmed).digest("hex").slice(0, 20);
  const dir = path.join(storageBaseDir(), IMPORT_FOLDER);

  const res = await fetch(trimmed, {
    redirect: "follow",
    signal: AbortSignal.timeout(45000),
    headers: { "User-Agent": "prompts.chat media import" },
  });
  if (!res.ok) {
    throw new Error(`Media download failed (HTTP ${res.status})`);
  }

  const contentType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const declaredLength = Number(res.headers.get("content-length") || "0");
  if (declaredLength > MAX_IMPORT_BYTES) {
    throw new Error("Media file too large to import");
  }

  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.byteLength === 0) {
    throw new Error("Media download was empty");
  }
  if (buffer.byteLength > MAX_IMPORT_BYTES) {
    throw new Error("Media file too large to import");
  }

  // Prefer the response content type; fall back to file signature, then URL extension.
  const ext = CONTENT_TYPE_EXT[contentType] || extFromMagicBytes(buffer) || extFromUrl(trimmed);
  if (!ext || !ALLOWED_EXT.has(ext)) {
    throw new Error(`Unsupported media type: ${contentType || "unknown"}`);
  }

  const filename = `${hash}${ext}`;
  const localUrl = `${IMPORT_URL_PREFIX}${filename}`;
  const fullPath = path.join(dir, filename);

  await fsp.mkdir(dir, { recursive: true });
  await fsp.writeFile(fullPath, buffer);

  return localUrl;
}

export async function importMediaList(urls: string[]): Promise<string[]> {
  const result: string[] = [];
  for (const url of urls) {
    result.push(await importMediaToLocal(url));
  }
  return result;
}
