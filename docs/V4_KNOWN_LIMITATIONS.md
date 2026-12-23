# Twiggy Genie 4.0–5.0 — Known Limitations

1. **Optional External Services**: Gemini neural embeddings, Gemini multimodal vision, Upstash Redis, Razorpay Test Mode, and Langfuse run via deterministic local/PostgreSQL fallbacks until API keys are configured.
2. **Federated Research Prototype**: `ENABLE_FEDERATED_RESEARCH` defaults to `false`; `runFederatedClippedAvgSimulation` is an isolated synthetic research simulator with L2 clipping only.
3. **Database Hash Chain**: `integrity_verification_records` detects naive tampering at the application layer; it is not hardware-immutable WORM storage.
4. **FoodShare Pilot**: `GenieFoodShare` requires legal/food-safety review and partner onboarding before real-world surplus redistribution.
5. **Representative Food Imagery**: Local library currently contains 12 curated `.jpg` assets mapped deterministically across categories/dishes.
6. **ESLint & Browser QA**: `npm run lint` still awaits interactive `.eslintrc` initialization; live Chrome visual QA requires enabling remote debugging (`DevToolsActivePort`).
