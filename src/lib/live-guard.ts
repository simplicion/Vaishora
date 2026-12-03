/**
 * Hostname / environment checks for production-only browser restrictions
 * (disabling zoom, text selection, context menu, and DevTools shortcuts on live sites only).
 */

export function isLocalHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || h === "::1") return true;
  if (h.endsWith(".localhost") || h.endsWith(".local")) return true;
  return false;
}

export function shouldLockClient({
  nodeEnv,
  hostname,
}: {
  nodeEnv: string | undefined;
  hostname: string;
}): boolean {
  return nodeEnv === "production" && !isLocalHostname(hostname);
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(target.closest('[contenteditable="true"], [contenteditable=""], [data-allow-select="true"]'));
}

export function isDevtoolsShortcut(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): boolean {
  const key = e.key.toLowerCase();
  if (e.key === "F12") return true;

  // Windows / Linux DevTools & source shortcuts
  if (e.ctrlKey && e.shiftKey && ["i", "j", "c", "k", "e"].includes(key)) return true;
  // macOS Safari / Chrome DevTools shortcuts
  if (e.metaKey && e.altKey && ["i", "j", "c", "k", "e", "u"].includes(key)) return true;
  // View source / Save page
  if ((e.ctrlKey || e.metaKey) && (key === "u" || key === "s")) return true;

  return false;
}

export function isZoomShortcut(e: {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
}): boolean {
  if (!e.ctrlKey && !e.metaKey) return false;
  if (["+", "=", "-", "_", "0"].includes(e.key)) return true;
  if (e.code && ["Equal", "Minus", "Digit0", "NumpadAdd", "NumpadSubtract", "Numpad0"].includes(e.code)) return true;
  return false;
}
