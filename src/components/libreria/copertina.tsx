"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** La copertina del libro; se manca, o non si carica, una copertina semplice con il titolo */
export function Copertina({ titolo, autore, url, className }: { titolo: string; autore: string | null; url: string | null; className?: string }) {
  const [rotta, setRotta] = useState<string | null>(null);
  return (
    <span className={cn("relative block aspect-[2/3] shrink-0 overflow-hidden rounded-[6px] bg-[#26364f] shadow-[0_10px_24px_-8px_rgba(0,0,0,.45)]", className)}>
      {url && rotta !== url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setRotta(url)} className="size-full object-cover" />
      ) : (
        <span className="flex size-full flex-col justify-between p-[9%] text-[#efe3c8]">
          <span className="line-clamp-5 font-serif text-[0.8125rem] leading-tight">{titolo}</span>
          <span className="line-clamp-2 text-[0.625rem] opacity-75">{autore}</span>
        </span>
      )}
      <span aria-hidden className="absolute inset-y-0 left-0 w-[6%] bg-gradient-to-r from-black/30 to-transparent" />
    </span>
  );
}
