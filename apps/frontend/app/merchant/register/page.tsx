"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
// `base` subpath only: the root barrel would pull the entire Soroban
// contract/rpc surface into this route's initial bundle.
import { StrKey } from "@stellar/stellar-sdk/base";
import { Stepper } from "@delegolabs/ui";
import { useWallet } from "../../../hooks/useWallet";
import { useNetwork } from "../../../hooks/useNetwork";
import { resolveProofHashExplorerUrl, truncateHash } from "../../../lib/proofAttachments";
import { CopyButton } from "../../../components/wallet/CopyButton";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import {
  MERCHANT_CATEGORIES,
  clearOnboardingState,
  isValidContactEmail,
  loadOnboardingState,
  registerMerchant,
  importMerchantCatalog,
  saveOnboardingState,
  validateStorePayoutAddress,
  type MerchantOnboardingData,
  type MerchantRegistrationForm,
  type OnboardingStep,
} from "../../../lib/merchantRegistration";
import {
  parseCatalogCsv,
  readCatalogCsvFile,
  CATALOG_CSV_HEADER,
  type CatalogImportRow,
  type CatalogRowError,
} from "../../../lib/catalogCsv";
import {
  encryptKycDocument,
  uploadKycDocument,
  pollKycVerificationStatus,
  type KycDocumentType,
  type KycVerificationStatus,
} from "../../../lib/kycUpload";
import {
  WALLET_CANCELLED_MESSAGE,
  WalletActionError,
  classifyWalletError,
  isUserDeclined,
} from "../../../services/wallet";

const STEPS: { id: OnboardingStep; label: string }[] = [
  { id: "store_details", label: "Store info" },
  { id: "payout_address", label: "Payout" },
  { id: "contract_binding", label: "Verify wallet" },
  { id: "verification", label: "Register" },
  { id: "complete", label: "Complete" },
];

const KYC_DOCUMENT_TYPES: { value: KycDocumentType; label: string }[] = [
  { value: "passport", label: "Passport" },
  { value: "id_card", label: "Identity card" },
  { value: "business_license", label: "Business license" },
];

const MAX_KYC_FILE_BYTES = 10 * 1024 * 1024;

const EMPTY_FORM: MerchantRegistrationForm = {
  storeName: "",
  storeSlug: "",
  description: "",
  contactEmail: "",
  stellarPayoutAddress: "",
  category: "",
  websiteUrl: "",
  payoutAddress: "",
  domainName: "",
  isDomainVerified: false,
  acceptedCurrencies: [],
};

function formFromDraft(draft: MerchantOnboardingData): MerchantRegistrationForm {
  return {
    ...EMPTY_FORM,
    storeName: draft.storeName ?? "",
    storeSlug: draft.storeSlug ?? "",
    description: draft.description ?? "",
    contactEmail: draft.contactEmail ?? "",
    stellarPayoutAddress: draft.stellarPayoutAddress ?? draft.payoutAddress ?? "",
    payoutAddress: draft.payoutAddress ?? "",
    category: draft.category ?? "",
    websiteUrl: draft.websiteUrl ?? "",
    domainName: draft.domainName ?? "",
    isDomainVerified: draft.isDomainVerified ?? false,
    acceptedCurrencies: draft.acceptedCurrencies ?? [],
  };
}

function toOnboardingDraft(form: MerchantRegistrationForm): MerchantOnboardingData {
  return {
    storeName: form.storeName,
    storeSlug: form.storeSlug,
    description: form.description,
    contactEmail: form.contactEmail,
    payoutAddress: form.payoutAddress ?? "",
    domainName: form.domainName ?? "",
    isDomainVerified: form.isDomainVerified ?? false,
    acceptedCurrencies: form.acceptedCurrencies ?? [],
    category: form.category,
    websiteUrl: form.websiteUrl,
    stellarPayoutAddress: form.stellarPayoutAddress,
  };
}

