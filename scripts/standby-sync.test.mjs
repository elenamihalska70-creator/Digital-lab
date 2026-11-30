import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import {
  releaseIdentity,
  assertPrimary,
  repository,
} from "./release-identity.mjs";
import {
  identity,
  verifyRelease,
  bounded,
  Pending,
  githubApi,
} from "./check-main-release.mjs";
import {
  checksum,
  projectIdentity,
  deploymentIdentity,
  synchronize,
  standbySmoke,
} from "./sync-standby.mjs";
import { safeListing } from "./prepare-standby.mjs";
import { inspectArtifact } from "./check-cloudflare-release.mjs";
const sha = "a".repeat(40),
  hash = "b".repeat(64),
  id = { sha, run: "12", attempt: "1" };
const env = {
  GITHUB_REPOSITORY: repository,
  GITHUB_REF: "refs/heads/main",
  GITHUB_EVENT_NAME: "push",
  GITHUB_REF_PROTECTED: "true",
  GITHUB_SHA: sha,
  GITHUB_RUN_ID: "12",
  GITHUB_RUN_ATTEMPT: "1",
};
const marker = {
  schema: 1,
  provider: "vercel",
  repository,
  commit: sha,
  branch: "main",
  environment: "production",
};
function apiFixture(change = {}) {
  const values = {
    "/branches/main": { protected: true, commit: { sha } },
    "/actions/runs/12": {
      head_sha: sha,
      head_branch: "main",
      event: "push",
      path: ".github/workflows/cloudflare-standby.yml",
      run_attempt: 1,
    },
    "/actions/runs/12/attempts/1/jobs?per_page=100": {
      total_count: 2,
      jobs: [{ name: "verify", conclusion: "success" }],
    },
    ["/actions/workflows/pricing.yml/runs?event=push&head_sha=" +
    sha +
    "&per_page=100"]: {
      workflow_runs: [
        {
          id: 55,
          head_sha: sha,
          head_branch: "main",
          event: "push",
          status: "completed",
          conclusion: "success",
        },
      ],
    },
    ["/deployments?sha=" + sha + "&environment=Production&per_page=100"]: [
      {
        id: 6,
        sha,
        environment: "Production",
        creator: { id: 35613825, login: "vercel[bot]" },
      },
    ],
    "/deployments/6/statuses?per_page=100": [
      {
        state: "success",
        creator: { id: 35613825 },
        environment_url: "https://digital-fixture.vercel.app",
      },
    ],
    ...change,
  };
  return async (p) => {
    assert.ok(Object.hasOwn(values, p), p);
    return structuredClone(values[p]);
  };
}
test("release marker allowlists identity, excludes secrets and labels previews", () => {
  const v = {
    VERCEL: "1",
    VERCEL_ENV: "production",
    VERCEL_GIT_COMMIT_SHA: sha,
    VERCEL_GIT_COMMIT_REF: "main",
    VERCEL_GIT_REPO_OWNER: "elenamihalska70-creator",
    VERCEL_GIT_REPO_SLUG: "Digital-lab",
    SECRET: "synthetic-secret",
  };
  assert.deepEqual(releaseIdentity(v), marker);
  assert(!JSON.stringify(releaseIdentity(v)).includes("synthetic-secret"));
  assert.throws(() =>
    assertPrimary(releaseIdentity({ ...v, VERCEL_ENV: "preview" }), sha),
  );
  assert.throws(() => releaseIdentity({ ...v, VERCEL_GIT_COMMIT_SHA: "bad" }));
  assert.throws(() =>
    releaseIdentity({ ...v, VERCEL_GIT_COMMIT_REF: "feature" }),
  );
  assert.throws(() => assertPrimary(releaseIdentity({}), sha));
});
test("only protected main push is eligible", () => {
  assert.deepEqual(identity(env), id);
  for (const patch of [
    { GITHUB_EVENT_NAME: "pull_request" },
    { GITHUB_REF: "refs/heads/feature" },
    { GITHUB_REF_PROTECTED: "false" },
    { GITHUB_SHA: "short" },
    { GITHUB_REPOSITORY: "foreign/repo" },
  ])
    assert.throws(() => identity({ ...env, ...patch }));
});
test("exact release joins verify, pricing, trusted Production and public marker", async () => {
  const r = await verifyRelease(id, apiFixture(), async () => marker);
  assert.equal(r.pricingRun, 55);
  assert.equal(r.vercelDeployment, 6);
});
test("wrong SHA, stale main, failed verify and superseded attempts rejected", async () => {
  for (const patch of [
    { "/branches/main": { protected: true, commit: { sha: "c".repeat(40) } } },
    { "/actions/runs/12": { head_sha: "wrong" } },
    {
      "/actions/runs/12/attempts/1/jobs?per_page=100": {
        total_count: 1,
        jobs: [{ name: "verify", conclusion: "failure" }],
      },
    },
    {
      "/actions/runs/12": {
        head_sha: sha,
        head_branch: "main",
        event: "push",
        path: ".github/workflows/cloudflare-standby.yml",
        run_attempt: 2,
      },
    },
  ])
    await assert.rejects(
      verifyRelease(id, apiFixture(patch), async () => marker),
    );
});
test("failed exact-SHA pricing is terminal; PR checks cannot substitute", async () => {
  const key =
    "/actions/workflows/pricing.yml/runs?event=push&head_sha=" +
    sha +
    "&per_page=100";
  await assert.rejects(
    verifyRelease(
      id,
      apiFixture({
        [key]: {
          workflow_runs: [
            {
              id: 1,
              head_sha: sha,
              head_branch: "main",
              event: "push",
              status: "completed",
              conclusion: "failure",
            },
          ],
        },
      }),
      async () => marker,
    ),
    /pricing failed/,
  );
  await assert.rejects(
    verifyRelease(
      id,
      apiFixture({
        [key]: {
          workflow_runs: [
            {
              id: 1,
              head_sha: sha,
              head_branch: "main",
              event: "pull_request",
              status: "completed",
              conclusion: "success",
            },
          ],
        },
      }),
      async () => marker,
    ),
    Pending,
  );
});
test("Preview, untrusted Vercel actor and inactive Production rejected", async () => {
  await assert.rejects(
    verifyRelease(id, apiFixture(), async () => ({
      ...marker,
      environment: "preview",
    })),
  );
  const key =
    "/deployments?sha=" + sha + "&environment=Production&per_page=100";
  for (const d of [
    {
      id: 6,
      sha,
      environment: "Preview",
      creator: { id: 35613825, login: "vercel[bot]" },
    },
    {
      id: 6,
      sha,
      environment: "Production",
      creator: { id: 4, login: "someone" },
    },
  ])
    await assert.rejects(
      verifyRelease(id, apiFixture({ [key]: [d] }), async () => marker),
      Pending,
    );
  await assert.rejects(
    verifyRelease(
      id,
      apiFixture({
        "/deployments/6/statuses?per_page=100": [
          {
            state: "inactive",
            creator: { id: 35613825 },
            environment_url: "https://example.vercel.app",
          },
        ],
      }),
      async () => marker,
    ),
  );
});
test("bounded waits retry Pending only and never mask terminal errors", async () => {
  let n = 0;
  assert.equal(
    await bounded(
      async () => {
        if (++n < 3) throw new Pending("wait");
        return 7;
      },
      { attempts: 3, sleep: async () => {} },
    ),
    7,
  );
  await assert.rejects(
    bounded(
      async () => {
        throw new Pending("wait");
      },
      { attempts: 2, sleep: async () => {} },
    ),
    /expired/,
  );
  n = 0;
  await assert.rejects(
    bounded(
      async () => {
        n++;
        throw Error("failed");
      },
      { attempts: 3, sleep: async () => {} },
    ),
    /failed/,
  );
  assert.equal(n, 1);
});
test("GitHub HTTP client is read-only and does not follow credential redirects", async () => {
  const api = githubApi("synthetic", async (url, opt) => {
    assert(url.startsWith("https://api.github.com/repos/" + repository + "/"));
    assert.equal(opt.redirect, "error");
    assert.equal(opt.method, undefined);
    return { ok: true, json: async () => ({ ok: true }) };
  });
  assert.deepEqual(await api("/branches/main"), { ok: true });
  await assert.rejects(api("/../other"));
});
const project = {
  name: "digital-lab-backup",
  subdomain: "digital-lab-backup.pages.dev",
  production_branch: "production",
  canonical_deployment: { id: "root-1" },
  domains: ["existing.example"],
};
const deployment = (patch = {}) => ({
  id: "dep-1",
  created_on: "2026-11-22T10:00:00Z",
  environment: "preview",
  latest_stage: { status: "success" },
  deployment_trigger: {
    metadata: {
      branch: "standby",
      commit_hash: sha,
      commit_message: "standby:12-1:" + hash,
    },
  },
  ...patch,
});
test("project and deployment guards reject production mapping and wrong branch", () => {
  assert.equal(projectIdentity(project).root, "root-1");
  for (const p of [
    { ...project, name: "other" },
    { ...project, production_branch: "standby" },
    { ...project, production_branch: "ci-test" },
    { ...project, canonical_deployment: null },
  ])
    assert.throws(() => projectIdentity(p));
  assert.equal(deploymentIdentity(deployment(), sha).run, "12-1");
  assert.throws(() =>
    deploymentIdentity(deployment({ environment: "production" }), sha),
  );
  assert.throws(() =>
    deploymentIdentity(
      deployment({
        deployment_trigger: {
          metadata: { branch: "ci-test", commit_hash: sha },
        },
      }),
      sha,
    ),
  );
  assert.throws(() => deploymentIdentity(deployment(), "d".repeat(40)));
});
test("checksum and tar safety fail closed", () => {
  const b = Buffer.from("archive"),
    h = createHash("sha256").update(b).digest("hex");
  checksum(b, h);
  assert.throws(() => checksum(b, hash));
  safeListing("./\n./index.html\n", "drwx x\n-rw x\n");
  for (const name of ["../escape", "/absolute", "a/../b", "a\\b"])
    assert.throws(() => safeListing(name, "-rw x"));
  assert.throws(() => safeListing("link", "lrwx x"));
});
test("TEST artifact cannot enter FAILOVER upload", async () => {
  const dir = await mkdtemp(join(tmpdir(), "dl-mode-test-"));
  try {
    await writeFile(
      join(dir, "_standby-artifact.json"),
      JSON.stringify({ artifact: "TEST" }),
    );
    await assert.rejects(inspectArtifact(dir, "FAILOVER", sha, "12-1"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
function scenario(initial = [], options = {}) {
  let records = structuredClone(initial),
    writes = 0,
    releaseCalls = 0,
    root = structuredClone(project);
  const args = {
    id,
    expectedChecksum: hash,
    cf: async (suffix) =>
      suffix ? structuredClone(records) : structuredClone(root),
    release: async () => {
      releaseCalls++;
      if (options.staleAt && releaseCalls >= options.staleAt)
        throw Error("Stale main");
    },
    previous: async () => {
      if (options.newer) throw Error("Existing standby newer or divergent");
    },
    upload: async () => {
      writes++;
      records = [deployment()];
      if (options.rootChanged) root.canonical_deployment.id = "changed";
      if (options.uncertain) throw Error("lost response");
    },
    smoke: async () => {
      if (options.smokeFail) throw Error("bad smoke");
    },
    sleep: async () => {},
  };
  return { args, writes: () => writes };
}
test("integration: one verified upload, traceable result and root preserved", async () => {
  const s = scenario();
  const r = await synchronize(s.args);
  assert.equal(s.writes(), 1);
  assert.equal(r.smoke, "success");
  assert.equal(r.commit, sha);
  assert.equal(r.rootPreserved, true);
});
test("integration: duplicate healthy SHA reuses deployment without upload", async () => {
  const s = scenario([deployment()]);
  const r = await synchronize(s.args);
  assert.equal(s.writes(), 0);
  assert.equal(r.uploaded, false);
});
test("integration: stale run after approval and newer standby cannot upload", async () => {
  for (const s of [
    scenario([], { staleAt: 2 }),
    scenario([deployment()], { newer: true }),
  ]) {
    await assert.rejects(synchronize(s.args));
    assert.equal(s.writes(), 0);
  }
});
test("integration: uncertain pending deployment blocks blind duplicate", async () => {
  const s = scenario([deployment({ latest_stage: { status: "active" } })]);
  await assert.rejects(synchronize(s.args), /uncertain/);
  assert.equal(s.writes(), 0);
});
test("integration: lost upload response reconciles without second upload", async () => {
  const s = scenario([], { uncertain: true });
  const r = await synchronize(s.args);
  assert.equal(s.writes(), 1);
  assert.equal(r.smoke, "success");
});
test("integration: smoke failure reports failure; no rollback or second upload", async () => {
  const s = scenario([], { smokeFail: true });
  await assert.rejects(synchronize(s.args), /smoke/);
  assert.equal(s.writes(), 1);
});
test("integration: any root change is a critical failure", async () => {
  const s = scenario([], { rootChanged: true });
  await assert.rejects(synchronize(s.args), /CRITICAL/);
  assert.equal(s.writes(), 1);
});
function smokeFetch({ mode = "FAILOVER", badAsset = false } = {}) {
  return async (url, opt) => {
    assert(url.startsWith("https://standby.digital-lab-backup.pages.dev/"));
    assert.equal(opt.method, "GET");
    assert.ok(["manual", "error"].includes(opt.redirect));
    const u = new URL(url);
    if (u.pathname.includes("_standby-artifact"))
      return Response.json({
        artifact: mode,
        commit: sha,
        run: "12-1",
        activation:
          "Live submissions only on digitallab.studio and www.digitallab.studio",
      });
    if (u.pathname.startsWith("/api/"))
      return new Response("", { status: 410 });
    if (u.pathname.startsWith("/assets/"))
      return new Response("asset", {
        status: badAsset ? 404 : 200,
        headers: {
          "content-type": u.pathname.endsWith(".css")
            ? "text/css"
            : "application/javascript",
        },
      });
    return new Response(
      '<link rel="canonical" href="https://www.digitallab.studio/"><link href="/assets/a.css"><script src="/assets/a.js"></script>accessible en ligne',
      { headers: { "x-robots-tag": "noindex" } },
    );
  };
}
test("dedicated standby smoke checks FAILOVER, assets, legacy routes without writes", async () => {
  await standbySmoke(sha, "12-1", smokeFetch());
  await assert.rejects(
    standbySmoke(sha, "12-1", smokeFetch({ mode: "TEST" })),
    /TEST/,
  );
  await assert.rejects(
    standbySmoke(sha, "12-1", smokeFetch({ badAsset: true })),
    /HTTP/,
  );
});
test("workflow keeps privacy gate, independent opt-in, environment and exact artifacts", async () => {
  const w = await readFile(
    new URL("../.github/workflows/cloudflare-standby.yml", import.meta.url),
    "utf8",
  );
  for (const n of [
    "npm run check:privacy-date",
    "CLOUDFLARE_TEST_DEPLOY_ENABLED",
    "CLOUDFLARE_STANDBY_SYNC_ENABLED",
    "needs: verify",
    "name: cloudflare-test",
    "cancel-in-progress: false",
    "failover_sha256",
    "node --test scripts/standby-sync.test.mjs",
  ])
    assert(w.includes(n), n);
  assert(!w.includes("continue-on-error"));
  assert(!w.includes("contents: write"));
  assert(w.includes("inputs.deploy_test == true"));
});

test("late main advancement is rejected after remote verification", async () => {
  let n = 0;
  const base = apiFixture();
  await assert.rejects(
    verifyRelease(
      id,
      async (p) =>
        p === "/branches/main" && ++n > 1
          ? { commit: { sha: "f".repeat(40) } }
          : base(p),
      async () => marker,
    ),
    /Stale/,
  );
});
test("old primary marker is bounded pending, not a false success", async () => {
  await assert.rejects(
    verifyRelease(id, apiFixture(), async () => ({
      ...marker,
      commit: "f".repeat(40),
    })),
    Pending,
  );
});
test("integration: unresolved upload outcome fails after bounded reconciliation", async () => {
  const s = scenario();
  s.args.upload = async () => {
    throw Error("unknown");
  };
  await assert.rejects(synchronize(s.args), /outcome unresolved/);
});
test("integration: exact new FAILOVER archive is extracted and checked; damaged and TEST archives fail", async () => {
  const { mkdir } = await import("node:fs/promises");
  const { spawnSync } = await import("node:child_process");
  const { prepare } = await import("./prepare-standby.mjs");
  const { seoRoutes } = await import("../seo-routes.config.js");
  const root = await mkdtemp(join(tmpdir(), "dl-archive-integration-")),
    old = process.cwd();
  const make = async (mode) => {
    await mkdir(join(root, "source"), { recursive: true });
    await writeFile(
      join(root, "source/_standby-artifact.json"),
      JSON.stringify({
        artifact: mode,
        commit: sha,
        run: "12-1",
        activation:
          mode === "FAILOVER"
            ? "Live submissions only on digitallab.studio and www.digitallab.studio"
            : "No live submissions on any host",
      }),
    );
    await writeFile(
      join(root, "source/_headers"),
      "https://:project.pages.dev/*\n  X-Robots-Tag: noindex\nhttps://:version.:project.pages.dev/*\n  X-Robots-Tag: noindex",
    );
    await writeFile(join(root, "source/404.html"), "404");
    for (const route of ["/", ...seoRoutes]) {
      const dir = join(root, "source", route);
      await mkdir(dir, { recursive: true });
      await writeFile(
        join(dir, "index.html"),
        '<link href="https://www.digitallab.studio' +
          (route === "/en" ? "/en/" : route) +
          '">',
      );
    }
    await mkdir(join(root, "received-standby"), { recursive: true });
    const archive = join(root, "received-standby/FAILOVER-" + sha + ".tar.gz");
    const r = spawnSync(
      "tar",
      ["-czf", archive, "-C", join(root, "source"), "."],
      { encoding: "utf8" },
    );
    assert.equal(r.status, 0);
    return createHash("sha256")
      .update(await readFile(archive))
      .digest("hex");
  };
  try {
    const h = await make("FAILOVER");
    process.chdir(root);
    await prepare({ ...env, EXPECTED_CHECKSUM: h });
    assert(
      (
        await readFile("verified-standby/_standby-artifact.json", "utf8")
      ).includes("FAILOVER"),
    );
    await assert.rejects(
      prepare({ ...env, EXPECTED_CHECKSUM: hash }),
      /checksum/,
    );
    await rm("verified-standby", { recursive: true });
    const h2 = await make("TEST");
    await assert.rejects(prepare({ ...env, EXPECTED_CHECKSUM: h2 }));
  } finally {
    process.chdir(old);
    await rm(root, { recursive: true, force: true });
  }
});

test("manual TEST job and TEST smoke remain unchanged", async () => {
  const w = (
    await readFile(
      new URL("../.github/workflows/cloudflare-standby.yml", import.meta.url),
      "utf8",
    )
  ).replaceAll("\r\n", "\n");
  assert.equal(
    createHash("sha256")
      .update(
        w
          .slice(w.indexOf("  deploy-test:"), w.indexOf("  sync-standby:"))
          .trim(),
      )
      .digest("hex"),
    "5a42c1f2d41ef2f0ebae7732fc04fd27f5d0e56e35aaa54e9ab62092f5c75ba7",
  );
  const s = (
    await readFile(
      new URL("./check-cloudflare-release.mjs", import.meta.url),
      "utf8",
    )
  ).replaceAll("\r\n", "\n");
  assert.equal(
    createHash("sha256")
      .update(
        s
          .slice(
            s.indexOf("async function smoke(commit, run) {"),
            s.indexOf("if (process.argv[1]"),
          )
          .trim(),
      )
      .digest("hex"),
    "a105bbdab0bf4eaef7d0a5292ff7d1d3d6056252697912c769a25c11c36498fa",
  );
});

test("standby smoke follows only bounded same-origin redirects", async () => {
  const base = smokeFetch();
  await standbySmoke(sha, "12-1", async (url, opt) =>
    new URL(url).pathname === "/login"
      ? new Response(null, { status: 308, headers: { location: "/login/" } })
      : base(url, opt),
  );
  await assert.rejects(
    standbySmoke(sha, "12-1", async (url, opt) =>
      new URL(url).pathname === "/login"
        ? new Response(null, {
            status: 302,
            headers: { location: "https://www.digitallab.studio/login" },
          })
        : base(url, opt),
    ),
    /cross-origin/,
  );
  await assert.rejects(
    standbySmoke(
      sha,
      "12-1",
      async () =>
        new Response(null, { status: 302, headers: { location: "/loop" } }),
    ),
    /limit/,
  );
});

const manualEnv = { ...env, GITHUB_EVENT_NAME: "workflow_dispatch", SYNC_STANDBY: "true", EXPECTED_SHA: sha };
const manualRun = { head_sha: sha, head_branch: "main", event: "workflow_dispatch", path: ".github/workflows/cloudflare-standby.yml", run_attempt: 1 };
test("manual sync requires explicit true, exact SHA and protected main", () => {
  for (const patch of [
    { SYNC_STANDBY: undefined }, { SYNC_STANDBY: "false" }, { SYNC_STANDBY: "1" },
    { EXPECTED_SHA: undefined }, { EXPECTED_SHA: "c".repeat(40) },
    { GITHUB_REF: "refs/heads/feature" }, { GITHUB_REF_PROTECTED: "false" },
  ]) assert.throws(() => identity({ ...manualEnv, ...patch }));
});
test("authorized manual request verifies the same production release", async () => {
  const result = await verifyRelease(identity(manualEnv), apiFixture({ "/actions/runs/12": manualRun }), async () => marker);
  assert.equal(result.event, "workflow_dispatch");
  assert.equal(result.pricingRun, 55);
  assert.equal(result.vercelDeployment, 6);
  const simulation = scenario();
  simulation.args.id = identity(manualEnv);
  simulation.args.release = () => verifyRelease(simulation.args.id, apiFixture({ "/actions/runs/12": manualRun }), async () => marker);
  const synced = await synchronize(simulation.args);
  assert.equal(simulation.writes(), 1);
  assert.equal(synced.smoke, "success");
});
test("manual request rejects stale main, missing CI/pricing and unpublished SHA", async () => {
  const manualId = identity(manualEnv);
  for (const patch of [
    { "/branches/main": { protected: true, commit: { sha: "c".repeat(40) } } },
    { "/branches/main": { protected: false, commit: { sha } } },
    { "/actions/runs/12/attempts/1/jobs?per_page=100": { total_count: 0, jobs: [] } },
    { ["/actions/workflows/pricing.yml/runs?event=push&head_sha=" + sha + "&per_page=100"]: { workflow_runs: [] } },
    { ["/deployments?sha=" + sha + "&environment=Production&per_page=100"]: [] },
    { "/actions/runs/12": { ...manualRun, event: "push" } },
  ]) await assert.rejects(verifyRelease(manualId, apiFixture({ "/actions/runs/12": manualRun, ...patch }), async () => marker));
  await assert.rejects(verifyRelease(manualId, apiFixture({ "/actions/runs/12": manualRun }), async () => ({ ...marker, commit: "c".repeat(40) })), Pending);
  await assert.rejects(verifyRelease(id, apiFixture({ "/actions/runs/12": manualRun }), async () => marker));
});
test("workflow manual sync defaults off and retains independent switch and push path", async () => {
  const w = (await readFile(new URL("../.github/workflows/cloudflare-standby.yml", import.meta.url), "utf8")).replaceAll("\r\n", "\n");
  assert.match(w, /sync_standby:[\s\S]*?type: boolean\n        default: false/);
  const sync = w.slice(w.indexOf("  sync-standby:"));
  for (const guard of ["github.event_name == 'push' ||", "inputs.sync_standby == true", "inputs.expected_sha == github.sha", "github.ref_protected", "CLOUDFLARE_STANDBY_SYNC_ENABLED == 'true'", "SYNC_STANDBY: "+"${{ inputs.sync_standby }}", "EXPECTED_SHA: "+"${{ inputs.expected_sha }}"]) assert(sync.includes(guard), guard);
});


const { cloudflareApi, CloudflareReadError } = await import("./sync-standby.mjs");
const cfAccount = "1".repeat(32), cfToken = "synthetic-private-token";
const cfReply = (body, status = 400) => async () => new Response(
  typeof body === "string" ? body : JSON.stringify(body), { status });
test("Cloudflare HTTP 400 identifies each read operation and validation code", async () => {
  for (const [suffix, operation] of [["", "pages.project.read"],
    ["/deployments?env=preview&per_page=25", "pages.deployments.list"]]) {
    const cf = cloudflareApi(cfAccount, cfToken, cfReply({ success: false,
      errors: [{ code: 1001, message: "Invalid query parameters" }] }));
    await assert.rejects(cf(suffix), (e) => {
      assert(e instanceof CloudflareReadError);
      assert.equal(e.message, operation + ": HTTP 400; code=1001 message=Invalid query parameters");
      return true;
    });
  }
});
test("Cloudflare permission failures remain terminal with safe details", async () => {
  await assert.rejects(cloudflareApi(cfAccount, cfToken, cfReply({ success: false,
    errors: [{code: 10000, message: "Authentication error"}] }, 403))(""),
    /pages.project.read: HTTP 403; code=10000 message=Authentication error/);
});
test("Cloudflare malformed responses fail closed without echoing the body", async () => {
  for (const body of ["<html>private</html>", null, [], {errors: "private"},
    {errors: [null, {code: "private", message: {private: true}}]}]) {
    await assert.rejects(cloudflareApi(cfAccount, cfToken, cfReply(body))(""), e => {
      assert.match(e.message, /pages.project.read: HTTP 400/);
      assert(!e.message.includes("private")); return true;
    });
  }
  for (const body of ["not-json", {success: true}, {success: true, result: "private"}])
    await assert.rejects(cloudflareApi(cfAccount, cfToken, cfReply(body, 200))(""));
});
test("Cloudflare diagnostics suppress credentials, headers, account data and log injection", async () => {
  for (const message of [cfToken, cfAccount, "Authorization: Bearer " + cfToken,
    "Cookie: session=private", "Invalid request\n::error::private", "https://private.example/?secret=value",
    "Invalid request for account private", "Authentication error " + cfToken]) {
    await assert.rejects(cloudflareApi(cfAccount, cfToken, cfReply({ errors: [
      {code: 1000, message, headers: {Authorization: cfToken}}], private: cfToken }))(""),
      e => { assert.equal(e.message,
        "pages.project.read: HTTP 400; code=1000 message=[redacted or unavailable]"); return true; });
  }
  await assert.rejects(cloudflareApi(cfAccount, cfToken, async () => {
    throw Error(cfToken);
  })(""), /^Error: pages.project.read: Cloudflare transport failed$/);
});
test("Cloudflare successful reads retain URL, auth, redirect and history restrictions", async () => {
  const cf = cloudflareApi(cfAccount, cfToken, async (url, options) => {
    assert.equal(url, "https://api.cloudflare.com/client/v4/accounts/" + cfAccount +
      "/pages/projects/digital-lab-backup/deployments?env=preview&per_page=25&page=1");
    assert.equal(options.headers.Authorization, "Bearer " + cfToken);
    assert.equal(options.redirect, "error"); assert(options.signal);
    assert.equal(options.method, undefined);
    return new Response(JSON.stringify({success: true, result: []}));
  });
  assert.deepEqual(await cf("/deployments?env=preview&per_page=25"), []);
  await assert.rejects(cf("/unsafe"));
  await assert.rejects(cloudflareApi(cfAccount, cfToken, cfReply({success: true,
    result: [], result_info: {page: 2}}, 200))("/deployments?env=preview&per_page=25"), /pagination/);
});
test("project/list HTTP failures prevent uploads even when final integrity read fails", async () => {
  for (const failAt of [1, 2]) {
    const s = scenario(); let calls = 0;
    const primary = new CloudflareReadError("primary HTTP 400"), secondary = new CloudflareReadError("pages.project.read: HTTP 403");
    s.args.cf = async () => { calls++; if (calls === failAt) throw primary;
      if (calls > failAt) throw secondary; return project; };
    await assert.rejects(synchronize(s.args), e => {
      if (failAt === 1) assert.equal(e, primary);
      else { assert.equal(e.cause, primary); assert.deepEqual(e.errors, [primary, secondary]);
        assert.match(e.message, /primary HTTP 400; additional integrity-check failure: pages.project.read: HTTP 403/); }
      return true;
    });
    assert.equal(s.writes(), 0);
  }
});
test("both finally checks preserve smoke failure and separately retain integrity errors", async () => {
  const s = scenario([deployment()], {smokeFail: true}); const original = s.args.cf;
  let reads = 0;
  s.args.cf = async suffix => {
    if (!suffix && ++reads > 1) throw new CloudflareReadError("pages.project.read: HTTP 400");
    return original(suffix);
  };
  await assert.rejects(synchronize(s.args), e => {
    assert(e instanceof AggregateError); assert(e.errors[0] instanceof AggregateError);
    assert.match(e.message, /^Release wait expired: Standby smoke not healthy/);
    assert.equal(e.errors[0].cause.message, "Release wait expired: Standby smoke not healthy");
    assert.match(e.message, /additional integrity-check failure/); return true;
  });
  assert.equal(reads, 3); assert.equal(s.writes(), 0);
});

const listPath = "/deployments?env=preview&per_page=25";
const otherRows = (n, offset = 0) => Array.from({length: n}, (_, i) => deployment({
  id: "other-" + (offset + i), deployment_trigger: {metadata: {branch: "ci-test"}},
}));
function pagedClient(pages, {failPage, metadata} = {}) {
  const calls = [];
  const cf = cloudflareApi(cfAccount, cfToken, async (url, options) => {
    assert.equal(options.redirect, "error");
    const u = new URL(url);
    if (!u.pathname.endsWith("/deployments")) return Response.json({success: true, result: project});
    assert.equal(u.searchParams.get("per_page"), "25");
    assert.equal(u.searchParams.get("env"), "preview");
    const page = Number(u.searchParams.get("page")); calls.push(page);
    if (page === failPage) return Response.json({success: false, errors: [
      {code: 8000024, message: cfToken}]}, {status: 400});
    const result = pages[page - 1] ?? [];
    return Response.json({success: true, result, result_info: metadata ? metadata(page, result) :
      {page, per_page: 25, count: result.length}});
  });
  return {cf, calls};
}
test("pagination: HTTP 200 empty history terminates; short page requires an empty successor", async () => {
  for (const rows of [[], [deployment()]]) {
    const p = pagedClient([rows]);
    assert.deepEqual(await p.cf(listPath), rows); assert.deepEqual(p.calls, rows.length ? [1, 2] : [1]);
  }
});
test("pagination: later Standby match reuses correct identity without duplicate upload", async () => {
  const p = pagedClient([otherRows(25), [deployment()]]);
  const s = scenario(); s.args.cf = p.cf;
  const r = await synchronize(s.args);
  assert.equal(r.deployment, "dep-1"); assert.equal(r.uploaded, false);
  assert.equal(s.writes(), 0); assert.deepEqual(p.calls, [1, 2, 3]);
});
test("pagination: older pending record blocks even after healthy first-page match", async () => {
  const p = pagedClient([[deployment(), ...otherRows(24)], [deployment({
    id: "pending-old", created_on: "2026-11-21T10:00:00Z", latest_stage: {status: "active"},
  })]]);
  const s = scenario(); s.args.cf = p.cf;
  await assert.rejects(synchronize(s.args), /Pending.*uncertain/);
  assert.equal(s.writes(), 0); assert.deepEqual(p.calls, [1, 2, 3]);
});
test("pagination: malformed metadata and repeated pages fail closed without private text", async () => {
  for (const info of [{page: 2}, {per_page: 100}, {count: "private"}, {total_count: -1},
    {total_pages: "private"}, null]) {
    const p = pagedClient([[]], {metadata: () => info});
    await assert.rejects(p.cf(listPath), e => {
      assert.match(e.message, /Unexpected pagination/); assert(!e.message.includes("private")); return true;
    });
  }
  const p = pagedClient([otherRows(25), otherRows(25)]);
  await assert.rejects(p.cf(listPath), /Unexpected pagination/);
});
test("pagination: contradictory page metadata and malformed history cannot authorize upload", async () => {
  for (const p of [pagedClient([otherRows(25), []], {metadata: page => ({page: page === 2 ? 1 : page})}),
    pagedClient([[deployment({created_on: "bad"})]]),
    pagedClient([[deployment({deployment_trigger: null})]])]) {
    const s = scenario(); s.args.cf = p.cf;
    await assert.rejects(synchronize(s.args), /Unexpected pagination/); assert.equal(s.writes(), 0);
  }
});
test("pagination: ten full pages fail closed even when a matching deployment exists", async () => {
  const pages = Array.from({length: 10}, (_, i) => otherRows(25, i*25));
  pages[0][0] = deployment();
  const p = pagedClient(pages), s = scenario(); s.args.cf = p.cf;
  await assert.rejects(synchronize(s.args), /bounded lookup.*10 pages of 25/);
  assert.equal(p.calls.length, 10); assert.equal(s.writes(), 0);
});
test("pagination: HTTP 400 on a later page is terminal and redacts credentials", async () => {
  const p = pagedClient([otherRows(25)], {failPage: 2});
  const s = scenario(); s.args.cf = p.cf;
  await assert.rejects(synchronize(s.args), e => {
    assert.match(e.message, /pages.deployments.list: HTTP 400; code=8000024/);
    assert(!e.message.includes(cfToken)); assert(!e.message.includes(cfAccount)); return true;
  });
  assert.deepEqual(p.calls, [1, 2]); assert.equal(s.writes(), 0);
});
test("pagination: upload reconciles an exact later-page match once, even after lost response", async () => {
  let uploaded = false, writes = 0;
  const empty = pagedClient([[]]), after = pagedClient([otherRows(25), [deployment()]]);
  const s = scenario(); s.args.cf = suffix => (uploaded ? after.cf : empty.cf)(suffix);
  s.args.upload = async () => { writes++; uploaded = true; throw Error("lost response"); };
  const r = await synchronize(s.args);
  assert.equal(r.uploaded, true); assert.equal(writes, 1); assert.deepEqual(after.calls, [1, 2, 3]);
});
test("pagination: reconciliation read failure never retries an upload", async () => {
  let uploaded = false, writes = 0;
  const empty = pagedClient([[]]), after = pagedClient([otherRows(25)], {failPage: 2});
  const s = scenario(); s.args.cf = suffix => (uploaded ? after.cf : empty.cf)(suffix);
  s.args.upload = async () => { writes++; uploaded = true; };
  await assert.rejects(synchronize(s.args), /HTTP 400/); assert.equal(writes, 1);
});

test("pagination: 225 records plus empty page finish at page ten; malformed totals are rejected", async () => {
  const pages = Array.from({length: 9}, (_, i) => otherRows(25, i*25));
  const p = pagedClient(pages);
  assert.equal((await p.cf(listPath)).length, 225); assert.equal(p.calls.length, 10);
  for (const metadata of [() => ({total_pages: -1}), () => ({total_count: "private"})])
    await assert.rejects(pagedClient([[deployment()]], {metadata}).cf(listPath), /Unexpected pagination/);
});
test("pagination: later-page divergent history still prevents overwrite", async () => {
  const p = pagedClient([otherRows(25), [deployment()]]);
  const s = scenario([], {newer: true}); s.args.cf = p.cf;
  await assert.rejects(synchronize(s.args), /newer or divergent/); assert.equal(s.writes(), 0);
});
test("pagination: latest is chosen by date across pages, never by position", async () => {
  const old = deployment({id: "old", created_on: "2026-11-20T10:00:00Z",
    latest_stage: {status: "failure"}});
  const p = pagedClient([[old, ...otherRows(24)], [deployment()]]);
  const s = scenario(); s.args.cf = p.cf;
  assert.equal((await synchronize(s.args)).deployment, "dep-1"); assert.equal(s.writes(), 0);
});
test("pagination: later-page identity violations and ambiguous dates fail closed", async () => {
  for (const rows of [[deployment({environment: "production"})],
    [deployment(), deployment({id: "ambiguous"})]]) {
    const p = pagedClient([otherRows(25), rows]); const s = scenario(); s.args.cf = p.cf;
    await assert.rejects(synchronize(s.args), /Wrong Cloudflare environment|Ambiguous latest/);
    assert.equal(s.writes(), 0);
  }
});
test("pagination: duplicate exact upload identities are ambiguous, never selected arbitrarily", async () => {
  let uploaded = false, writes = 0;
  const empty = pagedClient([[]]), after = pagedClient([[deployment(), deployment({id: "duplicate"})]]);
  const s = scenario(); s.args.cf = suffix => (uploaded ? after.cf : empty.cf)(suffix);
  s.args.upload = async () => {writes++; uploaded = true;};
  await assert.rejects(synchronize(s.args), /Ambiguous upload outcome/); assert.equal(writes, 1);
});

test("pagination: filtered response accepts larger unfiltered total_count after empty successor", async () => {
  const p = pagedClient([[deployment()]], {metadata: (page, result) => ({
    page, per_page: 25, count: result.length, total_pages: 1, total_count: 2,
  })});
  const s = scenario(); s.args.cf = p.cf;
  const r = await synchronize(s.args);
  assert.equal(r.deployment, "dep-1"); assert.equal(s.writes(), 0);
  assert.deepEqual(p.calls, [1, 2]);
});
test("pagination: totals never stop traversal, including after a short intermediate page", async () => {
  const pending = deployment({id: "pending-later", latest_stage: {status: "active"},
    created_on: "2026-11-20T10:00:00Z"});
  const p = pagedClient([[deployment()], [pending]], {metadata: page => ({
    page, per_page: 25, count: 100, total_count: page === 1 ? 2 : 400,
    total_pages: page === 1 ? 1 : 50,
  })});
  const s = scenario(); s.args.cf = p.cf;
  await assert.rejects(synchronize(s.args), /Pending.*uncertain/);
  assert.equal(s.writes(), 0); assert.deepEqual(p.calls, [1, 2, 3]);
});
test("pagination: short tenth page still fails without an empty terminal page", async () => {
  const pages = Array.from({length: 10}, (_, i) => otherRows(i === 9 ? 1 : 25, i*25));
  const p = pagedClient(pages), s = scenario(); s.args.cf = p.cf;
  await assert.rejects(synchronize(s.args), /bounded lookup/);
  assert.equal(p.calls.length, 10); assert.equal(s.writes(), 0);
});
test("pagination: missing terminal page after upload never causes another upload", async () => {
  let uploaded = false, writes = 0;
  const empty = pagedClient([[]]);
  const pages = Array.from({length: 10}, (_, i) => otherRows(1, i));
  pages[0] = [deployment()];
  const after = pagedClient(pages), s = scenario();
  s.args.cf = suffix => (uploaded ? after.cf : empty.cf)(suffix);
  s.args.upload = async () => {writes++; uploaded = true;};
  await assert.rejects(synchronize(s.args), /bounded lookup/);
  assert.equal(writes, 1); assert.equal(after.calls.length, 10);
});
