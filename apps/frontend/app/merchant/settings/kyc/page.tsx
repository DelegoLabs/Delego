"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Card } from "@delegolabs/ui";
import { Button } from "@delegolabs/ui";
import { VerificationStepper } from "../../../../components/merchant/VerificationStepper";
import { loadOnboardingState } from "../../../../lib/merchantRegistration";
import {
  buildVerificationTierStatus,
  type VerificationChecks,
  type VerificationRequirement,
} from "../../../../lib/merchantVerificationTiers";
import type { KycDocumentType, KycVerificationStatus } from "../../../../lib/kycUpload";

interface KycDocumentRecord {
  documentId: string;
  documentType: KycDocumentType;
  status: KycVerificationStatus;
  uploadedAt: string;
  updatedAt?: string;
  reason?: string;
}

interface MerchantVerificationProfile {
  emailVerified: boolean;
  businessEntityVerified: boolean;
  kycDocuments: KycDocumentRecord[];
}

const DOCUMENT_TYPES: readonly KycDocumentType[] = ["passport", "id_card", "business_license"];
const DOCUMENT_STATUSES: readonly KycVerificationStatus[] = ["pending", "verified", "rejected"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isKycDocumentRecord(value: unknown): value is KycDocumentRecord {
  if (!isRecord(value)) return false;
  return (
    typeof value.documentId === "string" &&
    DOCUMENT_TYPES.includes(value.documentType as KycDocumentType) &&
    DOCUMENT_STATUSES.includes(value.status as KycVerificationStatus) &&
    typeof value.uploadedAt === "string" &&
    !Number.isNaN(Date.parse(value.uploadedAt)) &&
    (value.updatedAt === undefined ||
      (typeof value.updatedAt === "string" && !Number.isNaN(Date.parse(value.updatedAt)))) &&
    (value.reason === undefined || typeof value.reason === "string")
  );
}

/** Fetches merchant verification checks from the profile/KYC endpoint. */
async function fetchMerchantVerificationChecks(): Promise<MerchantVerificationProfile> {
  const response = await fetch("/api/v1/merchant/profile");
  if (!response.ok) {
    throw new Error("Failed to fetch merchant verification status");
  }
  const data: unknown = await response.json();
  if (!isRecord(data)) {
    throw new Error("Merchant verification profile returned an invalid response.");
  }
  const documents = data.kycDocuments ?? [];
  if (!Array.isArray(documents) || !documents.every(isKycDocumentRecord)) {
    throw new Error("Merchant verification profile returned invalid KYC document records.");
  }
  return {
    emailVerified: data.emailVerified === true,
    businessEntityVerified: data.businessEntityVerified === true,
    kycDocuments: documents,
  };
}

/**
 * Merchant KYC tier progress (#1013).
 *
 * Fetches verification checks and document review history from the merchant profile.
 */
export default function MerchantKycSettingsPage() {
  const t = useTranslations("kycVerification");
  const tCommon = useTranslations("common");
  const [domainVerified, setDomainVerified] = useState(false);
  const [kycStatus, setKycStatus] = useState<
    Pick<VerificationChecks, "emailVerified" | "businessEntityVerified">
  >({ emailVerified: false, businessEntityVerified: false });
  const [documents, setDocuments] = useState<KycDocumentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Load domain verification from onboarding state
    setDomainVerified(loadOnboardingState()?.isDomainVerified ?? false);
  }, []);

  useEffect(() => {
    async function loadKycStatus() {
      setIsLoading(true);
      setError(null);
      try {
        const profile = await fetchMerchantVerificationChecks();
        setKycStatus(profile);
        setDocuments(profile.kycDocuments);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to fetch merchant verification status.");
      } finally {
        setIsLoading(false);
      }
    }

    loadKycStatus();
  }, []);

  const status = buildVerificationTierStatus(
    { ...kycStatus, domainVerified },
    {
      emailVerified: t("requirements.email"),
      domainVerified: t("requirements.domain"),
      businessEntityVerified: t("requirements.businessEntity"),
    },
    { domainVerified: "/merchant/register" }
  );
  const orderedDocuments = [...documents].sort(
    (left, right) => Date.parse(right.uploadedAt) - Date.parse(left.uploadedAt),
  );
  const statusLabel = (requirement: VerificationRequirement) =>
    requirement.isCompleted ? t("status.verified") : t("status.pending");
  const documentTypeLabel = (documentType: KycDocumentType) =>
    t(`documentTypes.${documentType}`);
  const documentStatusLabel = (documentStatus: KycVerificationStatus) =>
    t(`documentStatus.${documentStatus}`);
  const formatDate = (date: string) =>
    new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(date));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <header>
        <h1>{t("pageTitle")}</h1>
        <p style={{ margin: 0, color: "#6b7280" }}>{t("pageDescription")}</p>
      </header>

      {error && (
        <Card>
          <div
            role="alert"
            style={{
              padding: "1rem",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              borderRadius: "0.375rem",
              color: "#b91c1c",
            }}
          >
            <p style={{ margin: "0 0 0.5rem" }}>{error}</p>
            <Button variant="secondary" onClick={() => window.location.reload()}>
              {tCommon("tryAgain")}
            </Button>
          </div>
        </Card>
      )}

      {isLoading ? (
        <Card>
          <p style={{ textAlign: "center", color: "#6b7280" }}>
            {t("loading") || "Loading verification status..."}
          </p>
        </Card>
      ) : !error ? (
        <>
          <Card>
            <VerificationStepper status={status} />
          </Card>

          <Card>
            <section aria-labelledby="kyc-tier-comparison-title" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <div>
                <h2 id="kyc-tier-comparison-title" style={{ margin: 0, fontSize: "1rem" }}>
                  {t("tierComparison.title")}
                </h2>
                <p style={{ margin: "0.25rem 0 0", color: "#6b7280", fontSize: "0.8125rem" }}>
                  {t("tierComparison.description")}
                </p>
              </div>
              <ol aria-label={t("tierComparison.title")} style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "0.5rem" }}>
                {status.tierRequirements.map((requirement, index) => (
                  <li
                    key={requirement.name}
                    data-state={requirement.isCompleted ? "verified" : "pending"}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "minmax(5rem, 0.6fr) minmax(0, 2fr) auto",
                      alignItems: "center",
                      gap: "0.75rem",
                      padding: "0.75rem",
                      border: "1px solid #e5e7eb",
                      borderRadius: "0.5rem",
                    }}
                  >
                    <strong>{t("tierComparison.tier", { tier: index + 1 })}</strong>
                    <span>{requirement.name}</span>
                    <span style={{ color: requirement.isCompleted ? "#166534" : "#6b7280", fontWeight: 600 }}>
                      {statusLabel(requirement)}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </Card>

          <Card>
            <section aria-labelledby="kyc-document-timeline-title" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <div>
                <h2 id="kyc-document-timeline-title" style={{ margin: 0, fontSize: "1rem" }}>
                  {t("documentTimeline.title")}
                </h2>
                <p style={{ margin: "0.25rem 0 0", color: "#6b7280", fontSize: "0.8125rem" }}>
                  {t("documentTimeline.description")}
                </p>
              </div>
              {orderedDocuments.length === 0 ? (
                <p style={{ margin: 0, color: "#6b7280", fontSize: "0.875rem" }}>
                  {t("documentTimeline.empty")}
                </p>
              ) : (
                <ol aria-label={t("documentTimeline.title")} style={{ margin: 0, paddingLeft: "1.25rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
                  {orderedDocuments.map((document) => (
                    <li key={document.documentId} data-state={document.status} style={{ paddingLeft: "0.25rem" }}>
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.5rem" }}>
                        <strong>{documentTypeLabel(document.documentType)}</strong>
                        <span style={{ fontSize: "0.8125rem", fontWeight: 600 }}>
                          {documentStatusLabel(document.status)}
                        </span>
                      </div>
                      <p style={{ margin: "0.25rem 0", color: "#6b7280", fontSize: "0.8125rem" }}>
                        {t("documentTimeline.submittedAt")}{" "}
                        <time dateTime={document.uploadedAt}>{formatDate(document.uploadedAt)}</time>
                      </p>
                      {document.updatedAt && (
                        <p style={{ margin: "0.25rem 0", color: "#6b7280", fontSize: "0.8125rem" }}>
                          {t("documentTimeline.reviewedAt")}{" "}
                          <time dateTime={document.updatedAt}>{formatDate(document.updatedAt)}</time>
                        </p>
                      )}
                      {document.status === "rejected" && (
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "0.5rem", marginTop: "0.5rem" }}>
                          {document.reason && (
                            <p style={{ margin: 0, color: "#b91c1c", fontSize: "0.8125rem" }}>
                              {document.reason}
                            </p>
                          )}
                          <Link
                            href="/merchant/register"
                            aria-label={t("documentTimeline.reuploadFor", {
                              document: documentTypeLabel(document.documentType),
                            })}
                            style={{ color: "#2563eb", fontWeight: 600, fontSize: "0.8125rem" }}
                          >
                            {t("documentTimeline.reupload")}
                          </Link>
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </Card>
        </>
      ) : null}
    </div>
  );
}
