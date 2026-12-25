const email = value => /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value || '') &&
  !/@(?:example\.(?:org|com|net)|.*\.(?:invalid|test|example))$/i.test(value);

function getPrivacySettings() {
  const support = process.env.SUPPORT_EMAIL?.trim();
  const privacy = process.env.PRIVACY_EMAIL?.trim() || support;
  const timeframe = process.env.DELETION_TIMEFRAME?.trim();
  const retention = process.env.DATA_RETENTION_POLICY?.trim();
  if (!email(support) || !email(privacy) || !timeframe || !retention) return null;
  return { support, privacy, timeframe, retention };
}

module.exports = { getPrivacySettings };
