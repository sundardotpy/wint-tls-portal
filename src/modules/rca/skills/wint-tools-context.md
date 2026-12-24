# Wint Internal Lookup Tools (Finder, Mixpanel, CleverTap)

Note: **CX QA Ops** (`cx_qa_ops`) is the **knowledge base / QA MCP connector**, NOT a human team. Never make "CX Ops" an owner — use real teams (`CX`, `CX TL`, `Product / Tech`, `Asset Ops`, `Bot / QA`, `Compliance`, `Issuer / Partner`).

When the evidence does not show the customer's state and no database check fits, name the exact tab below in `stillUnclear`. If a chat has `withheld_internal_notes` and the answer is likely in one, ask for that note there.

## 1. Wint Finder (Appsmith internal lookup app)
Takes mobile number (unless noted). Key pages & tabs:
- **About User**: User ID, Email, Display Name, RM Name.
  - `Bond Transactions` (`BUY/SELL`, `REPAYMENTS`: ISIN, Transacted_on_IST, Total_repayment, Post_tds_interest, TDS_Deducted, Principal_repayment)
  - `RFQ` (payment_status, settlementstatus, dealstatus, order_status, scheduled_settlement_date)
  - `SEBI KYC` (`KYC Steps`, `KYC Details`, `KYC Statuses`, `Bond Nominee Details`, `Bank Account Change`)
  - `SIP` (`Autopay`, `Active SIP Theme`, `SIP Orderid`)
  - `Matured Bonds` (phone input: maturitydate, exit_type, sell_orders, sell_order_status)
  - `Referral Validation` (inputs: Referrer user ID, Referee user ID → signup_time_ist, signup_order, result, gap_from_first, referred_by_userid)
- **Form 121**: `List of Entities`, `Submitted forms` (form_id, entity, tax_year, submission_time)
- **FD**: `Upswing & Suryoday FD`, `Unity Bank` (KYC, Unity SA, FD account no, maturity), `FD Orders`
- **Liquidity**: `DDPI status` (`ddpi_status`, `is_active`), `Sell orders (online)` (`order_status`, `xirr`, `brokerage_percentage`, `scheduled_settlement_date`)
- **Referral_Program**: `List of referred user (v5)` (userid, mobile_number, KYC status, buy_count, reward_scheme), `List of reward and status`
- **Family_Account** & **Account_deletion_Info**
- **API**: `Master Report` / `Taxation Report` (by User ID), `Error in Esign` (by Mobile Number → `address_proof_name`, `e_sign_name`, `error_message`)

## 2. Mixpanel
Use when you need **user app/web activity** (whether the user clicked a link, viewed a screen, dropped off during KYC/payment/sell, or triggered an error event).

## 3. CleverTap
Use when you need **comms delivery & subscription status** (whether an email, WhatsApp, SMS, or push notification was actually sent/delivered to the user, or if they unsubscribed/bounced).
