# Twiggy Genie 2.0 — Glassmorphism Guide

## Surface Hierarchy
1. **`.glass-nav`**: Floating frosted top and mobile bottom navigation bars (`backdrop-filter: blur(20px) saturate(160%)`).
2. **`.glass-panel`**: Standard translucent containers for cards, chat panels, and analytics sections.
3. **`.glass-premium`**: High-emphasis hero composer and modal shells with subtle inset specular highlight (`inset 0 1px 0 rgba(255,255,255,0.8)`).
4. **`.glass-dark`**: Restrained dark frosted panels for GenieGuard security events and Live Tool & Guardrail Trace.
5. **`.surface-readable`**: Higher-opacity readable surface used for dense tables, checkout billing totals, allergen warnings, and interactive form rows.

## Accessibility & Performance Rules
- `@supports not (backdrop-filter: blur(1px))` provides solid high-contrast fallbacks.
- `@media (max-width: 767px)` reduces blur radius (`12px`) to preserve mobile scrolling performance.
- `@media (prefers-reduced-motion: reduce)` disables decorative floating/sparkle animations.
- Critical allergen warnings (`AllergenWarning`) and checkout totals are always rendered on high-opacity surfaces, never translucent overlays.

