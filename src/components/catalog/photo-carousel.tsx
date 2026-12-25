"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";

import type { ListingPhoto } from "@/lib/catalog/types";
import { trackUiClick } from "@/lib/analytics/client";

interface PhotoCarouselProps {
  photos: ListingPhoto[];
  alt: string;
  sizes: string;
  className?: string;
  frameClassName?: string;
  aspectClassName?: string;
  showArrows?: boolean;
  showThumbnails?: boolean;
  priority?: boolean;
  unitId?: number;
}

export function PhotoCarousel({
  photos,
  alt,
  sizes,
  className,
  frameClassName,
  aspectClassName = "aspect-[4/3]",
  showArrows = true,
  showThumbnails = false,
  priority = false,
  unitId,
}: PhotoCarouselProps) {
  const [activeState, setActiveState] = useState(0);
  const active = Math.min(activeState, Math.max(0, photos.length - 1));
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onScroll = () => {
      const width = track.clientWidth;
      if (!width) return;
      const idx = Math.round(track.scrollLeft / width);
      setActiveState(Math.max(0, Math.min(photos.length - 1, idx)));
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, [photos.length]);

  if (photos.length === 0) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-secondary text-sm text-muted-foreground",
          aspectClassName,
          frameClassName,
          className,
        )}
      >
        Фото отсутствует
      </div>
    );
  }

  const goTo = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const next = Math.max(0, Math.min(photos.length - 1, index));
    track.scrollTo({ left: next * track.clientWidth, behavior: "smooth" });
    setActiveState(next);
  };

  return (
    <div className={cn("w-full min-w-0", className)}>
      <div
        className={cn("relative overflow-hidden bg-secondary", frameClassName)}
      >
        <div
          ref={trackRef}
          className={cn(
            "flex w-full snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            aspectClassName,
          )}
        >
          {photos.map((photo, index) => (
            <div
              key={photo.idx}
              className="relative h-full w-full shrink-0 snap-center snap-always"
            >
              <Image
                src={photo.url}
                alt={`${alt} — фото ${index + 1} из ${photos.length}`}
                fill
                sizes={sizes}
                priority={priority && index === 0}
                className="object-cover"
              />
            </div>
          ))}
        </div>

        {showArrows && photos.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Предыдущее фото"
              onClick={() => {
                const next = active - 1;
                trackUiClick("carousel_prev", `photo=${next}`, unitId);
                goTo(next);
              }}
              disabled={active === 0}
              className="absolute top-1/2 left-3 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-card/95 text-foreground shadow-md transition hover:bg-card disabled:pointer-events-none disabled:opacity-0"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Следующее фото"
              onClick={() => {
                const next = active + 1;
                trackUiClick("carousel_next", `photo=${next}`, unitId);
                goTo(next);
              }}
              disabled={active >= photos.length - 1}
              className="absolute top-1/2 right-3 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-card/95 text-foreground shadow-md transition hover:bg-card disabled:pointer-events-none disabled:opacity-0"
            >
              <ChevronRight className="size-5" />
            </button>
          </>
        )}

        {photos.length > 1 && (
          <div className="absolute right-3 bottom-3 z-10 rounded-full bg-foreground/75 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
            {active + 1} / {photos.length}
          </div>
        )}
      </div>

      {showThumbnails && photos.length > 1 && (
        <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
          {photos.map((photo, index) => (
            <button
              key={photo.idx}
              type="button"
              aria-label={`Показать фото ${index + 1}`}
              aria-current={index === active}
              onClick={() => goTo(index)}
              className={cn(
                "relative h-[4.25rem] w-[5.75rem] shrink-0 overflow-hidden rounded-xl border-2 transition",
                index === active
                  ? "border-primary ring-2 ring-primary/25"
                  : "border-transparent opacity-70 hover:opacity-100",
              )}
            >
              <Image
                src={photo.url}
                alt=""
                fill
                sizes="92px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
