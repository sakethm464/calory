> **Note:** the backend is now Neon, not Supabase. Signing in is required (no guest accounts) and photos are not auto-deleted. Where this document differs, [backend.md](backend.md) is current.

# Calory — Frontend

Everything the user sees and touches. React PWA in a mobile browser; talks only to Supabase. The full app is **gated behind install** — users must add Calory to their home screen before the scanning features unlock.

## Scope

- Install gate (desktop + mobile-browser visitors see install instructions until installed)
- Camera capture + on-device photo preprocessing
- 7 in-app screens, bottom tab navigation
- Local UI state (current scan, form inputs, filters)
- Rendering data fetched from Supabase
- PWA shell (installable, offline-openable)

Out of scope here: data persistence, auth logic, AI calls — all in `backend.md`.

## Screens

| Screen | Purpose | Key components |
| --- | --- | --- |
| Install gate | Shown to anyone not running Calory as an installed PWA | Platform-specific install instructions, QR code on desktop, "Open in Safari/Chrome" notice in in-app browsers |
| Onboarding | 3 cards explaining the app; optional sign-in on card 3 | Card carousel, Skip, Get started, Sign in |
| Photo | Capture a meal photo | Square live viewfinder (the crop), capture button, Upload, Enter manually, close |
| Analyzing | Hold during AI inference | Thumbnail of just-taken photo, spinner, Cancel |
| Result | Show estimate + let user confirm | Photo thumb, calorie number, confidence chip (1–5 stars), label (editable), macros row (protein / carbs / fat), ingredient rows, notes, Save, Discard |
| History | Browse + search past meals | Search bar, filter chips, virtualized list (label + calories + date only, no thumbnail), empty state |
| Detail | Read-only view of one saved meal | Photo (if any), calorie value, label, macros row, ingredients, notes, created_at, Edit, Delete |
| Settings | Account + data controls | Sign in/out, units, photo retention, export/import, wipe, about |

Bottom tab bar (History, Add, Profile) on History and Settings; Settings is titled "Profile". Photo is a full-screen dark camera with a close button to History. Analyzing, Result, Detail are modal pushes. Install gate is a full-screen takeover with no navigation.

## Visual style

Light surface, one strong pink (`--color-pink`), pale-pink panels (`--color-tint`), near-black cards (`--color-ink`), Inter. Tokens live in `src/index.css`; shared pieces (icons, top bar, segmented control) in `src/components/ui.tsx`. The files in `design/` show the earlier dark theme.

## Install gate

The app checks on every launch whether it's running as an installed PWA. If not, it renders the install gate instead of the normal routes.

### Detection

```ts
const isInstalled =
  window.matchMedia('(display-mode: standalone)').matches ||
  (window.navigator as any).standalone === true;   // iOS Safari fallback
```

Wrap the router in an `<InstalledOnly>` component: if `isInstalled === false`, render `<InstallGate />` instead of the app's normal routes.

### Platform detection

Lightweight UA sniff (fine here — determines UI, not security):

- `isMobile` — `/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)`
- `isIOS` — `/iPhone|iPad|iPod/i.test(navigator.userAgent)`
- `isAndroid` — `/Android/i.test(navigator.userAgent)`
- `isSafari` — `/Safari/i.test(navigator.userAgent) && !/Chrome|CriOS|FxiOS/.test(navigator.userAgent)`
- `isInAppBrowser` — `/Instagram|FBAN|FBAV|Twitter|TikTok|LinkedInApp/i.test(navigator.userAgent)`

### Gate variants

| Visitor | What the gate shows |
| --- | --- |
| Desktop (any browser) | "Install Calory on your phone" headline, large QR code pointing to `calory.app`, collapsed iOS + Android steps below |
| iOS Safari | Visual walkthrough: 1) Tap Share icon, 2) Scroll to "Add to Home Screen", 3) Tap Add, 4) Open Calory from Home Screen |
| Android Chrome | Big "Install" button that fires `beforeinstallprompt` (captured on page load); manual instructions as fallback if the event never fires |
| iOS Chrome / Firefox mobile | "Open this page in Safari to install" + a copy-link button |
| In-app browser (Instagram, TikTok, FB, etc.) | "Tap the ⋯ menu → Open in Safari/Chrome" + copy-link button |

### Android install prompt

On any page load, listen for the install event and stash it:

```ts
let deferredPrompt: BeforeInstallPromptEvent | null = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
});

// Install button handler:
async function install() {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
}
```

