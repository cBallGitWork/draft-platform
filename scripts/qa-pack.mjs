#!/usr/bin/env node
// qa/'s manual regression pack (#3107): its CSV is the source of truth and the .xlsx is made from it,
// never edited on its own (#2849). `npm run qa:xlsx` writes the .xlsx from the CSV; `--check` (in
// `npm run check:rules` and `npm run verify`, so CI) fails when the .xlsx no longer matches it.
// The workbook is written by hand, plain XML in a zip, so it needs no library, and the check compares
// each part's unzipped XML, which doesn't change with the zlib version that packed it.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";
import { CHECKOUT, ranDirectly } from "./thisScript.mjs";

const CSV = join(CHECKOUT, "qa/manual-regression-pack.csv");
const XLSX = join(CHECKOUT, "qa/manual-regression-pack.xlsx");

/** Each area code in a case's ID (qa/README.md) and what its cases cover, for the Summary sheet. */
const AREAS = {
  HM: "Frame and Home",
  TM: "My team",
  DF: "The draft (manager)",
  DC: "The draft (commissioner, admin)",
  MT: "Matchup, Table, Scoring",
  SC: "Scouting, player card, waivers",
  TR: "Trades, Transactions",
  FB: "Football, help, not-found",
  LG: "Mail, leagues, running a league",
  CM: "Commissioner",
  AD: "Admin dashboard",
  AL: "Admin league tools",
  LV: "Live site, QA league",
};
/** A case's statuses, in the Status column's drop-down order. */
const STATUSES = ["Not run", "Pass", "Fail", "Blocked"];
/** The same, in the Summary sheet's column order. */
const SUMMARY_STATUSES = ["Pass", "Fail", "Blocked", "Not run"];
/** The Cases sheet's column widths, in the CSV's column order. */
const WIDTHS = [10, 16, 30, 16, 12, 14, 8, 30, 45, 50, 22, 9, 14, 40, 10, 11, 18, 8];
// Cell styles, by their place in STYLES' cellXfs.
const HEADER = 1;
const BODY = 2;
const STATUS_STYLE = { Pass: 3, Fail: 4, Blocked: 5 };
const SUMMARY_HEADER = 6;

/** RFC 4180 CSV: quoted fields may hold commas, doubled quotes and line breaks. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') (field += '"'), i++;
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") row.push(field), (field = "");
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field), rows.push(row), (row = []), (field = "");
    } else field += ch;
  }
  if (field !== "" || row.length > 0) row.push(field), rows.push(row);
  return rows;
}

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const column = (i) => (i >= 26 ? column(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

function cell(ref, value, style) {
  if (typeof value === "number") return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  if (value === "") return `<c r="${ref}" s="${style}"/>`;
  const space = /^\s|\s$/.test(value) ? ' xml:space="preserve"' : "";
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t${space}>${escape(value)}</t></is></c>`;
}

const sheetRows = (rows, styleOf) =>
  rows
    .map((row, r) => `<row r="${r + 1}">${row.map((v, c) => cell(`${column(c)}${r + 1}`, v, styleOf(r, c, v))).join("")}</row>`)
    .join("");

function casesSheet(rows) {
  const status = rows[0].indexOf("Status");
  const last = `${column(rows[0].length - 1)}${rows.length}`;
  const cols = WIDTHS.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  const data = sheetRows(rows, (r, c, v) => (r === 0 ? HEADER : c === status ? (STATUS_STYLE[v] ?? BODY) : BODY));
  const dropDown = `${column(status)}2:${column(status)}${rows.length}`;
  return (
    `${XML}<worksheet ${NS}><dimension ref="A1:${last}"/>` +
    '<sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${cols}</cols><sheetData>${data}</sheetData><autoFilter ref="A1:${last}"/>` +
    `<dataValidations count="1"><dataValidation type="list" allowBlank="1" sqref="${dropDown}"><formula1>"${STATUSES.join(",")}"</formula1></dataValidation></dataValidations>` +
    "</worksheet>"
  );
}

/** Each area's case count and its count in each status, from the cases' IDs (M, then the area code). */
function summaryRows(cases) {
  const status = cases[0].indexOf("Status");
  const rows = Object.entries(AREAS).map(([code, covers]) => [code, covers, 0, ...SUMMARY_STATUSES.map(() => 0)]);
  for (const row of cases.slice(1)) {
    const code = row[0].slice(1, 3);
    const area = rows.find(([c]) => c === code);
    if (!area) throw new Error(`qa pack: case ${row[0]} has area code ${code}, which isn't in AREAS in scripts/qa-pack.mjs`);
    const s = SUMMARY_STATUSES.indexOf(row[status]);
    if (s < 0) throw new Error(`qa pack: case ${row[0]} has status "${row[status]}"; it must be one of ${STATUSES.join(", ")}`);
    area[2]++;
    area[3 + s]++;
  }
  return [["Area code", "Covers", "Cases", ...SUMMARY_STATUSES], ...rows];
}

