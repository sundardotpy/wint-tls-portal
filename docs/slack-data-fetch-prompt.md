# Prompt: pull Slack data for the CX TL Portal

Give one copy of this prompt to each agent. Change only the three values in the **Job** block (channel, month, output name).
Run one agent per channel per month so they can work in parallel. Upload the files they produce.

---

## The prompt (copy from here)

You are collecting raw data from Slack for an internal analytics project. You are **only reading and copying**. Do not summarise, interpret, correct, merge, drop or "clean up" anything. If something is unclear, copy it as it is and add a note.

### Job
- Slack channel: `{CHANNEL_NAME}` (id `{CHANNEL_ID}`)
- Month to collect: `{YYYY-MM}` (messages posted from the 1st 00:00 to the last day 23:59, **India time, IST, UTC+05:30**)
- Output file name: `slack_{CHANNEL_NAME}_{YYYY-MM}.jsonl`

### What to collect
Every top-level message posted in that channel in that month, **including messages posted by bots and workflows**, plus for each one:
1. All thread replies (in order).
2. All emoji reactions, with the emoji name and the names of the people who reacted.
3. The permalink to the message.

Do not skip messages that look like noise (greetings, "ok", "thanks"). Do not collect other months. If the channel has no messages in the month, produce an empty file and say so.

### Output format
One JSON object per line (JSON Lines, UTF-8, no blank lines, no trailing commas, no markdown fences in the file). Each line is **one top-level message** with exactly these keys, in this order:

```json
{
  "channel": "cx-leave-request",
  "message_ts": "1788252120.123456",
  "posted_at_ist": "2026-09-01T10:42:00+05:30",
  "author": "Leave Workflow",
  "author_is_bot": true,
  "text": "full message text exactly as shown, line breaks kept as \n",
  "fields": {"Leave Type": "Full Day", "Start Date": "2026-09-03", "End Date": "2026-09-03", "Reason": "Not well", "TL": "@Yashika"},
  "permalink": "https://wintwealth.slack.com/archives/C0A66509BC6/p1788252120123456",
  "reactions": [{"emoji": "white_check_mark", "users": ["Neha Chaturvedi"]}],
  "replies": [
    {"message_ts": "1788252300.000200", "posted_at_ist": "2026-09-01T10:45:00+05:30", "author": "Neha Chaturvedi", "text": "Approved"}
  ],
  "notes": ""
}
```

Rules for each key:
- `message_ts`: the Slack timestamp string exactly as Slack gives it. This is the unique id; there must be no duplicates in the file.
- `posted_at_ist`: ISO 8601 with the `+05:30` offset, to the second. Convert from the Slack timestamp; do not guess.
- `author`: the display name of the poster (the workflow or bot name if it is automated). `author_is_bot`: `true` or `false`.
- `text`: the complete visible text. For workflow forms, include the labels and values exactly as shown. Keep names and spellings exactly as written, including typos and extra spaces.
- `fields`: if the message is a form or workflow with labelled values, copy each label and value as a string pair. Dates as shown in the message, **plus** if the date is written in a different style (for example `3 Sep`), keep it as written; do not reformat. If the message has no labelled values, use `{}`.
- `reactions`: one entry per emoji, `users` as display names. Use `[]` if none.
- `replies`: thread replies only (not the parent), oldest first. Use `[]` if none.
- `permalink`: the real link to the message.
- `notes`: leave `""` unless something is odd. Examples of what to note: `"message was edited"`, `"message deleted placeholder"`, `"attachment not readable"`, `"could not see reactions"`, `"author name unclear"`. Never put your own interpretation of the content here.

Sort lines by `message_ts` ascending.

### Also produce a short summary file
`slack_{CHANNEL_NAME}_{YYYY-MM}.summary.txt` containing exactly these lines, filled in:
```
channel: 
month: 
messages_top_level: 
messages_with_replies: 
messages_with_reactions: 
first_message_ist: 
last_message_ist: 
bot_messages: 
problems: (one line each, or "none")
```

### Check before you finish
1. The number of lines in the `.jsonl` equals `messages_top_level` in the summary.
2. Every line parses as JSON, and every `message_ts` is unique.
3. The first and last `posted_at_ist` fall inside the month in IST.
4. You did not collect any message twice, and you did not collect a thread reply as a top-level line.
5. If you could not read part of the channel (access, rate limits, deleted history), say exactly which dates are missing under `problems`. A file that is honest about a gap is better than a file that looks complete.

### Do not
- Do not paraphrase or shorten text. Do not translate.
- Do not fix names, dates or spellings. Do not merge duplicates. Do not drop "cancelled" or "rejected" requests.
- Do not add keys, rename keys, or change the order.
- Do not include personal messages, DMs, or other channels.
- Do not use any data you already "know". Only what you read in Slack.

---

## Suggested jobs (run in parallel)

| Channel | Id | Months | Why |
|---|---|---|---|
| `cx-leave-request` | `C0A66509BC6` | 2026-01 to 2026-08 (one agent per month) | Leave history for Jan to Aug. September is already loaded. |
| `cx-leave-request` | `C0A66509BC6` | 2026-09, 2026-10 | Re-check September and add October |

Add other channels here as you decide (roster changes, late or login issues, team announcements). Each needs the same Job block.

## Checking a file before you upload it

```bash
python3 scripts/check_slack_export.py slack_cx-leave-request_2026-08.jsonl
```

It checks the format, duplicate ids and the IST month, and prints a one-line summary. Upload the `.jsonl` and the `.summary.txt` together.
