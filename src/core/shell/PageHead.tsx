// The title bar of every page: a 48px row that sticks to the top of the page panel, with the page's controls on its right.
export function PageHead({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <>
      <header className="sticky top-0 z-20 flex min-h-12 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-canvas px-4 py-1.5 md:top-2 md:px-6">
        <h1 className="mr-auto text-[17px] font-semibold tracking-[-0.01em] md:text-[15px]">{title}</h1>
        {children}
      </header>
      {sub && <p className="px-4 pt-4 text-[13px] text-ink-2 md:px-6">{sub}</p>}
    </>
  );
}
