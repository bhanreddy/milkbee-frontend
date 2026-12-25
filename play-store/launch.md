# MilkBee · Google Play launch

**Pending owner details, production service updates, signing and Play Console review.** The current Android package is `com.nexsyrusclient.milkbee`, version 1.0.0. This matches the supplied Firebase Android client in project `nexsyrus-05`. Use the `daily-milk/mobile` checkout for Play builds. Keep the local `mobile/google-services.json` available to EAS. Earlier QA artifacts may show the placeholder package.

The [current storefront](https://milkbee-frontend.nexsyrus.workers.dev/) uses a [Zoho AppSail origin](https://milkbee-api-50048226963.development.catalystappsail.in/api/system/health) labeled development. Both health checks reported reachable Supabase on 24 December 2026. The storefront returned the same app shell for both policy links and AppSail returned 404. Confirm the intended environment before signing. Do not use these URLs as reviewed privacy or deletion pages yet.

## Details to provide

Reply with the item numbers. “Not set up” is fine. Keep passwords, private keys, service-account JSON and database URLs out of chat.

1. **Hosting** — Keep the existing Cloudflare and Zoho services or use a different production domain? Confirm the API and website origins. A Supabase project by itself cannot serve the app.
2. **Google Play** — Personal or organization account, verification status, account creation date if personal, and production access status. Is this a new app or an update? Include the existing Play listing if applicable.
3. **Identity and signing** — Use the Firebase package above. For an update, supply the highest version code used across all tracks, Play App Signing status and where the current upload key is managed.
4. **Expo** — Confirm the build account, existing project if any, and whether Expo should manage the upload key. A replacement key cannot sign an ordinary update for an existing listing.
5. **Roles** — Customers only with staff on the web, all roles with foreground GPS, or the current all-role app with background sharing. Identify who can demonstrate a courier route on Android. Change code, permissions, listing and policy together if the scope changes.
6. **Operator** — Public business and developer names, support inbox, privacy inbox and optional website or phone. Who monitors account requests and review reports?
7. **Privacy** — Existing policy and deletion URLs if any. Confirm identity verification, response time, deletion time, data retained by category, purpose, duration and backups. Include any other providers for hosting, maps, analytics, payments, advertising or messaging.
8. **Listing** — Confirm free download, no ads, India, English, intended ages, Food & Drink category, [draft copy and artwork](listing.md), rights to photos and product claims.
9. **Operations** — Confirm PIN codes and cities, pricing, stock, delivery slots, cash handling, cancellation and refund terms, reward rules, support process, production Supabase project, email confirmations and storage.
10. **Testing** — Provide a way to set up non-expiring reviewer access for each restricted role with isolated data. Confirm access to a physical Android phone and printer, plus closed testers if required. Use Play Console's App access area for reviewer credentials.
11. **Release** — Confirm the initial testing track, tester group, rollout countries, timing and who authorizes production. The proposed first submission is an internal draft.

## Deployment order

For the existing split hosting setup, deploy the updated Express server on AppSail with SERVE_STOREFRONT=false and follow the [Cloudflare instructions](../README.md#deploy-expo-web-to-cloudflare-workers) for the web export and proxy. Confirm the Worker routes for both policy pages. After approval, the Worker origin can serve as the single EXPO_PUBLIC_API_URL for API, catalog images, policy pages and web referrals. The combined Express deployment in step 2 is an alternative.

1. Check the selected production database and take a backup. On an existing installation already through 008, apply [009_review_safety.sql](../supabase/migrations/009_review_safety.sql) before deploying this backend. For an empty Supabase project use `npm run db:migrate --prefix backend` with the server environment. Never run integration fixtures on this project.
2. Use Node 24 at the repository root. Build with `npm ci --prefix backend && npm ci --include=dev --prefix mobile && npm run build:web`. Start with `npm start`. Include `mobile/public/assets/`, `backend/config/supabase-root-ca.pem` and `mobile/dist/`. Supply secrets only to the server through the hosting dashboard. Set NODE_ENV=production, DATA_MODE=supabase, the Supabase and database variables in [backend/.env.example](../backend/.env.example), and CLIENT_ORIGINS to the web origin. Configure TLS, Supabase Auth redirects and a tested mail sender.
3. Set BUSINESS_NAME, SUPPORT_EMAIL, PRIVACY_EMAIL, DELETION_TIMEFRAME and DATA_RETENTION_POLICY. Review the [policy and deletion copy](../backend/routes/privacy.js) against actual practices. Both pages return 503 until required contact and retention details are set. Test /privacy and /delete-account without login. Account deletion opens an email draft. An operator must receive the sent request, verify ownership, resolve active commitments, delete account and related data across Auth, database, logs and processors under the approved policy, and confirm completion. Test a complete request using a disposable account. No automatic deletion is performed.
4. Verify /api/system/health reports supabase and reachable. Confirm /auth, /shop, /api/shop/storefront, images, confirmation links and sign-in work. Check the actual service zone and catalog. Remove unverified sample claims and avoid real orders during testing.
5. From mobile, link the approved project with `npx eas-cli@latest init`. In each EAS environment set EXPO_PUBLIC_API_URL to the HTTPS origin without /api, EXPO_PUBLIC_WEB_URL if separate, and optionally EXPO_PUBLIC_TRACKING_TILES_URL with {z}, {x} and {y}. Public variables are bundled. Keep secrets out. Run `node scripts/check-release.js` with those variables exported. The same test runs before EAS installs dependencies. Confirm a fresh EAS archive includes mobile source, configuration and assets only.
6. For an update, match the upload certificate and synchronize the remote version with `npx eas-cli@latest build:version:set -p android` before the first build. Preview via `npx eas-cli@latest build -p android --profile preview`. Check real-device scenarios below. Build the signed AAB via `npx eas-cli@latest build -p android --profile production`. Verify its package, version, target SDK, permissions and native library compatibility in Play Console.
7. Create or open the correct app in Play Console. Complete developer verification, Play App Signing, App access, content rating, audience, ads, privacy, Data safety, applicable permissions, store assets, country and pricing forms. Upload the signed AAB manually or configure the Google service account securely in EAS and use `npx eas-cli@latest submit -p android --profile production --id BUILD_ID` for the specific build. The configured track is internal and the release status is draft. Review all warnings before distribution.
8. Check pre-launch reports, crashes and ANRs. For personal accounts created after 13 November 2023, Google requires at least 12 testers continuously opted into closed testing for 14 days before applying for production access. Internal testing alone does not count. Follow the account dashboard and request production approval only after the applicable requirements are met.

## Play Console declarations to verify

These are prompts for the operator and do not attest to external service practices.

| Area | What the current implementation uses |
| --- | --- |
| Account management | Email and password sign-in, user ID, first and full name, phone, saved address and preferences. SecureStore on Android. Public email-based deletion request and in-app link. |
| Purchases | Order and subscription history, cash status, delivery dates, quantities, rewards, referrals and waitlist. Physical goods. Confirm any external payments and refunds. |
| Public contributions | First name, opaque reviewer identifier, rating, date, text, verified-purchase status, reports. Reviewers can be blocked locally. Staff must check reported reviews under Inventory, investigate and remove violations. |
| Location | Precise courier location, speed, heading, accuracy, route times and map tile requests. Dispatch and assigned waiting customers can see active tracking. Confirm actual retention of database rows, logs and backups independently of the eight-hour session limit. |
| Other recipients | Supabase, host, email delivery, map and image hosts, delivery staff, public review readers, dialer and external map apps. Confirm providers, sharing exceptions, encryption, SDK telemetry, retention, user choice and admin image uploads. |

## Device and reviewer checks

- Provide reusable test credentials and instructions for customer, courier and admin paths. Keep reviewers away from live data and enable a pending stop every day for the test courier. Check guest browsing, registration, confirmation, session refresh, logout, deletion, review reports and blocking.
- Verify system permission allow, deny and revocation, screen lock, stop sharing, offline recovery after reassignment, cash handling, dialer and Maps handoff without making calls, and physical blueprint printing. Compare with the local QA report in `qa/MilkBee-QA-report.md`.
- If retaining background location, demonstrate why foreground access cannot meet the core use case. Record Android video showing Share location, the prominent disclosure, runtime prompts, an active background route, what the viewer sees and Stop sharing. Use test data and provide an accessible video link. Complete applicable foreground service declarations too. Google decides eligibility.

[Target SDK](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en) · [Testing](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) · [Account deletion](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) · [Location](https://support.google.com/googleplay/android-developer/answer/9799150?hl=en) · [Reviews](https://support.google.com/googleplay/android-developer/answer/9876937/) · [User data](https://support.google.com/googleplay/android-developer/answer/10144311) · [Expo submission](https://docs.expo.dev/submit/android/)

## Local verification on 24 December 2026

- Expo Doctor passed 20 of 20 checks. Lint, TypeScript no-emit and the Android production JavaScript export passed. A clean install of the inspected EAS archive succeeded. The archive excluded the server, local environment, generated native projects and QA data.
- All 23 backend tests passed using disposable local PostgreSQL where applicable. All 14 mobile tests with simulated native services and all 3 Cloudflare routing tests passed. The web tests used freshly built matching assets after a stale bundle mismatch.
- The ARM64 debug APK compiled with target API 36. An Android 17 emulator displayed Home, Shop, product details, Plans, Trial, and the signed-out Account links. The images and trial button were retested after layout fixes.
- The public release check correctly stopped at the missing privacy content. No hosted migrations, signing changes, production bundle, Play upload or rollout were performed. See the local device checklist in `qa/native/Native-release-audit.md` for remaining checks.
