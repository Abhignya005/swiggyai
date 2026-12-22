# Twiggy Genie 2.0 — UI Known Limitations

1. **Representative Food Photography**: The 12 local images in `public/images/` represent dish categories rather than 3,000 individual restaurant photographs. Images are mapped deterministically by dish name/category via `getDishImage()` and `getRestaurantImage()`.
2. **Offline / Sandboxed Font Loading**: `next/font/google` is intentionally omitted because Windows sandboxed builds cannot reach `fonts.googleapis.com`. Clean CSS font stacks (`Plus Jakarta Sans`, `Inter`, `Manrope`, `JetBrains Mono`, system UI fallbacks) are used instead.
3. **Browser-Native Speech Recognition**: Voice input uses the Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) where supported by the user's browser; unsupported browsers gracefully display a toast and keep text input active.
4. **Simulated Order Progression**: Order tracking uses real persisted `next_transition_at` timestamps and SSE updates without fabricated GPS rider coordinates or live maps.

