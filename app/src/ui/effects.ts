export interface EffectScheduler {
  schedule(fn: () => void, ms: number): void;
  cancelAll(): void;
  pending(): number;
}

export function createEffectScheduler(): EffectScheduler {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  return {
    schedule(fn, ms) {
      const t = setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
    },
    cancelAll() {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    },
    pending() {
      return timers.size;
    },
  };
}
