import fsp from "fs/promises";
import path from "path";
import type { StoragePlugin, UploadResult, UploadOptions } from "../types";

/**
 * Local Filesystem Storage Plugin
 *
 * Saves uploaded files to LOCAL_STORAGE_DIR (default: ./uploads) and serves
 * them back through /api/media/<folder>/<filename>.
 *
 * Required env var for Docker:
 * - LOCAL_STORAGE_DIR (e.g. /data/prompts-media, mounted from the host)
 */

function getBaseDir(): string {
  return process.env.LOCAL_STORAGE_DIR || path.join(process.cwd(), "uploads");
}

export const localStoragePlugin: StoragePlugin = {
  id: "local",
  name: "Local Filesystem",

  isConfigured: () => {
    return !!getBaseDir();
  },

  async upload(file: File | Buffer, options?: UploadOptions): Promise<UploadResult> {
    const baseDir = getBaseDir();
    const timestamp = Date.now();
    const randomId = Math.random().toString(36).substring(2, 8);
    const filename = path.basename(options?.filename || `file-${timestamp}-${randomId}`);
    const folder = (options?.folder || "uploads").replace(/^\/+|\/+$/g, "");
    const targetDir = path.join(baseDir, folder);
    await fsp.mkdir(targetDir, { recursive: true });

    let buffer: Buffer;
    let contentType: string | undefined;
    if (file instanceof File) {
      buffer = Buffer.from(await file.arrayBuffer());
      contentType = file.type;
    } else {
      buffer = file;
      contentType = options?.mimeType;
    }

    const key = `${folder}/${filename}`;
    const fullPath = path.join(targetDir, filename);
    await fsp.writeFile(fullPath, buffer);

    return {
      url: `/api/media/${key}`,
      key,
      size: buffer.length,
      mimeType: contentType,
    };
  },

  async delete(keyOrUrl: string): Promise<void> {
    const baseDir = path.resolve(getBaseDir());
    const marker = "/api/media/";
    let key = keyOrUrl;
    const idx = key.indexOf(marker);
    if (idx >= 0) key = key.slice(idx + marker.length);
    const fullPath = path.resolve(baseDir, key);
    if (!fullPath.startsWith(baseDir + path.sep)) return;
    await fsp.rm(fullPath, { force: true });
  },
};
