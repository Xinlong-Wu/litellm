import argparse
import json
import os
from pathlib import Path

from integration._support.client import eventually, gateway_from_environment
from integration._support.process import OwnedState, owned_proxy_process
from integration._support.wire import wire_server
from integration.authorization.test_access_group_budget import _billed

parser = argparse.ArgumentParser()
parser.add_argument("mode", choices=("before", "after"))
parser.add_argument("--ui-path", required=True)
parser.add_argument("--results", default="test-results/access-group-rate-limits")
args = parser.parse_args()
root = Path(__file__).resolve().parent
directory = Path(args.results) / args.mode
directory.mkdir(parents=True, exist_ok=True)
with (
    gateway_from_environment() as parent,
    owned_proxy_process(
        parent,
        directory,
        {
            "LITELLM_TPM_TOKEN_RESERVATION_ENABLED": "false",
            "LITELLM_UI_PATH": args.ui_path,
            "UI_USERNAME": "admin",
            "UI_PASSWORD": os.environ["INTEGRATION_MASTER_KEY"],
        },
        config=root / "qa-config.yaml",
        workers=2,
        state=OwnedState.PRIVATE,
    ) as owned,
    wire_server(_billed) as wire,
    owned.gateway.scenario() as scenario,
):
    gateway = owned.gateway
    name = "shared-rate-probe"
    model = scenario.model(
        model="openai/group-budget-probe",
        api_base=f"{wire.url}/v1",
        model_info={"id": "qa-deployment", "access_groups": [name]},
        input_cost_per_token=0.000001,
        output_cost_per_token=0.00001,
    )
    key = scenario.key(models=[name])
    path = f"/access_group/{name}/budget"
    result = gateway.request("PUT", path, {"rpm_limit": 1, "tpm_limit": 1000})
    print("PUT", path, result.status_code, result.text, flush=True)
    assert result.status_code == (422 if args.mode == "before" else 200), result.text
    if args.mode == "after":

        def chat():
            return gateway.request(
                "POST",
                "/v1/chat/completions",
                {"model": model, "messages": [{"role": "user", "content": "group rate probe"}], "max_tokens": 1},
                key=key,
            )

        first = chat()
        second = chat()
        print("POST /v1/chat/completions", first.status_code, second.status_code, flush=True)
        assert (first.status_code, second.status_code) == (200, 429), (first.text, second.text)
        cleared = gateway.request("PUT", path, {"rpm_limit": None, "tpm_limit": None})
        assert cleared.status_code == 200, cleared.text
        restored = eventually(chat, lambda response: response.status_code == 200)
        print("PUT clear", cleared.status_code, "POST restored", restored.status_code, flush=True)
    print(
        "READY", json.dumps({"url": str(gateway.client.base_url), "workers": sorted(owned.worker_pids())}), flush=True
    )
    input("Press Enter after browser QA to stop these owned proxies.\n")