function hasDraftContent(form: MerchantRegistrationForm): boolean {
  return Boolean(
    form.storeName.trim() ||
      form.storeSlug.trim() ||
      form.description.trim() ||
      form.contactEmail.trim() ||
      form.stellarPayoutAddress.trim() ||
      form.category.trim() ||
      form.websiteUrl.trim() ||
      (form.payoutAddress ?? "").trim() ||
      (form.domainName ?? "").trim() ||
      form.isDomainVerified ||
      (form.acceptedCurrencies?.length ?? 0) > 0
  );
}

export default function MerchantRegisterPage() {
  const t = useTranslations("merchantRegister");
  const tCommon = useTranslations("common");
  const { address, isConnected, connect } = useWallet();
  const { network } = useNetwork();
  const [stepIndex, setStepIndex] = useState(0);
  const [form, setForm] = useState<MerchantRegistrationForm>(EMPTY_FORM);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof MerchantRegistrationForm, string>>>({});
  const [validatingAddress, setValidatingAddress] = useState(false);
  const [walletProof, setWalletProof] = useState<{ signerAddress: string; signedMessage: string } | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [transactionHash, setTransactionHash] = useState<string | null>(null);

  // Catalog import state (optional step between store_details and payout_address)
  const [catalogRows, setCatalogRows] = useState<CatalogImportRow[] | null>(null);
  const [catalogFileName, setCatalogFileName] = useState<string | null>(null);
  const [catalogRowErrors, setCatalogRowErrors] = useState<CatalogRowError[]>([]);
  const [catalogParseError, setCatalogParseError] = useState<string | null>(null);
  const [catalogImporting, setCatalogImporting] = useState(false);
  const [catalogImportError, setCatalogImportError] = useState<string | null>(null);
  const [catalogImportedCount, setCatalogImportedCount] = useState<number | null>(null);

  // KYC uploader state
  const [kycDocumentType, setKycDocumentType] = useState<KycDocumentType>("passport");
  const [kycFile, setKycFile] = useState<File | null>(null);
  const [kycError, setKycError] = useState<string | null>(null);
  const [kycUploading, setKycUploading] = useState(false);
  const [kycProgress, setKycProgress] = useState(0);
  const [kycUploadId, setKycUploadId] = useState<string | null>(null);
  const [kycStatus, setKycStatus] = useState<KycVerificationStatus | null>(null);
  const [kycPollingError, setKycPollingError] = useState<string | null>(null);
  const kycPollAbortRef = useRef<AbortController | null>(null);

  const step = STEPS[stepIndex].id;

  useEffect(() => {
    const draft = loadOnboardingState();
    if (draft) {
      setForm(formFromDraft(draft));
      setDraftSaved(true);
    }
    setDraftHydrated(true);
  }, []);

  useEffect(() => {
    if (!draftHydrated || step === "complete") return;
    if (!hasDraftContent(form)) {
      if (draftSaved) {
        clearOnboardingState();
        setDraftSaved(false);
      }
      return;
    }
    saveOnboardingState(toOnboardingDraft(form));
    setDraftSaved(true);
  }, [form, draftHydrated, draftSaved, step]);

  function handleResetForm() {
    kycPollAbortRef.current?.abort();
    kycPollAbortRef.current = null;
    clearOnboardingState();
    setForm(EMPTY_FORM);
    setFormErrors({});
    setStepIndex(0);
    setValidatingAddress(false);
    setWalletProof(null);
    setVerifyError(null);
    setVerifyNotice(null);
    setVerifying(false);
    setRegistering(false);
    setRegisterError(null);
    setTransactionHash(null);
    setCatalogRows(null);
    setCatalogFileName(null);
    setCatalogRowErrors([]);
    setCatalogParseError(null);
    setCatalogImporting(false);
    setCatalogImportError(null);
    setCatalogImportedCount(null);
    setKycDocumentType("passport");
    setKycFile(null);
    setKycError(null);
    setKycUploading(false);
    setKycProgress(0);
    setKycUploadId(null);
    setKycStatus(null);
    setKycPollingError(null);
    setDraftSaved(false);
    setResetConfirmOpen(false);
  }

  function validateStoreInfoFormat(): boolean {
    const errors: typeof formErrors = {};
    if (!form.storeName.trim()) errors.storeName = "Store name is required.";
    if (!form.description.trim()) errors.description = "Description is required.";
    if (!isValidContactEmail(form.contactEmail)) errors.contactEmail = "Enter a valid email address.";
    if (!form.payoutAddress || !StrKey.isValidEd25519PublicKey(form.payoutAddress.trim())) {
      errors.payoutAddress = "Enter a valid Stellar public key (starts with G).";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleStoreInfoNext() {
    if (!validateStoreInfoFormat()) return;
    setValidatingAddress(true);
    try {
      const payoutAddress = form.payoutAddress ?? "";
      const result = await validateStorePayoutAddress(payoutAddress, network);
      if (!result.valid) {
        setFormErrors((prev) => ({ ...prev, payoutAddress: result.error }));
        return;
      }
      setStepIndex(2);
    } finally {
      setValidatingAddress(false);
    }
  }

  async function handleCatalogFileChange(file: File | null) {
    setCatalogParseError(null);
    setCatalogRowErrors([]);
    if (!file) {
      setCatalogFileName(null);
      setCatalogRows(null);
      return;
    }
    setCatalogFileName(file.name);
    try {
      const text = await readCatalogCsvFile(file);
      const { rows, errors } = parseCatalogCsv(text);
      setCatalogRowErrors(errors);
      setCatalogRows(rows.length > 0 ? rows : null);
      if (rows.length === 0 && errors.length === 0) {
        setCatalogParseError("The file has no product rows.");
      }
    } catch (err) {
      setCatalogParseError(err instanceof Error ? err.message : "Couldn't read that file.");
    }
  }

  function handleCatalogSkip() {
    setCatalogRows(null);
    setCatalogFileName(null);
    setCatalogRowErrors([]);
    setCatalogParseError(null);
    setStepIndex(2);
  }

  async function handleVerifyWallet() {
    setVerifyError(null);
    setVerifyNotice(null);
    if (!isConnected) {
      await connect();
      return;
    }
    setVerifying(true);
    try {
      const freighter = await import("@stellar/freighter-api");
      const message = `Delego merchant registration for "${form.storeName}" — ${new Date().toISOString()}`;
      const result = await freighter.signMessage(message, {
        networkPassphrase: network.networkPassphrase,
        address: address ?? undefined,
      });
      if (result.error || !result.signedMessage) {
        throw new WalletActionError(
          classifyWalletError(result.error ?? "Signature was cancelled or failed.")
        );
      }
      setWalletProof({
        signerAddress: result.signerAddress,
        signedMessage:
          typeof result.signedMessage === "string"
            ? result.signedMessage
            : Buffer.from(result.signedMessage).toString("base64"),
      });
      setStepIndex(3);
    } catch (err) {
      if (isUserDeclined(err)) {
        setVerifyNotice(WALLET_CANCELLED_MESSAGE);
      } else {
        setVerifyError(err instanceof Error ? err.message : "Wallet verification failed.");
      }
    } finally {
      setVerifying(false);
    }
  }

  const handleKycFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setKycError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setKycFile(null);
      return;
    }
    if (file.size > MAX_KYC_FILE_BYTES) {
      setKycError("KYC documents must be 10 MB or smaller.");
      setKycFile(null);
      return;
    }
    setKycFile(file);
  }, []);

  const handleKycUpload = useCallback(async () => {
    if (!kycFile) {
      setKycError("Select a document to upload.");
      return;
    }
    if (!walletProof?.signerAddress) {
      setKycError("Wallet verification is required before uploading KYC documents.");
      return;
    }
    setKycError(null);
    setKycPollingError(null);
    setKycUploading(true);
    setKycProgress(0);
    try {
      const encrypted = await encryptKycDocument(kycFile);
      const result = await uploadKycDocument(
        {
          documentType: kycDocumentType,
          encryptedFileBlob: encrypted.blob,
          merchantId: walletProof.signerAddress,
        },
        {
          onProgress: (percent) => setKycProgress(percent),
          signerAddress: walletProof.signerAddress,
        }
      );
      setKycUploadId(result.uploadId);
      setKycStatus(result.status);
      setKycProgress(100);
    } catch (err) {
      setKycError(err instanceof Error ? err.message : "KYC document upload failed.");
    } finally {
      setKycUploading(false);
    }
  }, [kycFile, kycDocumentType, walletProof]);

  // Poll verification status while the upload is pending.
  useEffect(() => {
    if (!kycUploadId || !walletProof?.signerAddress) {
      return;
    }
    if (kycStatus && kycStatus !== "pending") {
      return;
    }
    const controller = new AbortController();
    kycPollAbortRef.current = controller;
    pollKycVerificationStatus(kycUploadId, {
      signerAddress: walletProof.signerAddress,
      signal: controller.signal,
      onStatus: (status) => setKycStatus(status),
    }).catch((err) => {
      if (controller.signal.aborted) return;
      setKycPollingError(err instanceof Error ? err.message : "Unable to poll verification status.");
    });
    return () => {
      controller.abort();
      if (kycPollAbortRef.current === controller) {
        kycPollAbortRef.current = null;
      }
    };
  }, [kycUploadId, kycStatus, walletProof]);

  async function handleRegister() {
    if (!walletProof) return;
    setRegistering(true);
    setRegisterError(null);
    try {
      const result = await registerMerchant(form, walletProof);
      setTransactionHash(result.transactionHash);
      if (catalogRows && catalogRows.length > 0) {
        setCatalogImporting(true);
        setCatalogImportError(null);
        try {
          const imported = await importMerchantCatalog(catalogRows);
          setCatalogImportedCount(imported.imported);
        } catch (err) {
          setCatalogImportError(
            err instanceof Error ? err.message : "Catalog import failed. You can import it later from the catalog page."
          );
        } finally {
          setCatalogImporting(false);
        }
      }
      clearOnboardingState();
      setDraftSaved(false);
      setStepIndex(4);
    } catch (err) {
      setRegisterError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setRegistering(false);
    }
  }

  const explorerUrl = transactionHash ? resolveProofHashExplorerUrl(transactionHash, network.id) : null;

  const kycStatusLabel = (function () {
    switch (kycStatus) {
      case "pending":
        return "Verification pending";
      case "verified":
        return "Verified";
      case "rejected":
        return "Rejected";
      default:
        return null;
    }
  })();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem", maxWidth: 520 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem", flexWrap: "wrap" }}>
        <h1 style={{ margin: 0 }}>Register your store</h1>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          {draftSaved && (
            <span
              role="status"
              aria-live="polite"
              style={{ fontSize: "0.75rem", color: "var(--color-text-subtle)" }}
            >
              {t("draftSaved")}
            </span>
          )}
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            style={{
              padding: "0.375rem 0.75rem",
              borderRadius: "0.5rem",
              border: "1px solid var(--color-border)",
              background: "var(--color-bg-surface)",
              color: "var(--color-text-secondary)",
              fontSize: "0.8125rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {t("resetForm")}
          </button>
        </div>
      </div>

      <Stepper steps={STEPS} currentIndex={stepIndex} />

      {step === "store_details" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {(
            [
              ["storeName", "Store name", "text"],
              ["contactEmail", "Contact email", "email"],
              ["websiteUrl", "Website URL (optional)", "url"],
            ] as const
          ).map(([field, label, type]) => (
            <label key={field} style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <span style={{ fontSize: "0.8125rem", fontWeight: 600 }}>{label}</span>
              <input
                type={type}
                value={(form[field as keyof MerchantRegistrationForm] as string) ?? ""}
                onChange={(e) => setForm((prev) => ({ ...prev, [field]: e.target.value }))}
                style={{
                  padding: "0.5rem 0.625rem",
                  borderRadius: "0.5rem",
                  border: `1px solid ${formErrors[field as keyof MerchantRegistrationForm] ? "#dc2626" : "var(--color-border)"}`,
                }}
              />
              {formErrors[field as keyof MerchantRegistrationForm] && (
                <span role="alert" style={{ fontSize: "0.75rem", color: "#dc2626" }}>
                  {formErrors[field as keyof MerchantRegistrationForm]}
                </span>
              )}
            </label>
          ))}

          <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
            <span style={{ fontSize: "0.8125rem", fontWeight: 600 }}>Description</span>
            <textarea
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              rows={3}
              style={{
                padding: "0.5rem 0.625rem",
                borderRadius: "0.5rem",
                border: `1px solid ${formErrors.description ? "#dc2626" : "var(--color-border)"}`,
              }}
            />
            {formErrors.description && (
              <span role="alert" style={{ fontSize: "0.75rem", color: "#dc2626" }}>
                {formErrors.description}
              </span>
            )}
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
            <span style={{ fontSize: "0.8125rem", fontWeight: 600 }}>Accepted currencies</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
              {MERCHANT_CATEGORIES.map((currency) => (
                <label key={currency} style={{ display: "flex", alignItems: "center", gap: "0.25rem", fontSize: "0.875rem" }}>
                  <input
                    type="checkbox"
                    checked={form.acceptedCurrencies?.includes(currency) ?? false}
                    onChange={(e) =>
                      setForm((prev) => {
                        const current = prev.acceptedCurrencies ?? [];
                        return {
                          ...prev,
                          acceptedCurrencies: e.target.checked
                            ? [...current, currency]
                            : current.filter((c) => c !== currency),
                        };
                      })
                    }
                  />
                  {currency}
                </label>
              ))}
            </div>
          </label>

          <button
            type="button"
            onClick={() => setStepIndex(1)}
            style={{ padding: "0.625rem 1rem", borderRadius: "0.5rem", border: "none", background: "#2563eb", color: "var(--color-bg-surface)", fontWeight: 600, cursor: "pointer" }}
          >
            Continue
          </button>
        </div>
      )}

      {step === "payout_address" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
            <span style={{ fontSize: "0.8125rem", fontWeight: 600 }}>Stellar payout address</span>
            <input
              type="text"
              value={form.payoutAddress}
              onChange={(e) => setForm((prev) => ({ ...prev, payoutAddress: e.target.value }))}
              style={{
                padding: "0.5rem 0.625rem",
                borderRadius: "0.5rem",
                border: `1px solid ${formErrors.payoutAddress ? "#dc2626" : "var(--color-border)"}`,
              }}
            />
            {formErrors.payoutAddress && (
              <span role="alert" style={{ fontSize: "0.75rem", color: "#dc2626" }}>
                {formErrors.payoutAddress}
              </span>
            )}
          </label>

          <p style={{ fontSize: "0.8125rem", color: "var(--color-text-secondary)" }}>
            Optionally import your product catalog now. Upload a CSV with columns:{" "}
            <code>{CATALOG_CSV_HEADER.join(", ")}</code>. You can also add products later from the catalog page.
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            aria-label="Catalog CSV file"
            onChange={(e) => handleCatalogFileChange(e.target.files?.[0] ?? null)}
          />
          {catalogParseError && (
            <p role="alert" style={{ fontSize: "0.8125rem", color: "#dc2626" }}>
              {catalogParseError}
            </p>
          )}
          {catalogFileName && catalogRows && (
            <p style={{ fontSize: "0.8125rem", color: "#166534" }}>
              {catalogFileName}: {catalogRows.length} product{catalogRows.length === 1 ? "" : "s"} ready to import.
            </p>
          )}
          {catalogRowErrors.length > 0 && (
            <div role="alert" style={{ fontSize: "0.75rem", color: "#dc2626" }}>
              <p>{catalogRowErrors.length} row{catalogRowErrors.length === 1 ? "" : "s"} skipped:</p>
              <ul>
                {catalogRowErrors.slice(0, 10).map((err) => (
                  <li key={`${err.row}-${err.message}`}>
                    Row {err.row}: {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button
              type="button"
              onClick={handleCatalogSkip}
              style={{ padding: "0.625rem 1rem", borderRadius: "0.5rem", border: "1px solid var(--color-border)", background: "var(--color-bg-surface)", color: "var(--color-text-secondary)", fontWeight: 600, cursor: "pointer" }}
            >
              Skip for now
            </button>
            <button
              type="button"
              onClick={handleStoreInfoNext}
              disabled={validatingAddress}
              style={{ padding: "0.625rem 1rem", borderRadius: "0.5rem", border: "none", background: "#2563eb", color: "var(--color-bg-surface)", fontWeight: 600, cursor: validatingAddress ? "wait" : "pointer" }}
            >
              {validatingAddress ? "Checking address…" : "Continue"}
            </button>
          </div>
        </div>
      )}

      {step === "contract_binding" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <p style={{ fontSize: "0.8125rem", color: "var(--color-text-secondary)" }}>
            {isConnected
              ? "Sign a message with your wallet to prove you control this address before registering."
              : "Connect your wallet to continue."}
          </p>
          {verifyNotice && (
            <p role="status" aria-live="polite" className="wallet-notice" style={{ fontSize: "0.8125rem" }}>
              {verifyNotice}
            </p>
          )}
          {verifyError && (
            <p role="alert" style={{ fontSize: "0.8125rem", color: "#dc2626" }}>
              {verifyError}
            </p>
          )}
          <button
            type="button"
            onClick={handleVerifyWallet}
            disabled={verifying}
            style={{ padding: "0.625rem 1rem", borderRadius: "0.5rem", border: "none", background: "#2563eb", color: "var(--color-bg-surface)", fontWeight: 600, cursor: verifying ? "wait" : "pointer" }}
          >
            {verifying ? "Waiting for signature…" : isConnected ? "Sign to verify" : "Connect wallet"}
          </button>
        </div>
      )}

      {step === "verification" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <p style={{ fontSize: "0.8125rem", color: "var(--color-text-secondary)" }}>
            Wallet verified as <code>{walletProof?.signerAddress}</code>. Submit your registration to the
            delego-marketplace contract.
          </p>

          <fieldset
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
              border: "1px solid var(--color-border)",
              borderRadius: "0.5rem",
              padding: "0.75rem",
            }}
          >
            <legend style={{ fontSize: "0.8125rem", fontWeight: 600 }}>
              Tier-2 KYC document
            </legend>
            <p style={{ fontSize: "0.75rem", color: "var(--color-text-subtle)" }}>
              Documents are encrypted in your browser before upload. Only the verification
              service can decrypt them.
            </p>

            <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <span style={{ fontSize: "0.8125rem", fontWeight: 600 }}>Document type</span>
              <select
                value={kycDocumentType}
                onChange={(e) => setKycDocumentType(e.target.value as KycDocumentType)}
                disabled={kycUploading}
                style={{ padding: "0.5rem 0.625rem", borderRadius: "0.5rem", border: "1px solid var(--color-border)" }}
              >
                {KYC_DOCUMENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <span style={{ fontSize: "0.8125rem", fontWeight: 600 }}>Document file</span>
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={handleKycFileChange}
                disabled={kycUploading}
                style={{ fontSize: "0.8125rem" }}
              />
              {kycFile && (
                <span style={{ fontSize: "0.75rem", color: "var(--color-text-subtle)" }}>
                  {kycFile.name} ({Math.round(kycFile.size / 1024)} KB)
                </span>
              )}
            </label>

            {kycUploading || kycProgress > 0 || kycUploadId ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                <div
                  role="progressbar"
                  aria-valuenow={Math.round(kycProgress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="KYC document upload progress"
                  style={{
                    width: "100%",
                    height: 8,
                    backgroundColor: "var(--color-border)",
                    borderRadius: 999,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, kycProgress))}%`,
                      height: "100%",
                      backgroundColor: "#2563eb",
                      transition: "width 0.2s ease-out",
                    }}
                  />
                </div>
                <span style={{ fontSize: "0.75rem", color: "var(--color-text-subtle)" }}>
                  {kycUploading ? `Uploading… ${Math.round(kycProgress)}%` : `Upload complete (${Math.round(kycProgress)}%)`}
                </span>
              </div>
            ) : null}

            {kycUploadId && kycStatusLabel && (
              <p role="status" aria-live="polite" style={{ fontSize: "0.8125rem", color: "var(--color-text-secondary)" }}>
                Verification status: {kycStatusLabel}
              </p>
            )}

            {kycPollingError && (
              <p role="alert" style={{ fontSize: "0.8125rem", color: "#dc2626" }}>
                {kycPollingError}
              </p>
            )}

            {kycPollingError && kycUploadId && (
              <button
                type="button"
                onClick={() => {
                  setKycPollingError(null);
                  setKycStatus("pending");
                }}
                style={{ alignSelf: "flex-start", padding: "0.375rem 0.75rem", borderRadius: "0.5rem", border: "1px solid var(--color-border)", background: "var(--color-bg-surface)", cursor: "pointer" }}
              >
                Retry status check
              </button>
            )}

            {kycUploadId && kycStatus === "verified" && (
              <p style={{ fontSize: "0.8125rem", color: "#166534" }}>
                Tier-2 trading is enabled for your account.
              </p>
            )}

            {kycError && (
              <p role="alert" style={{ fontSize: "0.8125rem", color: "#dc2626" }}>
                {kycError}
              </p>
            )}

            <button
              type="button"
              onClick={handleKycUpload}
              disabled={kycUploading || !kycFile}
              style={{ alignSelf: "flex-start", padding: "0.5rem 0.875rem", borderRadius: "0.5rem", border: "none", background: "#2563eb", color: "var(--color-bg-surface)", fontWeight: 600, cursor: kycUploading ? "wait" : "pointer" }}
            >
              {kycUploading ? "Encrypting & uploading…" : kycUploadId ? "Replace document" : "Encrypt & upload"}
            </button>
          </fieldset>

          {registerError && (
            <p role="alert" style={{ fontSize: "0.8125rem", color: "#dc2626" }}>
              {registerError}
            </p>
          )}
          <button
            type="button"
            onClick={handleRegister}
            disabled={registering}
            style={{ padding: "0.625rem 1rem", borderRadius: "0.5rem", border: "none", background: "#2563eb", color: "var(--color-bg-surface)", fontWeight: 600, cursor: registering ? "wait" : "pointer" }}
          >
            {registering ? "Registering…" : "Register on-chain"}
          </button>
        </div>
      )}

      {step === "complete" && transactionHash && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <p style={{ fontSize: "0.875rem", fontWeight: 600, color: "#166534" }}>
            🎉 {form.storeName} is registered!
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.8125rem" }}>
            <span>Soroban transaction:</span>
            <code>{truncateHash(transactionHash)}</code>
            <CopyButton value={transactionHash} label="Copy transaction hash" />
            {explorerUrl && (
              <a href={explorerUrl} target="_blank" rel="noopener noreferrer">
                View
              </a>
            )}
          </div>
          {catalogImporting && (
            <p style={{ fontSize: "0.8125rem", color: "var(--color-text-secondary)" }}>Importing your catalog…</p>
          )}
          {catalogImportedCount !== null && (
            <p style={{ fontSize: "0.8125rem", color: "#166534" }}>
              Imported {catalogImportedCount} product{catalogImportedCount === 1 ? "" : "s"} to your catalog.
            </p>
          )}
          {catalogImportError && (
            <p role="alert" style={{ fontSize: "0.8125rem", color: "#dc2626" }}>
              {catalogImportError}
            </p>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={resetConfirmOpen}
        title={t("resetConfirmTitle")}
        description={t("resetConfirmDescription")}
        confirmLabel={t("resetConfirmAction")}
        cancelLabel={tCommon("cancel")}
        tone="danger"
        onConfirm={handleResetForm}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </div>
  );
}
