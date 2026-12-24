"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Button, Card, FormField, VerificationBadge } from "@delegolabs/ui";
import { StorefrontAnnouncementBar } from "../storefront/StorefrontAnnouncementBar";
import {
  parseMerchantProfileUpdate,
  updateMerchantProfile,
  type MerchantProfileUpdate,
} from "../../lib/merchantProfile";
import {
  isValidDomainFormat,
  verifyDomainOwnership,
  type DomainVerificationResult,
} from "../../lib/merchantDomainVerification";
import {
  fetchStorefront,
  isSafeAnnouncementLink,
  type StoreAnnouncement,
  type StoreAnnouncementType,
} from "../../lib/storefront";
import {
  loadOnboardingState,
  saveOnboardingState,
} from "../../lib/merchantRegistration";

const ANNOUNCEMENT_TYPE_OPTIONS: Array<{
  value: StoreAnnouncementType;
  label: string;
}> = [
  { value: "info", label: "Info" },
  { value: "warning", label: "Warning" },
  { value: "promotion", label: "Promotion" },
];

const PREVIEW_ANNOUNCEMENT_UPDATED_AT = "preview";

export interface StorefrontPreviewCardProps {
  /** Merchant ID used for the public store link, saving, and domain checks. */
  merchantId?: string;
  initialStoreName?: string;
  initialDescription?: string;
  initialAnnouncement?: Partial<
    Pick<StoreAnnouncement, "text" | "bannerType" | "linkUrl">
  > | null;
  initialDomain?: string;
  initialDomainVerified?: boolean;
  /** Override the profile save request (used by tests and hosts). */
  onSave?: (update: MerchantProfileUpdate) => void | Promise<void>;
  /** Override domain ownership verification (used by tests and hosts). */
  onVerifyDomain?: (
    domain: string,
    stellarAddress: string
  ) => Promise<DomainVerificationResult>;
  className?: string;
}

/**
 * Storefront preview card for `/merchant/settings` (#1347).
 *
 * Profile edits are reflected in the preview immediately, before saving:
 * the storefront header, the announcement bar, and the domain verification
 * badge all update on each keystroke. Saving PATCHes the merchant profile
 * only with whitelisted public fields.
 */
