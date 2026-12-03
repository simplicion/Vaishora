"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAnimatedPresence } from "@/lib/useAnimatedPresence";

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

interface CustomSelectProps {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  size?: "md" | "sm";
  align?: "left" | "right";
  menuMinWidth?: number;
  className?: string;
  triggerClassName?: string;
}

interface MenuGeometry {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
}

const VIEWPORT_PAD = 10;
const ESTIMATED_MAX_MENU_HEIGHT = 296;

/**
 * Accessible custom dropdown matching VAISHORA styling. Renders its listbox in a body portal
 * with smart viewport clamping so menus are never clipped by scroll containers or tables.
 */
export function CustomSelect({
  options,
  value,
  defaultValue = "",
  onChange,
  name,
  id,
  required = false,
  disabled = false,
  placeholder = "Choose",
  ariaLabel,
  ariaLabelledBy,
  size = "md",
  align = "left",
  menuMinWidth = 180,
  className = "",
  triggerClassName = "",
}: CustomSelectProps) {
  const autoId = useId();
  const triggerId = id ?? `cs-${autoId}`;
  const listboxId = `cs-list-${autoId}`;

  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const currentValue = isControlled ? value : internalValue;

  const [open, setOpen] = useState(false);
  const { rendered: menuRendered, closing: menuClosing } = useAnimatedPresence(open, 140);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(
      0,
      options.findIndex((o) => o.value === currentValue && !o.disabled),
    ),
  );
  const [geometry, setGeometry] = useState<MenuGeometry>({
    top: 0,
    left: VIEWPORT_PAD,
    width: menuMinWidth,
    openUpward: false,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const hiddenInputRef = useRef<HTMLInputElement>(null);

  const selectedOption = options.find((o) => o.value === currentValue);
  const displayLabel = selectedOption ? selectedOption.label : placeholder;
  const isPlaceholder = !selectedOption;

  function computeGeometry(): MenuGeometry | null {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return null;
    const rect = el.getBoundingClientRect();
    const width = Math.min(
      Math.max(rect.width, menuMinWidth),
      Math.max(120, window.innerWidth - VIEWPORT_PAD * 2),
    );
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PAD;
    const spaceAbove = rect.top - VIEWPORT_PAD;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
    const rawLeft = align === "right" ? rect.right - width : rect.left;
    const left = Math.max(VIEWPORT_PAD, Math.min(rawLeft, window.innerWidth - width - VIEWPORT_PAD));
    const top = openUpward
      ? Math.max(VIEWPORT_PAD, rect.top - Math.min(ESTIMATED_MAX_MENU_HEIGHT, spaceAbove) - 6)
      : rect.bottom + 6;
    return { top, left, width, openUpward };
  }

  function openMenu() {
    if (disabled || !options.length) return;
    const nextGeom = computeGeometry();
    if (nextGeom) setGeometry(nextGeom);
    const idx = options.findIndex((o) => o.value === currentValue && !o.disabled);
    const firstEnabled = options.findIndex((o) => !o.disabled);
    setActiveIndex(idx >= 0 ? idx : Math.max(0, firstEnabled));
    setOpen(true);
  }

  function selectOption(opt: SelectOption) {
    if (!open || opt.disabled) return;
    if (!isControlled) setInternalValue(opt.value);
    onChange?.(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  // Sync uncontrolled state back to defaultValue if a parent <form> resets.
  useEffect(() => {
    const form = hiddenInputRef.current?.form ?? triggerRef.current?.closest("form");
    if (!form || isControlled) return;
    const onReset = () => {
      setInternalValue(defaultValue);
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [defaultValue, isControlled]);

  // Dismiss on outside pointer click, Escape, or reposition on scroll/resize.
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (containerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onReposition = () => {
      const next = computeGeometry();
      if (next) setGeometry(next);
    };

    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  });

  function moveActive(step: 1 | -1) {
    if (!options.length) return;
    let next = activeIndex;
    for (let i = 0; i < options.length; i++) {
      next = (next + step + options.length) % options.length;
      if (!options[next].disabled) {
        setActiveIndex(next);
        return;
      }
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) openMenu();
      else moveActive(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) openMenu();
      else moveActive(-1);
    } else if (e.key === "Home" && open) {
      e.preventDefault();
      const first = options.findIndex((o) => !o.disabled);
      if (first >= 0) setActiveIndex(first);
    } else if (e.key === "End" && open) {
      e.preventDefault();
      for (let i = options.length - 1; i >= 0; i--) {
        if (!options[i].disabled) {
          setActiveIndex(i);
          break;
        }
      }
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!open) {
        openMenu();
      } else {
        const picked = options[activeIndex];
        if (picked && !picked.disabled) selectOption(picked);
      }
    } else if (e.key === "Tab" && open) {
      setOpen(false);
    }
  }

  const sizeCls =
    size === "sm"
      ? "min-h-8 sm:min-h-9 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs"
      : "min-h-11 rounded-[var(--radius-sm)] px-3 py-2 text-sm";

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 border bg-white text-left transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${sizeCls} ${
          open
            ? "border-plum ring-[3.5px] ring-rose/30"
            : "border-plum/22 hover:border-plum/40 focus:border-plum focus:ring-[3.5px] focus:ring-rose/30"
        } ${triggerClassName}`}
      >
        <span className={`min-w-0 flex-1 truncate font-medium ${isPlaceholder ? "text-muted font-normal" : "text-plum-ink"}`}>
          {displayLabel}
        </span>
        <svg
          width={size === "sm" ? 14 : 16}
          height={size === "sm" ? 14 : 16}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`flex-none text-plum/70 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          aria-hidden
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {name && (
        <input
          ref={hiddenInputRef}
          type="hidden"
          name={name}
          value={currentValue}
          disabled={disabled}
        />
      )}
      {name && required && !disabled && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={currentValue}
          onChange={() => {}}
          onFocus={() => triggerRef.current?.focus()}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0 w-full opacity-0"
        />
      )}

      {menuRendered &&
        typeof document !== "undefined" &&
        createPortal(
          <ul
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            style={{
              position: "fixed",
              top: geometry.top,
              left: geometry.left,
              width: geometry.width,
            }}
            className={`z-[100] max-h-72 overflow-y-auto rounded-[var(--radius-md)] border border-plum/20 bg-white p-1.5 shadow-xl ${
              geometry.openUpward
                ? menuClosing
                  ? "animate-dropdown-up-out pointer-events-none"
                  : "animate-dropdown-up-in"
                : menuClosing
                  ? "animate-dropdown-out pointer-events-none"
                  : "animate-dropdown-in"
            }`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === currentValue;
              const isActive = idx === activeIndex;
              return (
                <li
                  key={`${opt.value}-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled}
                >
                  <button
                    type="button"
                    disabled={opt.disabled}
                    onMouseEnter={() => !opt.disabled && setActiveIndex(idx)}
                    onClick={() => selectOption(opt)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                      isSelected
                        ? "bg-blush/75 text-plum"
                        : isActive
                          ? "bg-blush/35 text-plum-ink"
                          : "text-plum-ink hover:bg-blush/30"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${isSelected ? "font-semibold" : "font-medium"}`}>
                        {opt.label}
                      </span>
                      {opt.description && (
                        <span className="mt-0.5 block text-xs text-muted line-clamp-2">{opt.description}</span>
                      )}
                    </span>
                    {isSelected && (
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="flex-none text-plum"
                        aria-hidden
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
    </div>
  );
}
