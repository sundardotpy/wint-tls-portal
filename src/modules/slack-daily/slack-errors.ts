// Slack's short error codes, with what to do about them. Pure, so it is tested.

const FIX: Record<string, string> = {
  channel_not_found: "Slack cannot show this bot that channel. For a private channel, invite the bot there (type /invite @botname in the channel). Also check the channel ID is from the same workspace as the bot.",
  not_in_channel: "The bot is not in that channel. Invite it (/invite @botname), or add the chat:write.public scope to post to a public channel without joining.",
  missing_scope: "The bot is missing a scope. Add chat:write under OAuth & Permissions, then reinstall the app to the workspace.",
  invalid_auth: "Slack did not accept the token. Paste the Bot User OAuth Token (it starts with xoxb-) again.",
  token_revoked: "That token was revoked. Reinstall the app and paste the new Bot User OAuth Token.",
  account_inactive: "The app or bot was deactivated or removed from the workspace. Reinstall it.",
  is_archived: "That channel is archived. Pick another channel.",
  restricted_action: "A workspace setting stops the bot posting there. Ask a Slack admin.",
};

/** "channel_not_found: Slack cannot show…", or just the code when there is nothing to add. */
export const slackHint = (code: string) => (FIX[code] ? `${code}: ${FIX[code]}` : code);
