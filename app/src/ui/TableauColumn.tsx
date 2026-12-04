import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import type { GameState, Loc } from '../game/types';
import { getCard } from '../game/selectors';
import { CardView } from './CardView';
import { activate, CARD_SX, EmptySlot } from './Piles';
import { columnLayout } from './layout';

interface ItemProps {
  state: GameState;
  col: number;
  index: number;
  top: number;
  stepUp: number;
  covered: boolean;
  pickable: boolean;
  selected: boolean;
  lifted: boolean;
  justRevealed: boolean;
  onTap: (loc: Loc) => void;
}

function TableauCardItem({ state, col, index, top, stepUp, covered, pickable, selected, lifted, justRevealed, onTap }: ItemProps) {
  const entry = state.tableau[col][index];
  const card = getCard(state, entry.id);
  const loc: Loc = { zone: 'tableau', col, index };
  const { attributes, listeners, setNodeRef } = useDraggable({ id: `tab-${col}-${index}`, disabled: !pickable });
  const tap = () => onTap(loc);
  const { custom: t } = useTheme();
  const drag = pickable ? { ref: setNodeRef, ...attributes, ...listeners } : {};
  const label = entry.faceUp
    ? card.isTitle
      ? `Title ${card.categoryTitle}`
      : `${card.itemName}, ${card.categoryTitle}`
    : 'Face-down card';

  return (
    <Box
      {...drag}
      role="button"
      tabIndex={pickable ? 0 : -1}
      aria-label={label}
      onClick={tap}
      onKeyDown={activate(tap)}
      className={justRevealed ? 'cs-flip' : undefined}
      sx={{
        position: 'absolute',
        left: 0,
        width: '100%',
        top: `calc(var(--cw) * ${top})`,
        height: covered ? `calc(var(--cw) * ${stepUp})` : 'calc(var(--cw) * 1.4)',
        zIndex: index + 1,
        opacity: lifted ? 0.3 : 1,
        touchAction: pickable ? 'none' : 'manipulation',
        cursor: pickable ? 'grab' : 'pointer',
        animation: justRevealed ? `cs-flip ${t.motion.flipMs}ms ease-out` : undefined,
      }}
    >
      <CardView
        card={card}
        faceUp={entry.faceUp}
        compact={covered && entry.faceUp}
        selected={selected}
        totalInCategory={state.catalog.totals[card.categoryTitle]}
      />
    </Box>
  );
}

interface ColProps {
  state: GameState;
  col: number;
  selectedFrom: number | null;
  liftedFrom: number | null;
  legalTarget: boolean;
  pickableFrom: (index: number) => boolean;
  revealedId: string | null;
  onTap: (loc: Loc) => void;
}

export function TableauColumn({ state, col, selectedFrom, liftedFrom, legalTarget, pickableFrom, revealedId, onTap }: ColProps) {
  const { custom: t } = useTheme();
  const desktop = useMediaQuery('(min-width:900px)');
  const m = desktop ? t.stack.desktop : t.stack.mobile;
  const cards = state.tableau[col];
  const { setNodeRef, isOver } = useDroppable({ id: `col-${col}` });
  const { tops, height } = columnLayout(
    cards.map((c) => c.faceUp),
    m,
  );
  const empty = cards.length === 0;
  const tapEmpty = () => onTap({ zone: 'tableau', col, index: 0 });

  return (
    <Box
      data-testid={`col-${col}`}
      ref={setNodeRef}
      onClick={empty ? tapEmpty : undefined}
      role={empty ? 'button' : 'group'}
      tabIndex={empty ? 0 : undefined}
      aria-label={empty ? `Empty column ${col + 1}` : `Column ${col + 1}`}
      onKeyDown={empty ? activate(tapEmpty) : undefined}
      sx={{ position: 'relative', width: 'var(--cw)', height: `calc(var(--cw) * ${height})`, minHeight: CARD_SX.height }}
    >
      {empty ? (
        <EmptySlot highlight={legalTarget || isOver}>
          {legalTarget && (
            <Box component="span" aria-hidden sx={{ fontSize: '24px', lineHeight: 1, color: t.accent.main }}>
              +
            </Box>
          )}
        </EmptySlot>
      ) : (
        <>
          {cards.map((c, i) => (
            <TableauCardItem
              key={c.id}
              state={state}
              col={col}
              index={i}
              top={tops[i]}
              stepUp={i < cards.length - 1 && !cards[i].faceUp ? m.faceDownStep : m.faceUpStep}
              covered={i < cards.length - 1}
              pickable={pickableFrom(i)}
              selected={selectedFrom !== null && i >= selectedFrom}
              lifted={liftedFrom !== null && i >= liftedFrom}
              justRevealed={revealedId === c.id}
              onTap={onTap}
            />
          ))}
          {(legalTarget || isOver) && (
            <Box
              aria-hidden
              sx={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: `calc(var(--cw) * ${tops[cards.length - 1]})`,
                height: 'calc(var(--cw) * 1.4)',
                border: `2px dashed ${t.accent.main}`,
                borderRadius: '8px',
                pointerEvents: 'none',
                zIndex: 999,
                boxSizing: 'border-box',
              }}
            />
          )}
        </>
      )}
    </Box>
  );
}
