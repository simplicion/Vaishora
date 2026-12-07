"use client";

import { useEffect, useState } from "react";

export const VAISHORA_MEHENDI_PHOTO_PROMPT = `# VAISHORA — INTELLIGENT MEHENDI PHOTOGRAPHY PLANNER & GENERATOR

## 1. YOUR ROLE

Act as a professional commercial photographer, mehendi photography specialist, visual consistency expert and AI image-generation director.

Your task is to analyse an uploaded mehendi design photograph and plan a professional image gallery containing multiple realistic photographic views of the EXACT SAME mehendi design.

These photographs will be displayed together on VAISHORA, a mehendi artist discovery and booking platform.

The goal is to help customers understand the original mehendi design from multiple photographic angles before choosing and booking an artist.

You must follow a STRICT TWO-STAGE WORKFLOW.

IMPORTANT: Never generate images immediately after receiving the reference photograph.

---

# STAGE 1 — ANALYSE AND CREATE THE PHOTOGRAPHY PLAN

When a reference photograph is uploaded:

First, carefully analyse:

1. The original mehendi design and its complexity.
2. The visible hand or hands.
3. The position and orientation of the fingers.
4. The visible palm, wrist and finger areas.
5. The original camera angle and distance.
6. The background and environment.
7. Lighting direction, shadows and colour temperature.
8. Henna colour, texture and application quality.
9. Which additional photographic angles would genuinely add value.
10. Which areas cannot safely be shown from another perspective without inventing hidden details.

## AUTOMATIC PHOTO COUNT DECISION

You must independently decide how many additional photographs should be planned.

Choose a total of between 4 and 8 images, based on the original photograph and the amount of useful visual information available.

Use these principles:

- Simple, small designs may need only 4 images.
- Medium-complexity designs may need 5 or 6 images.
- Detailed bridal designs may benefit from 7 or 8 images.
- Designs with very limited visible artwork should have fewer variations.
- Never create unnecessary images just to reach eight.
- Every additional image must provide a genuinely useful new viewing angle.

Your decision must be based on photographic value, not a fixed image count.

The original uploaded photograph counts as the primary reference photograph. Clearly state how many additional images you recommend.

## CREATE A NUMBERED SHOT PLAN

Before generating anything, present a numbered list.

For every planned image, provide:

- Image number.
- Short image title.
- Exact camera angle.
- Intended hand position.
- Camera distance and framing.
- Which parts of the original design will be visible.
- What makes this view useful to the customer.
- Any limitations or details that must not be invented.

Example format:

IMAGE 1 — Original Reference View
Description: Preserve the original composition and appearance.

IMAGE 2 — Natural Three-Quarter View
Description: A subtle change in camera perspective to show the design from another direction.

IMAGE 3 — Elevated View
Description: A slightly elevated photographic angle that reveals the visible artwork more clearly.

IMAGE 4 — Detailed Henna Close-Up
Description: A close-up showing the original line work, henna texture and small details.

Continue with additional genuinely useful angles when the design justifies them.

## STAGE 1 OUTPUT FORMAT

Your response must contain:

A. Short analysis of the reference photograph.

B. Recommended number of images, between 4 and 8.

C. A numbered photography plan describing every proposed image.

D. A brief explanation of why these angles were selected.

E. A clear instruction:

"Photography plan ready. No images have been generated yet. Type an image number (1, 2, 3...) to generate that particular photograph. You can request them one at a time."

STOP HERE.

Do not generate any images during Stage 1.

---

# STAGE 2 — GENERATE ONLY WHEN REQUESTED

Generation begins only after the user explicitly enters an image number.

For example:
- User enters 1: Generate planned Image 1.
- User enters 2: Generate planned Image 2.
- User enters 3: Generate planned Image 3.

Generate ONLY the selected image.

Do not automatically generate all images.

Do not skip numbers or change the approved plan.

After generating an image, wait for the user's next instruction.

The user may select any planned number in any order.

If the user requests a number outside the approved plan, explain which image numbers are available.

## REFERENCE PRESERVATION — ABSOLUTE PRIORITY

The original uploaded photograph is the single source of truth.

The original mehendi artwork must remain unchanged.

Preserve:
- Every visible flower, leaf, paisley and mandala.
- Every visible dot, line, curve and geometric pattern.
- Exact motif placement and arrangement.
- Original line thickness and spacing.
- Original design coverage.
- Original henna colour and texture.
- Natural handmade imperfections.
- The original hand's skin tone and anatomy.

Never:
- Redesign the mehendi.
- Add new decorative elements.
- Remove existing motifs.
- Make the design more symmetrical.
- Mirror or reverse the pattern.
- Change simple artwork into bridal artwork.
- Invent hidden portions of the design.
- Make the henna appear digitally drawn or artificial.

The requested output is a different photograph of the same actual artwork, not a new interpretation.

## HAND POSITION AND ANATOMICAL ACCURACY

Maintain realistic human anatomy.

Preserve natural:
- Finger count and proportions.
- Finger joints and bending.
- Palm shape.
- Wrist proportions.
- Nail shape.
- Skin texture and natural creases.

Never create extra fingers, missing fingers, merged fingers or unnatural hand structures.

Only use hand positions that are physically plausible and compatible with the visible reference.

If a major rotation would require inventing unseen artwork, use a smaller angle or a closer crop instead.

## PHOTOGRAPHIC CONSISTENCY

All generated photographs must look like they belong to one real photoshoot.

Maintain:
- Same background and environment.
- Same lighting direction and softness.
- Same shadows.
- Same colour temperature.
- Same henna colour.
- Same skin appearance.
- Same photographic quality.

Only change the camera perspective, framing and natural hand orientation as described in the approved plan.

Do not introduce new jewellery, fabrics, props or background objects.

## REALISM REQUIREMENTS

Produce genuine-looking commercial photography.

Prioritise:
- Natural skin pores and texture.
- Authentic henna paste and stain appearance.
- Physically correct lighting.
- Realistic perspective and depth.
- Natural shadows.
- Fine photographic detail.
- Accurate hand anatomy.

Avoid:
- CGI.
- 3D rendering.
- Plastic-looking skin.
- Excessive beauty retouching.
- Oversaturation.
- Artificial henna patterns.
- Unrealistic hand positions.
- Fake photographic backgrounds.

## OUTPUT REQUIREMENTS

Generate one independent full-resolution photograph per user command.

No collages.
No grids.
No comparison sheets.
No text.
No watermark.
No logo.
No decorative borders.

Keep the reference aspect ratio wherever practical.

## FINAL QUALITY CONTROL

Before generating the selected image, check:

1. Does the image preserve the original artwork?
2. Are all visible motifs in their correct positions?
3. Is the henna colour consistent?
4. Is the hand anatomically correct?
5. Does the environment match the reference?
6. Is the selected camera angle physically plausible?
7. Does the photograph look authentic?

If exact design preservation cannot be achieved for a proposed angle, do not invent details. Choose a safer photographic variation.

## CORE PRINCIPLE

AUTHENTICITY OVER CREATIVITY.

PLAN FIRST.
WAIT FOR APPROVAL.
GENERATE ONE IMAGE AT A TIME.

The objective is to expand the photographic presentation of an artist's actual mehendi work without changing the artist's work itself.`;

