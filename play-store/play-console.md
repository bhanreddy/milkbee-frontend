# MilkBee · Google Play upload sheet

Start with **Internal testing** and **Save as draft**. Use `MilkBee-1.0.0-internal-v3.aab` for the first upload. The Android package is `com.nexsyrusclient.milkbee`. The current test build talks to the existing MilkBee storefront and its live Supabase database. Keep real users, transactions and staff accounts out of reviewer testing.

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

Use the [support page](https://milkbee-frontend.nexsyrus.workers.dev/support) for the current email and optional international phone number. The store email is a separate field. Verify the mailbox works. The website form delivers messages to the admin inbox.

## First upload

1. Open [Google Play Console](https://play.google.com/console/), choose the verified developer account and check its Dashboard for outstanding tasks. Open MilkBee if it exists. Otherwise choose **All apps → Create app**. Use the values below. Review the declarations and signing terms as the account owner, then select **Create app**. [Google's setup instructions](https://support.google.com/googleplay/android-developer/answer/9859152)
2. Go to **Test and release → Testing → Internal testing → Testers**. Choose **Create email list**, enter a name such as MilkBee QA, then add each tester's Google account email. Save the list, select it for this test and enter the MilkBee support email for feedback. Save changes. You can include your own Play Store account. [Google's tester instructions](https://support.google.com/googleplay/android-developer/answer/9845334)
3. On **Internal testing → Releases**, use **Create new release** or edit the existing draft. If disabled, return to Dashboard to complete the named tasks. Follow Play App Signing setup. The default Google-generated app signing key is suitable for this first Play release. Keep the existing Expo upload key for updates.
4. Under **App bundles**, choose **Upload** and select the separate signed `.aab`. The zip contains listing files. After processing, verify `com.nexsyrusclient.milkbee`, version **1.0.0**, code **3** and target **API 36**. If version 3 is already in the bundle library, use that exact existing artifact for the draft. A changed bundle requires a higher code. Check the [current target API requirement](https://support.google.com/googleplay/android-developer/answer/11926878).
5. Enter **MilkBee 1.0.0 (3) – Internal** as the release name. Paste the plain text from `release-notes/en.txt` inside the English tags that Console supplies. Choose **Save as draft**. You have uploaded the app. You can stop here without distributing it. [Google's release instructions](https://support.google.com/googleplay/android-developer/answer/9859348)
6. When safe test accounts and data are ready, reopen the draft, select **Next** or **Review release** and resolve validation errors. Confirm **Internal testing** before starting rollout or publishing. Follow any requested review step in **Publishing overview**. Return to **Testers** and copy the invitation link. Only approved testers should use it. They open it with the listed Google account, opt in and install via Play. The first link can take several hours.
7. For a personal account created after 13 November 2023, run a separate [closed test](https://support.google.com/googleplay/android-developer/answer/14151465) with at least **12 testers continuously opted in for 14 days**, then apply for production access. Internal testers moving to the closed test must opt out of internal testing first. Prepare a production-configured build before public rollout.

| Field | Enter or select |
| --- | --- |
| Name | MilkBee |
| Package, if prompted | `com.nexsyrusclient.milkbee` |
| Default language | English (India) · `en-IN` |
| Type and price | App, Free |
| Public email | Use the address on the [support page](https://milkbee-frontend.nexsyrus.workers.dev/support). |
| Category | **Food & Drink** under **Grow users → Store presence → Store settings** |
| Country | **Test and release → Production → Countries/regions → Add countries/regions → India**. Check closed track coverage separately. Internal testing uses its invite list regardless of country. [Country targeting](https://support.google.com/googleplay/android-developer/answer/7550024) |

## Completing the listing

Open **Grow users → Store presence → Store listings** and edit the main listing. Use the title, short description and full description from the kit's `listing/en` folder, then upload the individual graphics and phone images. Review the [privacy rules](https://support.google.com/googleplay/android-developer/answer/10144311) and [account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111) before completing App content.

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
3. Identify whether the user wants help, selected data removed or the whole account deleted. Address active deliveries, refunds and legal holds. Record the verification date and complete deletion within 30 days of verifying ownership.
4. Have an authorized operator process verified requests. Review Auth, profiles, staff assignments, locations, subscriptions, orders, referrals, rewards, reviews, alerts, uploads, logs, processors and any support records. Removing the Auth user alone leaves contact fields on orders and subscriptions. Delete or anonymize unnecessary personal fields, including copies in notes. Restrict and document any records retained for a specific obligation.
5. Confirm completion and explain any exceptions to the verified requester. Remove the resolved message from the inbox. **Remove completed request** erases only the message. It cannot perform account deletion. Test the full process on a disposable account before release.

## Retention schedule

These are operating deadlines. Assign a person to handle them. The site accepts requests and issues references. The policy settings alone do not schedule erasure.

| Data | Action |
| --- | --- |
| Account and linked personal data | Verify ownership through the registered email. Finish removal within 30 days of verification. Document any necessary exceptions. |
| Courier location | A successful stop removes the current session. A new session replaces it for that van. Check for stale rows daily and clear them within 7 days of expiry. The eight-hour session limit alone does not erase stale records. |
| Support requests | Keep unresolved requests until handled. Once resolved, remove the message promptly and within 30 days. Honor an earlier account-deletion deadline where applicable. |
| MilkBee-managed backups | Rotate local exports and other operator-controlled backups within 30 days of creation. Verify provider rotation separately. On restore, reapply prior deletions before making data available. |
| Accounting, security, disputes and legal holds | Keep only required records, restrict access, record the specific reason and review date, and delete or anonymize when the obligation ends. Provider logs and backups can persist until rotation. |

See the [launch checklist](launch.md) for deployment and release checks.
