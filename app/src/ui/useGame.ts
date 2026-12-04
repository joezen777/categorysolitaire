import { useCallback, useEffect, useRef, useState } from 'react';
import type { Card, GameState, Loc, MoveResult } from '../game/types';
import { activeDeck } from '../decks';
import { newGame } from '../game/deal';
import { drawCard, recycleDraft } from '../game/draw';
import { quitGame } from '../game/selectors';
import { resolveDrop, resolveTap } from '../game/input';
import { createSoundEngine, type SoundEngine } from '../audio/sound';
import { createEffectScheduler, type EffectScheduler } from './effects';

export interface GameApi {
  state: GameState;
  selection: Loc | null;
  glitter: { slot: number; title: string }[];
  muted: boolean;
  /** Short text for the aria-live region. */
  announce: string;
  draw(): void;
  recycle(): void;
  tap(loc: Loc): void;
  drop(from: Loc, to: Loc): MoveResult;
  restart(): void;
  quit(): void;
  toggleSound(): void;
}

const GLITTER_MS = 1000;

export function useGame(deck: Card[] = activeDeck): GameApi {
  const [state, setState] = useState<GameState>(() => newGame(deck));
  const [selection, setSelection] = useState<Loc | null>(null);
  const [glitter, setGlitter] = useState<{ slot: number; title: string }[]>([]);
  const [muted, setMuted] = useState(false);
  const [announce, setAnnounce] = useState('');
  const stateRef = useRef(state);
  const selRef = useRef<Loc | null>(null);
  const engineRef = useRef<SoundEngine | null>(null);
  const schedRef = useRef<EffectScheduler | null>(null);
  const gameIdRef = useRef(0);

  if (!engineRef.current) engineRef.current = createSoundEngine();
  if (!schedRef.current) schedRef.current = createEffectScheduler();

  useEffect(() => {
    if (!engineRef.current) engineRef.current = createSoundEngine();
    const sched = schedRef.current;
    return () => {
      sched?.cancelAll();
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const commit = useCallback((next: GameState) => {
    stateRef.current = next;
    setState(next);
  }, []);
  const select = useCallback((loc: Loc | null) => {
    selRef.current = loc;
    setSelection(loc);
  }, []);

  const afterMove = useCallback(
    (result: MoveResult, illegalSound: 'error' | 'warning') => {
      const engine = engineRef.current;
      if (!engine) return;
      if (!result.ok) {
        engine.play(illegalSound);
        setAnnounce('Illegal move');
        return;
      }
      commit(result.state);
      setAnnounce('Moved');
      for (const ev of result.events) {
        if (ev.type === 'cleared') {
          engine.play('success');
          const g = { slot: ev.slot, title: ev.category };
          setGlitter((list) => [...list, g]);
          const gameId = gameIdRef.current;
          schedRef.current?.schedule(() => {
            if (gameId !== gameIdRef.current) return;
            setGlitter((list) => list.filter((x) => x !== g));
          }, GLITTER_MS);
          setAnnounce(`${ev.category} complete, ${ev.points} points`);
        }
        if (ev.type === 'won') setAnnounce('You win');
      }
    },
    [commit],
  );

  const draw = useCallback(() => {
    engineRef.current?.resume();
    select(null);
    commit(drawCard(stateRef.current));
  }, [commit, select]);

  const recycle = useCallback(() => {
    engineRef.current?.resume();
    select(null);
    commit(recycleDraft(stateRef.current));
  }, [commit, select]);

  const tap = useCallback(
    (loc: Loc) => {
      engineRef.current?.resume();
      const out = resolveTap(stateRef.current, selRef.current, loc);
      select(out.selection);
      if (out.result) afterMove(out.result, 'warning');
    },
    [afterMove, select],
  );

  const drop = useCallback(
    (from: Loc, to: Loc): MoveResult => {
      engineRef.current?.resume();
      select(null);
      const result = resolveDrop(stateRef.current, from, to);
      afterMove(result, 'error');
      return result;
    },
    [afterMove, select],
  );

  const restart = useCallback(() => {
    schedRef.current?.cancelAll();
    gameIdRef.current += 1;
    setGlitter([]);
    select(null);
    setAnnounce('New game');
    commit(newGame(deck));
  }, [commit, deck, select]);

  const quit = useCallback(() => {
    schedRef.current?.cancelAll();
    gameIdRef.current += 1;
    setGlitter([]);
    select(null);
    commit(quitGame(stateRef.current));
  }, [commit, select]);

  const toggleSound = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.resume();
    engine.setMuted(!engine.isMuted());
    setMuted(engine.isMuted());
  }, []);

  return { state, selection, glitter, muted, announce, draw, recycle, tap, drop, restart, quit, toggleSound };
}
