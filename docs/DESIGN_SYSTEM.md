# Twiggy Genie 2.0 — Design System

## Colour Tokens (`src/app/globals.css` & `tailwind.config.ts`)
### Light Mode
- Background canvas: `#FFFCF8` -> `#FFF1E6` (`ambient-canvas` with warm radial lighting)
- Primary Orange: `#FF6B35` (`brand-500`)
- Golden Orange: `#FF9F1C` (`brand-400`)
- Deep Orange: `#C2410C` (`brand-600`)
- Text Primary: `#1C1917`
- Text Secondary: `#78716C`

### Dark Mode (`dark` class on `<html>`)
- Background: `#181412` -> `#211916`
- Surface / Elevated: `#2D201B` / `#382A24`
- Primary Text: `#FFF8F0`
- Secondary Text: `#C4B5A8`
- Border: `rgba(255, 255, 255, 0.12)`

## Typography
- Headings: `Plus Jakarta Sans` (CSS stack fallback for offline/sandboxed builds)
- Brand Wordmark: `Manrope`
- Body: `Inter`
- Technical / Trace / Hash: `JetBrains Mono` / monospace

## Brand Identity
- Serving cloche + flowing steam + AI sparkle SVG (`src/app/icon.svg`, `src/components/ui/BrandMark.tsx`).
- Tagline: *"Good food. Smarter choices."*

