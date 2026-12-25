const storage = require('./storage');
const { getInitialData } = require('./initialData');

function localHeroCards(data = storage.get()) {
  return Array.isArray(data.heroCards) ? data.heroCards : getInitialData().heroCards || [];
}

async function readHeroCards(connection = require('../config/supabase').pool) {
  if (!connection) return localHeroCards();
  const { rows: [row] } = await connection.query("SELECT settings->'heroCards' AS cards FROM public.farmstead WHERE id='main'");
  return Array.isArray(row?.cards) ? row.cards : localHeroCards();
}

module.exports = { localHeroCards, readHeroCards };