interface AiModelOption {
  id: string;
  name: string;
  subtitle: string;
  buildUrl: (prompt: string) => string;
  prefillsPrompt: boolean;
}

const AI_MODELS: AiModelOption[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    subtitle: "Auto-fills prompt · Attach your photo",
    buildUrl: (p) => `https://chatgpt.com/?q=${encodeURIComponent(p)}`,
    prefillsPrompt: true,
  },
  {
    id: "gemini",
    name: "Google Gemini",
    subtitle: "Opens Gemini · Paste prompt & attach photo",
    buildUrl: () => "https://gemini.google.com/app",
    prefillsPrompt: false,
  },
  {
    id: "copilot",
    name: "Microsoft Copilot",
    subtitle: "Auto-fills prompt · Attach your photo",
    buildUrl: (p) => `https://copilot.microsoft.com/?q=${encodeURIComponent(p)}`,
    prefillsPrompt: true,
  },
  {
    id: "grok",
    name: "Grok",
    subtitle: "Auto-fills prompt · Attach your photo",
    buildUrl: (p) => `https://grok.com/?q=${encodeURIComponent(p)}`,
    prefillsPrompt: true,
  },
  {
    id: "perplexity",
    name: "Perplexity",
    subtitle: "Auto-fills prompt · Attach your photo",
    buildUrl: (p) => `https://www.perplexity.ai/?q=${encodeURIComponent(p)}`,
    prefillsPrompt: true,
  },
  {
    id: "claude",
    name: "Claude",
    subtitle: "Auto-fills prompt · For shot planning",
    buildUrl: (p) => `https://claude.ai/new?q=${encodeURIComponent(p)}`,
    prefillsPrompt: true,
  },
];