export function StorefrontPreviewCard({
  merchantId,
  initialStoreName,
  initialDescription,
  initialAnnouncement,
  initialDomain,
  initialDomainVerified,
  onSave,
  onVerifyDomain,
  className,
}: StorefrontPreviewCardProps) {
  const [storeName, setStoreName] = useState(initialStoreName ?? "");
  const [description, setDescription] = useState(initialDescription ?? "");
  const [announcementText, setAnnouncementText] = useState(
    initialAnnouncement?.text ?? ""
  );
  const [announcementType, setAnnouncementType] =
    useState<StoreAnnouncementType>(
      initialAnnouncement?.bannerType ?? "info"
    );
  const [announcementLinkUrl, setAnnouncementLinkUrl] = useState(
    initialAnnouncement?.linkUrl ?? ""
  );
  const [domain, setDomain] = useState(
    () => initialDomain ?? loadOnboardingState()?.domainName ?? ""
  );
  const [domainVerified, setDomainVerified] = useState(
    () =>
      initialDomainVerified ??
      loadOnboardingState()?.isDomainVerified ??
      false
  );
  const [verifyingDomain, setVerifyingDomain] = useState(false);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [domainMessage, setDomainMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const shouldLoadStorefront =
    Boolean(merchantId) && initialStoreName === undefined;

  useEffect(() => {
    if (!shouldLoadStorefront || !merchantId) return;
    let cancelled = false;
    void fetchStorefront(merchantId).then((storefront) => {
      if (cancelled || !storefront) return;
      setStoreName(storefront.storeName);
      setDescription(storefront.description);
      if (storefront.announcement) {
        setAnnouncementText(storefront.announcement.text);
        setAnnouncementType(storefront.announcement.bannerType);
        setAnnouncementLinkUrl(storefront.announcement.linkUrl ?? "");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [merchantId, shouldLoadStorefront]);

  const trimmedName = storeName.trim();
  const trimmedDescription = description.trim();
  const trimmedAnnouncementText = announcementText.trim();
  const trimmedLinkUrl = announcementLinkUrl.trim();
  const safeLinkUrl =
    trimmedLinkUrl && isSafeAnnouncementLink(trimmedLinkUrl)
      ? trimmedLinkUrl
      : undefined;

  const previewAnnouncement: StoreAnnouncement | null =
    trimmedAnnouncementText
      ? {
          text: trimmedAnnouncementText,
          bannerType: announcementType,
          updatedAt: PREVIEW_ANNOUNCEMENT_UPDATED_AT,
          ...(safeLinkUrl ? { linkUrl: safeLinkUrl } : {}),
        }
      : null;

  const publicStoreHref = merchantId
    ? `/store/${encodeURIComponent(merchantId)}`
    : null;

  function handleDomainChange(value: string) {
    setDomain(value);
    setDomainError(null);
    setDomainMessage(null);
    if (value.trim() !== domain.trim()) {
      setDomainVerified(false);
    }
  }

  async function handleVerifyDomain() {
    const trimmedDomain = domain.trim();
    if (!isValidDomainFormat(trimmedDomain)) {
      setDomainMessage(null);
      setDomainError("Enter a valid domain name (e.g. store.example.com).");
      return;
    }
    if (!merchantId) {
      setDomainMessage(null);
      setDomainError("Connect your merchant wallet to verify a domain.");
      return;
    }

    setVerifyingDomain(true);
    setDomainError(null);
    setDomainMessage(null);
    try {
      const verify = onVerifyDomain ?? verifyDomainOwnership;
      const result = await verify(trimmedDomain, merchantId);
      if (result.valid) {
        setDomainVerified(true);
        setDomainMessage(
          result.signingKey
            ? `Domain verified. SIGNING_KEY: ${result.signingKey}`
            : "Domain verified."
        );
        const onboarding = loadOnboardingState();
        if (onboarding) {
          saveOnboardingState({
            ...onboarding,
            domainName: trimmedDomain,
            isDomainVerified: true,
          });
        }
      } else {
        setDomainVerified(false);
        setDomainError(result.error ?? "Domain verification failed.");
      }
    } catch (err) {
      setDomainVerified(false);
      setDomainError(
        err instanceof Error ? err.message : "Domain verification failed."
      );
    } finally {
      setVerifyingDomain(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveError(null);
    setSaveMessage(null);

    if (!trimmedName) {
      setSaveError("Store name is required.");
      return;
    }
    if (trimmedLinkUrl && !safeLinkUrl) {
      setSaveError(
        "Announcement link must be a path starting with / or an http(s) URL."
      );
      return;
    }
    if (!merchantId) {
      setSaveError("Merchant ID is not available yet. Connect your wallet to save.");
      return;
    }

    const payload: MerchantProfileUpdate = {
      displayName: trimmedName,
      description: trimmedDescription,
      announcement: trimmedAnnouncementText
        ? {
            text: trimmedAnnouncementText,
            bannerType: announcementType,
            ...(safeLinkUrl ? { linkUrl: safeLinkUrl } : {}),
          }
        : null,
    };

    const parsed = parseMerchantProfileUpdate(payload);
    if (!parsed.ok) {
      setSaveError("Check the storefront fields and try again.");
      return;
    }

    setSaving(true);
    try {
      const save =
        onSave ?? ((update: MerchantProfileUpdate) => {
          return updateMerchantProfile(merchantId, update);
        });
      await save(parsed.data);
      setSaveMessage("Storefront profile saved.");
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : "Failed to save the storefront profile."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card
      title="Storefront Preview"
      titleLevel={2}
      className={className}
      data-testid="storefront-preview-card"
    >
      <div
        className="settings-section"
        style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}
      >
        <p style={{ margin: 0, color: "#6b7280", fontSize: "0.875rem" }}>
          Edit your public storefront details. The preview updates as you type,
          before you save.
        </p>

        <form className="settings-section" onSubmit={handleSubmit} noValidate>
          <FormField
            label="Store name"
            required
            inputProps={{
              value: storeName,
              onChange: (event) => setStoreName(event.target.value),
              placeholder: "Acme Groceries",
              maxLength: 100,
              name: "storeName",
            }}
          />

          <FormField
            label="Store description"
            hint="Shown under your store name in the storefront header."
            inputProps={{ id: "storefront-description" }}
          >
            <textarea
              id="storefront-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Fresh produce, delivered by your agent."
              maxLength={1000}
              rows={3}
              style={{ width: "100%" }}
            />
          </FormField>

          <fieldset
            style={{
              border: "1px solid #e5e7eb",
              borderRadius: "0.5rem",
              padding: "0.75rem",
              margin: 0,
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
            }}
          >
            <legend
              style={{
                padding: "0 0.25rem",
                fontSize: "0.875rem",
                fontWeight: 600,
              }}
            >
              Announcement bar
            </legend>
            <FormField
              label="Announcement text"
              hint="Leave empty to hide the announcement bar."
              inputProps={{
                value: announcementText,
                onChange: (event) =>
                  setAnnouncementText(event.target.value),
                placeholder: "Holiday shipping: orders ship in 48 hours",
                maxLength: 280,
                name: "announcementText",
              }}
            />
            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 10rem" }}>
                <label
                  htmlFor="storefront-announcement-type"
                  style={{
                    display: "block",
                    marginBottom: "0.25rem",
                    fontWeight: 500,
                  }}
                >
                  Announcement type
                </label>
                <select
                  id="storefront-announcement-type"
                  value={announcementType}
                  onChange={(event) =>
                    setAnnouncementType(
                      event.target.value as StoreAnnouncementType
                    )
                  }
                  style={{ width: "100%" }}
                >
                  {ANNOUNCEMENT_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ flex: "2 1 16rem" }}>
                <label
                  htmlFor="storefront-announcement-link"
                  style={{
                    display: "block",
                    marginBottom: "0.25rem",
                    fontWeight: 500,
                  }}
                >
                  Announcement link (optional)
                </label>
                <input
                  id="storefront-announcement-link"
                  value={announcementLinkUrl}
                  onChange={(event) =>
                    setAnnouncementLinkUrl(event.target.value)
                  }
                  placeholder="/shipping or https://example.com/shipping"
                  maxLength={2048}
                  style={{ width: "100%" }}
                />
              </div>
            </div>
          </fieldset>

          <fieldset
            style={{
              border: "1px solid #e5e7eb",
              borderRadius: "0.5rem",
              padding: "0.75rem",
              margin: 0,
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
            }}
          >
            <legend
              style={{
                padding: "0 0.25rem",
                fontSize: "0.875rem",
                fontWeight: 600,
              }}
            >
              Domain verification
            </legend>
            <FormField
              label="Custom domain"
              hint="Verify ownership by publishing your Stellar address in the domain's stellar.toml SIGNING_KEY."
              error={domainError ?? undefined}
              inputProps={{
                value: domain,
                onChange: (event) =>
                  handleDomainChange(event.target.value),
                placeholder: "store.example.com",
                name: "domain",
              }}
            />
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.75rem",
                flexWrap: "wrap",
              }}
            >
              <Button
                type="button"
                variant="secondary"
                onClick={() => void handleVerifyDomain()}
                disabled={verifyingDomain}
              >
                {verifyingDomain ? "Verifying…" : "Verify domain"}
              </Button>
              {domainMessage && (
                <span role="status" style={{ color: "#166534" }}>
                  {domainMessage}
                </span>
              )}
            </div>
          </fieldset>

          {saveError && (
            <div className="settings-status error" role="alert">
              {saveError}
            </div>
          )}
          {saveMessage && (
            <div className="settings-status success" role="status">
              {saveMessage}
            </div>
          )}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
              flexWrap: "wrap",
            }}
          >
            <Button variant="primary" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save storefront profile"}
            </Button>
            {publicStoreHref ? (
              <Link
                href={publicStoreHref}
                prefetch={false}
                target="_blank"
                rel="noopener noreferrer"
              >
                View Public Store
              </Link>
            ) : (
              <span style={{ color: "#6b7280", fontSize: "0.875rem" }}>
                Connect your wallet to open the public store link.
              </span>
            )}
          </div>
        </form>

        <section
          aria-labelledby="storefront-preview-heading"
          data-testid="storefront-preview"
        >
          <h3 id="storefront-preview-heading" style={{ margin: "0 0 0.5rem" }}>
            Buyer preview
          </h3>
          <div
            style={{
              border: "1px solid #d1d5db",
              borderRadius: "0.75rem",
              overflow: "hidden",
              background: "#ffffff",
            }}
          >
            {previewAnnouncement && (
              <StorefrontAnnouncementBar
                merchantId={merchantId ?? "preview"}
                announcement={previewAnnouncement}
              />
            )}
            <div style={{ padding: "1rem" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  flexWrap: "wrap",
                }}
              >
                <strong style={{ fontSize: "1.125rem" }}>
                  {trimmedName || "Your store name"}
                </strong>
                <span data-testid="storefront-preview-domain-badge">
                  {domainVerified ? (
                    <VerificationBadge
                      tier="verified"
                      reputationScoreBps={0}
                      showTooltip={false}
                    />
                  ) : (
                    <span
                      style={{
                        display: "inline-flex",
                        padding: "0.125rem 0.5rem",
                        borderRadius: "9999px",
                        border: "1px solid #d1d5db",
                        color: "#6b7280",
                        fontSize: "0.75rem",
                      }}
                    >
                      Domain not verified
                    </span>
                  )}
                </span>
              </div>
              <p
                style={{
                  margin: "0.5rem 0 0",
                  color: trimmedDescription ? "#374151" : "#9ca3af",
                }}
              >
                {trimmedDescription || "Your store description will appear here."}
              </p>
            </div>
          </div>
        </section>
      </div>
    </Card>
  );
}