If the event never fires (user already dismissed, or browser doesn't support it), fall back to showing the manual steps.

### Dependencies

- `qrcode.react` (~10 KB) for the desktop QR code
- No other new deps — detection is pure platform APIs

## User flows

1. **First visit (any device, not installed)**: Lands on install gate → follows platform instructions → opens app from Home Screen → normal onboarding kicks in.
2. **First launch from Home Screen**: Onboarding (3 cards) → camera permission → anonymous Supabase user created in background → photo screen. Optional sign-in prompt on card 3; skipping is fine.
3. **Scan a meal**: Photo screen → frame in guide → capture → preprocessing + inference (loading + cancel) → Result screen → Save or Discard.
4. **Review history**: Tap History → chronological list (newest first, grouped by day) → search filters as user types → tap row → Detail.
5. **Edit a past meal**: Detail → Edit → change any field → Save updates the row.
6. **Export / import**: Settings → Export downloads JSON of all meals; Import picks a JSON, merges or replaces.
7. **Opens app URL in a browser after installing**: Install gate still shows (because `display-mode` is `browser`, not `standalone`), but with a "Open in Calory" hint — user taps the Home Screen icon instead.

## Image capture & preprocessing

Runs entirely on-device before any network call.

- **Capture**: `getUserMedia({ video: { facingMode: 'environment' }})` → live camera view with a square viewfinder; the whole square is the crop → capture button draws current frame to a `<canvas>`.
- **Fallback**: `<input type="file" accept="image/*" capture="environment">` when live camera fails.
- **Preprocess** (in order):
  1. Crop to framing rect
  2. Downscale to 1024px long edge (bicubic)
  3. Re-encode JPEG, quality 0.85 → ~150–250 KB
  4. Strip EXIF (GPS, device tags removed before anything leaves the phone)
- Blob held in memory until user taps Save on Result screen.

## Result screen & confidence

- Every result shows a **confidence chip** next to the calorie number: 1–5 star rating from the model's confidence field (5 = ≥0.8, 4 = ≥0.6, 3 = ≥0.4, 2 = ≥0.2, 1 = <0.2).
- **Macros row**: protein / carbs / fat in grams, shown as a horizontal strip under the calorie number — e.g. `28g protein · 85g carbs · 22g fat`. Only rendered when the AI returns macros; hidden entirely when any value is null. Each field is editable by tapping it.
- All fields (calories, label, macros, ingredients) stay editable regardless of star rating.
- Save writes the meal row + uploads the photo (handled by backend).
- Discard throws it away; no row created.

## History & search

- **Rendering**: virtualized list via `@tanstack/virtual`. At scale, 1,000 meal rows must not mount 1,000 DOM nodes.
- Each row: label + calories + date. No photo thumbnail — photos don't belong in the scrolling list.
- **Search**: Postgres `pg_trgm` server-side on the `label` column. Debounce input 150ms.
- **Filters**: today / this week / this month; calorie range slider; source (photo / manual). Stack with the search query.
- **Grouping**: sticky date headers per day.

## Settings

| Group | Setting | Default | Notes |
| --- | --- | --- | --- |
| Account | Sign in / sign up | Anonymous | Convert anonymous → email+password without data loss |
| Account | Sign out | Action | Warns anonymous users data will be lost |
| Units | kcal / kJ | kcal | Display-only |
| Data | Export all data | Action | JSON download |
| Data | Import data | Action | Merge / replace prompt |
| Data | Wipe all data | Action | Two-step confirm |
| App | Re-run onboarding | Action | Resets onboarding flag |
| About | Version, model, source link | — | |

Every destructive action takes a confirmation step.

## PWA shell & offline

- **Manifest**: `display: standalone`, `orientation: portrait`, start_url `/`, maskable 192/512 icons.
- **Service worker (Workbox)**:
  - App shell (HTML/JS/CSS): cache-first with background revalidate. Opens with no connection.
  - Supabase API calls: network-only. No cached meal data.
- **Offline boundary**: launching the shell works offline; browsing history, scanning, editing, export all require network in v1.
- **Install**: triggered through the install gate (Android) or by the user manually (iOS). No separate `beforeinstallprompt` nag — the gate IS the install surface.

## Empty / error / loading states

Every list has an empty-state illustration + one next action. Every network screen has a loading state with cancel, an error state with retry + manual-entry fallback, and an offline banner when offline.
