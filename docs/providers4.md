# Divya Astra model connections

The built-in evidence rules work without a model. From Local Model Manager choose Ollama or a llama.cpp server implementing chat completions, then specify its loopback port. Discovery requests the installed model list on demand. It does not install runtimes or weights. Model sizes and quantization appear only when supplied. Keep the local runtime isolated from external services. Loopback addressing alone cannot guarantee what another program does with prompts.

One model per provider is stored per project. Saving replaces its configuration and rotates its ID. Choose the active model in Copilot. Switching providers is manual. Removing a model retains its execution history.

## Cloud controls

Only the server process needs credentials. Set the relevant environment variable before startup using an approved credential manager. Never paste keys into the model field. Use an account with a provider-side spending limit.

| Provider | Server credential reference | Interface |
|---|---|---|
| OpenAI | SUD_OPENAI_KEY | [Chat completions](https://platform.openai.com/docs/api-reference/chat/create) |
| Anthropic | SUD_ANTHROPIC_KEY | [Messages stream](https://platform.claude.com/docs/en/build-with-claude/streaming) |
| Gemini | SUD_GEMINI_KEY | [Streaming content generation](https://ai.google.dev/api/generate-content) |
| Compatible | SUD_COMPATIBLE_KEY | Administrator sets SUD_COMPATIBLE_URL to a trusted HTTPS base ending in the version path, without a trailing slash |
| Ollama | None | [Local chat](https://docs.ollama.com/api/chat) |
| llama.cpp | None | Loopback /v1/chat/completions |

Use standard text chat models that accept temperature and streaming. Verify model compatibility independently. Input and output prices must both be positive USD values per million tokens with a price date. The admission estimate uses UTF-8 prompt and system instruction byte lengths plus 96 framing units, and the configured maximum output. This is a heuristic, not a billing guarantee. Costs shown after execution use reported token counts when available. They exclude special pricing and provider-specific charges.

Cloud sharing starts disabled. Enable it in AI Governance Center for the selected project only. Each cloud generation requires explicit approval through the Copilot preview. The test button requests separate approval for a fixed readiness prompt without project content. Test results indicate that text was returned. They cannot verify answer quality. The system setting applies to new requests across all projects. Stop an existing response separately. The same local operator controls all projects.

## Limits and verification

Providers receive text-only messages. Retrieved content cannot invoke tools through these adapters. Copilot checks the completed JSON response and citation bounds. No automatic fallback, tool execution, provider-native schema enforcement, model embedding endpoint, GPU telemetry or cloud discovery is implemented. Local discovery and generation require a trusted server. No authentication is sent to local providers. Project policy cannot control a compromised runtime.

The process permits three simultaneous generations, imposes a total timeout including queueing, checks the context budget and limits decoded stream length. Cancelling Copilot closes the local response stream. A provider may continue billing work already accepted. Execution metadata contains provider, model, status, latency, first text timing, reported usage and estimated price. Missing values remain unknown.

Run `.venv\Scripts\python -m pytest -q backend/test_providers4.py` from the repository root. The disposable integration test injects in-memory HTTP fixtures for six adapters, checks discovery, permission denial, cross-project isolation, pricing, revocation and the system switch. Live provider compatibility and model performance remain unverified.
