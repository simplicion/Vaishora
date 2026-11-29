"use client";

import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";

interface HlsVideoPlayerProps {
  hlsUrl?: string | null;
  mediaUrl: string;
  posterUrl?: string | null;
  isActive: boolean;
  isInView: boolean;
  isMuted: boolean;
  isPlaying: boolean;
  loop?: boolean;
  className?: string;
  onEnded?: () => void;
}

/**
 * High-performance, zero-lag HLS video player for the hero section:
 * - Uses hls.js for Chrome / Android / Firefox / Edge chunk streaming.
 * - Uses native Apple HLS for Safari / iOS.
 * - Buffers only tiny 2-second chunks on demand (saving battery and data).
 * - Pauses and halts chunk loading when out of viewport or when not the active slide.
 * - Smooth fallback to MP4 if HLS is unavailable.
 */
export function HlsVideoPlayer({
  hlsUrl,
  mediaUrl,
  posterUrl,
  isActive,
  isInView,
  isMuted,
  isPlaying,
  loop = true,
  className = "h-full w-full object-cover",
  onEnded,
}: HlsVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [streamType, setStreamType] = useState<"hls-js" | "hls-native" | "mp4">("mp4");

  // Initialize stream engine (Hls.js or native Apple HLS or MP4)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    // Destroy any existing HLS instance on URL change
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const streamSource = hlsUrl || (mediaUrl.includes(".m3u8") ? mediaUrl : null);

    if (streamSource) {
      if (Hls.isSupported()) {
        // Chrome, Firefox, Edge, Android Chrome: use Hls.js with hero-tuned chunk buffering
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          maxBufferLength: 8, // Keep memory tiny (8s max ahead)
          maxMaxBufferLength: 16,
          backBufferLength: 0, // Discard watched chunks immediately
          manifestLoadingTimeOut: 10000,
          manifestLoadingMaxRetry: 3,
        });

        hls.loadSource(streamSource);
        hls.attachMedia(video);

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            switch (data.type) {
              case Hls.ErrorTypes.NETWORK_ERROR:
                hls.startLoad();
                break;
              case Hls.ErrorTypes.MEDIA_ERROR:
                hls.recoverMediaError();
                break;
              default:
                // Fatal error: fallback gracefully to direct media URL
                hls.destroy();
                hlsRef.current = null;
                setStreamType("mp4");
                video.src = mediaUrl;
                break;
            }
          }
        });

        hlsRef.current = hls;
        setStreamType("hls-js");
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        // Apple Safari on iOS / macOS: native hardware HLS chunk streaming
        video.src = streamSource;
        setStreamType("hls-native");
      } else {
        // Non-HLS browser fallback
        video.src = mediaUrl;
        setStreamType("mp4");
      }
    } else {
      // Direct media file
      video.src = mediaUrl;
      setStreamType("mp4");
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [hlsUrl, mediaUrl]);

  // Sync mute state
  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.muted = isMuted;
    }
  }, [isMuted]);

  // Playback control and intelligent chunk bandwidth conservation
  useEffect(() => {
    const video = videoRef.current;
    const hls = hlsRef.current;
    if (!video) return;

    if (isActive && isInView && isPlaying) {
      // Resume chunk loading if paused
      if (hls) {
        hls.startLoad();
      }
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Autoplay policy fallback: ensure muted and retry
          video.muted = true;
          video.play().catch(() => {});
        });
      }
    } else {
      // Pause playback and stop downloading chunks over the network
      video.pause();
      if (hls) {
        hls.stopLoad();
      }
      if (!isActive) {
        video.currentTime = 0;
      }
    }
  }, [isActive, isInView, isPlaying]);

  return (
    <div className="relative h-full w-full bg-plum">
      <video
        ref={videoRef}
        poster={posterUrl || undefined}
        loop={loop}
        muted={isMuted}
        playsInline
        preload={isActive ? "auto" : "none"}
        className={className}
        onEnded={onEnded}
      />
      {/* Subtle badge indicating HLS streaming in dev or debug if needed */}
      <span className="sr-only">Stream mode: {streamType}</span>
    </div>
  );
}
