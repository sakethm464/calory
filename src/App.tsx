// Empty shell. Router, tab bar and <InstalledOnly> arrive in Phase 0 (see docs/assumptions-and-plan.md).
export function App() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center">
      <h1 className="font-headline text-5xl font-bold tracking-tight">
        <span className="text-pink">Cal</span>ory
      </h1>
      <p className="mt-2 text-sm text-text-mute">it's meals… with insight</p>
    </main>
  )
}
