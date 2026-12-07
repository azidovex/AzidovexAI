# AzidovexAI

Fast, zero-cost, open-source AI chat app with an interactive Canvas served at [`https://ai.azidovex.cyou`](https://ai.azidovex.cyou) from a **single Cloudflare Worker**.

- **Live App**: https://ai.azidovex.cyou
- **Repository**: https://github.com/azidovex/AzidovexAI
- **License**: [MIT](LICENSE)

## Architecture

- **Static UI**: [Astro](https://astro.build/) (`output: "static"`) compiled to `./dist` and served by the Worker via Cloudflare Workers Static Assets (`env.ASSETS`). Includes SEO metadata, Open Graph/Twitter tags, visible FAQ, `WebApplication` + `FAQPage` JSON-LD, `@astrojs/sitemap`, and `robots.txt`. No client frameworks, no hydration, no cookies, no `localStorage`, no analytics.
- **API**: `POST /api/chat` in [`worker/index.ts`](worker/index.ts) validates JSON input (keeps `user`/`assistant` roles only, last 12 messages, max 6,000 chars each, last message from `user`), prepends a system prompt, and streams Server-Sent Events directly from Cloudflare Workers AI (`env.AI`).
- **Model**: `@cf/meta/llama-3.2-3b-instruct` by default, configurable via `vars.AI_MODEL` in [`wrangler.jsonc`](wrangler.jsonc).

## Free Tier Limits

- **Cloudflare Workers Free**: 100,000 requests/day, 10 ms CPU time per invocation.
- **Cloudflare Workers AI Free**: 10,000 Neurons/day, automatically resets at `00:00 UTC`.
- No database, no Vectorize, no D1, no Durable Objects, no paid services, and no API keys required.

Friendly error responses are returned when limits or capacity issues occur:
- `3036` (`429`): Daily free AI allowance used up (resets `00:00 UTC`).
- `3040` (`503`): AI capacity temporarily busy.
- `5035` (`403`): Configured model requires a paid plan.

## Development & Deployment

Run commands in the project root:

```bash
npm install
npx wrangler types
npm run dev
```

Validate and build:

```bash
npm run check
npm run build
npx wrangler deploy --dry-run
```

Deploy to Cloudflare:

```bash
npm run deploy
```

To use a different free-tier Workers AI model, edit `vars.AI_MODEL` in `wrangler.jsonc` and redeploy.

## Custom Domain (`ai.azidovex.cyou`)

`wrangler.jsonc` binds the Worker directly to `ai.azidovex.cyou` using:

```jsonc
"routes": [
  {
    "pattern": "ai.azidovex.cyou",
    "custom_domain": true
  }
]
```

Cloudflare automatically creates the DNS record and provisions an SSL/TLS certificate for `https://ai.azidovex.cyou` when `azidovex.cyou` is an active zone in your Cloudflare account.

If `azidovex.cyou` is ever moved or needs to be activated on Cloudflare from scratch (Free plan):

1. Log in to the Cloudflare Dashboard and select **Add a site** (or **Onboard a domain**).
2. Enter `azidovex.cyou`, choose the **Free** plan (`$0/month`), and continue.
3. Cloudflare displays two assigned nameservers (for example, `mark.ns.cloudflare.com` and `addyson.ns.cloudflare.com`).
4. At your domain registrar, replace the existing nameservers with the two Cloudflare nameservers and wait for propagation (usually a few minutes to 24 hours).
5. Once Cloudflare shows the zone status as **Active**, run `npm run deploy` in the project root to bind `ai.azidovex.cyou` with automatic HTTPS.
