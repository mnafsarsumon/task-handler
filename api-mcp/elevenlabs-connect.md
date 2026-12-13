# ElevenLabs connect plan (checked 14 Dec 2026, no login/key used)
Sources: search results citing ElevenLabs pricing/docs checked Nov–Dec 2026:
- https://www.inskillclaude.com/articles/ai-reels-claude-code-mastery/06-voice-music-elevenlabs-mcp
- https://paywithlocus.com/guides/elevenlabs-mcp
- https://www.activepieces.com/blog/elevenlabs-mcp-server-setup-costs-and-security
- https://ampm-aiops.com/en/guides/elevenlabs-free-limits-pricing-2026/

## Facts (do not exceed)
- Free plan: 10,000 credits/month, ~10 min TTS (1 credit/char), NO commercial license,
  attribution required. Starter $6/mo first commercial plan.
- Rates cited: TTS 1 credit/char, transcription 330 credits/min, music 900/min, SFX 200/gen.
- Hosted MCP: https://api.elevenlabs.io/v1/mcp, OAuth sign-in, no API key in client;
  generations spend workspace credits. Local uvx server deprecated/archived.
- API: https://api.elevenlabs.io, header xi-api-key, key from Developers > API Keys.

## Connect route for us
1. Sumon creates API key in his ElevenLabs account, gives via Secure Vault/custom
   connector secure card — never chat. Nil sets up custom connector (elevenlabs).
2. Test plan (free credits, sample first, Sumon verdict, no publish):
   Bangla TTS 1 line, STT on Sumon 60s sample, voice clone only if plan allows
   (verify in account; free clone not confirmed — do not assume).
3. Commercial use warning: free output cannot go in published/monetized video.
   Use for test/sample only; publish voice via Cartesia/Gemini Rasalgethi until paid verdict.
