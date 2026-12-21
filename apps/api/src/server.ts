import { OpenRouterClient } from "@paytriage/explain";
import { buildApp } from "./app";
import { readConfig } from "./config";
import { DailyBudget } from "./daily-budget";

const config = readConfig(process.env);
const app = await buildApp({
  client: config.apiKey ? new OpenRouterClient({ apiKey: config.apiKey }) : undefined,
  models: config.models,
  budget: new DailyBudget(config.dailyModelCalls),
  webOrigins: config.webOrigins,
  trustedProxies: config.trustedProxies,
  logger: true,
});

if (!config.apiKey || config.models.length === 0) {
  app.log.warn("No OpenRouter key or models set. Explanations will use the fixed text.");
}

// Lets requests in progress finish when the host stops the service.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void app.close().then(() => process.exit(0)));
}
await app.listen({ port: config.port, host: config.host });