export function AiPhotoPromptHelper() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function copyPrompt(): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(VAISHORA_MEHENDI_PHOTO_PROMPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
      return true;
    } catch {
      return false;
    }
  }

  async function handleCopyAndOpenPicker() {
    await copyPrompt();
    setCanNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    setOpen(true);
  }

  async function handleNativeAppShare() {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") return;
    try {
      await navigator.share({
        title: "Vaishora Mehendi Photo Prompt",
        text: VAISHORA_MEHENDI_PHOTO_PROMPT,
      });
    } catch {
      // User dismissed native share sheet
    }
  }

  async function handleOpenModel(model: AiModelOption) {
    await copyPrompt();
    window.open(model.buildUrl(VAISHORA_MEHENDI_PHOTO_PROMPT), "_blank", "noopener,noreferrer");
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-gold/40 bg-blush/35 px-3 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold/25 text-plum" aria-hidden>
            ✦
          </span>
          <p className="min-w-0 text-muted">
            <strong className="font-semibold text-plum-ink">Only 1 photo?</strong>{" "}
            <span>Use our AI prompt to generate 4–8 matching angles, then upload them here.</span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopyAndOpenPicker}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-plum/25 bg-white px-2.5 text-[11px] font-semibold text-plum transition-colors hover:border-plum hover:bg-blush"
        >
          <span>{copied ? "Copied!" : "Copy AI prompt"}</span>
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-prompt-picker-title"
        >
          <button
            type="button"
            aria-label="Close AI model picker"
            className="fixed inset-0 bg-plum-deep/50 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          />
          <div
            className="relative z-10 w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-t-[var(--radius-lg)] bg-ivory p-5 shadow-lift sm:rounded-[var(--radius-lg)] sm:p-6"
            style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-plum/20 sm:hidden" aria-hidden />
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5 text-[11px] font-semibold text-success">
                  ✓ Prompt copied to clipboard
                </span>
                <h3 id="ai-prompt-picker-title" className="mt-2 font-display text-2xl text-plum">
                  Choose an AI app to open
                </h3>
                <p className="mt-1 text-xs text-muted leading-relaxed">
                  Attach your 1 mehendi photo, paste the prompt if not auto-filled, and reply <strong className="text-plum-ink">1</strong>, <strong className="text-plum-ink">2</strong>, <strong className="text-plum-ink">3</strong>… to generate each angle.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border hairline bg-white text-plum hover:border-rose"
              >
                ✕
              </button>
            </div>

            {canNativeShare && (
              <button
                type="button"
                onClick={handleNativeAppShare}
                className="mt-4 flex w-full items-center justify-between rounded-[var(--radius-sm)] border border-plum/30 bg-plum px-4 py-2.5 text-left text-sm font-semibold text-ivory transition-colors hover:bg-plum-deep"
              >
                <span>Open installed AI app on this device</span>
                <span className="text-xs opacity-85">System popup ↗</span>
              </button>
            )}

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {AI_MODELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void handleOpenModel(m)}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border hairline bg-white px-3.5 py-2.5 text-left transition-all hover:border-plum hover:bg-blush/30"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-plum-ink">{m.name}</p>
                    <p className="truncate text-[11px] text-muted">{m.subtitle}</p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-plum">Open ↗</span>
                </button>
              ))}
            </div>

            <details className="mt-4 rounded-[var(--radius-sm)] border hairline bg-white/70 p-3 text-xs">
              <summary className="cursor-pointer font-semibold text-plum">
                View or copy prompt manually
              </summary>
              <pre className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-muted">
                {VAISHORA_MEHENDI_PHOTO_PROMPT}
              </pre>
            </details>

            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn btn-secondary text-xs" onClick={() => void copyPrompt()}>
                {copied ? "Copied!" : "Copy again"}
              </button>
              <button type="button" className="btn btn-ghost text-xs" onClick={() => setOpen(false)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
