"""The model access group budget state auth and the spend reservation path share."""

from __future__ import annotations

from litellm.types.llms.base import LiteLLMBaseModel


class ModelAccessGroupBudget(LiteLLMBaseModel):
    """One model access group's budget, flattened out of its joined ``LiteLLM_ModelAccessGroupBudgetTable`` row.

    The linked row is flattened to its spend ceiling and rate limits for the request cache.
    ``spend`` is the DB-recorded value, which lags the live counter and is only ever a fallback for it.
    """

    access_group_name: str
    spend: float = 0.0
    max_budget: float | None = None
    rpm_limit: int | None = None
    tpm_limit: int | None = None
