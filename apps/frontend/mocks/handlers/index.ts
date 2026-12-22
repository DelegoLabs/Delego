import { delegationHandlers } from "./delegations";
import { orderHandlers } from "./orders";
import { escrowHandlers } from "./escrows";
import { disputeHandlers } from "./disputes";
import { contractHandlers } from "./contracts";
import { healthHandlers } from "./health";
import { capabilitiesHandlers, pendingApprovalHandlers } from "./approvals";
import { erasureHandlers } from "./erasure";
import { pushHandlers } from "./push";
import { merchantHandlers } from "./merchants";
import { subscriptionHandlers } from "./subscriptions";
import { evidenceHandlers } from "./evidence";
import { questionHandlers } from "./questions";

/**
 * Default handler set for tests, Storybook, and dev-mode mocking (FE-045).
 *
 * Individual test files can override a single resource with a scenario
 * variant (see mocks/handlers/{delegations,orders,escrows,approvals}.ts) via
 * `server.use(delegationHandlersEmpty)` / `worker.use(...)`.
 */
export const handlers = [
  ...delegationHandlers,
  ...orderHandlers,
  ...escrowHandlers,
  ...disputeHandlers,
  ...contractHandlers,
  ...healthHandlers,
  ...capabilitiesHandlers,
  ...pendingApprovalHandlers,
  ...erasureHandlers,
  ...pushHandlers,
  ...merchantHandlers,
  ...subscriptionHandlers,
  ...evidenceHandlers,
  ...questionHandlers,
];

export {
  delegationHandlers,
  delegationHandlersEmpty,
  delegationHandlersError,
  delegationHandlersPaginated,
  resetDelegations,
  seedDelegations,
} from "./delegations";
export {
  orderHandlers,
  orderHandlersEmpty,
  orderHandlersError,
  orderHandlersPaginated,
  resetOrders,
  seedOrder,
  seedOrders,
  DUAL_CONTROL_THRESHOLD_STROOPS,
  DELEGATION_OWNERS,
} from "./orders";
export {
  capabilitiesHandlers,
  capabilitiesHandlersDisabled,
  capabilitiesHandlersUnavailable,
  capabilitiesHandlersApprovalNoteUnsupported,
  capabilitiesHandlersErasureUnsupported,
  pendingApprovalHandlers,
  pendingApprovalHandlersEmpty,
  buildPendingApprovalFixtures,
  resetPendingApprovals,
  seedPendingApprovals,
  type PendingApprovalFixture,
  buildDualControlOrder,
} from "./approvals";
export {
  erasureHandlers,
  resetErasureRequest,
  ERASURE_COOLDOWN_DAYS,
} from "./erasure";
export {
  escrowHandlers,
  escrowHandlersEmpty,
  escrowHandlersError,
  escrowHandlersPaginated,
  seedEscrows,
  resetEscrows,
} from "./escrows";
export {
  disputeHandlers,
  disputeHandlersUnauthorized,
  resetDisputes,
  resetDisputeResponses,
  seedDisputes,
} from "./disputes";
export { contractHandlers } from "./contracts";
export { healthHandlers } from "./health";
export { applyDemoWorld } from "./applyDemoWorld";
export {
  pushHandlers,
  pushHandlersError,
  resetPushSubscriptions,
  getPushSubscriptions,
} from "./push";

export {
  merchantHandlers,
  merchantHandlersEmpty,
  merchantHandlersError,
  storefrontHandlerNotFound,
  seedMerchants,
  resetMerchants,
} from "./merchants";

export {
  subscriptionHandlers,
  subscriptionHandlersEmpty,
  subscriptionHandlersError,
  seedSubscriptions,
  resetSubscriptions,
} from "./subscriptions";

export {
  evidenceHandlers,
  evidenceHandlersNotFound,
  evidenceHandlersError,
  seedEvidence,
  resetEvidence,
} from "./evidence";

export {
  questionHandlers,
  resetProductQuestions,
} from "./questions";
