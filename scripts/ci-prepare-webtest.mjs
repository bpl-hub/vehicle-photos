// Used by .github/workflows/deploy-webtest.yml. Finds or creates the TEST site's own D1
// database and R2 bucket (never the production ones) and writes the database ID into
// wrangler.jsonc (env "webtest"). The test site runs with an emulated Drive (demo mode).
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const sh = (cmd) => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const NAME = 'vehicle-photos-webtest';
let cfg = readFileSync('wrangler.jsonc', 'utf8');

let dbs = JSON.parse(sh('npx wrangler d1 list --json'));
let db = dbs.find((d) => d.name === NAME);
if (!db) {
  console.log(`Creating D1 database ${NAME}…`);
  sh(`npx wrangler d1 create ${NAME}`);
  dbs = JSON.parse(sh('npx wrangler d1 list --json'));
  db = dbs.find((d) => d.name === NAME);
}
if (!db) throw new Error('Could not find or create the test D1 database.');
cfg = cfg.replace('00000000-0000-0000-0000-000000000002', db.uuid);
console.log('Test D1 database:', db.uuid);

// The emulated Drive keeps photos in R2 when the account has it, otherwise in the test D1.
try {
  const list = sh('npx wrangler r2 bucket list');
  if (!list.includes(NAME)) sh(`npx wrangler r2 bucket create ${NAME}`);
  console.log('Test R2 bucket ready.');
} catch {
  console.log('R2 is not enabled on this account: test photos are kept in the test D1 instead.');
  const block = /\n      "r2_buckets": \[\{ "binding": "CACHE", "bucket_name": "vehicle-photos-webtest" \}\],/;
  if (!block.test(cfg)) throw new Error('Could not remove the test R2 binding from wrangler.jsonc');
  cfg = cfg.replace(block, '');
}
writeFileSync('wrangler.jsonc', cfg);
