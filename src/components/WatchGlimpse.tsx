"use client";

import { ImageIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { WATCH_GLIMPSE_MANIFEST } from "@/config/glimpses";

interface WatchGlimpseProps {
  slot: number;
  src?: string;
  alt?: string;
}

export function WatchGlimpse({ slot, src, alt }: WatchGlimpseProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const next = WATCH_GLIMPSE_MANIFEST[slot];
    if (next) {
      const preload = new Image();
      preload.src = next.src;
    }
  }, [slot]);

  return (
    <figure className="glimpse" data-glimpse-slot={slot} data-glimpse-src={src}>
      {src && !failed ? (
        // The original export defines the entire crop and colour treatment.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} onError={() => setFailed(true)} />
      ) : (
        <div className="glimpse-placeholder" aria-hidden="true">
          <ImageIcon size={23} strokeWidth={1.2} />
          <span>Detail 0{slot} · Image pending</span>
        </div>
      )}
    </figure>
  );
}
