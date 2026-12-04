export interface StackMetrics {
  cardHeight: number;
  faceDownStep: number;
  faceUpStep: number;
}

export function columnLayout(
  faceUp: readonly boolean[],
  m: StackMetrics,
): { tops: number[]; height: number } {
  const n = faceUp.length;
  const tops: number[] = [];
  for (let i = 0; i < n; i++) {
    tops.push(i === 0 ? 0 : tops[i - 1] + (faceUp[i - 1] ? m.faceUpStep : m.faceDownStep));
  }
  return { tops, height: n === 0 ? m.cardHeight : tops[n - 1] + m.cardHeight };
}
