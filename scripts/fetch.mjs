// Downloads the UNESCO Institute for Statistics (UIS) indicators this dataset
// keeps from the keyless UIS Data API (https://api.uis.unesco.org/api/public),
// one request per indicator for every geo unit from 1970, pinned to the API's
// current default data version. Saves each response gzipped in archive/api/,
// plus the geo-unit list, the data-browser terms page, the API's OpenAPI schema
// (its licence section and the qualifier/magnitude code definitions) and archive/sources.json
// (version, retrieval date, file hashes).
// Run from the dataset root: node scripts/fetch.mjs
import { writeFileSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { INDICATORS } from "./indicators.mjs";

const UA = "datahub-commons-refresh/1.0 (+https://github.com/datasets; hello@datahub.io)";
const API = "https://api.uis.unesco.org/api/public";
const TERMS = "https://databrowser.uis.unesco.org/terms-and-conditions";

async function get(url, { optional = false } = {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Encoding": "gzip" } });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (attempt === 3 || res.status < 500) {
      if (optional) { console.warn(`${url}: HTTP ${res.status} (optional; keeping the archived copy)`); return null; }
      throw new Error(`${url}: HTTP ${res.status}`);
    }
    await new Promise((r) => setTimeout(r, 5000 * attempt));
  }
}

mkdirSync("archive/api", { recursive: true });
const files = [];
const save = (name, url, buf, gz = false) => {
  const out = gz ? gzipSync(buf, { level: 9 }) : buf;
  writeFileSync(`archive/${name}`, out);
  files.push({ name, url, bytes: buf.length, sha256: createHash("sha256").update(buf).digest("hex") });
  console.log(name, buf.length);
};

const versionBuf = await get(`${API}/versions/default`);
const version = JSON.parse(versionBuf).version;
save("api/version.json", `${API}/versions/default`, versionBuf);
save("api/geounits.json", `${API}/definitions/geounits?version=${version}`, await get(`${API}/definitions/geounits?version=${version}`));

const keep = new Set(INDICATORS.map((i) => `${i.code}.json.gz`));
for (const f of readdirSync("archive/api")) if (/\.json\.gz$/.test(f) && !keep.has(f)) unlinkSync(`archive/api/${f}`);
for (const { code } of INDICATORS) {
  const url = `${API}/data/indicators?indicator=${encodeURIComponent(code)}&start=1970&indicatorMetadata=true&version=${version}`;
  const buf = await get(url);
  const body = JSON.parse(buf);
  if (!Array.isArray(body.records) || !body.records.length) throw new Error(`${code}: no records`);
  save(`api/${code}.json.gz`, url, buf, true);
}

// Licence statements (archived for provenance; optional so a refresh never fails on them).
const terms = await get(TERMS, { optional: true });
if (terms) save("terms-and-conditions.html", TERMS, terms);
const openapi = await get(`${API}/openapi/schema.json`, { optional: true });
if (openapi) save("api-openapi-schema.json", `${API}/openapi/schema.json`, openapi);

writeFileSync("archive/sources.json", JSON.stringify({ version, retrieved: new Date().toISOString().slice(0, 10), files }, null, 2) + "\n");
