/** Lists OpenRouter's free text models, what they support, and your quota for today. Uses no quota. Run: npm run models */
import { existsSync } from "node:fs";
import { describeQuota, listFreeModels } from "./openrouter";

const models = await listFreeModels();
console.table(models.map(({ id, format, context, expires }) => ({ setting: `${id}=${format}`, context, expires })));

if (existsSync(".env")) process.loadEnvFile(".env");
const apiKey = process.env["OPENROUTER_API_KEY"];
if (apiKey) console.log(await describeQuota(apiKey));
