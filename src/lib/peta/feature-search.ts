import type { Feature, Page } from "./types";

const normalize = (value: string) =>
  value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ");
const idKey = (value: string) => value.replace(/[-_\s]/g, "");

export function indexFeatures(features: Feature[], pages: Page[]) {
  const pageById = new Map(pages.map((page) => [page.id, page]));
  return features
    .filter((feature) => !feature.archived)
    .map((feature) => {
      const page = pageById.get(feature.pageId);
      return {
        feature,
        page,
        title: normalize(feature.name),
        key: idKey(normalize(feature.id)),
        searchable: normalize([feature.id, feature.name, page?.name, page?.route].join(" ")),
      };
    });
}

export function searchFeatures(index: ReturnType<typeof indexFeatures>, query: string, limit = 30) {
  const text = normalize(query);
  if (!text) return { hits: [], total: 0 };
  const terms = text.split(" ");
  const key = idKey(text);
  const ranked = index.flatMap((item) => {
    const score =
      key && item.key === key
        ? 0
        : item.title === text
          ? 1
          : item.title.startsWith(text)
            ? 2
            : item.title.includes(text)
              ? 3
              : key && item.key.startsWith(key)
                ? 4
                : terms.every((term) => item.searchable.includes(term))
                  ? 5
                  : null;
    return score === null ? [] : [{ ...item, score }];
  });
  ranked.sort((a, b) => a.score - b.score);
  return { hits: ranked.slice(0, limit), total: ranked.length };
}
