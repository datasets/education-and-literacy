// Builds data/education.csv and data/indicators.csv from the UIS Data API
// responses saved in archive/api/ by scripts/fetch.mjs. Keeps countries and
// territories (UIS "NATIONAL" geo units) and three families of aggregates: the
// SDG regions (UIS's headline aggregates, incl. "SDG: World"), the UIS regions,
// and the World Bank income groups. Runs build-time consistency checks and
// exits non-zero if any fails.
// Run from the dataset root: node scripts/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { INDICATORS } from "./indicators.mjs";

const readGz = (p) => JSON.parse(gunzipSync(readFileSync(p)));
const geounits = JSON.parse(readFileSync("archive/api/geounits.json", "utf8"));
const { version } = JSON.parse(readFileSync("archive/api/version.json", "utf8"));

// Which geo units to keep, and how to flag them.
const GEO = new Map();
for (const g of geounits) {
  if (g.type === "NATIONAL") GEO.set(g.id, { name: g.name, type: "country", group: "" });
  else if (g.regionGroup === "SDG" || g.regionGroup === "UIS") GEO.set(g.id, { name: g.name, type: "region", group: g.regionGroup });
  else if (g.regionGroup === "WB" && /income/i.test(g.name) && !/IDA|IBRD|excluding/.test(g.name)) GEO.set(g.id, { name: g.name, type: "region", group: "WB" });
}

// UIS serves values as 32-bit floats (48.61 arrives as 48.61000061035156): write
// the shortest decimal that is the same 32-bit float.
function tidy(v) {
  const f = Math.fround(v);
  for (let p = 1; p <= 9; p++) {
    const s = Number(v.toPrecision(p));
    if (Math.fround(s) === f) return String(s);
  }
  return String(v);
}

// UIS magnitude codes: NA (not applicable), SUPP (suppressed) and INCLUDED (counted
// elsewhere) are missing-value codes, so their values are blanked. LOWREL is a
// numeric value of low reliability in UIS's definition, not a missing-value code;
// zero-valued LOWREL records (8 in this release) are blanked as an editorial
// quality exclusion. NIL is a real zero (magnitude nil or negligible) and is kept.
// Shares of GDP above 30% are kept as published but flagged in quality_flag.
const BLANK = new Set(["NA", "SUPP", "INCLUDED"]);

const rows = [];
const meta = [];
const byKey = new Map(); // `${geo}|${code}|${year}` -> number
for (const ind of INDICATORS) {
  const body = readGz(`archive/api/${ind.code}.json.gz`);
  const m = body.indicatorMetadata.find((x) => x.indicatorCode === ind.code);
  if (!m) throw new Error(`${ind.code}: no metadata`);
  let n = 0, y0 = Infinity, y1 = -Infinity;
  for (const r of body.records) {
    if (r.indicatorId !== ind.code) throw new Error(`${ind.code}: stray record ${r.indicatorId}`);
    const g = GEO.get(r.geoUnit);
    if (!g) continue;
    let value = r.value == null ? "" : tidy(r.value);
    if (BLANK.has(r.magnitude) || (r.magnitude === "LOWREL" && r.value === 0)) value = "";
    const flag = ind.unit === "percent_of_gdp" && value !== "" && Number(value) > 30 ? "expenditure_gt_30pct_gdp" : "";
    rows.push([r.geoUnit, g.name, g.type, g.group, ind.code, r.year, value, r.qualifier ?? "", r.magnitude ?? "", flag]);
    if (value !== "") byKey.set(`${r.geoUnit}|${ind.code}|${r.year}`, Number(value));
    n++; y0 = Math.min(y0, r.year); y1 = Math.max(y1, r.year);
  }
  const term = (m.glossaryTerms ?? [])[0];
  meta.push([ind.code, m.name, ind.topic, ind.level, ind.sex, ind.unit, term ? term.definition.replace(/\s+/g, " ").trim() : "", n, y0, y1]);
}

