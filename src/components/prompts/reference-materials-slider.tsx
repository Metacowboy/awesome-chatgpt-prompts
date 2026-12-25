"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";

interface ReferenceMaterialsSliderProps {
  promptId: string;
  images: string[];
  editable?: boolean;
}

const MAX_IMAGES = 30;

export function ReferenceMaterialsSlider({
  promptId,
  images,
  editable = false,
}: ReferenceMaterialsSliderProps) {
  const t = useTranslations("prompts");
  const [items, setItems] = useState<string[]>(images);
  const [uploading, setUploading] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setItems(images);
  }, [images]);

  const updateArrows = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    updateArrows();
    const el = scrollerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateArrows);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items, updateArrows]);

  const scrollPage = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth, behavior: "smooth" });
  };

  const persist = async (next: string[]) => {
    const res = await fetch(`/api/admin/prompts/${promptId}/reference-images`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images: next }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.message || t("referenceSaveError"));
    }
    setItems(next);
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const room = MAX_IMAGES - items.length;
    if (room <= 0) {
      toast.error(t("referenceMaxError", { max: MAX_IMAGES }));
      return;
    }
    const toUpload = files.slice(0, room);
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of toUpload) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) {
          throw new Error(data.error || t("referenceUploadError"));
        }
        urls.push(data.url as string);
      }
      await persist([...items, ...urls]);
      toast.success(t("referenceSaved"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("referenceUploadError"));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleRemove = async (url: string) => {
    try {
      await persist(items.filter((u) => u !== url));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("referenceSaveError"));
    }
  };

  return (
    <div className="w-1/4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-medium text-muted-foreground">
          {t("referenceMaterials")}
        </h3>
        <div className="flex shrink-0 items-center gap-1">
          {editable && (
            <>
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={uploading || items.length >= MAX_IMAGES}
                title={t("addReference")}
                aria-label={t("addReference")}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full border bg-muted/60 text-foreground transition-colors hover:bg-muted disabled:opacity-40"
              >
                {uploading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Plus className="h-3 w-3" />
                )}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => scrollPage(-1)}
            disabled={!canScrollLeft}
            aria-label={t("previousReference")}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full border bg-background/40 text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-40"
          >
            <ChevronLeft className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => scrollPage(1)}
            disabled={!canScrollRight}
            aria-label={t("nextReference")}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full border bg-background/40 text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-40"
          >
            <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        onScroll={updateArrows}
        className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((url, index) => (
          <div
            key={`${url}-${index}`}
            className="relative shrink-0 snap-start basis-[calc((100%-1.125rem)/4)] min-w-[calc((100%-1.125rem)/4)]"
          >
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="block aspect-[4/3] overflow-hidden rounded border bg-muted"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt={t("referenceImageAlt", { n: index + 1 })}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-200 hover:scale-105"
              />
            </a>
            {editable && (
              <button
                type="button"
                onClick={() => handleRemove(url)}
                aria-label={t("removeReference")}
                title={t("removeReference")}
                className="absolute right-0.5 top-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
