import { describe, expect, it } from 'vitest';
import readme from '../README.md?raw';
import indexHtml from '../index.html?raw';

const all = import.meta.glob('./**/*.{ts,tsx,css,html}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const product = Object.entries(all).filter(([p]) => !/\.test\.tsx?$/.test(p));

const audioFile = new RegExp('\\.(' + ['mp3', 'wav', 'ogg'].join('|') + ')\\b', 'i');
const network = new RegExp(
  ['\\bfetch\\s*\\(', 'XMLHttpRequest', 'new\\s+WebSocket', 'sendBeacon', 'new\\s+EventSource', 'https?://(?!www\\.w3\\.org)'].join('|'),
);

describe('static checks', () => {
  it('AC-17: the scan sees product source files', () => {
    expect(product.length).toBeGreaterThan(10);
    expect(product.some(([p]) => p.endsWith('game/moves.ts'))).toBe(true);
  });

  it('AC-15: no audio file references in app/src or index.html', () => {
    const hits = product.filter(([, text]) => audioFile.test(text)).map(([p]) => p);
    expect(hits).toEqual([]);
    expect(audioFile.test(indexHtml)).toBe(false);
  });

  it('AC-15: sounds come from the Web Audio API', () => {
    const sound = product.find(([p]) => p.endsWith('audio/sound.ts'));
    expect(sound).toBeDefined();
    expect(sound![1]).toMatch(/AudioContext/);
    expect(sound![1]).toMatch(/createOscillator/);
  });

  it('AC-17: no network calls in app/src', () => {
    const hits = product
      .filter(([, text]) => network.test(text.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')))
      .map(([p]) => p);
    expect(hits).toEqual([]);
  });

  it('AC-18: README explains run, test and swapping the deck', () => {
    expect(readme).toMatch(/npm (run )?dev/);
    expect(readme).toMatch(/npm (run )?test/);
    expect(readme).toMatch(/starter\.json/);
    expect(readme).toMatch(/swap|replace/i);
    expect(readme).toMatch(/isTitle/);
    expect(readme).toMatch(/categoryTitle/);
    expect(readme).toMatch(/itemName/);
  });
});
