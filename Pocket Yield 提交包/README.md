# Pocket Yield

Pocket Yield is a zero-dependency web app built for the **DeFi Mullet Hackathon #1** with a deliberate focus on **Track 3: DeFi UX Challenge**.

It wraps real **LI.FI Earn Data API** discovery plus **Composer** quotes inside a softer "savings pocket" experience:

- users choose a comfort level instead of memorizing vault jargon
- the app explains why a vault was selected in plain language
- the quote panel translates swap / bridge / deposit steps into a readable route
- wallet execution uses the Composer `transactionRequest` directly and handles ERC-20 approval when needed

## Run locally

```bash
cd F:\Temp\defi-mullet-ux
npm run dev
```

Then open `http://localhost:3000`.

## Smoke test

Before recording the demo, you can run:

```bash
npm run smoke
```

This boots the local server, verifies discovery, verifies live safe + edge quotes, and checks the portfolio endpoint.

## Optional environment variable

If LI.FI later enforces authenticated Composer quotes, set:

```bash
set LIFI_API_KEY=your_key_here
```

The server will forward it as `x-lifi-api-key` when calling `https://li.quest/v1/quote`.

## Project structure

- `server.mjs` — static file server + zero-dependency proxy for Earn/Composer
- `public/index.html` — app shell
- `public/styles.css` — mobile-first visual language
- `public/app.js` — discovery, wallet flow, approval, quote rendering, portfolio fetch

## Product angle

This build optimizes for the hackathon scoring mix:

- **API Integration**: Earn vault discovery, portfolio fetch, Composer quote, real wallet transaction path
- **Innovation**: human-language strategy cards and explanation layer over raw vault metadata
- **Product Completeness**: quote preview, approval handling, deposit execution, portfolio readback
- **Presentation**: opinionated visual design intended for a demo video and launch post
