/**
 * Pulls the city and ZIP code out of a job's free-text address.
 *
 * Job addresses are typed by hand ("5130 Saxon Way, Cumming 30028",
 * "1383 varner rd marietta, ga 30062"), so they are not stored as separate
 * fields. This module reads them back out for reports and the jobs table.
 *
 * Dependency-free and DOM-free so the server (report emails) can use it too.
 */

const STATE_ABBR = new Set([
  "al", "ak", "az", "ar", "ca", "co", "ct", "de", "fl", "ga", "hi", "id", "il", "in", "ia",
  "ks", "ky", "la", "me", "md", "ma", "mi", "mn", "ms", "mo", "mt", "ne", "nv", "nh", "nj",
  "nm", "ny", "nc", "nd", "oh", "ok", "or", "pa", "ri", "sc", "sd", "tn", "tx", "ut", "vt",
  "va", "wa", "wv", "wi", "wy", "dc", "pr", "vi", "gu", "mp", "as", "ab", "bc", "mb", "nb",
  "nl", "ns", "nt", "nu", "on", "pe", "qc", "sk", "yt",
]);

const STATE_NAMES = new Set([
  "alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut",
  "delaware", "florida", "georgia", "hawaii", "idaho", "illinois", "indiana", "iowa",
  "kansas", "kentucky", "louisiana", "maine", "maryland", "massachusetts", "michigan",
  "minnesota", "mississippi", "missouri", "montana", "nebraska", "nevada", "new hampshire",
  "new jersey", "new mexico", "new york", "north carolina", "north dakota", "ohio",
  "oklahoma", "oregon", "pennsylvania", "rhode island", "south carolina", "south dakota",
  "tennessee", "texas", "utah", "vermont", "virginia", "washington", "west virginia",
  "wisconsin", "wyoming", "district of columbia", "puerto rico", "ontario", "quebec",
  "alberta", "british columbia", "manitoba", "nova scotia", "saskatchewan",
]);

const COUNTRY_TAIL = /(?:[,\s]*(?:u\.?\s?s\.?\s?a\.?|u\.?\s?s\.|united states(?: of america)?|canada))\s*[.,]*\s*$/i;

// Longest names first so "new york" wins over a shorter alternative.
const STATE_NAME_TAIL = new RegExp(
  `[\\s,]+(${[...STATE_NAMES].sort((a, b) => b.length - a.length).join("|")})[\\s,.]*$`,
  "i"
);
const STATE_ABBR_TAIL = /[\s,]+([a-z]{2})[\s,.]*$/i;

/** A US ZIP (5 digits, optional +4) sitting at the very end of the address. */
const ZIP_TAIL = /(\d{5})(?:-\d{4})?\s*[.,]*\s*$/;

/** Words that end a street line, so the words after them are the city. */
const STREET_SUFFIX = new Set([
  "st", "street", "ave", "av", "avenue", "blvd", "boulevard", "rd", "road", "dr", "drive",
  "ln", "lane", "ct", "court", "pl", "place", "cir", "circle", "pkwy", "parkway", "hwy",
  "highway", "way", "ter", "terrace", "trl", "trail", "sq", "square", "loop", "run",
  "walk", "row", "aly", "alley", "xing", "crossing", "pt", "point", "ridge", "key", "keep",
  "bend", "hollow", "pass", "path", "plaza", "manor", "estates", "heights", "corners",
  "township", "village", "landing", "glen", "wood", "woods", "common", "green", "greens",
  "trace", "track", "vista", "vista", "mile", "tpke", "turnpike", "frk", "fork", "falls",
  "ford", "hill", "hills", "inlet", "island", "junction", "knolls", "lake", "lakes",
  "mall", "mount", "neck", "orchard", "pike", "ranch", "creek", "cres", "crescent",
]);

const DIRECTIONAL = new Set([
  "n", "s", "e", "w", "ne", "nw", "se", "sw", "north", "south", "east", "west",
  "northeast", "northwest", "southeast", "southwest",
]);

function clean(address: string): string {
  return address.replace(/\s+/g, " ").trim();
}

/** Drops a trailing country ("…, USA", "…, Canada"). */
function stripCountry(s: string): string {
  return s.replace(COUNTRY_TAIL, "").replace(/[,\s]+$/, "").trim();
}

/** Drops a trailing state ("…, GA", "…, Georgia") that sits before the ZIP. */
function stripState(s: string): string {
  const nameMatch = s.match(STATE_NAME_TAIL);
  if (nameMatch) return s.slice(0, nameMatch.index).replace(/[,\s]+$/, "").trim();
  const abbrMatch = s.match(STATE_ABBR_TAIL);
  if (abbrMatch && STATE_ABBR.has(abbrMatch[1].toLowerCase())) {
    return s.slice(0, abbrMatch.index).replace(/[,\s]+$/, "").trim();
  }
  return s;
}

function titleCase(word: string): string {
  if (word !== word.toLowerCase() && word !== word.toUpperCase()) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function prettyCity(s: string): string {
  return s
    .split(" ")
    .filter(Boolean)
    .map(titleCase)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The ZIP code at the end of an address, or "" when the address has none.
 * Only a ZIP in the normal final position counts, so a 5-digit house number
 * ("12345 Main St") is never mistaken for one.
 */
export function extractZip(address: string | null | undefined): string {
  if (!address) return "";
  const s = stripCountry(clean(address));
  const m = s.match(ZIP_TAIL);
  return m ? m[1] : "";
}

/**
 * The city in an address, or "" when it cannot be told apart from the street.
 * Handles "12 Main St, Atlanta, GA 30311", "12 Main St, Atlanta 30311",
 * "12 Main St Atlanta ga" and "12 Main St. Tucker ga 30084".
 */
export function extractCity(address: string | null | undefined): string {
  if (!address) return "";
  let s = stripCountry(clean(address));
  // Remove the trailing ZIP so it cannot be read as part of the city.
  s = s.replace(ZIP_TAIL, "").replace(/[,\s]+$/, "").trim();
  s = stripState(s);

  const segments = s.split(/[.,]/).map((x) => x.trim()).filter(Boolean);
  const segment = segments.length ? segments[segments.length - 1] : "";
  if (!segment) return "";

  const tokens = segment.split(/\s+/).filter(Boolean);
  // Only a street-looking line ("1234 Some Rd …") carries a city after its
  // suffix; a plain "Sugar Hill" must be left alone.
  const startsWithHouseNumber = /^\d+[a-z]?$/i.test(tokens[0] || "");
  if (!startsWithHouseNumber) return prettyCity(tokens.join(" "));

  let lastSuffix = -1;
  tokens.forEach((t, i) => {
    if (STREET_SUFFIX.has(t.toLowerCase().replace(/\.$/, ""))) lastSuffix = i;
  });
  if (lastSuffix < 0) return "";

  const after = tokens.slice(lastSuffix + 1).filter(
    (t, i) => !(i === 0 && DIRECTIONAL.has(t.toLowerCase()))
  );
  return after.length ? prettyCity(after.join(" ")) : "";
}

type Addressed = { address?: string | null };

export function jobCity(job: Addressed | null | undefined): string {
  return extractCity(job?.address);
}

export function jobZip(job: Addressed | null | undefined): string {
  return extractZip(job?.address);
}
