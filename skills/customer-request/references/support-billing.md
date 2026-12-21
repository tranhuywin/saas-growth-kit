# Support and billing

Use when the sender already has an account and asks how to use the product, reports a bug, or asks about money. No PM/BA. Aim: answer within 12 hours with the account's true state.

Every lookup below is **read-only**. Changing a plan, cancelling or refunding is the founder's action, or one the founder asks for in chat for that exact case.

## Look the account up

Use the commands in growth.md > Billing (account lookup, subscription status at the provider, analytics events). Rules:
- Database: `SELECT` only, never against a write path of production. Provider API: `GET` only. Never print API keys; they are read from the file or env var growth.md names.
- Do not write customer emails or query results into the repo. Put them in the request file under the leads dir.
- Provider `none`: skip the provider lookup and say so in the reply logic ("no billing yet").

Typical provider lookups (adapt to growth.md): Creem `GET /customers/<id>/subscriptions`; Stripe `GET /v1/subscriptions?customer=<id>` with a restricted read-only key (`stripe subscriptions list --customer <id>` in the CLI).

## Request types

| Type | Signals | Handling |
|---|---|---|
| **Paid but no upgrade** | "paid but still Free", activation-slow or unmatched-webhook events | Compare provider status (active subscription) with the account's plan in your DB. Mismatch: tell the founder at once. Check whether the webhook arrived in the hosting logs. The founder activates by hand (growth.md "Manual plan activation") with the period end taken from the provider. Reply: apologise, say it is activated, do not blame the provider |
| **Cancel** | "cancel", "stop billing" | Point to the in-app route to the billing portal (it cancels at period end). State the end-of-period date from the account. Never cancel for them |
| **Refund / wrong charge / charged twice** | "refund", "charged twice", "didn't authorize" | 🚨 Top of the founder's list. Count the charges at the provider. The founder decides and refunds in the provider dashboard. Until then the reply says only "I'm looking into it" |
| **Card failed / past due** | past-due event, "card declined" | Explain how to update the card in the billing portal and the date the account reverts to Free if they do not |
| **How to** | "how do I..." | Check code and PRD. Exists: answer step by step using the real on-screen labels (read the route, do not guess button names). Missing: treat as a feature request, back to phase 1 |
| **Bug** | "doesn't work", error, screenshot | Reproduce on a dev server with similar data (plan, counts, browser). Reproduced: fix via phases 5-6, then reply. Not reproduced: ask one question (device, steps); watch session replay if the product has it |
| **Delete account / data** | "delete my account" | Tell the founder. Never delete |

## Reply

- Open with the answer, not a long apology.
- Billing: always give concrete dates (period end, activated, refunded) in the customer's time zone.
- Do not promise a refund or a fix date before it exists.
- Send through phase 7 (founder approves, then sends).
