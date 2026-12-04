import { describe, expect, it } from 'vitest';
import starter from './starter.json';
import { activeDeck, buildCatalog, parseDeck } from './index';

const card = (id: string, categoryTitle: string, isTitle: boolean) => ({
  id,
  categoryTitle,
  itemName: isTitle ? categoryTitle : `item-${id}`,
  isTitle,
});

describe('deck', () => {
  it('AC-1: starter.json parses with 13 titles, 73 items and 86 unique ids', () => {
    const deck = parseDeck(starter);
    expect(deck).toHaveLength(86);
    expect(deck.filter((c) => c.isTitle)).toHaveLength(13);
    expect(deck.filter((c) => !c.isTitle)).toHaveLength(73);
    expect(new Set(deck.map((c) => c.id)).size).toBe(86);
    expect(new Set(deck.map((c) => c.categoryTitle)).size).toBe(13);
  });

  it('AC-1: every card has string id, categoryTitle and itemName', () => {
    for (const c of parseDeck(starter)) {
      expect(typeof c.id).toBe('string');
      expect(c.id.length).toBeGreaterThan(0);
      expect(typeof c.categoryTitle).toBe('string');
      expect(c.categoryTitle.length).toBeGreaterThan(0);
      expect(typeof c.itemName).toBe('string');
      expect(c.itemName.length).toBeGreaterThan(0);
    }
  });

  it('AC-1: activeDeck equals the parsed starter deck and each category has one title', () => {
    expect(activeDeck).toEqual(parseDeck(starter));
    const titles = activeDeck.filter((c) => c.isTitle).map((c) => c.categoryTitle);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('AC-1: catalog totals count items only and sum to 73', () => {
    const cat = buildCatalog(activeDeck);
    expect(cat.categories).toHaveLength(13);
    const sum = Object.values(cat.totals).reduce((a, b) => a + b, 0);
    expect(sum).toBe(73);
    expect(Object.keys(cat.cards)).toHaveLength(86);
  });

  it('AC-2: a small alternate deck parses and derives its own totals', () => {
    const raw = [
      card('x0', 'Fruit', true),
      card('x1', 'Fruit', false),
      card('x2', 'Fruit', false),
      card('y0', 'Tool', true),
      card('y1', 'Tool', false),
    ];
    const deck = parseDeck(JSON.parse(JSON.stringify(raw)));
    expect(deck).toHaveLength(5);
    const cat = buildCatalog(deck);
    expect(cat.categories).toEqual(['Fruit', 'Tool']);
    expect(cat.totals).toEqual({ Fruit: 2, Tool: 1 });
    expect(cat.cards['x1'].itemName).toBe('item-x1');
  });

  it('AC-1: parseDeck rejects bad input', () => {
    const ok = [card('a0', 'A', true), card('a1', 'A', false)];
    expect(() => parseDeck({})).toThrow();
    expect(() => parseDeck('nope')).toThrow();
    expect(() => parseDeck([{ id: 'a0', categoryTitle: 'A', isTitle: true }])).toThrow();
    expect(() => parseDeck([{ ...ok[0], id: 5 }, ok[1]])).toThrow();
    expect(() => parseDeck([ok[0], { ...ok[1], id: 'a0' }])).toThrow();
    expect(() => parseDeck([ok[1]])).toThrow();
    expect(() => parseDeck([ok[0]])).toThrow();
    expect(() => parseDeck([...ok, card('a9', 'A', true)])).toThrow();
  });
});
