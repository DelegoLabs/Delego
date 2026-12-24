"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button, Card } from "@delegolabs/ui";
import { PasskeyRegistrationStepper } from "../../components/wallet/PasskeyRegistrationStepper";
import { FriendbotModal } from "../../components/wallet/FriendbotModal";
import { ReceiveQRModal } from "../../components/wallet/ReceiveQRModal";
import { TransactionHistoryCard } from "../../components/wallet/TransactionHistoryCard";
import { useWallet } from "../../hooks/useWallet";
import { useNetwork } from "../../hooks/useNetwork";
import { useNotifications } from "../../hooks/useNotifications";
import { useBalanceHistory } from "../../hooks/useBalanceHistory";
import { usePaymentStream } from "../../hooks/usePaymentStream";
import { useAudioNotifications } from "../../hooks/useAudioNotifications";
import { useFriendbot } from "../../hooks/useFriendbot";
import { WalletConnectButton } from "../../components/wallet/WalletConnectButton";
import { FeeTierField } from "../../components/wallet/FeeTierField";
import { BalanceSparkline } from "../../components/wallet/BalanceSparkline";
import { AssetBreakdownTable } from "../../components/wallet/AssetBreakdownTable";
import { CopyButton } from "../../components/wallet/CopyButton";
import { TokenAllowancesCard } from "../../components/wallet/TokenAllowancesCard";
import { HydrationStableBalance } from "../../components/HydrationStableBalance";
import {
  useDemoModeGuard,
  DEMO_MODE_BLOCKED_MESSAGE,
} from "../../hooks/useDemoModeGuard";
import {
  useOnlineStatus,
  OFFLINE_BLOCKED_MESSAGE,
} from "../../hooks/useOnlineStatus";

