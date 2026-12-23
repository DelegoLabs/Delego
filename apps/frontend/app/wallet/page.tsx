"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Sep0024InteractiveSession } from "@delegolabs/types";
import { Button, Card } from "@delegolabs/ui";
import { PasskeyRegistrationStepper } from "../../components/wallet/PasskeyRegistrationStepper";
import { FriendbotModal } from "../../components/wallet/FriendbotModal";
import { ReceiveQRModal } from "../../components/wallet/ReceiveQRModal";
import { Sep24InteractiveModal } from "../../components/wallet/Sep24InteractiveModal";
import { TransactionHistoryCard } from "../../components/wallet/TransactionHistoryCard";
import {
  initiateSep24Transfer,
  type Sep24Action,
  type Sep24AssetCode,
} from "../../lib/anchor/sep24";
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
import {
  AssetBreakdownTable,
  type PendingSep24Action,
} from "../../components/wallet/AssetBreakdownTable";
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

const STATUS_LABEL: Record<string, string> = {
  checking: "Checking for Freighter…",
  unavailable: "Freighter extension not detected",
  disconnected: "Not connected",
  connecting: "Connecting…",
  connected: "Connected",
  error: "Connection error",
};

export default function WalletPage() {
  const { status, address, network, networkPassphrase, error, toast } = useWallet();
  const { network: activeNetwork } = useNetwork();
  const notifications = useNotifications();
  const [passkeyOpen, setPasskeyOpen] = useState(false);
  const [friendbotOpen, setFriendbotOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [sep24Session, setSep24Session] =
    useState<Sep0024InteractiveSession | null>(null);
  const [sep24ModalOpen, setSep24ModalOpen] = useState(false);
  const [pendingSep24Action, setPendingSep24Action] =
    useState<PendingSep24Action | null>(null);
  const [sep24Error, setSep24Error] = useState<string | null>(null);
  const sep24RequestIdRef = useRef(0);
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
        title: "Testnet account funded",
        message: "Friendbot sent 10,000 XLM to your connected wallet.",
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
  // SEP-0024 Anchor Deposit / Withdraw
  // -------------------------------------------------------------------------
  useEffect(() => {
    sep24RequestIdRef.current += 1;
    setSep24ModalOpen(false);
    setSep24Session(null);
    setPendingSep24Action(null);
    setSep24Error(null);
  }, [address]);

  const handleSep24Action = useCallback(
    async (assetCode: Sep24AssetCode, action: Sep24Action) => {
      if (!address || isDemoMode || connectionStatus !== "online") return;

      const requestId = ++sep24RequestIdRef.current;
      setSep24Error(null);
      setPendingSep24Action({ assetCode, action });

      try {
        const session = await initiateSep24Transfer({
          assetCode,
          action,
          account: address,
        });
        if (sep24RequestIdRef.current !== requestId) return;
        setSep24Session(session);
        setSep24ModalOpen(true);
      } catch (err) {
        if (sep24RequestIdRef.current !== requestId) return;
        setSep24Error(
          err instanceof Error
            ? err.message
            : `Could not initiate ${action} for ${assetCode}.`
        );
      } finally {
        if (sep24RequestIdRef.current === requestId) {
          setPendingSep24Action(null);
        }
      }
    },
    [address, isDemoMode, connectionStatus]
  );

  const closeSep24Modal = useCallback(() => {
    setSep24ModalOpen(false);
    setSep24Session(null);
  }, []);

  const handleSep24Success = useCallback(
    (transactionId: string) => {
      const actionLabel =
        sep24Session?.action === "withdraw" ? "Withdrawal" : "Deposit";
      const assetLabel = sep24Session?.assetCode ?? "Anchor";
      setSep24ModalOpen(false);
      setSep24Session(null);
      addNotification({
        type: "success",
        title: `${actionLabel} completed`,
        message: `${assetLabel} transfer (${transactionId}) has been confirmed.`,
        href: "/wallet",
      });
    },
    [addNotification, sep24Session]
  );

  // -------------------------------------------------------------------------
  // Zero-state visibility
  // -------------------------------------------------------------------------
  const showZeroState =
    isConnected &&
    !activeNetwork.isLive &&
    balanceState.status !== "loading" &&
    (balanceState.accountNotFound ||
      balanceState.isUnfunded ||
      nativeBalanceNum === 0);

  return (
    <div className="settings-page">
      <header className="header">
        <h1>Wallet</h1>
        <p>Connect your Stellar wallet via the Freighter browser extension</p>
      </header>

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
          Received {paymentStream.latestPayment.amount}{" "}
          {paymentStream.latestPayment.assetCode} from{" "}
          {paymentStream.latestPayment.from}.
        </div>
      )}
      {paymentStream.status === "reconnecting" && (
        <p role="status" className="settings-toggle-hint">
          {paymentStream.error}
        </p>
      )}

      <Card title="Connection" ariaLabel="Wallet connection status">
        <div className="settings-section">
          <div className="wallet-status-row">
            <span
              className={`status-badge status-${
                status === "connected" ? "active" : "pending"
              }`}
            >
              {STATUS_LABEL[status] ?? status}
            </span>
          </div>

          {status === "connected" && address && (
            <dl className="wallet-detail-list">
              <div className="wallet-detail-row">
                <dt>Address</dt>
                <dd
                  style={{
                    fontFamily: "monospace",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                  }}
                >
                  {address}
                  <CopyButton value={address} label="Copy wallet address">
                    Copy
                  </CopyButton>
                </dd>
              </div>
              <div className="wallet-detail-row">
                <dt>Network</dt>
                <dd>{network ?? "Unknown"}</dd>
              </div>
              {nativeBalance !== undefined && (
                <div className="wallet-detail-row">
                  <dt>Current XLM Balance</dt>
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
                  <dt>Passphrase</dt>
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
              Install the{" "}
              <a
                href="https://www.freighter.app/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Freighter wallet extension
              </a>{" "}
              to connect your Stellar account to Delego.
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
                Receive / Show QR
              </Button>
            )}
            {isConnected && (
              <Button
                variant="secondary"
                type="button"
                onClick={() => setPasskeyOpen(true)}
              >
                Register passkey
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
                title: "Passkey registered",
                message:
                  "This device can approve agent transactions without a browser-extension prompt.",
              });
            }}
          />
        </div>
      </Card>

      <FeeTierField />

      {/* Historical View & Asset Breakdown Card */}
      {isConnected && (
        <Card
          title="Balance History & Asset Breakdown"
          ariaLabel="Balance History and Assets"
        >
          <div className="wallet-balance-card">
            {balanceState.status === "loading" ? (
              <div className="skeleton-form">
                <div className="skeleton-title" style={{ width: "40%" }} />
                <div className="skeleton-input" style={{ height: "120px" }} />
                <div className="skeleton-text" />
              </div>
            ) : balanceState.status === "error" ? (
              <p className="settings-status error" role="alert">
                Could not load account balance and history from Horizon.
              </p>
            ) : (
              <>
                <BalanceSparkline series={balanceState.series} />

                {balanceState.balances.length > 0 ? (
                  <div style={{ marginTop: "1.5rem" }}>
                    <h3 style={{ fontSize: "1rem", marginBottom: "0.75rem" }}>
                      Holdings
                    </h3>
                    {sep24Error && (
                      <p
                        className="settings-status error"
                        role="alert"
                        style={{ marginBottom: "0.75rem" }}
                      >
                        {sep24Error}
                      </p>
                    )}
                    <AssetBreakdownTable
                      balances={balanceState.balances}
                      horizonUrl={activeNetwork.horizonUrl}
                      isLiveNetwork={activeNetwork.isLive}
                      onSep24Action={(assetCode, action) => {
                        void handleSep24Action(assetCode, action);
                      }}
                      pendingSep24Action={pendingSep24Action}
                      sep24Disabled={isDemoMode || connectionStatus !== "online"}
                      sep24DisabledReason={
                        connectionStatus !== "online"
                          ? OFFLINE_BLOCKED_MESSAGE
                          : isDemoMode
                            ? DEMO_MODE_BLOCKED_MESSAGE
                            : undefined
                      }
                    />
                  </div>
                ) : null}

                {/* Zero-state card with Friendbot modal trigger */}
                {showZeroState && (
                  <div
                    className="friendbot-card wallet-zero-state"
                    role="status"
                    style={{ marginTop: "1.5rem" }}
                  >
                    <div>
                      <h2>Fund your testnet account</h2>
                      <p>
                        This connected account does not have an active XLM
                        balance yet. Use the Friendbot testnet faucet to fund
                        it with free testnet tokens.
                      </p>
                      {friendbotState.cooldownSecondsRemaining > 0 && (
                        <p
                          className="settings-status"
                          style={{ marginTop: "0.5rem", fontSize: "0.875rem" }}
                        >
                          Next request in{" "}
                          <strong>
                            {friendbotState.cooldownSecondsRemaining}s
                          </strong>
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
                      Fund your account
                    </button>
                  </div>
                )}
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

      <Card title="About Soroban Permissions">
        <p>
          Once connected, your wallet address is used to grant scoped spending
          permissions to AI agents. Delego never has access to your private key
          — every transaction is signed locally in the Freighter extension
          before it is submitted to Stellar.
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

      <Sep24InteractiveModal
        isOpen={sep24ModalOpen}
        session={sep24Session}
        onClose={closeSep24Modal}
        onSuccess={handleSep24Success}
        onRefreshBalance={refetchBalance}
      />
    </div>
  );
}
