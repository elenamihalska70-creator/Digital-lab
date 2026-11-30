import { pathToFileURL } from "node:url";
const operations = Object.freeze({
  "pages.project.read": "",
  "pages.deployments.list.default": "/deployments",
  "pages.deployments.list.preview": "/deployments?env=preview",
  "pages.deployments.list.preview.25": "/deployments?env=preview&per_page=25",
  "pages.deployments.list.preview.100": "/deployments?env=preview&per_page=100",
});
export const timeoutMs = 15000;
export const maxBodyBytes = 1048576;
const safeMessages = new Set(["Authentication error", "Invalid request", "Invalid query parameters",
  "Permission denied", "Unauthorized", "Forbidden", "Invalid API token"]);
export function assertContext(env) {
  if (env.GITHUB_REPOSITORY !== "elenamihalska70-creator/Digital-lab" ||
      env.GITHUB_EVENT_NAME !== "workflow_dispatch" ||
      env.GITHUB_REF !== "refs/heads/main" || env.GITHUB_REF_PROTECTED !== "true" ||
      !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA ?? "") || env.EXPECTED_SHA !== env.GITHUB_SHA)
    throw new Error("Diagnostic requires exact protected main and manual authorization");
}
function credentials(account, token) {
  if (!/^[a-f0-9]{32}$/i.test(account ?? "") || typeof token !== "string" || !token.trim())
    throw new Error("Diagnostic credentials unavailable or invalid");
}
async function boundedJson(response) {
  if (!response.body) throw new Error();
  const reader = response.body.getReader();
  let size = 0;
  const parts = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBodyBytes) throw new Error();
      parts.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
export async function probe(operation, { account, token, fetcher = fetch }) {
  if (!Object.hasOwn(operations, operation)) throw new Error("Unsupported diagnostic operation");
  credentials(account, token);
  const result = { operation, status: null, success: false, errors: [], outcome: "transport-error" };
  const controller = new AbortController();
  let timer;
  // One deadline covers headers and body. Never retry or follow redirects.
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error()); }, timeoutMs);
  });
  try {
    await Promise.race([deadline, (async () => {
      const response = await fetcher("https://api.cloudflare.com/client/v4/accounts/" +
        account + "/pages/projects/digital-lab-backup" + operations[operation], {
        method: "GET", headers: { Authorization: "Bearer " + token },
        redirect: "error", signal: controller.signal,
      });
      result.status = response.status;
      result.outcome = "malformed-or-oversized-response";
      const body = await boundedJson(response);
      result.errors = (Array.isArray(body?.errors) ? body.errors : []).slice(0, 3).map(error => ({
        code: Number.isSafeInteger(error?.code) && error.code >= 1000 ? error.code : null,
        message: safeMessages.has(error?.message) &&
          ![account, token].some(secret => error.message.includes(secret))
          ? error.message : "[redacted or unavailable]",
      }));
      const shape = operation === "pages.project.read"
        ? body?.result !== null && typeof body?.result === "object" && !Array.isArray(body.result)
        : Array.isArray(body?.result);
      result.success = response.ok && body?.success === true && shape && result.errors.length === 0;
      result.outcome = result.success ? "success" : "api-or-response-error";
    })()]);
  } catch { /* No raw network, parsing, provider or credential errors escape. */ }
  finally { clearTimeout(timer); controller.abort(); }
  return result;
}
export async function diagnose(options) {
  credentials(options.account, options.token);
  const results = [];
  for (const operation of Object.keys(operations)) results.push(await probe(operation, options));
  return { kind: "read-only-diagnostic", synchronization: "not-attempted",
    passed: results.filter(row => row.success).length, total: results.length, results };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    assertContext(process.env);
    const summary = await diagnose({ account: process.env.CLOUDFLARE_ACCOUNT_ID,
      token: process.env.CLOUDFLARE_API_TOKEN });
    console.log(JSON.stringify(summary));
    if (summary.passed !== summary.total) process.exitCode = 1;
  } catch { console.error("Read-only diagnostic refused or unavailable; no synchronization attempted"); process.exitCode = 1; }
}
