import argparse
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("mode", choices=("before", "after"))
parser.add_argument("--url", default="http://127.0.0.1:10001")
args = parser.parse_args()
output = Path(__file__).resolve().parent
output.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium", args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 1200})
    page.goto(f"{args.url}/ui/login", wait_until="networkidle")
    page.get_by_placeholder("Enter your username").fill("admin")
    page.get_by_placeholder("Enter your password").fill(os.environ["INTEGRATION_MASTER_KEY"])
    page.get_by_role("button", name="Login", exact=True).click()
    page.wait_for_url(lambda url: "/ui" in url and "/login" not in url)
    page.goto(f"{args.url}/ui/models-and-endpoints/?tab=access-group-budgets", wait_until="networkidle")
    page.get_by_test_id("access-group-actions-shared-rate-probe").click()
    page.get_by_test_id("access-group-action-set-budget").click()
    dialog = page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    if args.mode == "before":
        expect(dialog.get_by_label(re.compile("Requests per minute|RPM"))).to_have_count(0)
        expect(dialog.get_by_label(re.compile("Tokens per minute|TPM"))).to_have_count(0)
        dialog.locator("form").evaluate("e => e.style.outline = '3px solid red'")
        page.screenshot(path=str(output / "before.png"))
        print("before UI has no RPM/TPM fields", flush=True)
    else:
        rpm = dialog.get_by_label(re.compile("Requests per minute|RPM"))
        tpm = dialog.get_by_label(re.compile("Tokens per minute|TPM"))
        rpm.fill("60")
        tpm.fill("100000")
        rpm.evaluate("e => e.style.outline = '3px solid red'")
        tpm.evaluate("e => e.style.outline = '3px solid red'")
        page.screenshot(path=str(output / "after.png"))
        with page.expect_response(
            lambda response: (
                "/access_group/shared-rate-probe/budget" in response.url and response.request.method == "PUT"
            )
        ) as saved:
            dialog.get_by_role("button", name=re.compile("Save")).click()
        assert saved.value.status == 200, saved.value.text()
        budget = saved.value.json()["budget"]
        assert (budget["rpm_limit"], budget["tpm_limit"]) == (60, 100000), budget
        expect(dialog).not_to_be_visible()
        print("after browser saved RPM=60 and TPM=100000 through real API", flush=True)
        page.screenshot(path=str(output / "after-saved.png"))
        page.get_by_test_id("access-group-actions-shared-rate-probe").click()
        page.get_by_test_id("access-group-action-set-budget").click()
        dialog.get_by_label(re.compile("Requests per minute|RPM")).fill("")
        with page.expect_response(
            lambda response: (
                "/access_group/shared-rate-probe/budget" in response.url and response.request.method == "PUT"
            )
        ) as cleared:
            dialog.get_by_role("button", name=re.compile("Save")).click()
        assert cleared.value.status == 200, cleared.value.text()
        remaining = cleared.value.json()["budget"]
        assert (remaining["rpm_limit"], remaining["tpm_limit"]) == (None, 100000), remaining
        print("clearing RPM in the browser preserved TPM=100000", flush=True)
    browser.close()
