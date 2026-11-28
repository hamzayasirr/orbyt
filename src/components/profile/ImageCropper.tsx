"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IMAGE_RULES, type UploadCategory } from "@/lib/storage/media";
import { cn } from "@/lib/utils/cn";

interface ImageCropperProps {
  src: string; // object URL of an already-validated image
  category: UploadCategory;
  onCancel: () => void;
  onApply: (blob: Blob) => void;
}

const MAX_ZOOM = 3;

/**
 * Lightweight crop/reposition: drag (mouse/touch/pen) or arrow keys to move,
 * slider to zoom. Output is rendered on a canvas at the exact target size
 * (512×512 avatar, 1500×500 cover) and re-encoded, which drops EXIF data.
 */
export function ImageCropper({ src, category, onCancel, onApply }: ImageCropperProps) {
  const rules = IMAGE_RULES[category];
  const aspect = rules.width / rules.height;
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState({ x: 0, y: 0 }); // in image pixels
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setNatural({ w: img.naturalWidth, h: img.naturalHeight });
      setCenter({ x: img.naturalWidth / 2, y: img.naturalHeight / 2 });
    };
    img.src = src;
  }, [src]);

  useLayoutEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const update = () => setFrame({ w: node.clientWidth, h: node.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const scale = natural && frame.w ? Math.max(frame.w / natural.w, frame.h / natural.h) * zoom : 1;

  const clampCenter = useCallback(
    (c: { x: number; y: number }, s = scale) => {
      if (!natural) return c;
      const halfW = frame.w / (2 * s);
      const halfH = frame.h / (2 * s);
      return {
        x: Math.min(Math.max(c.x, halfW), natural.w - halfW),
        y: Math.min(Math.max(c.y, halfH), natural.h - halfH),
      };
    },
    [natural, frame, scale]
  );

  const view = clampCenter(center);
  const left = frame.w / 2 - view.x * scale;
  const top = frame.h / 2 - view.y * scale;

  function move(dx: number, dy: number) {
    setCenter((c) => clampCenter({ x: c.x - dx / scale, y: c.y - dy / scale }));
  }

  async function apply() {
    const img = imgRef.current;
    if (!img || !natural) return;
    setBusy(true);
    const canvas = document.createElement("canvas");
    canvas.width = rules.width;
    canvas.height = rules.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setBusy(false);
      return;
    }
    ctx.imageSmoothingQuality = "high";
    const sw = frame.w / scale;
    const sh = frame.h / scale;
    ctx.drawImage(img, view.x - sw / 2, view.y - sh / 2, sw, sh, 0, 0, rules.width, rules.height);
    const toBlob = (type: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
    const blob = (await toBlob("image/webp", 0.9)) ?? (await toBlob("image/jpeg", 0.9));
    setBusy(false);
    if (blob) onApply(blob);
  }

  return (
    <div>
      <div
        ref={frameRef}
        tabIndex={0}
        role="application"
        aria-label="Drag or use arrow keys to reposition the image"
        style={{ aspectRatio: `${aspect}` }}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          move(e.clientX - drag.current.x, e.clientY - drag.current.y);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 30 : 8;
          if (e.key === "ArrowLeft") move(step, 0);
          else if (e.key === "ArrowRight") move(-step, 0);
          else if (e.key === "ArrowUp") move(0, step);
          else if (e.key === "ArrowDown") move(0, -step);
          else return;
          e.preventDefault();
        }}
        className={cn(
          "relative w-full cursor-grab touch-none select-none overflow-hidden bg-background active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          category === "avatar" ? "mx-auto max-w-[280px] rounded-[var(--radius-card)]" : "rounded-[var(--radius-card)]"
        )}
      >
        {natural ? (
          // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
          <img
            src={src}
            alt=""
            draggable={false}
            style={{ position: "absolute", left, top, width: natural.w * scale, height: natural.h * scale, maxWidth: "none" }}
          />
        ) : null}
        {category === "avatar" ? (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_9999px_rgba(13,13,15,0.6)] ring-2 ring-white/70" />
        ) : (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-white/50" />
        )}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <Minus className="h-4 w-4 text-foreground-secondary" aria-hidden="true" />
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          aria-label="Zoom"
          onChange={(e) => {
            const next = Number(e.target.value);
            setZoom(next);
          }}
          className="w-full accent-[var(--primary)]"
        />
        <Plus className="h-4 w-4 text-foreground-secondary" aria-hidden="true" />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="secondary" size="md" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" size="md" onClick={() => void apply()} disabled={!natural || busy}>
          Apply
        </Button>
      </div>
    </div>
  );
}
