import { useEffect, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import type { GameApi } from './useGame';
import type { Loc } from '../game/types';
import { isPickable, legalTargets } from '../game/moves';
import { getCard } from '../game/selectors';
import { CardView } from './CardView';
import { FoundationRow } from './FoundationRow';
import { MenuCog } from './MenuCog';
import { Piles, CARD_SX } from './Piles';
import { TableauColumn } from './TableauColumn';
import { columnLayout } from './layout';

function parseDragId(id: string): Loc | null {
  if (id === 'draft') return { zone: 'draft' };
  const m = /^tab-(\d+)-(\d+)$/.exec(id);
  return m ? { zone: 'tableau', col: Number(m[1]), index: Number(m[2]) } : null;
}

function parseDropId(id: string): Loc | null {
  let m = /^col-(\d+)$/.exec(id);
  if (m) return { zone: 'tableau', col: Number(m[1]), index: 0 };
  m = /^slot-(\d+)$/.exec(id);
  return m ? { zone: 'foundation', slot: Number(m[1]) } : null;
}

export function Board({ game, dimmed }: { game: GameApi; dimmed?: boolean }) {
  const { custom: t } = useTheme();
  const desktop = useMediaQuery('(min-width:900px)');
  const m = desktop ? t.stack.desktop : t.stack.mobile;
  const { state, selection, glitter } = game;
  const [dragFrom, setDragFrom] = useState<Loc | null>(null);
  const lastDragEnd = useRef(0);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const active = dragFrom ?? selection;
  const targets = useMemo(() => (active ? legalTargets(state, active) : []), [state, active]);
  const legalCols = new Set(targets.flatMap((l) => (l.zone === 'tableau' ? [l.col] : [])));
  const legalSlots = new Set(targets.flatMap((l) => (l.zone === 'foundation' ? [l.slot] : [])));

  // Cards that flipped face up since the previous state (drives the flip animation).
  const prevFace = useRef<Map<string, boolean>>(new Map());
  const revealed = useMemo(() => {
    const ids = new Set<string>();
    for (const col of state.tableau) {
      for (const c of col) if (c.faceUp && prevFace.current.get(c.id) === false) ids.add(c.id);
    }
    return ids;
  }, [state]);
  useEffect(() => {
    const map = new Map<string, boolean>();
    for (const col of state.tableau) for (const c of col) map.set(c.id, c.faceUp);
    prevFace.current = map;
  }, [state]);

  const onTap = (loc: Loc) => {
    if (Date.now() - lastDragEnd.current < 250) return;
    game.tap(loc);
  };

  const onDragStart = (e: DragStartEvent) => {
    const from = parseDragId(String(e.active.id));
    if (from && isPickable(state, from)) setDragFrom(from);
  };
  const onDragEnd = (e: DragEndEvent) => {
    const from = dragFrom;
    setDragFrom(null);
    lastDragEnd.current = Date.now();
    const to = e.over ? parseDropId(String(e.over.id)) : null;
    if (from && to) game.drop(from, to);
  };

  const dragCards = (() => {
    if (!dragFrom) return null;
    if (dragFrom.zone === 'draft') {
      const id = state.draft[state.draft.length - 1];
      return id ? { ids: [id], tops: [0], height: 1.4 } : null;
    }
    if (dragFrom.zone === 'tableau') {
      const col = state.tableau[dragFrom.col];
      const lay = columnLayout(col.map((c) => c.faceUp), m);
      const base = lay.tops[dragFrom.index];
      const ids = col.slice(dragFrom.index).map((c) => c.id);
      const tops = lay.tops.slice(dragFrom.index).map((x) => x - base);
      return { ids, tops, height: tops[tops.length - 1] + 1.4 };
    }
    return null;
  })();

  const selectedFrom = (col: number) =>
    selection && selection.zone === 'tableau' && selection.col === col ? selection.index : null;
  const liftedFrom = (col: number) =>
    dragFrom && dragFrom.zone === 'tableau' && dragFrom.col === col ? dragFrom.index : null;

  return (
    <Box
      sx={{
        '--cw': { xs: 'min(112px, calc((100vw - 40px) / 5))', md: '112px' },
        maxWidth: 688,
        mx: 'auto',
        px: { xs: '8px', md: '24px' },
        pb: 4,
        opacity: dimmed ? 0.5 : 1,
        boxSizing: 'border-box',
        width: '100%',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: { xs: 56, md: 64 },
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
          <Typography component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>
            Score
          </Typography>
          <Typography component="span" data-testid="score" sx={{ fontSize: 20, fontWeight: 700, lineHeight: 1.2 }}>
            {state.score}
          </Typography>
        </Box>
        <MenuCog game={game} />
      </Box>
      <Box role="status" aria-live="polite" sx={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
        {game.announce}
      </Box>

      <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragFrom(null)}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            columnGap: { xs: '6px', md: '16px' },
            rowGap: { xs: '8px', md: '16px' },
            alignItems: 'start',
          }}
        >
          <Piles
            state={state}
            draftSelected={selection?.zone === 'draft'}
            draftLifted={dragFrom?.zone === 'draft'}
            onSource={() => (state.source.length > 0 ? game.draw() : game.recycle())}
            onDraft={() => onTap({ zone: 'draft' })}
          />
          <Box sx={{ gridColumn: '1 / -1', height: 0 }} />
          <FoundationRow
            state={state}
            legalSlots={legalSlots}
            glitter={glitter}
            onTap={(slot) => onTap({ zone: 'foundation', slot })}
          />
          <Box sx={{ gridColumn: '1 / -1', height: { xs: '4px', md: '8px' } }} />
          {state.tableau.map((_, col) => (
            <TableauColumn
              key={col}
              state={state}
              col={col}
              selectedFrom={selectedFrom(col)}
              liftedFrom={liftedFrom(col)}
              legalTarget={legalCols.has(col)}
              pickableFrom={(i) => isPickable(state, { zone: 'tableau', col, index: i })}
              revealedId={state.tableau[col].find((c) => revealed.has(c.id))?.id ?? null}
              onTap={onTap}
            />
          ))}
        </Box>
        <DragOverlay dropAnimation={{ duration: t.motion.bounceBackMs, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.2)' }} zIndex={t.zIndex.dragging}>
          {dragCards && (
            <Box sx={{ ...CARD_SX, position: 'relative', height: `calc(var(--cw) * ${dragCards.height})` }}>
              {dragCards.ids.map((id, i) => {
                const last = i === dragCards.ids.length - 1;
                const card = getCard(state, id);
                return (
                  <Box
                    key={id}
                    sx={{
                      position: 'absolute',
                      left: 0,
                      width: '100%',
                      top: `calc(var(--cw) * ${dragCards.tops[i]})`,
                      height: last ? 'calc(var(--cw) * 1.4)' : `calc(var(--cw) * ${dragCards.tops[i + 1] - dragCards.tops[i]})`,
                      boxShadow: t.shadow.cardLifted,
                      borderRadius: '8px',
                    }}
                  >
                    <CardView card={card} faceUp compact={!last} totalInCategory={state.catalog.totals[card.categoryTitle]} />
                  </Box>
                );
              })}
            </Box>
          )}
        </DragOverlay>
      </DndContext>
    </Box>
  );
}
