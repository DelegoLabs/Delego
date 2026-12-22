"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Card } from "@delegolabs/ui";
import type { LedgerConnectionState } from "@delegolabs/types";
import {
  LedgerConnectionWizard,
  WalletPicker,
  type LedgerConnectionWizardLabels,
  type WalletPickerLabels,
} from "../../components/wallet/public";
import { useWallet } from "../../hooks/useWallet";
import { api } from "../../lib/api";
import { AUTH_TOKEN_COOKIE } from "../../lib/authSession";
import {
  DEMO_WALLET_ADDRESS,
  disableDemoMode,
  enableDemoMode,
  isDemoMode,
} from "../../lib/demoMode";
import { sanitizeRedirectUrl } from "../../lib/redirect";
import {
  DEFAULT_WALLET_ID,
  WalletAccessDeniedError,
  getWalletAdapter,
  loadSelectedWalletId,
  saveSelectedWalletId,
  type WalletId,
} from "../../lib/wallet";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const wallet = useWallet();
  const t = useTranslations("login");
  const tWallets = useTranslations("login.wallets");
  const tLedger = useTranslations("login.wallets.ledgerWizard");
  const tCommon = useTranslations("common");

  const [selectedId, setSelectedId] = useState<WalletId>(
    () => loadSelectedWalletId() ?? DEFAULT_WALLET_ID
  );
  const [connectedId, setConnectedId] = useState<WalletId | null>(null);
  const [activeAttemptId, setActiveAttemptId] = useState<WalletId | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [status, setStatus] = useState<{
    message: string;
    tone: "info" | "success";
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const returnTo = sanitizeRedirectUrl(
    searchParams.get("returnTo") ?? searchParams.get("next")
  );

  const pickerLabels = useMemo<WalletPickerLabels>(
    () => ({
      availableWalletsAriaLabel: tWallets("availableWalletsAriaLabel"),
      statusChecking: tWallets("statusChecking"),
      statusNotInstalled: tWallets("statusNotInstalled"),
      statusReady: tWallets("statusReady"),
      statusConnected: tWallets("statusConnected"),
      connecting: tWallets("connecting"),
      connectWith: (name) => tWallets("connectWith", { wallet: name }),
      installWallet: (name) => tWallets("install", { wallet: name }),
      modalTitle: tWallets("modalTitle"),
      modalDescription: tWallets("modalDescription"),
      cancelLabel: tCommon("cancel"),
    }),
    [tCommon, tWallets]
  );

  const walletDescriptions = useMemo<Partial<Record<WalletId, string>>>(
    () => ({
      freighter: tWallets("descriptions.freighter"),
      lobstr: tWallets("descriptions.lobstr"),
      ledger: tWallets("descriptions.ledger"),
    }),
    [tWallets]
  );

  const ledgerLabels = useMemo<LedgerConnectionWizardLabels>(
    () => ({
      title: tLedger("title"),
      closeAriaLabel: tLedger("closeAriaLabel"),
      step1: tLedger("step1"),
      step2: tLedger("step2"),
      step3: tLedger("step3"),
      step4: tLedger("step4"),
      bip32PathLabel: tLedger("bip32PathLabel"),
      connecting: tLedger("connecting"),
      connect: tLedger("connect"),
      connectedTitle: tLedger("connectedTitle"),
      deviceLabel: (device) => tLedger("deviceLabel", { device }),
      deviceFallback: tLedger("deviceFallback"),
      publicKeyLabel: (publicKey) => tLedger("publicKeyLabel", { publicKey }),
      connectFailed: tLedger("connectFailed"),
      done: tLedger("done"),
      cancel: tLedger("cancel"),
    }),
    [tLedger]
  );

  const completeSession = useCallback(
    (address: string, walletId: WalletId, sessionCookie = "wallet-session") => {
      document.cookie = `${AUTH_TOKEN_COOKIE}=${sessionCookie}; Path=/; SameSite=Lax`;
      api.setToken(address);
      saveSelectedWalletId(walletId);
      setConnectedId(walletId);
      setSelectedId(walletId);
      setIsConnecting(false);
      setError(null);
      const adapterName = getWalletAdapter(walletId).name;
      setStatus({
        message: t("connectedWallet", { wallet: adapterName }),
        tone: "success",
      });
      router.replace(returnTo);
    },
    [returnTo, router, t]
  );

  useEffect(() => {
    if (
      wallet.status === "connected" &&
      wallet.address &&
      !isDemoMode() &&
      !connectedId
    ) {
      completeSession(wallet.address, "freighter");
    }
  }, [completeSession, connectedId, wallet.address, wallet.status]);

  const handleConnect = useCallback(
    async (id: WalletId) => {
      setError(null);
      setSelectedId(id);
      setActiveAttemptId(id);
      saveSelectedWalletId(id);

      const adapter = getWalletAdapter(id);

      if (id === "ledger") {
        setStatus(null);
        setLedgerOpen(true);
        return;
      }

      // Leaving demo mode lets a real wallet handshake run instead of
      // short-circuiting to the synthetic demo wallet.
      if (isDemoMode()) {
        disableDemoMode();
      }

      setIsConnecting(true);
      setStatus({
        message: t("connectingTo", { wallet: adapter.name }),
        tone: "info",
      });

      if (id === "freighter") {
        try {
          await wallet.connect("freighter");
        } catch (err) {
          setStatus(null);
          setError(
            err instanceof Error ? err.message : t("connectionFailed")
          );
        } finally {
          setIsConnecting(false);
        }
        return;
      }

      try {
        const publicKey = await adapter.connect();
        completeSession(publicKey, id);
      } catch (err) {
        setStatus(null);
        if (err instanceof WalletAccessDeniedError) {
          setError(err.message || t("connectionCancelled"));
        } else {
          setError(
            err instanceof Error ? err.message : t("connectionFailed")
          );
        }
      } finally {
        setIsConnecting(false);
      }
    },
    [completeSession, t, wallet]
  );

  const handleLedgerConnected = useCallback(
    (connState: LedgerConnectionState) => {
      if (!connState.publicKey) return;
      if (isDemoMode()) {
        disableDemoMode();
      }
      setLedgerOpen(false);
      completeSession(connState.publicKey, "ledger");
    },
    [completeSession]
  );

  const handleTryDemoMode = useCallback(() => {
    setError(null);
    enableDemoMode();
    document.cookie = `${AUTH_TOKEN_COOKIE}=demo-session; Path=/; SameSite=Lax`;
    api.setToken(DEMO_WALLET_ADDRESS);
    setStatus({ message: t("demoStarting"), tone: "info" });
    router.replace(returnTo);
  }, [returnTo, router, t]);

  const displayedError =
    error ?? (wallet.status === "error" && wallet.error ? wallet.error : null);

  return (
    <div className="login-page">
      <header className="login-header">
        <h1 className="login-title">{t("title")}</h1>
        <p className="login-subtitle">{t("subtitle")}</p>
      </header>

      <Card title={t("cardTitle")} titleLevel={2}>
        <p className="login-card-hint">{t("chooseWalletHint")}</p>

        {displayedError && (
          <div className="login-error" role="alert">
            <p className="login-error-message">{displayedError}</p>
            {activeAttemptId && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void handleConnect(activeAttemptId)}
                disabled={isConnecting}
              >
                {tCommon("tryAgain")}
              </Button>
            )}
          </div>
        )}

        {status && (
          <p
            className={`login-status${status.tone === "success" ? " is-success" : ""}`}
            role="status"
            aria-live="polite"
          >
            {status.message}
          </p>
        )}

        <WalletPicker
          onConnect={handleConnect}
          connecting={isConnecting || wallet.status === "connecting"}
          selectedId={selectedId}
          connectedId={connectedId}
          labels={pickerLabels}
          descriptions={walletDescriptions}
        />

        <p className="login-security-note">{t("securityNote")}</p>
      </Card>

      <div className="login-divider" role="separator">
        <span>{t("orDivider")}</span>
      </div>

      <Card title={t("demoTitle")} titleLevel={2}>
        <p className="login-demo-description">{t("demoDescription")}</p>
        <div className="login-demo-actions">
          <Button variant="secondary" onClick={handleTryDemoMode}>
            {t("tryDemo")}
          </Button>
          <Link href="/demo" className="login-demo-link">
            {t("browseScenarios")}
          </Link>
        </div>
      </Card>

      <LedgerConnectionWizard
        isOpen={ledgerOpen}
        onClose={() => setLedgerOpen(false)}
        onConnected={handleLedgerConnected}
        labels={ledgerLabels}
      />
    </div>
  );
}

export default function LoginPage() {
  const t = useTranslations("login");

  return (
    <Suspense
      fallback={
        <div className="login-page">
          <p>{t("loading")}</p>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
