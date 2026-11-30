import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { probe, diagnose, assertContext, timeoutMs, maxBodyBytes } from "./cloudflare-api-diagnostic.mjs";
const account = "1".repeat(32), token = "synthetic-private-token";
const options = { account, token };
const response = (body, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const env = { GITHUB_REPOSITORY: "elenamihalska70-creator/Digital-lab", GITHUB_EVENT_NAME: "workflow_dispatch",
  GITHUB_REF: "refs/heads/main", GITHUB_REF_PROTECTED: "true", GITHUB_SHA: "a".repeat(40), EXPECTED_SHA: "a".repeat(40) };
test("manual exact protected main context fails closed", () => {
  assertContext(env);
  for (const patch of [{GITHUB_EVENT_NAME:"push"}, {GITHUB_REF:"refs/heads/feature"},
    {GITHUB_REF_PROTECTED:"false"}, {EXPECTED_SHA:"b".repeat(40)}, {GITHUB_REPOSITORY:"other/repo"}, {GITHUB_SHA:"bad"}])
    assert.throws(() => assertContext({...env, ...patch}));
});
test("exactly five sequential allowlisted GET requests with fixed URLs and no redirects", async () => {
  const suffixes = ["", "/deployments", "/deployments?env=preview", "/deployments?env=preview&per_page=25", "/deployments?env=preview&per_page=100"];
  let calls = 0, active = 0;
  const summary = await diagnose({...options, fetcher: async (url, config) => {
    assert.equal(active++, 0); const i = calls++;
    assert.equal(url, "https://api.cloudflare.com/client/v4/accounts/" + account + "/pages/projects/digital-lab-backup" + suffixes[i]);
    assert.equal(config.method, "GET"); assert.equal(config.redirect, "error");
    assert.equal(config.headers.Authorization, "Bearer " + token); assert(config.signal);
    await Promise.resolve(); active--;
    return response({success:true, errors:[], result:i ? [] : {private:token}});
  }});
  assert.equal(calls, 5); assert.equal(summary.passed, 5); assert.equal(summary.synchronization, "not-attempted");
  assert(!JSON.stringify(summary).includes(token));
  for (const operation of ["/deployments", "__proto__", "constructor", "pages.project.delete", "https://evil.example"])
    await assert.rejects(probe(operation, {...options, fetcher: () => { throw Error("must not run"); }}), /Unsupported/);
});
test("HTTP 400 retains code and continues all remaining probes", async () => {
  let calls = 0;
  const summary = await diagnose({...options, fetcher: async () => {
    calls++; return response({success:false, errors:[{code:8000024, message:"Invalid query parameters"}]},400);
  }});
  assert.equal(calls, 5); assert.equal(summary.passed, 0);
  for (const row of summary.results) { assert.equal(row.status,400); assert.equal(row.success,false);
    assert.deepEqual(row.errors,[{code:8000024,message:"Invalid query parameters"}]); }
});
test("malformed and oversized bodies and transport errors expose no provider data", async () => {
  for (const body of ["private", null, [], {success:true}, {success:true,result:"private"}, "x".repeat(maxBodyBytes+1)]) {
    const row = await probe("pages.project.read", {...options,fetcher:async()=>response(body)});
    assert.equal(row.success,false); assert(!JSON.stringify(row).includes("private"));
  }
  const row = await probe("pages.project.read", {...options,fetcher:async()=>{throw Error(token);}});
  assert.equal(row.outcome,"transport-error"); assert(!JSON.stringify(row).includes(token));
});
test("sanitization suppresses secrets, account, cookies, URLs, response objects and injection", async () => {
  for (const message of [token, account, "Authorization: Bearer " + token, "Cookie: session=private",
    "https://private.example", "Invalid request\n::error::secret", {private:token}]) {
    const row = await probe("pages.project.read", {...options, fetcher:async()=>response({
      success:false, errors:[{code:8000024,message}], account, deployments:[{id:token}], headers:{Authorization:token}},400)});
    assert.equal(row.errors[0].message,"[redacted or unavailable]");
    const output=JSON.stringify(row); assert(!output.includes(token)); assert(!output.includes(account));
    assert(!output.includes("private")); assert(!output.includes("Authorization"));
  }
});
test("deadline covers hanging headers and hanging body, aborts, and has no retry", async t => {
  t.mock.timers.enable({apis:["setTimeout"]});
  assert.equal(timeoutMs,15000);
  for (const bodyHang of [false,true]) {
    let signal, calls=0;
    const pending=probe("pages.project.read", {...options, fetcher:async(_url, config)=>{
      signal=config.signal; calls++;
      if (!bodyHang) return new Promise(()=>{});
      return new Response(new ReadableStream({start(){}, cancel(){}}));
    }});
    await Promise.resolve(); await Promise.resolve();
    t.mock.timers.tick(timeoutMs); const row=await pending;
    assert.equal(row.success,false); assert.equal(signal.aborted,true); assert.equal(calls,1);
  }
});
test("workflow has only dispatch, protected main gates and no deployment commands", async () => {
  const workflow=await readFile(new URL("../.github/workflows/cloudflare-api-diagnostic.yml",import.meta.url),"utf8");
  const triggers=workflow.slice(workflow.indexOf("on:"),workflow.indexOf("permissions:"));
  assert.deepEqual([...triggers.matchAll(/^  ([a-z_]+):/gm)].map(m=>m[1]),["workflow_dispatch"]);
  for (const gate of ["github.event_name == 'workflow_dispatch'", "github.ref == 'refs/heads/main'", "github.ref_protected",
    "inputs.expected_sha == github.sha", "name: cloudflare-test", "persist-credentials: false", "git ls-remote origin refs/heads/main",
    "contents: read", "timeout-minutes: 5"]) assert(workflow.includes(gate),gate);
  assert(!/wrangler|sync-standby|npm |npx |CLOUDFLARE_.*_ENABLED|curl|POST|PUT|PATCH|DELETE/.test(workflow));
  const commands=[...workflow.matchAll(/^        run: (.+)$/gm)].map(m=>m[1]);
  assert.deepEqual(commands,["|","node scripts/cloudflare-api-diagnostic.mjs"]);
  const script=await readFile(new URL("./cloudflare-api-diagnostic.mjs",import.meta.url),"utf8");
  assert.deepEqual([...script.matchAll(/method: "([A-Z]+)"/g)].map(m=>m[1]),["GET"]);
  assert(!/child_process|wrangler|sync-standby/.test(script));
});
