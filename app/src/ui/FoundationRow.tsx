import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import { useDroppable } from '@dnd-kit/core';
import type { GameState } from '../game/types';
import { foundationCounter, getCard } from '../game/selectors';
import { CardView } from './CardView';
import { activate, CARD_SX, EmptySlot } from './Piles';

interface SlotProps {
  state: GameState;
  slot: number;
  legalTarget: boolean;
  glitterTitle: string | null;
  onTap: () => void;
}

const PARTICLES = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const r = 40 + (i % 3) * 14;
  return { dx: Math.round(Math.cos(angle) * r), dy: Math.round(Math.sin(angle) * r), star: i % 2 === 0 };
});

function FoundationSlotView({ state, slot, legalTarget, glitterTitle, onTap }: SlotProps) {
  const { custom: t } = useTheme();
  const { setNodeRef, isOver } = useDroppable({ id: `slot-${slot}` });
  const counter = foundationCounter(state, slot);
  const s = state.foundation[slot];
  const label = counter ? `${counter.title} ${counter.collected}/${counter.total}` : '';
  const total = s ? state.catalog.totals[getCard(state, s.titleId).categoryTitle] : 0;

  return (
    <Box sx={{ minWidth: 0 }}>
      <Box sx={{ height: { xs: '20px', md: '26px' }, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        {counter && (
          <Box
            data-testid={`counter-${slot}`}
            title={label}
            aria-label={label}
            sx={{
              backgroundColor: t.accent.main,
              color: t.accent.contrastText,
              borderRadius: '10px',
              px: '6px',
              maxWidth: '100%',
              fontWeight: 700,
              fontSize: { xs: '11px', md: '13px' },
              lineHeight: 1.4,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {label}
          </Box>
        )}
      </Box>
      <Box
        data-testid={`slot-${slot}`}
        ref={setNodeRef}
        role="button"
        tabIndex={0}
        aria-label={counter ? `Foundation slot ${slot + 1}: ${label}` : `Empty foundation slot ${slot + 1}`}
        onClick={onTap}
        onKeyDown={activate(onTap)}
        sx={{ ...CARD_SX, position: 'relative', cursor: 'pointer' }}
      >
        {s ? (
          <Box sx={{ position: 'relative', width: '100%', height: '100%' }}>
            {s.itemIds.length > 0 && (
              <Box sx={{ position: 'absolute', inset: 0, transform: 'translateY(-3px)' }}>
                <CardView card={getCard(state, s.titleId)} faceUp totalInCategory={total} />
              </Box>
            )}
            <Box sx={{ position: 'absolute', inset: 0 }}>
              <CardView
                card={getCard(state, s.itemIds.length > 0 ? s.itemIds[s.itemIds.length - 1] : s.titleId)}
                faceUp
                legalTarget={legalTarget || isOver}
                totalInCategory={total}
              />
            </Box>
          </Box>
        ) : (
          <EmptySlot highlight={legalTarget || isOver}>
            {legalTarget && (
              <Box component="span" aria-hidden sx={{ fontSize: '24px', lineHeight: 1, color: t.accent.main }}>
                +
              </Box>
            )}
          </EmptySlot>
        )}
        {glitterTitle !== null && (
          <Box
            aria-hidden
            data-testid={`glitter-${slot}`}
            sx={{
              position: 'absolute',
              inset: 0,
              zIndex: t.zIndex.glitter,
              pointerEvents: 'none',
              borderRadius: '8px',
              border: `3px solid ${t.success.glitter[0]}`,
              animation: `cs-outline ${t.motion.glitterMs}ms ease-out forwards`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: { xs: '11px', md: '13px' },
              color: t.success.glitter[0],
              textAlign: 'center',
            }}
          >
            {PARTICLES.map((p, i) => (
              <Box
                key={i}
                className="cs-particle"
                sx={{
                  position: 'absolute',
                  width: p.star ? 8 : 6,
                  height: p.star ? 8 : 6,
                  clipPath: p.star ? 'polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%)' : undefined,
                  backgroundColor: t.success.glitter[i % t.success.glitter.length],
                  '--dx': `${p.dx}px`,
                  '--dy': `${p.dy}px`,
                  animation: `cs-burst ${t.motion.glitterMs}ms ease-out forwards`,
                }}
              />
            ))}
            {glitterTitle}
          </Box>
        )}
      </Box>
    </Box>
  );
}

interface RowProps {
  state: GameState;
  legalSlots: Set<number>;
  glitter: { slot: number; title: string }[];
  onTap: (slot: number) => void;
}

export function FoundationRow({ state, legalSlots, glitter, onTap }: RowProps) {
  return (
    <>
      {state.foundation.map((_, slot) => (
        <FoundationSlotView
          key={slot}
          state={state}
          slot={slot}
          legalTarget={legalSlots.has(slot)}
          glitterTitle={glitter.find((g) => g.slot === slot)?.title ?? null}
          onTap={() => onTap(slot)}
        />
      ))}
    </>
  );
}
