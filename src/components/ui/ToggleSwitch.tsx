"use client";

import React from "react";

export interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  id?: string;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Accessible toggle switch with smooth sliding animation and bounded thumb knob.
 * Replaces broken absolute positioning with inline-flex alignment so knob never overflows.
 */
export function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
  id,
  size = "md",
  className = "",
}: ToggleSwitchProps) {
  const isSm = size === "sm";
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`group relative inline-flex flex-none items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-plum focus-visible:ring-offset-2 ${
        isSm ? "h-6 w-11 p-0.5" : "h-8 w-14 p-1"
      } ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"} ${
        checked
          ? "bg-plum hover:bg-plum-deep shadow-inner"
          : "bg-plum/15 hover:bg-plum/25 border border-plum/10"
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block rounded-full bg-white shadow-md ring-0 transition-transform duration-200 ease-in-out group-active:scale-95 ${
          isSm ? "h-5 w-5" : "h-6 w-6"
        } ${checked ? (isSm ? "translate-x-5" : "translate-x-6") : "translate-x-0"}`}
      />
    </button>
  );
}
