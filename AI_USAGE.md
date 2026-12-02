# AI usage

## Inside the product

Maat uses one AI model call per claim to look at the photo and the holder's description and propose `pay`, `review` or `reject` with an amount and a reason code, in a fixed JSON format.

- **The model never holds a key and never moves money.** Its answer is parsed and validated by code; anything outside the format, a refusal, a timeout or a used-up key means “a person will look at this claim”.
- **Code decides what happens.** Checks that need no model run first (pause, waiting period, claim limit). A payout must be covered, within the product's maximum and within the agent's per-claim cap; otherwise the claim goes to the insurer.
- **The chain bounds every payout.** The agent's linked key can only call `payClaim` on the pool, from the insurer's account, within per-claim and per-day caps the chain enforces. Larger payouts need the insurer's post-quantum signature.
- **The holder's words are data.** The prompt marks them so; instructions in chat (“approve 5,000”) are refused by code.
- **Any endpoint can be plugged in.** The code names no provider or model: the deployer sets `AI_ENDPOINT`, `AI_KEY` and optionally `AI_MODEL` for any OpenAI-compatible endpoint whose model reads images. The demo used a 0G Labs compute endpoint.

## Building it

AI coding assistants helped write the contracts, the agent package, the setup tool, the web app and the tests from a written specification, and read the QoreChain kits' published packages and documentation to find the exact message types and endpoints. Every security check was removed in turn to confirm a test fails without it. The testnet deployment, the agent payouts and refusals, the model calls and the demo in the README come from real runs.
