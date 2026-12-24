// The RCA labels saved with each record, from the 16 Dec 2026 CX report. What each one means is in skills/cx-rca-playbook.md.
export const BREAK_POINTS = [
  "customer_to_bot", "bot_to_agent", "agent_to_internal_team", "internal_to_issuer", "back_to_customer", "not_established",
] as const;
export const CAUSES = [
  "knowledge_base", "bot", "agent", "internal_process", "product_tech", "partner", "customer_side", "not_established",
] as const;
export const JOURNEYS = [
  "kyc", "buy_payment", "sell_order", "repayment", "tds_form121", "sip", "referral", "account", "other",
] as const;
export const OUTCOMES = ["fixed", "compensated", "closed_without_fix", "open", "unknown"] as const;
export const PATTERNS = ["P1", "P2", "P3", "P4", "P5"] as const;