export default function WalletPage() {
  const t = useTranslations("wallet");
  const { status, address, network, networkPassphrase, error, toast } = useWallet();
  const { network: activeNetwork } = useNetwork();
  const notifications = useNotifications();
  const [passkeyOpen, setPasskeyOpen] = useState(false);
  const [friendbotOpen, setFriendbotOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const { isDemoMode } = useDemoModeGuard();
  const { connectionStatus } = useOnlineStatus();
  const { playChime } = useAudioNotifications();

  const isConnected = status === "connected" && !!address;
  const balanceState = useBalanceHistory(
    address,
    activeNetwork.horizonUrl,
    isConnected
  );
  const refetchBalance = balanceState.refetch;
  const addNotification = notifications.add;
  const paymentStream = usePaymentStream(
    address,
    activeNetwork.horizonUrl,
    isConnected
  );
  const lastNotifiedPaymentId = useRef<string | null>(null);

  useEffect(() => {
    const payment = paymentStream.latestPayment;
    if (!payment || lastNotifiedPaymentId.current === payment.id) return;

    lastNotifiedPaymentId.current = payment.id;
    void refetchBalance();
    addNotification({
      type: "success",
      category: "payments",
      title: `Payment received: ${payment.amount} ${payment.assetCode}`,
      message: `Sent from ${payment.from}.`,
      href: "/wallet",
    });
    playChime();
  }, [
    addNotification,
    paymentStream.latestPayment,
    playChime,
    refetchBalance,
  ]);

  const nativeBalance = balanceState.balances.find(
    (b) => b?.asset_type === "native"
  );
  const nativeBalanceNum =
    nativeBalance?.balance ? parseFloat(nativeBalance.balance) : 0;

  // -------------------------------------------------------------------------
  // Friendbot
  // -------------------------------------------------------------------------
  const { state: friendbotState, fund, initForAddress } = useFriendbot();

  // Restore any in-progress cooldown when the connected address changes.
  useEffect(() => {
    if (address) initForAddress(address);
  }, [address, initForAddress]);

  // Trigger balance refresh as soon as Friendbot confirms ledger inclusion.
  useEffect(() => {
    if (friendbotState.status === "success") {
      void balanceState.refetch();
      notifications.add({
        type: "success",
        title: t("friendbot.success"),
        message: t("friendbot.message"),
      });
    }
  }, [friendbotState.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFund = useCallback(async () => {
    if (!address || isDemoMode || connectionStatus !== "online") return;
    await fund(address);
  }, [address, fund, isDemoMode, connectionStatus]);

  const openFriendbotModal = useCallback(() => {
    setFriendbotOpen(true);
  }, []);

  const closeFriendbotModal = useCallback(() => {
    setFriendbotOpen(false);
  }, []);

  // -------------------------------------------------------------------------
  // Zero-state visibility
  // -------------------------------------------------------------------------
  // Shown at the top of the page, not inside the balance card, so a fresh
  // testnet wallet sees how to get funds without hunting for it. Friendbot
  // only exists on testnet, so key on the network id rather than `!isLive`.
  const showZeroState =
    isConnected &&
    activeNetwork.id === "testnet" &&
    balanceState.status !== "loading" &&
    balanceState.status !== "error" &&
    (balanceState.accountNotFound ||
      balanceState.isUnfunded ||
      nativeBalanceNum === 0);

  return (
    <div className="settings-page">
      <header className="header">
        <h1>{t("pageTitle")}</h1>
        <p>{t("pageDescription")}</p>
      </header>

      {/* Zero-balance testnet prompt: opens FriendbotModal */}
      {showZeroState && (
        <div
          className="friendbot-card wallet-zero-state"
          role="status"
          style={{ marginBottom: "1.5rem" }}
        >
          <div>
            <h2>{t("zeroState.title")}</h2>
            <p>
              {t("zeroState.description")}
            </p>
            {friendbotState.cooldownSecondsRemaining > 0 && (
              <p
                className="settings-status"
                style={{ marginTop: "0.5rem", fontSize: "0.875rem" }}
              >
                {t("zeroState.cooldown", { seconds: friendbotState.cooldownSecondsRemaining })}
              </p>
            )}
          </div>
          <button
            type="button"
            className="friendbot-button"
            onClick={openFriendbotModal}
            disabled={isDemoMode || connectionStatus !== "online"}
            title={
              connectionStatus !== "online"
                ? OFFLINE_BLOCKED_MESSAGE
                : isDemoMode
                  ? DEMO_MODE_BLOCKED_MESSAGE
                  : undefined
            }
          >
            {t("zeroState.fund")}
          </button>
        </div>
      )}

      {paymentStream.latestPayment && (
        <div
          role="status"
          aria-live="polite"
          style={{
            marginBottom: "1rem",
            padding: "0.875rem 1rem",
            border: "1px solid var(--color-success-border)",
            borderRadius: "0.5rem",
            background: "var(--color-success-bg)",
            color: "var(--color-success-text)",
          }}
        >
          {t("payment.received", {
            amount: paymentStream.latestPayment.amount,
            asset: paymentStream.latestPayment.assetCode,
          })}{" "}
          {t("payment.sentFrom", { sender: paymentStream.latestPayment.from })}
        </div>
      )}
      {paymentStream.status === "reconnecting" && (
        <p role="status" className="settings-toggle-hint">
          {paymentStream.error}
        </p>
      )}

      <Card title={t("connectionStatus.title")} ariaLabel={t("connectionStatus.ariaLabel")}>
        <div className="settings-section">
          <div className="wallet-status-row">
            <span
              className={`status-badge status-${
                status === "connected" ? "active" : "pending"
              }`}
            >
              {t(`connectionStatus.${status}`, { defaultValue: status })}
            </span>
          </div>

          {status === "connected" && address && (
            <dl className="wallet-detail-list">
              <div className="wallet-detail-row">
                <dt>{t("details.address")}</dt>
                <dd
                  style={{
                    fontFamily: "monospace",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                  }}
                >
                  {address}
                  <CopyButton value={address} label={t("details.address")}>
                    Copy
                  </CopyButton>
                </dd>
              </div>
              <div className="wallet-detail-row">
                <dt>{t("details.network")}</dt>
                <dd>{network ?? "Unknown"}</dd>
              </div>
              {nativeBalance !== undefined && (
                <div className="wallet-detail-row">
                  <dt>{t("details.currentBalance")}</dt>
                  <dd>
                    <HydrationStableBalance
                      stroopAmount={BigInt(
                        Math.round(nativeBalanceNum * 10_000_000)
                      )}
                    />
                  </dd>
                </div>
              )}
              {networkPassphrase && (
                <div className="wallet-detail-row">
                  <dt>{t("details.passphrase")}</dt>
                  <dd
                    style={{ fontFamily: "monospace", fontSize: "0.8125rem" }}
                  >
                    {networkPassphrase}
                  </dd>
                </div>
              )}
            </dl>
          )}

          {toast && (
            <p className="wallet-notice" role="status" aria-live="polite">
              {toast}
            </p>
          )}

          {status !== "connected" && error && (
            <p className="settings-status error" role="alert">
              {error}
            </p>
          )}

          {status === "unavailable" && (
            <p className="settings-toggle-hint">
              {t("freighterHint", {
                link: (
                  <a
                    href="https://www.freighter.app/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("freighterLink")}
                  </a>
                ),
              })}
            </p>
          )}

          <div className="form-actions">
            <WalletConnectButton showDetails={false} />
            {isConnected && (
              <Button
                variant="secondary"
                type="button"
                onClick={() => setReceiveOpen(true)}
              >
                {t("actions.receive")}
              </Button>
            )}
            {isConnected && (
              <Button
                variant="secondary"
                type="button"
                onClick={() => setPasskeyOpen(true)}
              >
                {t("actions.registerPasskey")}
              </Button>
            )}
          </div>
          <PasskeyRegistrationStepper
            isOpen={passkeyOpen}
            stellarAddress={address ?? ""}
            onClose={() => setPasskeyOpen(false)}
            onSuccess={(_credential) => {
              setPasskeyOpen(false);
              notifications.add({
                type: "success",
                title: t("passkeySuccess"),
                message: t("passkeyMessage"),
              });
            }}
          />
        </div>
      </Card>

      <FeeTierField />

      {/* Historical View & Asset Breakdown Card */}
      {isConnected && (
        <Card
          title={t("balanceCard.title")}
          ariaLabel={t("balanceCard.ariaLabel")}
        >
          <div className="wallet-balance-card">
            {balanceState.status === "loading" &&
            balanceState.balances.length === 0 ? (
              <div className="skeleton-form">
                <div className="skeleton-title" style={{ width: "40%" }} />
                <div className="skeleton-input" style={{ height: "120px" }} />
                <div className="skeleton-text" />
              </div>
            ) : balanceState.status === "error" &&
              balanceState.balances.length === 0 ? (
              <p className="settings-status error" role="alert">
                {t("balanceCard.errorLoadBalance")}
              </p>
            ) : (
              <>
                {balanceState.status === "error" && (
                  <p className="settings-status error" role="alert">
                    {t("balanceCard.errorRefreshBalance")}
                  </p>
                )}
                <BalanceSparkline series={balanceState.series} />

                {balanceState.balances.length > 0 ? (
                  <div style={{ marginTop: "1.5rem" }}>
                    <h3 style={{ fontSize: "1rem", marginBottom: "0.75rem" }}>
                      {t("balanceCard.holdingsTitle")}
                    </h3>
                    <AssetBreakdownTable
                      balances={balanceState.balances}
                      horizonUrl={activeNetwork.horizonUrl}
                      isLiveNetwork={activeNetwork.isLive}
                      account={address}
                      onRefreshBalance={refetchBalance}
                    />
                  </div>
                ) : null}
              </>
            )}
          </div>
        </Card>
      )}

      {isConnected && (
        <TransactionHistoryCard
          address={address}
          horizonUrl={activeNetwork.horizonUrl}
          networkId={activeNetwork.id}
          isConnected={isConnected}
        />
      )}

      <TokenAllowancesCard
        address={address}
        isConnected={isConnected}
        disabled={isDemoMode || connectionStatus !== "online"}
      />

      <Card title={t("about")}>
        <p>
          {t("aboutDescription")}
        </p>
      </Card>

      {/* Friendbot funding modal */}
      <FriendbotModal
        isOpen={friendbotOpen}
        address={address ?? ""}
        state={friendbotState}
        onFund={() => void handleFund()}
        onClose={closeFriendbotModal}
      />

      <ReceiveQRModal
        isOpen={receiveOpen}
        address={address ?? ""}
        networkPassphrase={networkPassphrase}
        onClose={() => setReceiveOpen(false)}
      />
    </div>
  );
}
