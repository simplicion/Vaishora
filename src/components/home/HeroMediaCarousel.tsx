"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import type { HeroSlide } from "@/server/hero-slides";

interface Props {
  slides: HeroSlide[];
}

export function HeroMediaCarousel({ slides }: Props) {
  const [current, setCurrent] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isInView, setIsInView] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const touchStartX = useRef<number | null>(null);

  const activeSlides = slides.filter((s) => s.active);
  const count = activeSlides.length;

  // Next / Prev slide handlers
  const nextSlide = useCallback(() => {
    if (count <= 1) return;
    setCurrent((prev) => (prev + 1) % count);
  }, [count]);

  const prevSlide = useCallback(() => {
    if (count <= 1) return;
    setCurrent((prev) => (prev - 1 + count) % count);
  }, [count]);

  // Pause everything when out of view to save battery & data
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Handle active slide video playback & HLS streaming
  useEffect(() => {
    if (!count) return;
    const slide = activeSlides[current];
    const currentVideo = videoRefs.current[current];

    // Pause all non-current videos
    videoRefs.current.forEach((v, idx) => {
      if (v && idx !== current) {
        v.pause();
        v.currentTime = 0;
      }
    });

    if (slide && slide.media_type === "video" && currentVideo) {
      currentVideo.muted = isMuted;

      // If HLS URL is provided and Hls is supported
      if (slide.hls_url && currentVideo.canPlayType("application/vnd.apple.mpegurl")) {
        currentVideo.src = slide.hls_url;
      } else if (!currentVideo.src || currentVideo.src !== slide.media_url) {
        currentVideo.src = slide.media_url;
      }

      if (isInView && isPlaying) {
        currentVideo.play().catch(() => {
          // Autoplay policy fallback: mute and retry
          currentVideo.muted = true;
          setIsMuted(true);
          currentVideo.play().catch(() => {});
        });
      } else {
        currentVideo.pause();
      }
    }
  }, [current, isInView, isPlaying, isMuted, activeSlides, count]);

  // Auto-scroll carousel timer
  useEffect(() => {
    if (!isPlaying || !isInView || count <= 1) return;
    const slide = activeSlides[current];
    // For videos that are playing, wait until loop or give generous watch time (8s)
    const duration = slide?.media_type === "video" ? 8000 : 5500;
    const timer = setTimeout(() => {
      nextSlide();
    }, duration);
    return () => clearTimeout(timer);
  }, [current, isPlaying, isInView, count, activeSlides, nextSlide]);

  if (!count) return null;

  const activeSlide = activeSlides[current];

  // Touch swipe support for phones
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchStartX.current - touchEndX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) nextSlide();
      else prevSlide();
    }
    touchStartX.current = null;
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-hidden rounded-[var(--radius-lg)] sm:rounded-[var(--radius-xl)] bg-plum shadow-lg select-none"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      aria-label="Hero Carousel"
    >
      {/* Aspect Ratio Box: Responsive height across phones and tablets */}
      <div className="relative w-full aspect-[4/3] sm:aspect-[16/9] md:aspect-[21/9] max-h-[460px] sm:max-h-[500px]">
        {activeSlides.map((slide, index) => {
          const isActive = index === current;
          // Only render media for active slide and adjacent slide (for instant switching without layout shift)
          const isAdjacent = Math.abs(index - current) <= 1 || (current === 0 && index === count - 1) || (current === count - 1 && index === 0);
          if (!isActive && !isAdjacent) return null;

          return (
            <div
              key={slide.id}
              className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
                isActive ? "opacity-100 z-10 pointer-events-auto" : "opacity-0 z-0 pointer-events-none"
              }`}
            >
              {slide.media_type === "video" ? (
                <div className="relative h-full w-full bg-plum">
                  <video
                    ref={(el) => {
                      videoRefs.current[index] = el;
                    }}
                    poster={slide.poster_url || undefined}
                    loop={slide.loop_video}
                    muted={isMuted}
                    playsInline
                    preload={isActive ? "auto" : "metadata"}
                    className="h-full w-full object-cover"
                    onEnded={() => {
                      if (!slide.loop_video) nextSlide();
                    }}
                  />
                  {/* Subtle decorative border for luxury aesthetic */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/10" />
                </div>
              ) : (
                <div className="relative h-full w-full bg-plum">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={slide.media_url}
                    alt={slide.title || "VAISHORA Mehndi Design"}
                    loading={isActive ? "eager" : "lazy"}
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/10" />
                </div>
              )}

              {/* Slide Overlay Text & Action */}
              {(slide.title || slide.subtitle) && (
                <div className="absolute inset-x-0 bottom-0 z-20 p-5 sm:p-8 flex flex-col justify-end text-ivory">
                  {slide.title && (
                    <h2 className="font-display text-xl sm:text-3xl lg:text-4xl leading-tight drop-shadow-md text-ivory">
                      {slide.title}
                    </h2>
                  )}
                  {slide.subtitle && (
                    <p className="mt-1 text-xs sm:text-base text-blush/90 max-w-xl drop-shadow line-clamp-2">
                      {slide.subtitle}
                    </p>
                  )}
                  {slide.cta_label && slide.cta_link && (
                    <div className="mt-3">
                      <Link
                        href={slide.cta_link}
                        className="inline-flex items-center gap-1.5 rounded-full bg-ivory/90 px-4 py-1.5 text-xs sm:text-sm font-semibold text-plum hover:bg-white backdrop-blur transition-all"
                      >
                        <span>{slide.cta_label}</span>
                        <span>→</span>
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Video Control Pills (Sound & Play/Pause) */}
        {activeSlide.media_type === "video" && (
          <div className="absolute top-3 right-3 z-30 flex items-center gap-2">
            {/* Mute / Unmute Button */}
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-ivory hover:bg-black/75 backdrop-blur transition-all"
              aria-label={isMuted ? "Unmute video" : "Mute video"}
              title={isMuted ? "Unmute" : "Mute"}
            >
              {isMuted ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
                </svg>
              )}
            </button>

            {/* Play / Pause Toggle */}
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-ivory hover:bg-black/75 backdrop-blur transition-all"
              aria-label={isPlaying ? "Pause video" : "Play video"}
              title={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" rx="1" />
                  <rect x="14" y="4" width="4" height="16" rx="1" />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
              )}
            </button>
          </div>
        )}

        {/* Carousel Arrow Controls (Visible from sm screens up) */}
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Previous slide"
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-30 h-10 w-10 items-center justify-center rounded-full bg-black/40 text-ivory hover:bg-black/70 backdrop-blur transition-all"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next slide"
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-30 h-10 w-10 items-center justify-center rounded-full bg-black/40 text-ivory hover:bg-black/70 backdrop-blur transition-all"
            >
              ›
            </button>
          </>
        )}

        {/* Indicators / Dots */}
        {count > 1 && (
          <div className="absolute bottom-3 right-4 z-30 flex items-center gap-1.5 bg-black/40 px-2.5 py-1 rounded-full backdrop-blur">
            {activeSlides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setCurrent(idx)}
                aria-label={`Go to slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  idx === current ? "w-5 bg-gold" : "w-1.5 bg-white/50 hover:bg-white/80"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
