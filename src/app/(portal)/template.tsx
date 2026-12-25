// Fades each page in as you move between them. A template, not the layout, because it starts afresh on every page; changing the
// date, a filter or a tab inside a page does not replay it.
export default function PortalTemplate({ children }: { children: React.ReactNode }) {
  return <div className="motion-page">{children}</div>;
}
