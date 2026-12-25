"use client";

const YT_ID_RE = /^[A-Za-z0-9_-]{6,}$/;
const VIMEO_ID_RE = /^[0-9]{6,}$/;

export function getYouTubeId(url: string): string | null {
  try {
    const u = new URL(url, "https://www.youtube.com");
    const host = u.hostname.toLowerCase();
    if (host === "youtu.be" || host.endsWith(".youtu.be")) {
      const id = u.pathname.split("/").filter(Boolean)[0] || "";
      return YT_ID_RE.test(id) ? id : null;
    }
    if (
      host === "youtube.com" ||
      host.endsWith(".youtube.com") ||
      host === "youtube-nocookie.com" ||
      host.endsWith(".youtube-nocookie.com")
    ) {
      if (u.pathname === "/watch") {
        const v = u.searchParams.get("v") || "";
        return YT_ID_RE.test(v) ? v : null;
      }
      const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{6,})/);
      if (m && YT_ID_RE.test(m[1])) return m[1];
    }
  } catch {
    // ignore invalid URLs
  }
  return null;
}

export function getVimeoId(url: string): string | null {
  try {
    const u = new URL(url, "https://vimeo.com");
    const host = u.hostname.toLowerCase();
    if (host === "vimeo.com" || host.endsWith(".vimeo.com")) {
      const m = u.pathname.match(/^\/(?:video\/)?([0-9]{6,})/);
      if (m && VIMEO_ID_RE.test(m[1])) return m[1];
    }
  } catch {
    // ignore invalid URLs
  }
  return null;
}

export function getEmbedUrl(url: string): string | null {
  const yt = getYouTubeId(url);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt}?rel=0`;
  const vimeo = getVimeoId(url);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo}`;
  return null;
}

export function getEmbedThumbnail(url: string): string | null {
  const yt = getYouTubeId(url);
  if (yt) return `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;
  return null;
}

interface VideoEmbedProps {
  url: string;
  title: string;
  className?: string;
}

export function VideoEmbed({ url, title, className }: VideoEmbedProps) {
  const embedUrl = getEmbedUrl(url);
  if (!embedUrl) return null;
  return (
    <iframe
      src={embedUrl}
      title={title}
      className={className || "w-full aspect-video max-h-[500px] block"}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}
