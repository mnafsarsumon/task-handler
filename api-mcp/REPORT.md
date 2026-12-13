# T-130 REPORT — own API + MCP sample (14 Dec 2026)
Deadline 01:30 alert / 02:00 hard. Assignee Nil, assistant Sumon.

## Works (proof)
- MCP server server.mjs zero-dep Node stdio JSON-RPC; `node test.mjs` initialize +
  tools/list PASS, 7 tools (test-proof.txt).
- Tools map to live Firestore collections tickets/messages/pokes (project task-handler-cdd5f,
  app https://mnafsarsumon.github.io/task-handler/app.html).
- openapi.yaml + README: REST mapping, auth, buyer rate/price plan.
- elevenlabs-connect.md: free 10k credits/mo, no commercial use, hosted MCP OAuth,
  API key route, test plan. Sources cited, no invented limits.

## Needs Sumon
1. ElevenLabs API key via secure card (only if he wants connect; free = test only).
2. MCP hosting choice for buyers: local stdio now; hosted HTTP MCP later
   (Cloud Run/Firebase Functions, needs billing decision — not done).
3. Verdict on sample before publish/push. Nothing pushed.

## Next
- ID-token helper (login once, auto-refresh) so agents use MCP without manual token.
- Per-buyer API keys + workspace isolation + allowlist rules.
- Same pattern LifeDesk (tickets/credits) + BizBondhu (chat/ledger) API/MCP.

## Customer pricing note (Sumon, 14 Dec 2026)
Ad/customer-ke clearly: chargeable (xxx tk) or use your own API/key, deployment help free.
