# MilkBee · Google Play upload sheet

Use **Internal testing** for the first upload. The Android package is `com.nexsyrusclient.milkbee`. The current test build talks to the existing MilkBee storefront and its live Supabase database. Keep real users, transactions and staff accounts out of reviewer testing.

## Links to paste

| Play Console field | URL |
| --- | --- |
| App content → Privacy policy | https://milkbee-frontend.nexsyrus.workers.dev/privacy |
| Data safety → Account deletion URL | https://milkbee-frontend.nexsyrus.workers.dev/delete-account |
| Optional link for deleting selected data while keeping an account | https://milkbee-frontend.nexsyrus.workers.dev/delete-data |
| Optional website for users who need support | https://milkbee-frontend.nexsyrus.workers.dev/support |
| Storefront | https://milkbee-frontend.nexsyrus.workers.dev/ |
| Terms of use, for reference | https://milkbee-frontend.nexsyrus.workers.dev/terms |

These are public HTML pages. They work signed out and have no dependency on an installed app. In the app, open **Account → Delete account** or **Account → Delete specific data**. Privacy, terms and support are also on the sign-in screen. Keep the public URLs reachable if moving the storefront.

**Before publishing the listing**, Vijay needs to verify delivery to the published mailbox and approve how deletion, retention and backups are handled. The support form sends a request to the administrator inbox. Google also asks for an email in store settings. See [store contact details](https://support.google.com/googleplay/android-developer/answer/9859152), [privacy requirements](https://support.google.com/googleplay/android-developer/answer/10144311) and [account deletion](https://support.google.com/googleplay/android-developer/answer/13327111).

## First upload

1. In [Play Console](https://play.google.com/console/), select the correct developer account, verify the account and complete any requested device verification. Check whether this is a personal or organization account and whether it already has production access.
2. Create **MilkBee** as an app. Confirm the default language, developer display name, free or paid distribution and the required declarations. Proposed settings are English, free, Food & Drink and India. Confirm service coverage and whether the test banners should be removed.
3. Select **Testing → Internal testing**, configure the tester email list or Google Group, create a release and follow Play App Signing enrollment. Use the signed Android App Bundle from the release folder. Keep the existing Expo upload key for updates. Verify the package, version code and target API in the upload preview. Check the [target API policy](https://support.google.com/googleplay/android-developer/answer/11926878) at upload time.
4. Add the English [release notes](listing.md#release-notes). Save the draft and resolve Play's validation messages. Inspect its device compatibility and pre-launch results. Send the opt-in link only to approved testers after ensuring they have a safe test environment. [Test tracks](https://support.google.com/googleplay/android-developer/answer/9845334)
5. For a personal account created after 13 November 2023, plan a closed test with at least 12 testers continuously opted in for 14 days, then apply for production access. Internal testing does not count toward this requirement. Check the [account-specific rule](https://support.google.com/googleplay/android-developer/answer/14151465).

## Store listing and review

| Item | What to prepare |
| --- | --- |
| Listing text and visuals | Use [English copy](listing.md), [512 × 512 icon](graphics/icon.png), [1024 × 500 feature graphic](graphics/feature.jpg) and [five phone screenshots](phone/). Verify rights, prices, service areas and that the images reflect the release. [Google's image guidance](https://support.google.com/googleplay/android-developer/answer/9866151) |
| Public contact | Copy the public email and optional international number from the [support page](https://milkbee-frontend.nexsyrus.workers.dev/support). Use the support page URL for the website. |
| App access | Select restricted functionality. Provide working, reusable customer, assigned courier and administrator test credentials through Play Console only. Use isolated data, a valid service PIN and a pending test delivery. Follow [the reviewer steps](review.md). |
| App content | Complete the content rating, intended ages and audience, ads, advertising ID and every other declaration shown for this build. Describe public product reviews and moderation. Verify all SDKs and services before answering. [App content](https://support.google.com/googleplay/android-developer/answer/9859455) |
| Data safety | Review the inventory below, including all roles and third parties. Apps exclusively on the internal track are exempt from this form. Complete it before closed, open or production distribution. [Data safety guidance](https://support.google.com/googleplay/android-developer/answer/10787469) |
| Courier tracking | Explain the active route, why locked-screen updates are necessary and how couriers start and stop sharing. Provide a reviewer-accessible video of disclosure, Android prompts, active notification, background updates and stopping. Complete applicable [background location](https://support.google.com/googleplay/android-developer/answer/9799150) and [foreground service](https://support.google.com/googleplay/android-developer/answer/13392821) declarations. [Recording plan](review.md#demonstration-video) |

## Data safety working notes

The owner should review each category for collection, sharing, purpose, whether it is optional and how long it persists. Check third-party handling separately before selecting any sharing exemptions.

| Information | Where it is used |
| --- | --- |
| Name, email, phone, address, PIN code, account and reviewer IDs | Authentication, account management, delivery, referrals, reviews and support. Supabase handles sign-in. |
| Orders, plans, rewards and payment status | Purchase history, fulfilment, balances and disputes. Confirm any payments outside cash collection. |
| Precise location, speed, heading, accuracy and time | Optional courier sharing for an active route. Dispatch and waiting customers can follow the assigned van. Customers can shop without GPS. Check map tile providers. |
| Reviews, reports, alerts, photos and support messages | Public reviews and catalog images, moderation, availability and support. Submitted email and text are stored even for signed-out requests. |
| Network and device information | Check hosting, map, email, storage and installed SDK logs and identifiers. Verify encryption in transit, expiry, security and any analytics or advertising integrations. |

## How Vijay handles requests

1. Monitor [Admin → Support requests](https://milkbee-frontend.nexsyrus.workers.dev/management?section=requests) every working day. The public forms issue a reference. No outbound email is sent automatically.
2. Treat every message as unverified. Use the registered contact already on file to verify ownership. A submitted email or reference alone is insufficient. Never disclose an account's existence to an unverified person. Escalate lost-mailbox cases through an approved recovery procedure.
3. Identify whether the user wants help, selected data removed or the whole account deleted. Address active deliveries, refunds and legal holds. Record the verification date and follow up on the public target of completing deletion within 30 days after verification.
4. Have an authorized operator process verified requests. Review Auth, profiles, staff assignments, locations, subscriptions, orders, referrals, rewards, reviews, alerts, uploads, logs, processors and any support records. Removing the Auth user alone leaves contact fields on orders and subscriptions. Delete or anonymize unnecessary personal fields, including copies in notes. Restrict and document any records retained for a specific obligation.
5. Confirm completion and explain any exceptions to the verified requester. Remove the resolved message from the inbox. **Remove completed request** erases only the message. It cannot perform account deletion. Test the full process on a disposable account before release.

## Proposed operating schedule for approval

- Use registered-email verification and the published 30-day target. Assign a responsible operator and an escalation process.
- A successful stop removes the current courier session. A new session replaces the preceding one for the van. The eight-hour sharing limit alone does not purge stale database rows. Proposed manual cleanup is within seven days for expired sessions.
- Proposed removal of resolved support messages is within 30 days. Keep unresolved messages until handled. The inbox has no scheduled deletion job.
- Confirm specific accounting, tax and dispute retention periods with the business. Establish backup rotation and deletion procedures for Supabase, other processors and local exports. Reapply completed deletions if restoring older backups.

The seven-day and ticket cleanup targets need owner confirmation and operational enforcement before they become public commitments. The [launch checklist](launch.md) includes the backend settings and release checks.
