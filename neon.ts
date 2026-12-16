import { defineConfig } from "@neon/config/v1";

// Origin the functions accept browser requests from. Set ALLOWED_ORIGIN in your shell when
// deploying for production; otherwise any origin is accepted (requests still need a user token).
const ALLOWED_ORIGIN = { value: process.env.ALLOWED_ORIGIN, required: false } as const;

export default defineConfig({
  auth: true,
  dataApi: true,
  buckets: {
    "meal-photos": { access: "private" },
  },
  functions: {
    scan: {
      name: "meal scan",
      source: "functions/scan.ts",
      env: {
        // Read from the environment of whoever runs `neon deploy`. Never write it into a file.
        GOOGLE_API_KEY: { value: process.env.GOOGLE_API_KEY, required: true },
        // Optional override, also read from the deploying shell. Unset: functions/scan.ts picks the default.
        GEMINI_MODEL: { value: process.env.GEMINI_MODEL, required: false },
        ALLOWED_ORIGIN,
      },
    },
    photos: {
      name: "meal photos",
      source: "functions/photos.ts",
      env: { ALLOWED_ORIGIN },
    },
  },
});
