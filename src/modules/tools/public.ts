// Which tool collections the public page may show.
import type { Tool, ToolCollection } from "./types";

// Tools the view-only link must not show: they hold credentials or give access to data the associates should not see.
const HIDDEN = [/meta\s*base/i, /sql\s*queries/i, /user\s*credentials/i];
// Links TLs add from the Tools page are hidden too: nobody has checked them for the no-login page.
const hidden = (t: Tool) => HIDDEN.some((re) => re.test(t.name)) || t.icon === "metabase" || Boolean(t.addedBy);

/** The tools for the no-login page: sensitive ones removed, plus CX Wiki marked as coming soon. Filtering happens here, on the server. */
export function publicCollections(all: ToolCollection[]): ToolCollection[] {
  const wiki: Tool = { id: -1, name: "CX Wiki", url: null, kind: "website", icon: null, soon: true };
  return all.map((c) => {
    const tools = c.tools.filter((t) => !hidden(t));
    return c.name === "CX" ? { ...c, tools: [wiki, ...tools] } : { ...c, tools };
  });
}
