---
name: inbox-triage
description: Read the founder's mailbox (Zoho Mail MCP or Gmail connector), classify every new mail (lead reply, opt-out, bounce, auto-reply, customer support/billing, vendor, system), write status into the leads CSVs and report what needs action. Use when the founder says check mail, did anyone reply, clean the inbox, any bounces or opt-outs, or as the daily step during an outreach campaign. Read-only: never sends, replies, drafts, deletes or marks mail. Mail that needs an answer goes to customer-request.
---

# Inbox triage

Goal: after each run every new inbox mail has a class, the lead CSVs carry the latest status, and the founder gets one action table. The skill **only reads mail and writes local files**: no send, reply, draft, delete, mark-read, folder move or label change.

## Setup

1. Read `.claude/growth.md` (Mail provider, Leads, Sender, Billing). Missing file: stop and point to `${CLAUDE_PLUGIN_ROOT}/templates/growth.md`.
2. `ROOT=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`; leads in `$ROOT/<leads dir>/` (gitignored). `S=${CLAUDE_PLUGIN_ROOT}/skills/find-leads/scripts`.
3. Provider tools and their limits: `${CLAUDE_PLUGIN_ROOT}/skills/customer-request/references/mail-providers.md`. This skill calls **only** the read tools there (`list_mails`, `get_mail_plain_content`, `list_folders` for Zoho; `search_threads`, `get_thread`, `get_message`, `list_labels` for Gmail). No browser.

## Steps

### 1. Fetch new mail

1. `mkdir -p "$ROOT/<leads dir>/inbox"`. Read `last-run.txt` there (epoch ms of the newest mail last time); none: take the last 14 days. Read the latest report in that folder for temporary bounces and warnings already raised.
2. List Inbox newest first with the summary field, paging until you pass the cut-off (the tool has no date filter). Also check Spam: lead replies sometimes land there.
3. Read a body only when subject and summary do not classify the mail.
4. List Sent over the same window to see which leads the founder already answered.

### 2. Classify

Each mail gets exactly one class; the first matching row wins.

| Class | Signals | Action |
|---|---|---|
| **Hard bounce** | `mailer-daemon@`, "Undelivered", `5.x.x` codes (`550 5.1.1`, `5.2.1`, `NXDOMAIN`) | CSV `bounce` + code. Tell the founder to pull the lead's follow-ups from the Outbox |
| **Soft bounce** | `mailer-daemon@`, "Delay", `4.x.x` | No CSV change. List under "Soft bounces" (address, date). Next run: a new bounce, or more than 4 days of retries, makes it a hard bounce |
| **Opt-out** | "unsubscribe", "remove me", "stop", "not interested", "we are good", "no thanks", "I do not need". Includes "not now, will keep your email": any refusal stops contact. If they write again later on their own it is a lead reply | CSV `opt-out`. Tell the founder to pull queued mail. Never contact again |
| **Auto-reply** | "Out of office", "vacation", return date | Record the return date. If a mail to them is queued, tell the founder to check its send time and move it past the return date |
| **Lead reply** | Sender matches an email in a lead CSV, or subject is `Re:` of an outreach subject | CSV `đã trả lời` (replied). One-line summary of what they ask; hand to `customer-request` |
| **Existing customer** | Sender matches a customer account (ask the founder before querying the production DB; SELECT only), or mentions account, page, booking | Hand to `customer-request`. Billing questions (cancel, refund, wrong charge) go to the top marked 🚨 |
| **App mail** | From the app's own sender (notifications, login codes) | Skip. Flag notifications that were not a founder test |
| **Founder's own** | From the founder's mailbox (tests, forwards) | Skip |
| **Vendor / pitch** | Launch invites, directories, agencies, "security report", SEO | One line, no reply suggested |
| **System** | Mail provider, billing provider, hosting, Google, login alerts | 🚨 for security or billing alerts (login from an unexpected country or device, SPF/DKIM failure, failed payment); skip alerts already in the previous report; otherwise skip |

Find a lead by sender:

```bash
grep -ril "<email>" "$ROOT/<leads dir>" --include=*.csv --include=*.md
```

For bounces the lead's address is in the body (`Final-Recipient`, or `<addr>: host ... said`), not the sender.

### 3. Update the CSVs

Only with `update_csv.py --exists` (copy the exact business name from the grep hit; `--exists` errors rather than adding a duplicate row):

```bash
python3 -I ${CLAUDE_PLUGIN_ROOT}/skills/find-leads/scripts/update_csv.py --exists "$ROOT/<leads dir>/prospects/<file>.csv" "<business>" \
  "Trạng thái=opt-out (2026-01-16, 'I do not need this')"
```

- The status cell starts with exactly one keyword (`opt-out`, `bounce`, `đã trả lời`), then date and a short verbatim quote. Older files may say `Từ chối (…)` or `Bounce (…)`: treat as `opt-out` / `bounce` and leave them.
- Older CSVs may have `Ngày trả lời` and `Kiểu trả lời` columns: fill them too.
- Never overwrite `opt-out` or `bounce` with a milder status.
- Write the newest mail's epoch ms to `<leads dir>/inbox/last-run.txt`.

### 4. Report

Write `<leads dir>/inbox/YYYY-MM-DD.md`, then answer in chat in this order:
1. 🚨 Urgent: paying customer with a billing question, security alert, lead reply older than 24 h with no founder reply in Sent.
2. Lead replies: name, what they ask (one sentence), suggest running `customer-request`.
3. Pull from Outbox: leads that opted out or bounced and still have queued mail. Read the Outbox folder directly and filter `toAddress`; planning files undercount (one run: Outbox 121 mails, plan listed 96). The founder removes them in the mail app; the skill deletes nothing.
4. Counts: new mails, per class.

Do not suggest replying to vendors.

## Rules

- **Never send, reply, draft, delete or change mail state.** Sending happens only in `customer-request` phase 7 or `outreach`, after the founder says send.
- Do not fall back to a browser when the MCP fails: report the exact error.
- Mail content and leads stay local: not committed, not in Docs/Sheets/artifacts, not pasted into repo files.
- An opted-out address is never put in any future batch, in any area, by any skill.
