# Layout

Sizes from `tokens.json`. Phone = 390x844, desktop = 1440x900. Breakpoint for desktop sizing: `md` (900px). No horizontal scroll at any width; vertical scroll is allowed when a tableau grows long.

Common: board is a 5-column CSS grid (`repeat(5, 1fr)`) shared by the pile row, foundation row and tableau, so the 5 slots line up with the 5 columns. Card width = column width, up to the desktop card width. Board max-width 5*112 + 4*16 + 2*24 = 688 px on desktop, centered.

## App (`App.tsx`)
Holds the theme, `Board`, `WinModal`, `QuitScreen`. Phase `playing` shows `Board`; `won` shows `Board` dimmed under `WinModal`; `quit` shows `QuitScreen`.

## Board (`Board.tsx`) - rows top to bottom
| Region | Phone 390x844 | Desktop 1440x900 |
|---|---|---|
| Top bar (score left, cog right) | height 56, padding 8 | height 64, padding 24 horizontal, inside board width |
| Pile row | height 98 (card), gap 8 below | height 157, 16 below |
| Foundation counter + slots | counter 20 + slot 98 | counter 26 + slot 157 |
| Tableau | starts at about y=300; 5 columns of 70px, gap 6 | starts at about y=420; 5 columns of 112px, gap 16 |

Phone vertical budget: 56 + 8 + 98 + 8 + 20 + 98 + 12 = 300. Remaining 544 px fits a column of 8 cards with stack steps (10 per face-down, 20 per face-up): worst start 7 face-down (70) + 98 = 168 high. A long face-up run of 14 cards is 13*20 + 98 = 358. Past that the page scrolls vertically.

## TopBar
- Score at top left: text "Score" (textMuted, 12px) above the number (20px bold); `data-testid="score"`. On phone the score and label sit on one line if width allows.
- Cog `IconButton` 44x44 at top right, `data-testid="menu-button"`.
- Pile row layout: source in grid column 1, draft in column 2. Columns 3 to 5 stay empty in the pile row. (Source on the left, draft next to it, as in classic solitaire.)

## Piles (`Piles.tsx`)
- **Source**, `data-testid="source"`: face-down card back showing a small stack edge (2 offset 2px shadows when more than 1 card). Empty: dashed slot with a circular-arrow glyph (recycle) and label "Redeal" (11px). Tapping an empty source recycles.
- **Draft**, `data-testid="draft"`: top card face up. Below it, if 2 or more, a 2px edge to suggest depth. Empty: dashed slot, no glyph.
- States: selected (draft top card, lifted + ring), dragging (card follows pointer, `dragging` z-index, `cardLifted` shadow).

## FoundationRow (`FoundationRow.tsx`)
5 slots, `data-testid="slot-0".."slot-4"`. Each is a card-size area with a counter above.
- **Empty**: dashed `slotBorder` outline, `slot` fill. No counter, the counter row is kept to avoid layout jump.
- **Holding a category**: counter badge above (gold pill, `counter` type): "King 3/6" truncated with ellipsis if wider than the slot, with the full text in `aria-label` and a `title`. Under it the title card on top of collected items; the top shows the latest card with the title card edge visible (offset 3px).
- **Legal target** (a card is selected or dragged): accent dashed ring plus "+" mark on an empty slot, accent ring on a slot that accepts the item.
- **Clearing**: glitter overlay (about 1000 ms): 12 to 16 small squares and stars in `success.glitter` colors burst outward and fade from the card center, while the card stack scales to 1.05 and fades to 0 in the last 300 ms. Slot returns to empty.

## CardView (`CardView.tsx`)
Size 70x98 phone, 112x157 desktop. Radius 8, `card` shadow.
- **Face-down**: card back (see theme.md). No text.
- **Item, full**: `card-face.bg`, centered `itemName` (cardItem), wraps up to 3 lines, small category name at the bottom (cardCompact, textSecondary) so the player can see the category. Long words use `overflow-wrap: anywhere`.
- **Title, full**: gold `titleBand` on the top 36% with `categoryTitle` (cardTitle, bold, up to 2 lines); below it "<n> items" (cardTitleCount); a small "TITLE" tag is not used.
- **Compact** (covered, face-up): strip height = `faceUpStep` (20 / 28), single line `itemName` (cardCompact) left-aligned, padding 0 6, ellipsis. For a covered title card the strip shows `categoryTitle` on the gold band.
- **Selected**: 3px accent ring, lift 4px. **Legal target**: accent dashed ring. **Illegal flash**: 3px error outline + `error.tint` overlay 300 ms, with shake +/-6px.

## TableauColumn (`TableauColumn.tsx`)
`data-testid="col-0".."col-4"`. A relatively positioned container of card width and height from `columnLayout` (`height` output, min = one card). Cards are `position:absolute; top: tops[i]`. Metrics: phone `faceDownStep 10, faceUpStep 20`; desktop `14, 28`.
- **Empty column**: dashed slot with `slot` fill, full card size; it is a drop and tap target.
- **Face-down** cards show 10 (14) px of card back. **Face-up covered** cards show a label strip. **Bottom card** shows its full face.
- **Dragging a run**: the grabbed card and all cards below it move together, keeping offsets; they render above all (`dragging` z-index).
- **Bounce back**: on illegal drop, the dragged group animates back to its origin over 250 ms with `bounceBack` easing, then the error flash. No state change.
- **Reveal**: when a card flips face up, a 180 ms flip (scaleX 1 to 0 to 1).

## MenuCog (`MenuCog.tsx`)
MUI `Menu` anchored to the cog, items: "Restart", "Quit", "Sound: On" / "Sound: Off" (toggles; the menu stays open after toggling). Phone: menu width 200. Restart and Quit close the menu. No confirm dialog (not required; see Open questions).

## WinModal (`WinModal.tsx`)
MUI `Dialog`, `data-testid="win-modal"`, cannot be dismissed by backdrop (only Play Again).
- Phone: width 100% - 32 (358), padding 24, centered. Desktop: width 420.
- Content, centered: heading "Game Over - You Win!" (modalHeading), line "Final score: 1300" (body), a 48px-high "Play Again" button (primary, full width).
- Backdrop: `rgba(0,0,0,0.6)`. A short glitter on open is optional and obeys reduced motion.

## QuitScreen (`QuitScreen.tsx`)
Full-page centered column on `page` color: heading "Game ended" (modalHeading), "Final score: <n>" (body), button "Start New Game" (48px, 240 wide, full width on phone). No board shown.

## Selection and error states summary
| State | Visual |
|---|---|
| Nothing selected | no rings |
| Selected | ring + lift on the selected card/run; legal targets get dashed rings |
| Illegal tap target | error flash on target, selection cleared, warning sound |
| Illegal drop | bounce back, flash on origin, error sound |
| Empty source | dashed slot + redeal glyph |
| Empty draft | dashed slot |
| Empty column / slot | dashed slot |
| Win | modal over dimmed board |

## Wireframes
`wireframe-phone.svg` (390x844) and `wireframe-desktop.svg` (1440x900) show regions only.

## Open questions
1. FR-12 requires overlapping stacks, so a covered card's strip (20px phone) is under the 44px tap-target guideline. The design lets the strip hit area span the full width and also allows tapping the bottom card of a run. Product owner to confirm that this is acceptable.
2. Restart in the menu has no confirm step, so a mis-tap loses progress. TASK.md does not ask for a confirm, so none is designed.
3. The request puts the score "top left" and the cog menu at an unspecified side. The design places the cog top right.
