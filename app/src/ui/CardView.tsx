import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import type { Card } from '../game/types';

export interface CardViewProps {
  card: Card;
  faceUp: boolean;
  compact?: boolean;
  selected?: boolean;
  legalTarget?: boolean;
  totalInCategory?: number;
}

export function CardView({ card, faceUp, compact, selected, legalTarget, totalInCategory }: CardViewProps) {
  const { custom: t } = useTheme();
  const base = {
    position: 'relative' as const,
    width: '100%',
    height: '100%',
    boxSizing: 'border-box' as const,
    borderRadius: '8px',
    overflow: 'hidden',
    boxShadow: selected ? t.shadow.cardLifted : t.shadow.card,
    transform: selected ? 'translateY(-4px)' : undefined,
    outline: selected ? `3px solid ${t.accent.main}` : legalTarget ? `2px dashed ${t.accent.main}` : undefined,
    outlineOffset: selected || legalTarget ? '-1px' : undefined,
    userSelect: 'none' as const,
  };

  if (!faceUp) {
    return (
      <Box
        data-testid={`card-${card.id}`}
        sx={{
          ...base,
          backgroundColor: t.cardBack.bg,
          border: `2px solid ${t.cardBack.border}`,
          backgroundImage: `repeating-linear-gradient(45deg, transparent 0 6px, ${t.cardBack.pattern}33 6px 7px), repeating-linear-gradient(-45deg, transparent 0 6px, ${t.cardBack.pattern}33 6px 7px)`,
        }}
      />
    );
  }

  const faceSx = {
    ...base,
    backgroundColor: t.cardFace.bg,
    border: `1px solid ${t.cardFace.border}`,
    color: t.cardFace.text,
  };

  if (compact) {
    return (
      <Box
        data-testid={`card-${card.id}`}
        sx={{
          ...faceSx,
          backgroundColor: card.isTitle ? t.cardFace.titleBand : t.cardFace.bg,
          display: 'flex',
          alignItems: 'flex-start',
          px: '6px',
          pt: { xs: '2px', md: '4px' },
          fontSize: { xs: '11px', md: '13px' },
          fontWeight: 600,
          lineHeight: 1,
          color: card.isTitle ? t.cardFace.text : t.cardFace.textSecondary,
          whiteSpace: 'nowrap',
        }}
      >
        <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {card.isTitle ? card.categoryTitle : card.itemName}
        </Box>
      </Box>
    );
  }

  if (card.isTitle) {
    return (
      <Box data-testid={`card-${card.id}`} sx={{ ...faceSx, display: 'flex', flexDirection: 'column' }}>
        <Box
          sx={{
            backgroundColor: t.cardFace.titleBand,
            height: '36%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            px: '4px',
            textAlign: 'center',
            fontWeight: 700,
            lineHeight: 1.15,
            fontSize: { xs: '12px', md: '15px' },
            overflowWrap: 'anywhere',
          }}
        >
          {card.categoryTitle}
        </Box>
        <Box
          sx={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: { xs: '11px', md: '13px' },
            fontWeight: 500,
            color: t.cardFace.textSecondary,
          }}
        >
          {totalInCategory ?? 0} items
        </Box>
      </Box>
    );
  }

  return (
    <Box
      data-testid={`card-${card.id}`}
      sx={{ ...faceSx, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', px: '4px' }}
    >
      <Box
        sx={{
          fontWeight: 600,
          lineHeight: 1.15,
          fontSize: { xs: '12px', md: '15px' },
          textAlign: 'center',
          overflowWrap: 'anywhere',
          display: '-webkit-box',
          WebkitLineClamp: 3,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        {card.itemName}
      </Box>
      <Box
        sx={{
          position: 'absolute',
          bottom: '3px',
          left: 0,
          right: 0,
          textAlign: 'center',
          fontSize: { xs: '9px', md: '11px' },
          color: t.cardFace.textSecondary,
          px: '2px',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {card.categoryTitle}
      </Box>
    </Box>
  );
}
