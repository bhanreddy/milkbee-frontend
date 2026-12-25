const isPublicMailbox = value => /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value || '') &&
  !/@(?:example\.(?:org|com|net)|.*\.(?:invalid|test|example))$/i.test(value);

function getPrivacySettings() {
  const support = process.env.SUPPORT_EMAIL?.trim();
  const privacy = process.env.PRIVACY_EMAIL?.trim() || support;
  const phone = process.env.SUPPORT_PHONE?.trim();
  const timeframe = process.env.DELETION_TIMEFRAME?.trim();
  const retention = process.env.DATA_RETENTION_POLICY?.trim();
  return {
    operator: process.env.BUSINESS_NAME?.trim() || 'MilkBee',
    support: isPublicMailbox(support) ? support : null,
    privacy: isPublicMailbox(privacy) ? privacy : null,
    phone: /^\+[1-9][0-9 ]+$/.test(phone || '') && /^\+\d{8,15}$/.test(phone.replaceAll(' ', '')) ? phone : null,
    timeframe, retention,
    complete: Boolean(isPublicMailbox(support) && isPublicMailbox(privacy) && timeframe && retention)
  };
}

module.exports = { getPrivacySettings };
