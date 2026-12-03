"use client";

import { useEffect, useState } from "react";

/**
 * Manages mount/unmount presence around an `open` boolean so exit animations
 * can complete smoothly before removing DOM nodes.
 *
 * Uses React's derived-state-during-render pattern (`prevOpen`) instead of
 * synchronous setState inside useEffect to satisfy React Compiler lint rules.
 */
export function useAnimatedPresence(open: boolean, exitDurationMs = 240) {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setRendered(true);
      setClosing(false);
    } else if (rendered) {
      setClosing(true);
    }
  }

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, exitDurationMs);
    return () => window.clearTimeout(timer);
  }, [closing, exitDurationMs]);

  return { rendered, closing };
}
