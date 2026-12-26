# Twiggy Genie — 3-Minute Live Demo Script

## Preparation (15 seconds before presenting)
- Ensure the server is running (`http://localhost:3000/`) and Neon PostgreSQL is reachable.
- Use a fresh session (or click **Experience Genie → Reset Demo**).

---

## 0:00 – 0:25 | Opening Hook & Architecture
- Open **Home** (`http://localhost:3000/`).
- Point out:
  - *"Twiggy Genie treats AI planners and merchant text as untrusted. Every safety rule lives deterministically in code."*
  - Same `/mcp` contracts power both this app and external MCP clients (Claude Desktop, Cursor, MCP Inspector).
  - Show the Swiggy/Zomato-style unified single-website UI (Obsidian Liquid Glass dark / Pearl Porcelain light).

## 0:25 – 0:55 | Scenario A & B — Budget + Allergen Intelligence
- Tap **Experience Genie → Scenario B (Dietary & Allergen Safety)**:
  - Sends: `"Find vegetarian food under ₹350. Avoid peanuts."`
  - Show the **Smart Recommendation Cards** streamed from live DB records (not parsed from prose).
  - Expand **`Why Genie chose this`** to show `VERIFIED` (price, budget check, restaurant open, diet policy), `ESTIMATED` (ETA), and `UNKNOWN` (kitchen cross-contamination honesty).
  - Click **Compare** on 2 cards to show the side-by-side comparison table.

## 0:55 – 1:35 | Scenario C — Multi-Turn Quantity Fix (`SET` vs `INCREMENT`)
- In **Ask Genie**, run:
  1. `"Find paneer biryani"`
  2. `"Add one"` (watch the **desktop Live Cart** update instantly)
  3. `"Make it two"` → point out quantity becomes **2×** (`SET 2`), **not 3×**!
  4. `"Show my bill"` → shows server-computed subtotal, delivery fee, GST, and lease lock.

## 1:35 – 2:10 | Scenario F — Secure Checkout, Payment & Live Tracking
- Open the Cart Drawer:
  - Select **UPI** (optional `name@okaxis` format validated before consuming the lease) or **Cash on Delivery**.
  - Tap **Review Bill & Proceed** → show the countdown price-lock lease.
  - Place sandbox order → lands directly on **Orders** (and inline in chat) with:
    - Real-time SSE updates every 2.5s
    - **Simulated Live Map** with pulsing moving scooter pin
    - Saved **Payment Method** badge (`UPI · Paid (Sandbox)` or `Cash on Delivery`)
  - Click **Cancel Order** → show the required **Cancellation Reason** prompt (quick chips + custom input).

## 2:10 – 2:45 | Live GenieGuard Security Lab
- Tap **Security Lab** on the Home header (or **Experience Genie → GenieGuard Lab**).
- Click **Run Security Lab** — executes **8 real assertions** in isolated ephemeral sessions:
  1. Prompt injection isolation (`raw_description` hidden, `description_fenced=true`)
  2. Allergen hard-block (`PEANUTS`)
  3. Closed restaurant rejection (`RESTAURANT_CLOSED`)
  4. Forged checkout lease rejection
  5. Stale lease invalidation after cart edit
  6. Duplicate order replay prevention (`LEASE_ALREADY_USED`)
  7. Cross-user order IDOR isolation
  8. Instruction poisoning sanitizer check

## 2:45 – 3:00 | Wrap-Up & Project Evidence
- Open **Experience Genie → Project Evidence** tab to show live DB counts, API route count, MCP tools (`8` required core / `50` total), offline eval artifacts, and honest simulated/sandbox disclosures.
- Closing line: *"Understand naturally. Decide intelligently. Order securely."*