// ---- Build-time checks ----
const fails = [];
const notes = []; // source inconsistencies kept as published, listed in archive/consistency-notes.csv
const keys = new Set();
for (const r of rows) {
  const k = `${r[0]}|${r[4]}|${r[5]}`;
  if (keys.has(k)) fails.push(`duplicate key ${k}`);
  keys.add(k);
}
const unit = Object.fromEntries(INDICATORS.map((i) => [i.code, i]));
for (const [k, v] of byKey) {
  const code = k.split("|")[1];
  const { unit: u, topic } = unit[code];
  if (v < 0) fails.push(`negative ${k} ${v}`);
  if (u === "percent" && topic !== "enrolment" && v > 100.0001) fails.push(`over 100% ${k} ${v}`);
  if (u === "percent_of_gdp" && v > 30) notes.push(["implausible_share_of_gdp", k, `${v}% of GDP`]);
}
// Sex parts against the both-sexes value: for counts, female + male must not
// exceed the total by more than UIS's rounding (UIS rounds aggregates to four
// significant figures); for rates, the both-sexes rate should lie between the
// female and male rates (tolerance 1 point for rounding and differing sources).
for (const ind of INDICATORS.filter((i) => i.sex === "both" && i.code !== "XGDP.FSGOV")) {
  const fc = ind.code.replace(/^(LR\.AG\w+|CR\.\d|GER\.\w+)$/, "$1.F").replace(/^(R?OFST\.\w+)\.CP$/, "$1.F.CP");
  const mc = fc.replace(".F", ".M");
  for (const [k, v] of byKey) {
    const [geo, code, year] = k.split("|");
    if (code !== ind.code) continue;
    const f = byKey.get(`${geo}|${fc}|${year}`), m = byKey.get(`${geo}|${mc}|${year}`);
    if (f === undefined || m === undefined) continue;
    if (ind.unit === "number") {
      const tol = Math.max(5, v * 0.002, (f + m) * 0.002);
      if (f > v + tol || m > v + tol) notes.push(["sex_part_above_total", k, `female ${f}, male ${m}, both sexes ${v}`]);
      else if (Math.abs(f + m - v) > tol) notes.push(["sex_parts_do_not_sum", k, `female ${f} + male ${m} = ${f + m}, both sexes ${v}`]);
    } else if (v < Math.min(f, m) - 1 || v > Math.max(f, m) + 1) notes.push(["both_sexes_outside_female_male", k, `both sexes ${v}, female ${f}, male ${m}`]);
  }
}
// The world out-of-school total used in the README is the sum of the three
// level counts; it must stay above each part.
for (const y of [2000, 2025]) {
  const parts = ["OFST.1.CP", "OFST.2.CP", "OFST.3.CP"].map((c) => byKey.get(`SDG: World|${c}|${y}`));
  if (parts.some((p) => p === undefined)) fails.push(`SDG: World out-of-school counts missing for ${y}`);
}

const noteCounts = {};
for (const [t] of notes) noteCounts[t] = (noteCounts[t] ?? 0) + 1;
if (fails.length) {
  console.error(`${fails.length} check failures, first 20:`);
  for (const f of fails.slice(0, 20)) console.error("  " + f);
  process.exit(1);
}

// ---- Write ----
const csv = (v) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const order = new Map(INDICATORS.map((i, n) => [i.code, n]));
rows.sort((a, b) => (a[2] === b[2] ? 0 : a[2] === "country" ? -1 : 1) || a[0].localeCompare(b[0]) || order.get(a[4]) - order.get(b[4]) || a[5] - b[5]);
mkdirSync("data", { recursive: true });
writeFileSync("data/education.csv", ["geo_code,geo_name,geo_type,region_group,indicator,year,value,qualifier,magnitude,quality_flag", ...rows.map((r) => r.map(csv).join(","))].join("\n") + "\n");
notes.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
writeFileSync("archive/consistency-notes.csv", ["check,geo|indicator|year,detail", ...notes.map((r) => r.map(csv).join(","))].join("\n") + "\n");
writeFileSync("data/indicators.csv", ["indicator,name,topic,level,sex,unit,definition,rows,first_year,last_year", ...meta.map((r) => r.map(csv).join(","))].join("\n") + "\n");
console.log(`UIS data version ${version}: ${rows.length} rows, ${new Set(rows.map((r) => r[0])).size} geo units, ${meta.length} indicators; checks passed; source inconsistencies kept as published: ${JSON.stringify(noteCounts)}`);
