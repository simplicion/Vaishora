"use client";

import { useState } from "react";

export function ExpandableBio({
  bio,
  className = "",
}: {
  bio?: string | null;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  if (!bio || !bio.trim()) return null;

  const text = bio.trim();
  // If bio is brief (under 160 characters and has no manual double newlines), display normally
  const isShort = text.length <= 160 && !text.includes("\n\n");

  if (isShort) {
    return (
      <p className={`mt-4 max-w-2xl text-base text-muted md:mt-5 md:text-[1.05rem] leading-relaxed whitespace-pre-line break-words ${className}`}>
        {text}
      </p>
    );
  }

  return (
    <div className={`mt-4 max-w-2xl md:mt-5 ${className}`}>
      <p
        className={`text-base text-muted md:text-[1.05rem] leading-relaxed whitespace-pre-line break-words ${
          expanded ? "" : "line-clamp-3"
        }`}
      >
        {text}
      </p>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="mt-1.5 inline-flex items-center gap-1 text-sm font-semibold text-rose-deep hover:underline cursor-pointer"
        aria-expanded={expanded}
      >
        <span>{expanded ? "Show less" : "… more"}</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
    </div>
  );
}
