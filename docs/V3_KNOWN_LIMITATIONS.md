# Twiggy Genie 3.0 — Known Limitations

1. **Optional External Providers**: Gemini Vision (`GEMINI_API_KEY`), Gemini Neural Embeddings (`ENABLE_NEURAL_EMBEDDINGS=true`), Upstash Redis, Razorpay Test Mode, and Langfuse run with deterministic local/PostgreSQL fallbacks when credentials are absent.
2. **ESLint Configuration**: `npm run lint` (`next lint`) prompts interactively because `.eslintrc` has not been initialized.
3. **Browser Visual QA**: Local Chrome remote debugging was unavailable in this session (`DevToolsActivePort` absent), so UI verification relies on `tsc --noEmit`, `next build`, and component integration.
4. **Curated Recipe & Food Photo Scope**: Curated pantry recipes (4 CC0 starters) and representative food photography (12 local `.jpg` assets) are deterministic starters rather than an exhaustive culinary media library.
5. **Low-Data Forecasting**: Routine recognition (`GeniePredict`) and merchant demand (`GenieWorld`) explicitly suppress or flag low-data periods (`< 5` orders cohort threshold) rather than fabricating forecasts.

