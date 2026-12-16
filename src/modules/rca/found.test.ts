import { describe, expect, it } from "vitest";
import { mergeIdentifiers } from "./identifiers";
import { buildFound, revealFound, sourceContacts, typedIn } from "./found";

const chat = "https://app.robylon.ai/unified-inbox/share/227122";
const thread = "https://wint-wealth.slack.com/archives/C04GPTW0H1S/p1797415128426029";
const other = "https://wint-wealth.slack.com/archives/C04GPTW0H1S/p1797000000000000";

describe("found data", () => {
  const chatRaw = JSON.stringify({ turns: [
    { by: "customer", text: "mail me at asha.rao@example.com" },
    { by: "bot", text: "call us on 9000000000" },
  ] });
  const threadRaw = "User 9845465983, raised by ops@wintwealth.com";
  const otherRaw = "User 9123456780";
  const { values: handles } = mergeIdentifiers({}, [chatRaw, threadRaw, otherRaw].join("\n"));
  const hit = (tool: string, ref: string, raw: string, customer = "") =>
    ({ tool, ref, text: "", customer, contacts: sourceContacts(tool, raw, customer, handles) });
  const hits = [
    hit("robylon_get_chat", chat, chatRaw, "Asha"),
    hit("slack_read_thread", thread, threadRaw),
    hit("slack_read_thread", other, otherRaw),
  ];

  it("takes only the used sources, and no bot, staff or other-customer contact", () => {
    const found = buildFound(
      [{ ref: `${thread}?thread_ts=1797415128.426029`, note: "Raised" }, { ref: `${chat}99`, note: "made up" }],
      typedIn(`check ${chat}`, handles),
      hits,
    );
    expect(found.links.map((l) => l.kind)).toEqual(["slack", "robylon"]);
    expect(found.name).toBe("Asha");
    expect(JSON.stringify(found)).not.toContain("9845465983");
    expect(revealFound(found, handles).contacts.map((c) => c.value).sort()).toEqual(["9845465983", "asha.rao@example.com"]);
    expect(revealFound(found, {}).contacts).toEqual([]);
  });
});
