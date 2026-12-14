"use client";

import React, { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { type AccessGroupResponse, useAccessGroups } from "@/app/(dashboard)/hooks/accessGroups/useAccessGroups";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchSelect, type SearchSelectOption } from "../shared/SearchSelect";

const modelGroupFields = {
  max_budget: z.number().optional(),
  budget_duration: z.string().optional(),
  tpm_limit: z.number().optional(),
  rpm_limit: z.number().optional(),
};
const MODEL_GROUP_BUDGET_CONFIG_SHAPE = z.object(modelGroupFields);

export const modelGroupBudgetSchema = z.record(z.string(), MODEL_GROUP_BUDGET_CONFIG_SHAPE);
export type ModelGroupBudgetConfig = z.infer<typeof MODEL_GROUP_BUDGET_CONFIG_SHAPE>;
export type ModelGroupBudgetValue = z.infer<typeof modelGroupBudgetSchema>;

interface EditorRow {
  groupId?: string;
  max_budget?: number;
  budget_duration?: string;
  tpm_limit?: number;
  rpm_limit?: number;
}

interface ModelGroupBudgetEditorProps {
  value?: ModelGroupBudgetValue;
  onChange?: (value: ModelGroupBudgetValue) => void;
}

const isSet = (value?: number): value is number => value !== undefined;

const rowsToValue = (rows: readonly EditorRow[]): ModelGroupBudgetValue =>
  Object.fromEntries(
    rows.flatMap((row) => {
      const hasLimit = isSet(row.max_budget) || isSet(row.tpm_limit) || isSet(row.rpm_limit);
      if (!row.groupId || !hasLimit) {
        return [];
      }

      const config: ModelGroupBudgetConfig = {
        ...(isSet(row.max_budget) ? { max_budget: row.max_budget } : {}),
        ...(row.budget_duration ? { budget_duration: row.budget_duration } : {}),
        ...(isSet(row.tpm_limit) ? { tpm_limit: row.tpm_limit } : {}),
        ...(isSet(row.rpm_limit) ? { rpm_limit: row.rpm_limit } : {}),
      };
      return [[row.groupId, config] as const];
    }),
  );

const valueToRows = (value?: ModelGroupBudgetValue): EditorRow[] =>
  Object.entries(value ?? {}).map(([groupId, cfg]) => ({
    groupId,
    max_budget: cfg?.max_budget,
    budget_duration: cfg?.budget_duration,
    tpm_limit: cfg?.tpm_limit,
    rpm_limit: cfg?.rpm_limit,
  }));

const ModelGroupBudgetEditor: React.FC<ModelGroupBudgetEditorProps> = ({ value, onChange }) => {
  const { t } = useTranslation();
  const durationOptions = [
    { label: t("keyTeamHelpers.modelMaxBudgetEditor.periods.daily"), value: "24h" },
    { label: t("keyTeamHelpers.modelMaxBudgetEditor.periods.weekly"), value: "7d" },
    { label: t("keyTeamHelpers.modelMaxBudgetEditor.periods.monthly"), value: "30d" },
  ];
  const { data: accessGroups, isLoading } = useAccessGroups();
  const [rows, setRows] = useState<EditorRow[]>(() => valueToRows(value));
  const lastEmitted = useRef<string>(JSON.stringify(value ?? {}));

  useEffect(() => {
    const incoming = JSON.stringify(value ?? {});
    if (incoming !== lastEmitted.current) {
      lastEmitted.current = incoming;
      setRows(valueToRows(value));
    }
  }, [value]);

  const emit = (next: EditorRow[]) => {
    setRows(next);
    const nextValue = rowsToValue(next);
    lastEmitted.current = JSON.stringify(nextValue);
    onChange?.(nextValue);
  };

  const updateRow = (index: number, patch: Partial<EditorRow>) =>
    emit(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const usedGroupIds = new Set(rows.flatMap((row) => (row.groupId ? [row.groupId] : [])));

  const groupOptions: SearchSelectOption[] = (accessGroups ?? []).map((group: AccessGroupResponse) => ({
    label: group.access_group_name,
    value: group.access_group_id,
  }));

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 && (
        <p className="text-xs text-muted-foreground">{t("keyTeamHelpers.modelGroupBudgetEditor.empty")}</p>
      )}
      {rows.map((row, index) => (
        <div
          key={`${row.groupId ?? "new"}-${index}`}
          className="grid grid-cols-1 items-center gap-2 rounded-lg border border-border p-3 lg:grid-cols-[minmax(12rem,1.4fr)_repeat(4,minmax(8rem,1fr))_auto]"
        >
          <SearchSelect
            options={groupOptions.filter((option) => option.value === row.groupId || !usedGroupIds.has(option.value))}
            value={row.groupId}
            onValueChange={(groupId) => updateRow(index, { groupId: groupId || undefined })}
            placeholder={t("keyTeamHelpers.modelGroupBudgetEditor.group")}
            emptyText={t("keyTeamHelpers.modelGroupBudgetEditor.noGroups")}
            disabled={isLoading}
          />
          <Input
            type="number"
            step={0.01}
            min={0}
            placeholder={t("keyTeamHelpers.modelGroupBudgetEditor.budget")}
            aria-label={t("keyTeamHelpers.modelGroupBudgetEditor.budgetRow", { row: index + 1 })}
            value={row.max_budget ?? ""}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const raw = e.target.value;
              updateRow(index, { max_budget: raw === "" ? undefined : Number(raw) });
            }}
          />
          <Select
            items={durationOptions}
            value={row.budget_duration ?? null}
            onValueChange={(budgetDuration: string | null) =>
              updateRow(index, { budget_duration: budgetDuration ?? undefined })
            }
          >
            <SelectTrigger
              aria-label={t("keyTeamHelpers.modelGroupBudgetEditor.durationRow", { row: index + 1 })}
              className="w-full"
            >
              <SelectValue placeholder={t("keyTeamHelpers.modelGroupBudgetEditor.window")} />
            </SelectTrigger>
            <SelectContent>
              {durationOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="number"
            step={1}
            min={0}
            placeholder={t("keyTeamHelpers.modelGroupBudgetEditor.tpm")}
            aria-label={t("keyTeamHelpers.modelGroupBudgetEditor.tpmRow", { row: index + 1 })}
            value={row.tpm_limit ?? ""}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const raw = e.target.value;
              updateRow(index, { tpm_limit: raw === "" ? undefined : Number(raw) });
            }}
          />
          <Input
            type="number"
            step={1}
            min={0}
            placeholder={t("keyTeamHelpers.modelGroupBudgetEditor.rpm")}
            aria-label={t("keyTeamHelpers.modelGroupBudgetEditor.rpmRow", { row: index + 1 })}
            value={row.rpm_limit ?? ""}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const raw = e.target.value;
              updateRow(index, { rpm_limit: raw === "" ? undefined : Number(raw) });
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("keyTeamHelpers.modelGroupBudgetEditor.remove", { row: index + 1 })}
            onClick={() => emit(rows.filter((_, rowIndex) => rowIndex !== index))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" className="w-full" onClick={() => emit([...rows, {}])}>
        <Plus />
        {t("keyTeamHelpers.modelGroupBudgetEditor.add")}
      </Button>
    </div>
  );
};

export default ModelGroupBudgetEditor;
