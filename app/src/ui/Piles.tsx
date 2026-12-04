import type { KeyboardEvent, ReactNode } from 'react';
import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import { useDraggable } from '@dnd-kit/core';
import type { GameState } from '../game/types';
import { getCard } from '../game/selectors';
import { CardView } from './CardView';

export const CARD_SX = { width: 'var(--cw)', height: 'calc(var(--cw) * 1.4)' } as const;

export function activate(fn: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fn();
    }
  };
}

export function EmptySlot({ children, highlight }: { children?: ReactNode; highlight?: boolean }) {
  const { custom: t } = useTheme();
  return (
    <Box
      sx={{
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        borderRadius: '8px',
        backgroundColor: t.surface.slot,
        border: `2px dashed ${highlight ? t.accent.main : t.surface.slotBorder}`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: t.surface.textMuted,
        fontSize: '11px',
      }}
    >
      {children}
    </Box>
  );
}

interface PilesProps {
  state: GameState;
  draftSelected: boolean;
  draftLifted: boolean;
  onSource: () => void;
  onDraft: () => void;
}

export function Piles({ state, draftSelected, draftLifted, onSource, onDraft }: PilesProps) {
  const { custom: t } = useTheme();
  const topId = state.draft[state.draft.length - 1];
  const { attributes, listeners, setNodeRef } = useDraggable({ id: 'draft', disabled: topId === undefined });
  const sourceCount = state.source.length;

  return (
    <>
      <Box sx={{ gridColumn: 1 }}>
        <Box
          data-testid="source"
          role="button"
          tabIndex={0}
          aria-label={sourceCount > 0 ? `Draw a card, ${sourceCount} left` : 'Redeal draft pile'}
          onClick={onSource}
          onKeyDown={activate(onSource)}
          sx={{ ...CARD_SX, cursor: 'pointer', position: 'relative' }}
        >
          {sourceCount > 0 ? (
            <Box
              sx={{
                width: '100%',
                height: '100%',
                borderRadius: '8px',
                boxShadow: sourceCount > 1 ? `2px 2px 0 ${t.cardBack.border}66, 4px 4px 0 ${t.cardBack.border}33` : undefined,
              }}
            >
              <CardView card={getCard(state, state.source[sourceCount - 1])} faceUp={false} />
            </Box>
          ) : (
            <EmptySlot>
              <Box component="span" aria-hidden sx={{ fontSize: '22px', lineHeight: 1 }}>
                ↻
              </Box>
              Redeal
            </EmptySlot>
          )}
        </Box>
      </Box>
      <Box sx={{ gridColumn: 2 }}>
        <Box
          data-testid="draft"
          ref={setNodeRef}
          {...attributes}
          {...listeners}
          role="button"
          tabIndex={0}
          aria-label={topId ? `Draft card ${getCard(state, topId).itemName}` : 'Empty draft pile'}
          onClick={onDraft}
          onKeyDown={activate(onDraft)}
          sx={{ ...CARD_SX, cursor: topId ? 'grab' : 'default', touchAction: 'none', position: 'relative' }}
        >
          {topId ? (
            <Box sx={{ width: '100%', height: '100%', opacity: draftLifted ? 0.3 : 1 }}>
              <CardView
                card={getCard(state, topId)}
                faceUp
                selected={draftSelected}
                totalInCategory={state.catalog.totals[getCard(state, topId).categoryTitle]}
              />
            </Box>
          ) : (
            <EmptySlot />
          )}
        </Box>
      </Box>
    </>
  );
}
