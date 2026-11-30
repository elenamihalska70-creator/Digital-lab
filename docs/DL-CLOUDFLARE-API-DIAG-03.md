# DL-CLOUDFLARE-API-DIAG-03

Baseline: 30bb61c34adac6393bec2d51dd681f80fe8f7ed1.
Local implementation only. No provider probe or workflow execution performed.

## Findings

VERIFIED locally: the isolated script permits exactly five fixed Cloudflare GET operations,
with redirects rejected, no retries, 15-second deadlines covering headers/body,
and a 1 MiB response limit. Only operation, HTTP status, boolean success, bounded
numeric error codes, allowlisted messages and fixed outcome labels are returned.
No result payload, project configuration, account, deployment ID or private URL is logged.
Unrecognized provider messages are redacted; this intentionally limits error detail.

User-provided incident evidence: project read succeeded, deployment list returned
HTTP 400/code 8000024. This run did not independently retrieve incident logs.
UNKNOWN: cause of 8000024 and whether pagination changes the live outcome.
Cloudflare documents env=preview and numeric per_page, without a maximum on the
consulted list-deployments reference. Do not infer that per_page=100 is invalid.
https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/list/

## Future controlled run (requires separate review and authorization)

1. Review the four new files and publish/merge only through a separately authorized PR.
2. Keep CLOUDFLARE_STANDBY_SYNC_ENABLED and CLOUDFLARE_TEST_DEPLOY_ENABLED false.
3. Confirm cloudflare-test still has its protected-main restriction, environment
   approval and the existing account-scoped Cloudflare credentials. Do not change them
   merely to make this diagnostic pass. Existing Pages Edit credentials remain capable
   of writes outside this script; the GET-only restriction is enforced by reviewed code.
4. After authorization, select Cloudflare API read-only diagnostic on main, supply
   the full current main SHA as expected_sha, and approve the environment for that run.
   Checkout and remote-main checks reject a stale selected SHA before provider reads.
5. Read the one JSON summary in Actions logs. Each of the five probes runs once in
   A/B/C/D/E order even if earlier probes fail. No pagination traversal occurs.
   synchronization is always not-attempted. Any failed probe makes the process exit 1;
   a green diagnostic only means all five reads passed, never a deployment success.
6. Compare statuses/codes across default, preview, per_page=25 and per_page=100.
   A difference isolates a request variant; it does not alone establish the provider's
   internal cause. Preserve UNKNOWN findings and do not rerun standby as a side effect.

The protected environment and actual GitHub runner behavior require live review;
local tests use synthetic responses. A main advancement after the precheck is possible,
but all provider operations remain GET-only. Responses exceeding 1 MiB are marked
malformed-or-oversized-response, so large deployment histories may limit diagnostics.
