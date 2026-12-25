const { getPrivacySettings } = require('../config/privacy');

const labels = {
  privacy: 'Privacy policy',
  'delete-account': 'Delete account',
  'delete-data': 'Delete specific data',
  support: 'Contact support',
  terms: 'Terms of use'
};

const forms = {
  'delete-account': { action: 'Request account deletion', field: 'Additional details (optional)',
    confirm: 'I want to request deletion of my MilkBee account and the personal data linked to it.' },
  'delete-data': { action: 'Request data deletion', field: 'Which data should we remove?',
    confirm: 'I want to remove the specified data and keep my account.' },
  support: { action: 'Send request', field: 'How can we help?' }
};

// The Android screens and the public, script-free pages use the same content.
function helpPage(slug) {
  if (!Object.hasOwn(labels, slug)) return null;
  const { operator, support, privacy, phone, timeframe, retention, complete } = getPrivacySettings();
  const timing = ['Timing and verification',
    'An administrator checks ownership through your registered email before changing or deleting information. If you cannot use that email, contact support for help verifying ownership. A request does not immediately erase your account or cancel a scheduled delivery.',
    timeframe || 'Our target is to complete deletion within 30 days of verification. Use your request reference to ask support about progress.'];
  const keeping = ['What we keep and why',
    retention || 'We keep your profile and preferences while you use your account. After verified deletion, order and payment records may be retained as needed for accounting, disputes or legal obligations. These records have no automatic expiry. Backups and service logs can keep copies until the provider or operator rotates them. Exact periods are still under review. Contact us for updates.',
    'Live location sharing lasts up to eight hours per route session. When the server receives a stop request, it removes the current session. Starting a new session replaces the previous one for that van. Expired sessions can remain in storage until removed or replaced.',
    'Support requests contain your reply email and message. Administrators can remove the request when the work is complete. Your device may still hold local preferences and saved items. Clear app or browser storage to remove those copies.'];
  const deleted = ['What account deletion covers',
    'This request covers your sign-in, profile, addresses, delivery preferences, reviews, alerts, referral and rewards data, and other personal data associated with your account. For staff, it also covers account-linked location records. Information that must be retained is handled separately.',
    'If a delivery, refund or balance is unresolved, include only the order reference. Never send a password, verification code or payment card number.'];
  const pages = {
    privacy: {
      title: 'MilkBee privacy policy',
      intro: (operator === 'MilkBee' ? 'MilkBee is available' : operator + ' operates MilkBee') + ' on Android and the web. This policy explains what happens to your information when you shop, manage deliveries or work on a route.',
      sections: [
        ['Family shopping list',
          'MilkBee asks for age on the device before opening the store. It discards the age and remembers only the shopping mode. Children and teens under 18 can browse a built-in catalog and make a list on the device. This mode has no account, checkout, location sharing, public reviews or advertising. Clear the list in family mode or clear app data to remove local preferences.',
          'Adults can switch to the family list from Account before sharing a device. A parent or guardian must complete the adult step to switch back. Contact support if you think a child has provided personal information.'],
        ['Accounts and deliveries',
          'We use your name, email, phone number, user ID, address, PIN code and preferences for sign-in, service availability and delivery. Supabase Auth processes your sign-in credentials.',
          'Orders, subscriptions, delivery instructions, returns, payment status, referrals and rewards help us fulfil orders, manage balances and answer questions. Assigned couriers see the delivery and contact details needed for their stops.'],
        ['Courier location and permissions',
          'Customers can shop without sharing device location. A courier can choose Share location on an active route. MilkBee collects precise location, speed, heading, accuracy and timestamps so dispatch and customers awaiting a delivery can follow the van.',
          'With background permission, tracking can continue while the phone is locked or the app is closed or not in use. Android can show a service notification if notifications are allowed. Choose Stop sharing on the route or revoke permission in device settings. Couriers can complete deliveries without sharing location.'],
        ['Reviews, alerts and photos',
          'Your first name, review, rating, date, reviewer identifier and purchase verification can be public. You can edit or remove your review, report abuse or block a reviewer. Reports include your account ID and reason. Blocked reviewer preferences stay on your device.',
          'We store product interests for availability alerts. Administrators can upload images that appear in the public catalog.'],
        ['Who handles your information',
          'MilkBee uses Cloudflare and Zoho Catalyst to serve the site and API, and Supabase for authentication, database and file storage. These services can process network information such as IP addresses. Map providers receive tile requests for the area being viewed. Opening a dialer or directions passes a number or destination to your selected app.'],
        ['Device storage and security',
          'The hosted app uses HTTPS. Android stores sign-in sessions in secure storage. The website uses browser session storage and session cookies. Your basket, preferences and unsent courier updates can be stored on the device. Sign out before sharing your device.'],
        keeping, timing,
        ['Your choices', 'Update delivery details in Account. Contact support for access, corrections or privacy questions. Use Delete specific data to keep your account, or Delete account to request removal of the entire account and associated personal information.']
      ], links: ['delete-account', 'delete-data', 'support', 'terms']
    },
    'delete-account': {
      title: 'Delete your MilkBee account',
      intro: 'Request deletion of your account and associated data without signing in or reinstalling the app.',
      sections: [
        ['How to make a request', 'Enter the email you registered with MilkBee. If you no longer have access, give a reachable email and explain the situation in the details field. Submit the request and save the reference. Your request goes to a MilkBee administrator for verification.'],
        deleted, timing, keeping
      ], links: ['delete-data', 'privacy', 'support']
    },
    'delete-data': {
      title: 'Delete specific data',
      intro: 'Ask MilkBee to remove selected information while keeping your account open.',
      sections: [
        ['What you can request', 'Name the information you want removed, such as a saved address, a review, an alert preference or courier location records. You can also edit your address in Account or remove your own review from the product page.'],
        timing, keeping
      ], links: ['delete-account', 'privacy', 'support']
    },
    support: {
      title: 'Contact MilkBee',
      intro: 'Ask about an order, subscription, sign-in problem or how MilkBee handles your data.',
      sections: [
        ['Before you send', 'Include an order reference if relevant. Do not send passwords, verification codes, full payment information or identity documents. Provide a reply email you can access.'],
        ['Orders and delivery', 'Check Orders for current delivery status and available cancellation options. For changes to a scheduled delivery, check your active plan. A support request alone does not change an order.'],
        ['Privacy and safety', 'Use this form for access, correction or privacy questions. To report a review, open the product and select Report review or user.']
      ], links: ['privacy', 'delete-account', 'delete-data', 'terms']
    },
    terms: {
      title: 'MilkBee terms of use',
      intro: 'These guidelines apply to customers, couriers and administrators using MilkBee.',
      sections: [
        ['Using MilkBee as a family', 'You must be 18 or older to use an account, place orders, post reviews or use staff tools. Under-18s can use the family shopping list on the device and ask an adult to order.'],
        ['Your account', 'Use accurate contact and delivery details. Keep your credentials private and use only the account and staff permissions assigned to you.'],
        ['Orders and plans', 'Check your delivery PIN, quantities, prices, dates and payment method before confirming an order. Availability depends on the delivery area and stock. See Orders for cancellation and scheduling options. Ask support about disputes or refunds.'],
        ['Reviews and safety', 'Only share relevant product experiences. Do not post private information, spam, threats, harassment or hateful content. Administrators can moderate reports. You can block reviewers and report harmful content on the product page.'],
        ['Staff access', 'Use customer details only to fulfil deliveries or handle authorized support tasks. Start location sharing only on your assigned route. Stop sharing when finished. Never interact with a phone while driving.']
      ], links: ['support', 'privacy', 'delete-account']
    }
  };
  if (phone) pages[slug].sections.push(['Phone support', phone]);
  return {
    slug, operator, phone, label: labels[slug], ...pages[slug],
    links: pages[slug].links.map(id => ({ slug: id, label: labels[id] })),
    email: ['support', 'terms'].includes(slug) ? support : privacy,
    form: forms[slug] || null,
    complete
  };
}
module.exports = { helpPage, labels, forms };
