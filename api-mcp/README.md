# Task Handler API + MCP (T-130 sample, 14 Dec 2026)
Owner Sumon, assignee Nil, assistant Sumon.

## MCP server (works now, zero dependency)
`node server.mjs` — JSON-RPC 2.0 stdio, MCP initialize/tools/list/tools/call.
Tools: list_tickets, create_ticket, update_ticket_status, submit_ticket, poke, send_chat, list_chat.
Test: `node test.mjs` → MCP TEST PASS (see test-proof.txt).

Client config example:
```json
{"mcpServers":{"task-handler":{"command":"node","args":["/path/api-mcp/server.mjs"],"env":{"TASK_HANDLER_ID_TOKEN":"<Firebase ID token>"}}}}
```

## Auth (honest)
Firestore rules require authenticated user. MCP/API calls need a Firebase ID token
from a Google-signed-in team account (app.html login), env `TASK_HANDLER_ID_TOKEN`,
refreshed hourly. Public web apiKey alone cannot read/write. SaaS buyer phase:
per-buyer API keys + workspace isolation + email allowlist rules (next step).

## REST API
openapi.yaml maps endpoints to Firestore REST collections tickets/messages/pokes/presence.
Buyer plan: Free trial (1 workspace, 100 calls/day), Pro ৳300/mo (LifeDesk SaaS price point,
5,000 calls/day), API key per buyer, rate limit + usage log in Firestore.

## Pricing / customer note (Sumon, 14 Dec 2026)
Customer/ad-e clearly bolte hobe: voice/API usage chargeable (xxx tk), OR use your own API/key — we help in deployment freely. Kichu lukano jabe na.
