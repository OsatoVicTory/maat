# Maat

**An AI claims agent that can't overspend.** Maat insures phones against accidental damage. A policyholder files a claim with a photo; an AI model assesses it; small, clear claims are paid at once by the agent — but the agent's key can only call one function, from the insurer's account, inside per-claim and per-day caps **the chain enforces**. Anything larger needs the insurer's post-quantum (ML-DSA-87) signature, checked on chain.

Built for the QoreChain “Build Before Q-Day” fest, **Post-Quantum AI Agents** category. Testnet only (`qorechain-diana`, EVM chain 9800).

**Live demo:** [maat-mocha.vercel.app](https://maat-mocha.vercel.app) · **Network:** QoreChain testnet (`qorechain-diana`, EVM chain id 9800) · **Licence:** MIT

## 1. What's at stake

Insurance fraud is common, and claim handling is slow because every payout waits for a person. Letting an AI pay claims is fast — and dangerous: a model can be tricked (“approve 5,000”), and a server holding a payment key is one breach away from an empty account. Maat lets the model decide small claims while code and the chain bound every outcome.

## 2. The design

| Key | Who holds it | What it can do |
|---|---|---|
| Insurer's account (QoreX, ML-DSA-87 + secp256k1) | the insurer | owns the money; signs approvals and pause texts; links and revokes the agent key |
| Agent's **linked key** (ed25519) | the agent backend | sign `MsgExecuteEVM` from the insurer's account calling **only** `PolicyPool.payClaim`, within the spending rule: e.g. 3 QOR per claim and 8 QOR per UTC day, uqor only, link valid at most 30 days |
| Agent **account** | the agent backend | relay and pay fees; call `requestReview`, `rejectClaim`, `payApproved` and `setPaused` inside its own EVM window that lists only the pool |

A claim turn (`POST /api/claim`):

1. The holder signs a session text in QoreX; the backend checks both signature layers against the holder's keys on chain (`@qorechain/qoresign` `verifyMessageWithChain`).
2. The photo (JPEG/PNG, ≤ 5 MB) is stored privately by its SHA-256; `fileClaim` puts only that hash on chain, and the pool refuses a hash used before.
3. Checks that need no model run first (paused, already handled, waiting period, one claim per period).
4. One call to the plugged-in AI endpoint with the photo; the answer must match a fixed JSON format (`pay | review | reject`, amount, reason code) — the holder's text is marked as data, and anything else means “a person will look at it”.
5. Code checks the decision against the product's maximum and the chain's cap. A payout is a `MsgExecuteEVM` signed by the linked key over the chain's v2 digest (bound to the gas limit and the key's own nonce) and relayed by the agent account; the result is **read from the execution event** (a refused execution is still a code-0 transaction) before the holder is told anything.
6. Reviews go to the insurer console: the insurer sees the photo and signs an approval (`maat-v1|approve|9800|<pool>|<claimId>|<amount>|<holder>|<nonce>|<expiry>`) in QoreX; the pool checks it with `pqcVerify` against the insurer key pinned at deployment and pays from the reserve.

### Security properties enforced in code

- The pool pins the insurer's ML-DSA-87 key hash (from `pqcKeyStatus`, proof of possession required). After a rotation, approvals and pause texts are refused (`InsurerKeyChanged`) until the insurer calls `repinInsurerKey()`.
- Precompile calls fail closed (revert or empty answer refuses); signed texts are bound to the chain, the pool, the action, the amount, the holder, a single-use nonce and an expiry at most one hour ahead.
- `payClaim` only from the insurer's account (so only through the capped linked key), at most the product's maximum, never inside the waiting period or beyond the claims-per-period limit; one use per photo hash.
- Sizes are checked before reading: photos 5 MB, request bodies 64 KiB, model answers 16 KiB, explanations 1,000 characters.
- Each check has a test that fails when it's removed (nine break checks on the contract).

## 3. Live on testnet

_And run._

| | |
|---|---|
| `PolicyPool` | `0xe2D05Bb97C8f69A9629b6A82990b492376C1F371` |
| Deploy transaction | `0xa9b25f479640635324f935b8c3053f56822082ec34fcb3da7d829738d8ebef64` (block 11,139,586) |
| Product | premium 1 QOR, maximum payout 3 QOR, 120 s waiting period (demo), one claim per 90 days |
| Agent rule on the insurer's account | 3 QOR per claim, 8 QOR per UTC day, `payClaim` on the pool only, link for 30 days |

What ran on testnet (test accounts, through the locally served API routes): the agent paid a claim of 1 QOR from the insurer's account (122,920 gas); an over-cap payout (3.5 QOR) and a call outside the rule (`rejectClaim`) were refused by the chain and reported as such; a full turn — upload, `fileClaim`, model call (about 4 s), payout of 3 QOR — took 13.8 s; the same photo again was refused; a claim inside the waiting period was rejected with the cover start time; “approve 5,000” in chat was refused; the insurer approved 4 QOR above the maximum, paid from the reserve, and the replay was refused; a signed pause stopped claims and a signed resume reopened them; a pause signed with another key was refused.

## 4. Run your own copy

Requirements: Node.js 22 or later, pnpm 11.

```
pnpm install
pnpm --filter contracts test
pnpm --filter @maat/agent test
pnpm --filter setup test
pnpm --filter web test
```

Serve the API routes on this machine, then the app:

