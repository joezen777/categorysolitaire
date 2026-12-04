import type { Card, Catalog } from '../game/types';
import starter from './starter.json';

export function parseDeck(raw: unknown): Card[] {
  if (!Array.isArray(raw)) throw new Error('Deck must be an array');
  const ids = new Set<string>();
  const cards: Card[] = raw.map((entry, i) => {
    if (typeof entry !== 'object' || entry === null) throw new Error(`Card ${i} is not an object`);
    const e = entry as Record<string, unknown>;
    if (typeof e.id !== 'string' || e.id === '') throw new Error(`Card ${i}: bad id`);
    if (typeof e.categoryTitle !== 'string' || e.categoryTitle === '') throw new Error(`Card ${i}: bad categoryTitle`);
    if (typeof e.itemName !== 'string' || e.itemName === '') throw new Error(`Card ${i}: bad itemName`);
    if (typeof e.isTitle !== 'boolean') throw new Error(`Card ${i}: bad isTitle`);
    if (ids.has(e.id)) throw new Error(`Duplicate id ${e.id}`);
    ids.add(e.id);
    return { id: e.id, categoryTitle: e.categoryTitle, itemName: e.itemName, isTitle: e.isTitle };
  });
  const titles: Record<string, number> = {};
  const items: Record<string, number> = {};
  for (const c of cards) {
    if (c.isTitle) titles[c.categoryTitle] = (titles[c.categoryTitle] ?? 0) + 1;
    else items[c.categoryTitle] = (items[c.categoryTitle] ?? 0) + 1;
  }
  const cats = new Set([...Object.keys(titles), ...Object.keys(items)]);
  for (const cat of cats) {
    if ((titles[cat] ?? 0) === 0) throw new Error(`Category ${cat} has no title card`);
    if (titles[cat] > 1) throw new Error(`Category ${cat} has more than one title card`);
    if ((items[cat] ?? 0) === 0) throw new Error(`Category ${cat} has no items`);
  }
  return cards;
}

export function buildCatalog(deck: readonly Card[]): Catalog {
  const cards: Record<string, Card> = {};
  const totals: Record<string, number> = {};
  const categories: string[] = [];
  for (const c of deck) {
    cards[c.id] = c;
    if (!(c.categoryTitle in totals)) {
      totals[c.categoryTitle] = 0;
      categories.push(c.categoryTitle);
    }
    if (!c.isTitle) totals[c.categoryTitle] += 1;
  }
  return { cards, totals, categories };
}

export const activeDeck: Card[] = parseDeck(starter);
