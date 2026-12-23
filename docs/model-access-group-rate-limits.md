# Model access group rate limits

Model Management's Model Access Group Budgets panel accepts shared RPM and TPM limits as well as an amount budget. Each can be configured on its own. The proxy uses the existing budget table, so this addition needs no database migration.

A limit belongs to the model access group, not to each key or deployment. Calls from different keys to different models share a counter when that group authorized them. This follows the existing amount-budget attribution. Keys granted a model directly, through a wildcard or through `all-proxy-models` do not draw on a group merely because that model belongs to it. A call authorized by several configured groups must satisfy every matched group's limits.

The request and Token windows follow the proxy's existing rate-limit settings. TPM follows `token_rate_limit_type` and its usage accounting. Redis coordination is required to share counters across workers or replicas. Without Redis, enforcement is local to each process.

Set the limits in the panel or call the existing budget endpoint with an administrator key.

```sh
curl -X PUT "$LITELLM_URL/access_group/OpenAI/budget" \
  -H "Authorization: Bearer $LITELLM_MASTER_KEY" \
  -H "Content-Type: application/json" \
  -d '{"rpm_limit":60,"tpm_limit":100000}'
```

Omitted fields keep their current values. A JSON `null` clears an RPM or TPM limit, and zero refuses requests. Limits must be non-negative integers. For example, this removes only RPM and leaves TPM and the amount budget unchanged.

```json
{"rpm_limit":null}
```

In the form, clearing a configured RPM or TPM field removes that limit. Blank amount-budget fields still keep their current values. Clear budget removes the group's budget association, rate limits and recorded group spend together. A budget linked by `budget_id` also supplies its RPM and TPM configuration.

Exceeded limits return HTTP 429 with the existing rate-limit response headers. Group counters use their own namespace. Existing key, team, organization, project and model limits still apply independently.

Groups found only in configuration remain visible but read-only in this panel. As before, a group that also contains a database-backed deployment is writable. The limits do not grant access to models or change the permissions required to manage a group.
