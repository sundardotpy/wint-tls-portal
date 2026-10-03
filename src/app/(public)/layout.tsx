// The no-login pages: no sidebar, no user menu, no portal navigation.
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <main className="min-h-dvh bg-canvas">{children}</main>;
}