const summarySheet = (rows) =>
  `${XML}<worksheet ${NS}><cols><col min="2" max="2" width="34" customWidth="1"/></cols>` +
  `<sheetData>${sheetRows(rows, (r) => (r === 0 ? SUMMARY_HEADER : 0))}</sheetData></worksheet>`;

const fill = (rgb) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/></patternFill></fill>`;
const wrapped = (fillId) =>
  `<xf numFmtId="0" fontId="0" fillId="${fillId}" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>`;
const STYLES =
  `${XML}<styleSheet ${NS}>` +
  '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  `<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("2F2A6B")}${fill("D9EAD3")}${fill("F4CCCC")}${fill("FFF2CC")}</fills>` +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  `<cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0"/>${wrapped(0)}${wrapped(3)}${wrapped(4)}${wrapped(5)}<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0"/></cellXfs>` +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

/** The workbook's parts, path → XML, made from the CSV's text. */
function workbookParts(csvText) {
  const cases = parseCsv(csvText);
  const sheet = "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml";
  return {
    "[Content_Types].xml":
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${sheet}"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${sheet}"/>` +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    "_rels/.rels": `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml":
      `${XML}<workbook ${NS} xmlns:r="${REL}"><sheets><sheet name="Cases" sheetId="1" r:id="rId1"/><sheet name="Summary" sheetId="2" r:id="rId2"/></sheets>` +
      `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'Cases'!$A$1:$${column(cases[0].length - 1)}$${cases.length}</definedName></definedNames></workbook>`,
    "xl/_rels/workbook.xml.rels":
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/worksheet" Target="worksheets/sheet2.xml"/>` +
      `<Relationship Id="rId3" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": STYLES,
    "xl/worksheets/sheet1.xml": casesSheet(cases),
    "xl/worksheets/sheet2.xml": summarySheet(summaryRows(cases)),
  };
}

// A zip's fixed date, 1 Jan 1980 in DOS form, so the same CSV always makes the same bytes.
const DOS_DATE = 0x21;

/** A zip of `parts` (path → text), each deflated. */
function zip(parts) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [path, text] of Object.entries(parts)) {
    const name = Buffer.from(path);
    const raw = Buffer.from(text);
    const packed = deflateRawSync(raw, { level: 9 });
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(0x800, 6);
    head.writeUInt16LE(8, 8);
    head.writeUInt16LE(DOS_DATE, 12);
    head.writeUInt32LE(crc32(raw), 14);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt32LE(raw.length, 22);
    head.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    head.copy(central, 6, 4, 30);
    central.writeUInt32LE(offset, 42);
    locals.push(head, name, packed);
    centrals.push(central, name);
    offset += head.length + name.length + packed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(centrals.length / 2, 8);
  end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** The parts of the zip in `buf`, path → text, read from its central directory. */
function unzip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const parts = {};
  let p = buf.readUInt32LE(end + 16);
  for (let i = buf.readUInt16LE(end + 10); i > 0; i--) {
    const nameLength = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + buf.readUInt32LE(p + 20));
    parts[buf.subarray(p + 46, p + 46 + nameLength).toString()] = (buf.readUInt16LE(p + 10) === 8 ? inflateRawSync(data) : data).toString();
    p += 46 + nameLength + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return parts;
}

/** The parts where the .xlsx in `xlsx` differs from the workbook the CSV makes: missing, extra or changed. */
function partsOutOfStep(csvText, xlsx) {
  const want = workbookParts(csvText);
  const have = unzip(xlsx);
  return [...new Set([...Object.keys(want), ...Object.keys(have)])].filter((path) => want[path] !== have[path]);
}

if (ranDirectly(import.meta.url)) {
  const csvText = readFileSync(CSV, "utf8");
  if (process.argv.includes("--check")) {
    const differ = partsOutOfStep(csvText, readFileSync(XLSX));
    if (differ.length > 0) {
      console.error(`qa pack: qa/manual-regression-pack.xlsx doesn't match its CSV (${differ.join(", ")}). Change the CSV, never the .xlsx, then run \`npm run qa:xlsx\` and commit both.`);
      process.exit(1);
    }
    console.log("qa pack: the .xlsx matches its CSV");
  } else {
    writeFileSync(XLSX, zip(workbookParts(csvText)));
    console.log("qa pack: wrote qa/manual-regression-pack.xlsx from its CSV");
  }
}