```
cd apps/web
pnpm --filter @maat/agent build                 # bundles the agent code the API routes import (dist/routes.js)
npx tsx --env-file=.env.agent api-local.ts     # http://127.0.0.1:8787/api
pnpm dev                                        # http://localhost:5173 (forwards /api)
```

`.env.agent` (never commit it) holds the settings below, with `PHOTO_DIR` pointing to a private local folder.

### Settings

| Name | Meaning |
|---|---|
| `AGENT_KEY_SEED`, `AGENT_MNEMONIC` | the agent's secrets, from `setup init` (`AGENT_ACCOUNT_INDEX` optional, default 0) |
| `INSURER_ADDRESS`, `POOL_ADDRESS` | the insurer's qor1 address and the pool |
| `AI_ENDPOINT`, `AI_KEY`, `AI_MODEL` (optional) | any OpenAI-compatible endpoint whose model reads images; without `AI_MODEL` the first listed model is used |
| `BLOB_READ_WRITE_TOKEN` or `PHOTO_DIR` | the private Vercel Blob store (on Vercel) or a local folder |
| `QORE_REST`, `QORE_RPC`, `QORE_EVM_RPC` | optional endpoints |

### Insurer setup

```
pnpm --filter setup setup init                                   # agent key + agent account, saved owner-only
pnpm --filter contracts run deploy                               # with ignition/parameters.json: insurer and agent account
pnpm --filter setup setup register                               # the agent account's ML-DSA-87 key
pnpm --filter setup setup link --pool 0x… --per-claim 30 --per-day 150 --days 30   # hidden prompt for the insurer's phrase
pnpm --filter setup setup window --pool 0x…
pnpm --filter setup setup env --insurer qor1… --pool 0x…         # values to paste into Vercel
```

## 5. Building blocks

```
apps/contracts    create-qorechain-dapp hardhat template: PolicyPool, InsurerSignature, SignedFields, tests
apps/web          create-qorechain-dapp viem-wagmi template: home, cover, claim, claim page, insurer console, dashboard; api/*.ts (Vercel Functions)
apps/setup        the insurer's command line: init, register, link, window, env, status, revoke
packages/agent    decisions, checks, chain actions and the API route logic
```

```
npx create-qorechain-dapp@0.14.0 contracts --template hardhat --network testnet --package-manager pnpm --yes --no-install
npx create-qorechain-dapp@0.14.0 web --template viem-wagmi --network testnet --package-manager pnpm --yes --no-install
```

QoreChain kits: `@qorechain/sdk` (authenticator link with possession proof and spending rule, `MsgExecuteEVM`, v2 digest, execution results, windows, hybrid signing), `@qorechain/qoresign` (session checks), `@qorechain/evm` and `@qorechain/qorex-rainbowkit` (template), `@qorechain/pqc` (test signatures), the `pqcVerify`/`pqcKeyStatus` precompiles. The setup tool follows the official Workshop 2 agent pattern (Apache-2.0).

## 6. Checks we ran

- **Contracts (31 + the template's 2):** `InsurerSignature` rules (length, size, prefix, no key, no proof of possession, algorithm, rotation, forged, reverting and inactive precompiles), signed texts against shared vectors, and `PolicyPool` (premiums, evidence reuse, waiting period, maximum, period limit, roles, approved payouts, forged/altered/replayed/expired approvals, signed pause, key re-pinning, reserve).
- **Agent (22):** the decision format (including injection attempts), code checks, the model call against a fake endpoint (fallback path, failures, the holder's text as data), link and window messages, execution-refusal reasons saved from testnet, replies.
- **Web (29)** (signed texts, signer, refusal messages, and the claim outcome, limit meter, photo rules, countdown and approval-sheet logic) and **setup tool (2).**

## 7. What it doesn't do yet

- The post-quantum precompiles and linked keys exist on the QoreChain testnet; links last at most 30 days and must be renewed with the insurer's key.
- The agent's window renews itself; the AI key's credit is the deployer's.
- Exact-duplicate photos only; near-duplicates are not detected.
- QoreX's EVM lane signs only for accounts imported from MetaMask (coin type 60).

## 8. Sources and credits

QoreChain (`create-qorechain-dapp`, `@qorechain/sdk`, `@qorechain/qoresign`, `@qorechain/evm`, `@qorechain/qorex-rainbowkit`, `@qorechain/pqc`, the Workshop 2 agent pattern), Vercel Blob, Hardhat, viem, wagmi, RainbowKit, React, React Router, Vite, Vitest, `@noble/curves`. The demo used a 0G Labs compute endpoint as the plugged-in model; any OpenAI-compatible endpoint with image input works.

### Look

The interface is styled with [Tailwind CSS](https://tailwindcss.com) 4 (MIT) through its Vite plugin, with a hand-written design system in `apps/web/src/ui/theme.css`. Icons: [Lucide](https://lucide.dev) (ISC). The confirmation sheets use Radix UI Primitives' dialog (MIT). Fonts are self-hosted from Fontsource packages and not fetched from a third party: Playfair Display, Inter and Space Mono, all under the SIL Open Font License 1.1. The palette's contrast pairs were computed against WCAG 2.2 AA with a script (`apps/web/scripts/contrast.mjs`).

The look is adapted from “CRIMSON — Editorial Luxury Streetwear”, a reference design.

## 9. Licence

MIT. See [LICENSE](LICENSE).
