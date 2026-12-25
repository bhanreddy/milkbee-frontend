const fs = require('node:fs');
const path = require('node:path');
const { getInitialData, seedPincodes } = require('./initialData');

const file = process.env.DEMO_DB_FILE || path.join(__dirname, 'demo.local.json');
const legacyFile = path.join(__dirname, 'db.json');
let data;

function get() {
  if (!data) {
    if (fs.existsSync(file)) {
      data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } else if (!process.env.DEMO_DB_FILE && fs.existsSync(legacyFile)) {
      const legacy = JSON.parse(fs.readFileSync(legacyFile, 'utf8'));
      const seed = getInitialData();
      data = {
        ...seed, ...legacy,
        customer: { ...seed.customer, ...legacy.customer },
        labReport: { ...seed.labReport, ...legacy.labReport, isSample: true }
      };
    } else {
      data = getInitialData();
    }
    seedPincodes(data.zones);
  }
  return data;
}

function save(next) {
  const temporary = file + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(next, null, 2), { mode: 0o600 });
  fs.renameSync(temporary, file);
  data = next;
}

function reset() {
  save(getInitialData());
}

module.exports = { get, save, reset };
