const COOKIE = "peta_ai_history";
const TTL_SECONDS = 86_400;
const VALUE_LIMIT = 2400;
const ENTRY_LIMIT = 12;

type Entry = { project: number; query: string; expires: number };

const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

function readHistory(): Entry[] {
  try {
    const raw = document.cookie.split("; ").find((part) => part.startsWith(`${COOKIE}=`));
    if (!raw || raw.length > VALUE_LIMIT + COOKIE.length + 1) return [];
    const entries: unknown = JSON.parse(decodeURIComponent(raw.slice(COOKIE.length + 1)));
    const now = Date.now();
    return Array.isArray(entries)
      ? entries.filter((entry): entry is Entry => !!entry &&
          Number.isSafeInteger(entry.project) && typeof entry.query === "string" &&
          !!entry.query.trim() && entry.query.length <= 500 &&
          Number.isFinite(entry.expires) && entry.expires > now &&
          entry.expires <= now + TTL_SECONDS * 1000).slice(0, ENTRY_LIMIT)
      : [];
  } catch {
    return [];
  }
}

export function rememberAiQuery(project: number, text: string) {
  const query = text.trim().slice(0, 500);
  if (!query) return;
  const key = normalize(query);
  const entries = [
    { project, query, expires: Date.now() + TTL_SECONDS * 1000 },
    ...readHistory().filter((entry) => entry.project !== project || normalize(entry.query) !== key),
  ].slice(0, ENTRY_LIMIT);
  const encode = () => encodeURIComponent(JSON.stringify(entries));
  let value = encode();
  while (value.length > VALUE_LIMIT && entries.length > 1) {
    entries.pop();
    value = encode();
  }
  if (value.length > VALUE_LIMIT) return;
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE}=${value}; Max-Age=${TTL_SECONDS}; Path=/; SameSite=Strict${secure}`;
  } catch {
    // A blocked cookie must not affect search.
  }
}

export function matchingAiQueries(project: number, draft: string): string[] {
  const key = normalize(draft);
  if (!key) return [];
  const terms = key.split(" ");
  const matches = readHistory()
    .filter((entry) => entry.project === project)
    .filter((entry) => terms.every((term) => normalize(entry.query).includes(term)));
  return matches.sort((a, b) => Number(normalize(b.query).startsWith(key)) - Number(normalize(a.query).startsWith(key)))
    .slice(0, 5).map((entry) => entry.query);
}
