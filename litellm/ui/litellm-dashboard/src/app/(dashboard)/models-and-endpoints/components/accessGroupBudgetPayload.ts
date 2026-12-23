import type { ModelAccessGroupBudget } from "@/app/(dashboard)/hooks/modelAccessGroups/useModelAccessGroups";
import type { SetModelAccessGroupBudgetParams } from "@/app/(dashboard)/hooks/modelAccessGroups/useSetModelAccessGroupBudget";

export interface AccessGroupBudgetFormValues {
  max_budget?: string;
  soft_budget?: string;
  budget_duration?: string;
  rpm_limit?: string;
  tpm_limit?: string;
}

export const accessGroupBudgetFormValues = (
  budget: ModelAccessGroupBudget | null | undefined,
): Required<AccessGroupBudgetFormValues> => ({
  max_budget: budget?.max_budget != null ? String(budget.max_budget) : "",
  soft_budget: budget?.soft_budget != null ? String(budget.soft_budget) : "",
  budget_duration: budget?.budget_duration ?? "",
  rpm_limit: budget?.rpm_limit != null ? String(budget.rpm_limit) : "",
  tpm_limit: budget?.tpm_limit != null ? String(budget.tpm_limit) : "",
});

const rateLimitValue = (value: string | undefined, previous: number | null | undefined): number | null | undefined => {
  if (value) return Number(value);
  if (value === "" && previous != null) return null;
  return undefined;
};

export const buildAccessGroupBudgetBody = (
  values: AccessGroupBudgetFormValues,
  previous?: ModelAccessGroupBudget | null,
): SetModelAccessGroupBudgetParams => {
  const rpmLimit = rateLimitValue(values.rpm_limit, previous?.rpm_limit);
  const tpmLimit = rateLimitValue(values.tpm_limit, previous?.tpm_limit);
  return {
    ...(values.max_budget ? { max_budget: Number(values.max_budget) } : {}),
    ...(values.soft_budget ? { soft_budget: Number(values.soft_budget) } : {}),
    ...(values.budget_duration ? { budget_duration: values.budget_duration } : {}),
    ...(rpmLimit !== undefined ? { rpm_limit: rpmLimit } : {}),
    ...(tpmLimit !== undefined ? { tpm_limit: tpmLimit } : {}),
  };
};

export const hasAnyBudgetValue = (
  values: AccessGroupBudgetFormValues,
  previous?: ModelAccessGroupBudget | null,
): boolean => Object.keys(buildAccessGroupBudgetBody(values, previous)).length > 0;
