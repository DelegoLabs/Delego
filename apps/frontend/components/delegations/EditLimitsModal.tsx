"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Delegation } from "@delegolabs/types";
import { Button, Card } from "@delegolabs/ui";
import {
  validateEditLimits,
  valuesFromPolicy,
  type EditLimitsErrors,
  type EditLimitsFormValues,
  type EditLimitsPolicy,
} from "../../lib/editLimitsValidation";

export interface EditLimitsModalProps {
  isOpen: boolean;
  delegation: Delegation;
  onSave: (policy: EditLimitsPolicy) => void | Promise<unknown>;
  onCancel: () => void;
  loading?: boolean;
}

const TODAY_ISO = new Date().toISOString().split("T")[0];

export function EditLimitsModal({
  isOpen,
  delegation,
  onSave,
  onCancel,
  loading = false,
}: EditLimitsModalProps) {
  const [values, setValues] = useState<EditLimitsFormValues>(() =>
    valuesFromPolicy(delegation.policy)
  );
  const [errors, setErrors] = useState<EditLimitsErrors>({});

  useEffect(() => {
    if (isOpen) {
      setValues(valuesFromPolicy(delegation.policy));
      setErrors({});
    }
  }, [isOpen, delegation]);

  if (!isOpen) return null;

  const updateField = (field: keyof EditLimitsFormValues, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const result = validateEditLimits(values);
    setErrors(result.errors);
    if (!result.policy) return;
    await onSave(result.policy);
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-limits-modal-title"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(0, 0, 0, 0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: "1rem",
      }}
    >
      <div style={{ maxWidth: "520px", width: "100%" }}>
        <Card title="Edit Limits" ariaLabel="Edit delegation limits">
          <form
            onSubmit={handleSubmit}
            noValidate
            data-testid="edit-limits-form"
            style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
          >
            <p
              id="edit-limits-modal-title"
              style={{
                margin: 0,
                fontSize: "0.875rem",
                color: "var(--color-text-muted, #6b7280)",
              }}
            >
              Adjust spending limits, expiration, and merchant allowlist for{" "}
              <strong>{delegation.agentId}</strong>. Amounts are in XLM.
            </p>

            <div>
              <label
                htmlFor="edit-max-per-transaction"
                style={{ display: "block", marginBottom: "0.375rem", fontWeight: 600, fontSize: "0.875rem" }}
              >
                Max per Transaction (XLM) *
              </label>
              <input
                id="edit-max-per-transaction"
                data-testid="edit-max-per-transaction"
                type="text"
                inputMode="decimal"
                value={values.maxPerTransaction}
                onChange={(e) => updateField("maxPerTransaction", e.target.value)}
                aria-invalid={Boolean(errors.maxPerTransaction)}
                aria-describedby={errors.maxPerTransaction ? "edit-max-per-transaction-error" : undefined}
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "0.5rem 0.75rem",
                  border: `1px solid ${errors.maxPerTransaction ? "#dc2626" : "#d1d5db"}`,
                  borderRadius: "0.375rem",
                  fontSize: "0.875rem",
                }}
              />
              {errors.maxPerTransaction && (
                <p
                  id="edit-max-per-transaction-error"
                  role="alert"
                  style={{ color: "#dc2626", fontSize: "0.75rem", margin: "0.25rem 0 0" }}
                >
                  {errors.maxPerTransaction}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="edit-max-total"
                style={{ display: "block", marginBottom: "0.375rem", fontWeight: 600, fontSize: "0.875rem" }}
              >
                Max Total (XLM) *
              </label>
              <input
                id="edit-max-total"
                data-testid="edit-max-total"
                type="text"
                inputMode="decimal"
                value={values.maxTotal}
                onChange={(e) => updateField("maxTotal", e.target.value)}
                aria-invalid={Boolean(errors.maxTotal)}
                aria-describedby={errors.maxTotal ? "edit-max-total-error" : undefined}
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "0.5rem 0.75rem",
                  border: `1px solid ${errors.maxTotal ? "#dc2626" : "#d1d5db"}`,
                  borderRadius: "0.375rem",
                  fontSize: "0.875rem",
                }}
              />
              {errors.maxTotal && (
                <p
                  id="edit-max-total-error"
                  role="alert"
                  style={{ color: "#dc2626", fontSize: "0.75rem", margin: "0.25rem 0 0" }}
                >
                  {errors.maxTotal}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="edit-expires-at"
                style={{ display: "block", marginBottom: "0.375rem", fontWeight: 600, fontSize: "0.875rem" }}
              >
                Expires At
              </label>
              <input
                id="edit-expires-at"
                data-testid="edit-expires-at"
                type="date"
                min={TODAY_ISO}
                value={values.expiresAt}
                onChange={(e) => updateField("expiresAt", e.target.value)}
                aria-invalid={Boolean(errors.expiresAt)}
                aria-describedby={errors.expiresAt ? "edit-expires-at-error" : undefined}
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "0.5rem 0.75rem",
                  border: `1px solid ${errors.expiresAt ? "#dc2626" : "#d1d5db"}`,
                  borderRadius: "0.375rem",
                  fontSize: "0.875rem",
                }}
              />
              {errors.expiresAt && (
                <p
                  id="edit-expires-at-error"
                  role="alert"
                  style={{ color: "#dc2626", fontSize: "0.75rem", margin: "0.25rem 0 0" }}
                >
                  {errors.expiresAt}
                </p>
              )}
            </div>

            <div id="edit-merchants">
              <label
                htmlFor="edit-allowed-merchants"
                style={{ display: "block", marginBottom: "0.375rem", fontWeight: 600, fontSize: "0.875rem" }}
              >
                Allowed Merchants (comma-separated, blank for all)
              </label>
              <input
                id="edit-allowed-merchants"
                data-testid="edit-merchants"
                type="text"
                value={values.allowedMerchants}
                onChange={(e) => updateField("allowedMerchants", e.target.value)}
                placeholder="e.g. merchant-1, merchant-2"
                aria-invalid={Boolean(errors.allowedMerchants)}
                aria-describedby={errors.allowedMerchants ? "edit-merchants-error" : undefined}
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "0.5rem 0.75rem",
                  border: `1px solid ${errors.allowedMerchants ? "#dc2626" : "#d1d5db"}`,
                  borderRadius: "0.375rem",
                  fontSize: "0.875rem",
                }}
              />
              {errors.allowedMerchants && (
                <p
                  id="edit-merchants-error"
                  role="alert"
                  style={{ color: "#dc2626", fontSize: "0.75rem", margin: "0.25rem 0 0" }}
                >
                  {errors.allowedMerchants}
                </p>
              )}
            </div>

            <div
              className="form-actions"
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "0.5rem",
                marginTop: "0.5rem",
              }}
            >
              <Button
                type="button"
                variant="ghost"
                onClick={onCancel}
                disabled={loading}
                data-testid="cancel-edit-limits-btn"
              >
                Cancel
              </Button>
              <Button
                id="edit-limits"
                type="submit"
                variant="primary"
                disabled={loading}
                data-testid="save-edit-limits-btn"
              >
                {loading ? "Saving…" : "Save Limits"}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
