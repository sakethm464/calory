// Stub — AI proxy (Gemini). Implemented in Phase 1.
// Reads GOOGLE_API_KEY from the function env; user id comes from the verified JWT.
Deno.serve(() => new Response(JSON.stringify({ error: 'not_implemented' }), {
  status: 501,
  headers: { 'content-type': 'application/json' },
}))
