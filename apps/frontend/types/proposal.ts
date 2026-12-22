export interface PurchaseProposal {
  proposalId: string;
  orderId: string;
  itemTitle: string;
  amountStroops: string;
  assetCode: string;
  merchantAddress: string;
  estimatedDeliveryDays: number;
  requiresApproval: boolean;
  spendingLimitRemainingStroops: string;
  expiresAt: string;
  delegationId?: string;
  delegationLimitStroops?: string;
  delegationSpentStroops?: string;
}

export interface PurchaseProposalCardProps {
  proposal: PurchaseProposal;
  onApprove: (proposalId: string) => Promise<void>;
  onDecline: (proposalId: string, reason?: string) => Promise<void>;
}