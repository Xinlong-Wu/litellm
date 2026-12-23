# Shared group rate limit QA

The before screenshots use merge base `295d2763e37812b68430114d14558a56b5e7f18e`. The after screenshots use product commit `b9a4f3a4cc6335a359c0b144ef8cec0c60ff10b8`. Each leg used an extension compiled from that leg's source, two serving workers, a private Postgres database and dedicated Redis. No production service or credentials were used. The local upstream returns a fixed synthetic 10 input and 10 output tokens. Provider translation is not changed.

The baseline PUT rejects both rate fields with 422 and `extra_forbidden`. The new proxy stores them with 200. Two chat calls then return 200 and 429. Sending null for both limits returns 200 and restores successful serving. Browser QA signs in, opens the budget modal, saves RPM 60 and TPM 100000, and checks the real PUT response. The screenshots show the same group and browser URL, `/ui/models-and-endpoints/?tab=access-group-budgets`. A loopback TCP forwarder kept that URL stable when the owned harness selected a different free port for the after leg.

## Reproduction

Build the extension and Dashboard for each checkout first. Use the current checkout's integration harness with `PYTHONPATH` pointing first to the checkout under test and then to the current `tests` directory. Set `INTEGRATION_PROXY_ROOT` to that checkout. The before leg must use the baseline's extension, not a copy of the new extension.

Supply `DATABASE_URL` for a disposable local Postgres database, `INTEGRATION_MASTER_KEY` for a synthetic test admin key, `INTEGRATION_PROXY_URL=http://127.0.0.1:1`, and `INTEGRATION_UPSTREAM_URL` pointing to the local observation server. The parent proxy URL is not contacted by this owned-proxy flow. The harness creates and drops a private database and Redis for each leg. It requires a local Redis binary or the integration helper's `redis-cache` container. Prisma may also require `PRISMA_BINARY_PLATFORM` and `PRISMA_QUERY_ENGINE_BINARY` on the host.

Start the local observation server from the current checkout.

```sh
PYTHONPATH="$PWD/tests" python -m integration._support.upstream --port 18190
```

Set `INTEGRATION_UPSTREAM_URL=http://127.0.0.1:18190`, then run the QA driver from the current checkout, selecting that leg's built UI.

```sh
python docs/qa/model-access-group-rate-limits/live_qa.py before --ui-path "$BASELINE/litellm/ui/litellm-dashboard/out"
python docs/qa/model-access-group-rate-limits/live_qa.py after --ui-path "$PWD/litellm/ui/litellm-dashboard/out"
```

Run the legs separately. Each prints its URL and worker PIDs, then waits for Enter so browser QA can use the live service. The driver invokes `python -m integration._support.proxy --config <owned-config> --host 127.0.0.1 --num_workers 2 --timeout_worker_healthcheck 5 --use_prisma_db_push --port <allocated-port>`. Its source and [configuration](qa-config.yaml) contain the exact requests and settings. Database and Redis addresses come from the private harness environment, not hard-coded services.

With Playwright 1.61.0 and its Chromium installed, run the browser against the printed URL.

```sh
python docs/qa/model-access-group-rate-limits/browser_qa.py before --url "$QA_URL"
python docs/qa/model-access-group-rate-limits/browser_qa.py after --url "$QA_URL"
```

Observed output was `before UI has no RPM/TPM fields`, `after browser saved RPM=60 and TPM=100000 through real API`, and `clearing RPM in the browser preserved TPM=100000`. The driver asserts that missing baseline fields and the new saved values are real, without substituting network responses. Press Enter in the live driver to stop only its owned proxies and remove its private stores.

The automated HTTP contract in `tests/integration/authorization/test_access_group_budget.py` additionally checks both RPM and TPM, JSON and SSE, two independently observed worker PIDs, different keys and models, direct grants, clearing and exact provider call counts. All four cases passed. The new shared-RPM unit regression failed against the old extension because a third call was not rejected, then passed against the new extension.
