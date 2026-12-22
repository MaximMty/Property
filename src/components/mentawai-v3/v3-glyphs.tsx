import * as React from "react";

interface GlyphProps {
  className?: string;
}

/**
 * Bespoke ultra-thin architectural hairline glyphs for BuildView /v3.
 * Intentionally restrained (1.25px geometric strokes) to replace generic icon packs.
 */

/** Minimalist Mentawai meridian / parcel architectural monogram */
export function ArchipelagoMark({ className = "h-5 w-5" }: GlyphProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5V7M12 17v3.5M3.5 12H7M17 12h3.5" />
      <path d="M9.5 14.5L12 8.5l2.5 6-2.5-1.5-2.5 1.5Z" />
    </svg>
  );
}

export function ArrowLeftGlyph({ className = "h-3.5 w-3.5" }: GlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
    >
      <path d="M13 8H3.5M7 4.25L3.25 8 7 11.75" />
    </svg>
  );
}

export function ArrowUpRightGlyph({ className = "h-3 w-3" }: GlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
    >
      <path d="M4.5 11.5L11.5 4.5M6 4.5h5.5V10" />
    </svg>
  );
}

export function ChevronLeftGlyph({ className = "h-3.5 w-3.5" }: GlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
    >
      <path d="M10 3.75L5.75 8 10 12.25" />
    </svg>
  );
}

export function ChevronRightGlyph({ className = "h-3.5 w-3.5" }: GlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
    >
      <path d="M6 3.75L10.25 8 6 12.25" />
    </svg>
  );
}

export function ChevronUpGlyph({ className = "h-3.5 w-3.5" }: GlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
    >
      <path d="M3.75 10L8 5.75 12.25 10" />
    </svg>
  );
}

export function CloseGlyph({ className = "h-3.5 w-3.5" }: GlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

/** Architectural wireframe pavilion mark for optional Villa Concept toggle */
export function VillaPlanGlyph({ className = "h-4 w-4" }: GlyphProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
    >
      <path d="M2.5 8.5L17.5 8.5M4 8.5V16h12V8.5M4 12.5h5.5V16M6 5.5h8.5V8.5" />
    </svg>
  );
}

/** Minimalist map controls icon for compact mobile menu trigger */
export function MapControlsGlyph({ className = "h-4 w-4" }: GlyphProps) {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
    >
      <path d="M2.5 5.5h13M2.5 12.5h13" />
      <circle cx="6.5" cy="5.5" r="1.75" fill="#F8F6F1" />
      <circle cx="11.5" cy="12.5" r="1.75" fill="#F8F6F1" />
    </svg>
  );
}

export function CheckHairlineGlyph({ className = "h-3.5 w-3.5" }: GlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
    >
      <path d="M3.25 8.5L6.5 11.75 12.75 4.75" />
    </svg>
  );
}
