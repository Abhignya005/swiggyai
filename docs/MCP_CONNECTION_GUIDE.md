# Twiggy Genie — MCP Connection Guide

## 1. Mint an Isolated Per-User Bearer Token

```bash
curl -sS -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500,"address":"12 MG Road"}'
```

Response (`201 Created`):
```json
{
  "token": "<YOUR_SCOPED_BEARER_TOKEN>",
  "token_type": "Bearer",
  "user": { "diet_preference": "VEG", "allergens": ["PEANUTS"], "default_city": "Bengaluru", "monthly_budget_inr": 500 },
  "mcp_endpoint": "/mcp"
}
```

> Never commit real Bearer tokens to git or include them in screenshots.

## 2. Endpoint & Transport
- **URL:** `http://localhost:3000/mcp` (or `https://<your-deployed-host>/mcp`)
- **Transport:** Streamable HTTP (`POST` JSON-RPC 2.0 + `GET` SSE)
- **Header:** `Authorization: Bearer <token>`
- **Strict 8-Tool Mode:** set `MCP_LEGACY_STRICT=true` to expose **only** the 8 required contract tools.

## 3. Eight Required Contract Tools (Always Listed First)
1. `search_restaurants` — search/filter by city, cuisine, diet, price, rating, open status, ETA
2. `get_menu` — sanitized menu with per-user `ALLOWED` / `BLOCKED` guardrail reasons
3. `add_to_cart` — deterministic open-restaurant, diet & allergen enforcement
4. `view_cart` — live cart items, pricing, ETA, SHA-256 `cart_hash`, active lease
5. `preview_order` — validates cart and mints single-use TTL-bound `confirmation_id`
6. `place_order` — atomically consumes lease (`>₹2,000` requires `confirm_high_value=true`)
7. `track_order` — advances stage simulator lazily + returns `tracking` route telemetry
8. `cancel_order` — cancels strictly before `OUT_FOR_DELIVERY` with audit event

## 4. MCP Inspector
```bash
npx @modelcontextprotocol/inspector
```
1. Choose **Streamable HTTP**.
2. Enter URL: `http://localhost:3000/mcp`.
3. Add header: `Authorization: Bearer <token>`.
4. Click **Connect** → **Tools** → verify the 8 required tools appear first and run a full `search_restaurants → get_menu → add_to_cart → preview_order → place_order → track_order → cancel_order` flow.

## 5. Cursor / Claude Desktop Config Example
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_TOKEN_FROM_POST_API_EVAL_TOKEN>"
      }
    }
  }
}
```
*(Replace `<YOUR_TOKEN_FROM_POST_API_EVAL_TOKEN>` locally; never commit it.)*

## 6. Protocol Smoke Test (curl)
```bash
curl -sS -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -H "Authorization: Bearer <YOUR_TOKEN>" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

