// The 6:30 PM queue check, read from Robylon (pure part; queue-live.ts does the calling): how far the chats are cleared and what is waiting in email. Four `search_conversations`
// calls, each answered by `total_count` (never by paging). Filters and the exact status spelling follow Robylon's schema notes.

export const DEFAULT_WORKSPACE = "869519a6-ac5d-4ace-8694-a0f4667bd3bb"; // wintwealth, Asia/Kolkata
// Every chat channel: always all of them, never just the web widget (that one alone showed 0 while 15 chats waited elsewhere).
export const CHAT_CHANNELS = ["ROBYLON", "WHATSAPP", "INSTAGRAM", "FACEBOOK", "SLACK", "APP_STORE", "GOOGLE_MY_BUSINESS", "GOOGLE_PLAY_STORE"];
const EMAIL = ["ROBYLON_EMAIL"];
/** Robylon's own spelling of the status, typo included. Any other spelling is rejected. */
export const CUSTOMER_RESPONDED = "Customer reponded";

export type Search = { total_count: number; conversations: { short_id: number; first_customer_message_at: string; channel: string }[] };
export type SearchFn = (args: object) => Promise<Search>;

export type Queue = {
  chats: { waiting: number; oldest: { at: string; shortId: number } | null };
  emails: { unassigned: number; customerResponded: number; customerRespondedUnassigned: number };
};

/** The four checks. `search` is Robylon's search_conversations; the workspace is added by the caller. */
export async function readQueue(search: SearchFn): Promise<Queue> {
  const chats = await search({
    sort: "chat_first_user_message_at", sort_direction: "asc", limit: 1,
    filters: { channels: CHAT_CHANNELS, chat_status: ["OPEN"], human_agents: ["Unassigned"] },
  });
  const unassigned = await search({ limit: 1, filters: { channels: EMAIL, chat_status: ["OPEN"], human_agents: ["Unassigned"] } });
  const responded = await search({ limit: 1, filters: { channels: EMAIL, chat_status: [CUSTOMER_RESPONDED] } });
  const respondedUnassigned = await search({ limit: 1, filters: { channels: EMAIL, chat_status: [CUSTOMER_RESPONDED], human_agents: ["Unassigned"] } });
  const first = chats.conversations[0];
  return {
    chats: { waiting: chats.total_count, oldest: first ? { at: first.first_customer_message_at, shortId: first.short_id } : null },
    emails: { unassigned: unassigned.total_count, customerResponded: responded.total_count, customerRespondedUnassigned: respondedUnassigned.total_count },
  };
}
