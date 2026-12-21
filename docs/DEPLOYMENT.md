# Deployment

| Part | Address | Host |
|---|---|---|
| Web app | https://paytriage.pages.dev | Cloudflare Pages, free plan |
| API | https://paytriage-api.onrender.com/api/health | Render, free plan |

The web app is a set of static files. The API is a container.

Checked on 21 December 2026. The menus may have changed since.

## Free limits

| Host | Limit | Effect |
|---|---|---|
| [Render](https://render.com/docs/free) | Sleeps after 15 minutes without a request and takes about a minute to wake | The first request for a model can be slow. The web app wakes the API when it opens, and the rules run in the browser, so findings appear at once. |
| Render | 750 hours a month for each workspace | Enough for one service that never sleeps |
| [Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) | 500 builds a month | Each push uses one |

Neither needs a payment method for this setup, as far as their documents say. If a sign-up page asks for a card, stop and choose another host.

## 1. The API on Render

Create a **Web Service** from the GitHub repository.

| Setting | Value |
|---|---|
| Language | Docker |
| Branch | `main` |
| Plan | Free |
| Health check path (under Advanced) | `/api/health` |

| Environment variable | Value |
|---|---|
| `OPENROUTER_API_KEY` | The key. Mark it as secret if there is a choice. |
| `OPENROUTER_MODELS` | The models, in order. Same form as in `.env.example`. |
| `WEB_ORIGINS` | The address of the web app, without a slash at the end. Fill this in after step 2. |
| `TRUSTED_PROXIES` | Leave out at first. See step 3. |

Render sets `PORT` itself. Under Settings, set **Auto-Deploy** to **After CI Checks Pass**, so a failing commit is never deployed.

## 2. The web app on Cloudflare Pages

In **Workers & Pages**, choose **Create app**, then **Continue to Pages** at the bottom of the page. Import the GitHub repository.

| Setting | Value |
|---|---|
| Framework preset | None |
| Build command | `npm run build:web` |
| Build output directory | `apps/web/dist` |
| Root directory | Leave empty |
| Environment variable `VITE_API_URL` | The Render address, without a slash at the end |

The address of the API is written into the files during the build. If it changes, build again.

Then put the Pages address into `WEB_ORIGINS` on Render. Without it, browsers block the web app's requests.

## 3. Count the proxies

The API limits requests for each visitor's address. Behind a host's proxies, every visitor seems to have the same address until `TRUSTED_PROXIES` is right. Render's documents do not give the number, so measure it:

1. On the web app, press "Ask a model to explain". Do not use the health page or an older log line, because Render's own health checks skip the proxies and log 0.
2. In Render's logs, find the newest line with `/api/explain` and note its `reqId`.
3. Find the line with `"msg":"proxies"` and the same `reqId`. Set `TRUSTED_PROXIES` to its `forwardedAddresses` value.

For this deployment the value was 3 on 22 December 2026. Measure it again if the hosting changes.

A number that is too low makes visitors share one limit. A number that is too high lets a visitor fake an address and avoid the limit. The daily cap on model calls applies in both cases.

## Check it

- The web app shows findings for a sample message.
- "Ask a model to explain" gives an answer, or says that no model answered.
- The browser console shows no errors.
