# MilkBee Android review

Use this draft to prepare Play Console app access and the location declaration. Confirm the exact screens with reviewer accounts before submission. Keep passwords and video access credentials out of Git.

## App access

Guest browsing is open. Sign-in is required for customer orders, courier routes and administration. Supply separate, reusable reviewer logins in the secure Play Console fields. Use an isolated dataset. Avoid live customer names, addresses, phone numbers and van locations. A reviewer should be able to sign in without waiting for an invitation, an email code or intervention from staff.

| Role | Set up before review | Steps for the reviewer |
| --- | --- | --- |
| Customer | Use a verified test account with a scheduled delivery assigned to the test courier. | Open Account and sign in. Open Orders to check the delivery. Open the product to view reviews. Open Account → Delete account to view the request form. |
| Courier | Link a courier profile to an active driver with at least one pending stop today. Keep that stop available each day of review. | Sign in, open today's route, choose Share location, read the disclosure and choose Start sharing. Follow Android's permission prompts. Return to the route to stop sharing. |
| Administrator | Use a separate test environment with the same test van and no access to real customers. | Sign in to the admin workspace. Open Live fleet to view the active route. Open Inventory to review product reports. |

Do not give a reviewer a live administrator login. Verify that test orders cannot trigger an actual delivery, payment request or customer message.

## Background location declaration draft

**Feature name** — Live courier route tracking

MilkBee lets an assigned courier share their delivery van's location during an active route. Dispatch and customers waiting for that van can follow the trip. Couriers often switch to a navigation app or lock the phone while travelling between stops. Foreground access alone would interrupt the map during those parts of the trip.

The courier starts sharing from the route screen. Before requesting permission, MilkBee explains what it collects, who sees the location, and when it can run in the background. A foreground service shows ongoing tracking. Couriers can stop sharing from the route screen or revoke permission in Android settings. Customers can place orders without sharing their own GPS location.

## Demonstration video

Use a test courier phone and a second device signed in to the matching test customer. Start with no location permissions. Keep account details out of the recording.

1. Show today's pending route. Tap **Share location**. Hold on the disclosure long enough to read it.
2. Tap **Start sharing**. Show the precise location prompt, then the background permission flow in Android settings. Return to the route.
3. Show the active tracking notice and the customer's Orders map. Switch to another app and lock the courier screen while a passenger records a safe, controlled location change. Show the map updating on the second device.
4. Unlock the courier phone, choose **Stop sharing** and verify tracking stops. Show that the customer loses access to live position updates.
5. Repeat with background permission denied. Confirm foreground-only messaging and that delivery tasks still work.

Provide a video URL that reviewers can open without requesting access. Confirm every depicted action works on the submitted version. See [Google Play's background location guidance](https://support.google.com/googleplay/android-developer/answer/9799150) and [app access instructions](https://support.google.com/googleplay/android-developer/answer/9859455).

## Before inviting testers

- Test the privacy and deletion pages in a signed-out browser. Follow the in-app link and complete a request for a disposable account. Confirm receipt in Admin → Support requests, verify ownership, complete the removal and confirm the response with the operator. Follow the [operator procedure](play-console.md#how-vijay-handles-requests).
- Review the data inventory in the [launch checklist](launch.md#play-console-declarations-to-verify). Confirm the final declarations with whoever operates the backend and delivery service.
- Check the service PIN, product availability, prices and all promotional banners. Confirm the listing and screenshots represent the release.
- Keep the first upload on the internal testing track. Review the Play pre-launch report and any permission or signing warnings before expanding access.
