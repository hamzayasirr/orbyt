"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LocalAttachment } from "@/components/social/MediaPreviewGrid";
import { PREPARE_IMAGE_MESSAGE, preparePostImage } from "@/lib/posts/prepareImage";

/**
 * Local (unpublished) image attachments: prepared in the browser, previewed
 * via object URLs that are always released. Nothing uploads here.
 */
export function useLocalAttachments(max: number) {
  const [items, setItems] = useState<LocalAttachment[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [preparing, setPreparing] = useState(false);
  const itemsRef = useRef<LocalAttachment[]>([]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => () => itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl)), []);

  const add = useCallback(
    async (files: FileList | File[], replaceId: string | null = null) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      const slots = replaceId ? 1 : max - itemsRef.current.length;
      const problems: string[] = [];
      if (slots <= 0) {
        setErrors([`You can add up to ${max} images.`]);
        return;
      }
      if (list.length > slots) problems.push(`Only ${max} images allowed. Extra images were skipped.`);
      setPreparing(true);
      const prepared: LocalAttachment[] = [];
      for (const file of list.slice(0, slots)) {
        const result = await preparePostImage(file);
        if (!result.ok) {
          problems.push(`"${file.name}" ${PREPARE_IMAGE_MESSAGE[result.error]}`);
          continue;
        }
        prepared.push({
          id: crypto.randomUUID(),
          name: file.name,
          blob: result.blob,
          previewUrl: URL.createObjectURL(result.blob),
          width: result.width,
          height: result.height,
          mimeType: result.mimeType,
          alt: "",
        });
      }
      setPreparing(false);
      setErrors(problems);
      if (prepared.length === 0) return;
      setItems((current) => {
        if (replaceId) {
          const old = current.find((item) => item.id === replaceId);
          if (old) URL.revokeObjectURL(old.previewUrl);
          return current.map((item) => (item.id === replaceId ? { ...prepared[0], alt: old?.alt ?? "" } : item));
        }
        return [...current, ...prepared].slice(0, max);
      });
    },
    [max]
  );

  const remove = useCallback((id: string) => {
    setItems((current) => {
      const removed = current.find((item) => item.id === id);
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return current.filter((item) => item.id !== id);
    });
  }, []);

  const move = useCallback((id: string, delta: -1 | 1) => {
    setItems((current) => {
      const index = current.findIndex((item) => item.id === id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }, []);

  const setAlt = useCallback((id: string, alt: string) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, alt } : item)));
  }, []);

  const clear = useCallback(() => {
    itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setItems([]);
    setErrors([]);
  }, []);

  /** Attachments in the shape the upload workflows expect. */
  const forUpload = () => items.map(({ id, blob, width, height, mimeType, alt }) => ({ id, blob, width, height, mimeType, alt }));

  return { items, errors, preparing, add, remove, move, setAlt, clear, forUpload };
}
