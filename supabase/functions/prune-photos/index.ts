// Stub — nightly photo cleanup. Implemented in Phase 2.
Deno.serve(() => new Response(JSON.stringify({ error: 'not_implemented' }), {
  status: 501,
  headers: { 'content-type': 'application/json' },
}))
