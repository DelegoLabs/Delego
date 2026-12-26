"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Button, Card } from "@delegolabs/ui";
import { useOrders } from "../../../hooks/useOrders";
import { useNetwork } from "../../../hooks/useNetwork";
import dynamic from "next/dynamic";
import { ReceiptPanel } from "../../../components/orders/ReceiptPanel";
import { TaxBreakdownPanel } from "../../../components/orders/TaxBreakdownPanel";
import { computeTaxBreakdown } from "../../../lib/taxBreakdown";
import { receiptFeeStroops, receiptSubtotalStroops } from "../../../lib/receipts";
import { PathPaymentQuotePanel } from "../../../components/orders/PathPaymentQuoteVisualizer";
import { stroopsToDecimal } from "../../../hooks/usePathPaymentQuote";
import { getConfiguredContracts } from "../../../lib/contracts";
import { OrderTrackingCard } from "../../../components/orders/OrderTrackingCard";
import { EscrowTimeline } from "../../../components/orders/EscrowTimeline";
import { OrderStatusBadge } from "../../../components/orders/OrderStatusBadge";
import { CopyButton } from "../../../components/wallet/CopyButton";

const OnChainVerificationPanel = dynamic(
  () =>
    import("../../../components/escrows/OnChainVerificationPanel").then(
      (m) => m.OnChainVerificationPanel
    ),
  { ssr: false }
);

/** Order detail page — buyer-facing receipt for a single order (proof of purchase). */
export default function OrderDetailPage() {
  const params = useParams();
  const orderId = (params?.id as string) ?? "";
  const { orders, loading } = useOrders({ pollIntervalMs: 15_000 });
  const order = orders.find((o) => o.id === orderId);
  const { networkId } = useNetwork();

  if (loading && orders.length === 0) {
    return (
      <div className="settings-page">
        <div className="card skeleton">
          <div className="skeleton-title" />
          <div className="skeleton-text" />
          <div className="skeleton-text" />
          <div className="skeleton-text" />
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="settings-page">
        <Card title="Order not found" ariaLabel="Order not found">
          <p>
            No order could be found with ID <code>{orderId}</code>.
          </p>
          <Link href="/orders" prefetch={true}>
            <Button variant="primary">← Back to Transaction History</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const permissionsContract = getConfiguredContracts(networkId).find(
    (c) => c.name === "permissions"
  );

  const fee = receiptFeeStroops(order);
  const tax = computeTaxBreakdown({
    subtotalStroops: receiptSubtotalStroops(order),
    networkFeeStroops: fee,
    category: (order as { category?: string | null }).category,
  });
  const transactionHash =
    order.transactionHash ??
    (typeof order.metadata?.transactionHash === "string"
      ? order.metadata.transactionHash
      : null);
  const escrowContractId = order.escrowContractId ?? null;

  return (
    <div className="settings-page">
      <div className="no-print order-detail-toolbar">
        {/* Single, low-cost link — viewport prefetch is fine (#621). */}
        <Link href="/orders" prefetch={true} className="receipt-back-link">
          ← Back to Transaction History
        </Link>
        <Button
          variant="primary"
          onClick={() => window.print()}
          aria-label="Print receipt for this order"
        >
          🖨 Print Receipt
        </Button>
      </div>

      <div className="no-print">
        <Card title="Escrow & Settlement" ariaLabel="Escrow and settlement details">
          <dl className="receipt-meta">
            <div className="receipt-meta-row">
              <dt>Escrow status</dt>
              <dd>
                <OrderStatusBadge status={order.status} />
              </dd>
            </div>
            <div className="receipt-meta-row">
              <dt>Stellar transaction hash</dt>
              <dd>
                {transactionHash ? (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <code data-testid="order-transaction-hash">
                      {transactionHash}
                    </code>
                    <CopyButton
                      value={transactionHash}
                      label="Copy transaction hash"
                    />
                  </span>
                ) : (
                  <span>Not available yet</span>
                )}
              </dd>
            </div>
            <div className="receipt-meta-row">
              <dt>Escrow contract</dt>
              <dd>
                {escrowContractId ? (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.75rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <code>{escrowContractId}</code>
                    <Link
                      href={`/escrows/${encodeURIComponent(escrowContractId)}`}
                      prefetch={true}
                      className="receipt-back-link"
                      style={{ marginBottom: 0 }}
                    >
                      View Escrow Details
                    </Link>
                  </span>
                ) : (
                  <span>Not yet escrowed</span>
                )}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      {/* Pre-approval view: expanded so the tax estimate is visible up front (#723). */}
      <div className="no-print">
        <Card title="Order summary">
          <TaxBreakdownPanel
            breakdown={tax}
            networkFeeStroops={fee.toString()}
            defaultExpanded
            variant="checkout"
          />
          <PathPaymentQuotePanel
            destinationAsset={(order.currency || "USDC").toUpperCase()}
            destinationAmount={stroopsToDecimal(order.totalStroops ?? 0)}
          />
        </Card>
      </div>

      <ReceiptPanel order={order} />

      <EscrowTimeline order={order} />

      <div className="no-print">
        <OrderTrackingCard order={order} />
      </div>

      <div className="no-print">
        <OnChainVerificationPanel
          kind="permission"
          receiptKey={order.delegationId}
          contractAddress={
            permissionsContract?.addressValid
              ? (permissionsContract.address as string)
              : null
          }
          localData={{
            amount: String(order.totalStroops ?? order.amount ?? ""),
            merchantId: order.merchantId ?? "",
          }}
          compareFields={["amount", "merchantId"]}
          fieldLabels={{ amount: "Amount", merchantId: "Merchant" }}
        />
      </div>
    </div>
  );
}
