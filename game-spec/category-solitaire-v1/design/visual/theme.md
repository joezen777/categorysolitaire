# Theme mapping (MUI `createTheme`, in `app/src/ui/theme.ts`)

Spec only. Values come from `tokens.json`.

| MUI key | Token |
|---|---|
| `palette.mode` | `'dark'` |
| `palette.background.default` | `color.surface.page` |
| `palette.background.paper` | `color.surface.raised` |
| `palette.text.primary` / `secondary` | `surface.text` / `surface.textMuted` |
| `palette.primary.main` / `contrastText` | `accent.main` / `accent.contrastText` |
| `palette.error.main` | `error.main` |
| `palette.success.main` | `success.main` |
| `palette.divider` | `surface.slotBorder` |
| `typography.fontFamily` | `typography.fontFamily` |
| `typography.h4` | `modalHeading` |
| `typography.body1` | `body` |
| `typography.button` | `button` |
| `shape.borderRadius` | `radius.card` (8) |
| `spacing` | `4` (so `theme.spacing(2)` = 8) |
| `transitions.duration.shortest` / `short` | `motion.move.ms` / `motion.bounceBack.ms` |
| `zIndex.modal` / `appBar` | `zIndex.modal` / `zIndex.appBar` |
| `breakpoints.values` | `xs:0, sm:600, md:900, lg:1200, xl:1536`. Desktop card size applies from `md` up. |

## Card-specific values (not in the MUI palette)
Card face, back, borders, sizes, stack steps, and glitter colors are read from `tokens.json` through `theme.custom` (a module-augmented `Theme` field holding `card`, `cardFace`, `cardBack`, `glitter`, `motion`). Components use `sx` with these values. No hex literals in components.

## Component overrides
- `MuiButton`: `defaultProps.disableElevation`, `styleOverrides.root` min-height 44, radius `button`, `textTransform: none`.
- `MuiIconButton` (cog): min 44x44.
- `MuiMenuItem`: min-height 48.
- `MuiDialog` paper: `background.paper`, radius `modal`, shadow `modal`.
- `MuiCssBaseline`: `body` background `page`, `overflow-x: hidden`, `touch-action: manipulation`; draggable cards set `touch-action: none`.

## Card back
CSS only (no image files): `card-back.bg` with a repeating diamond lattice via `repeating-linear-gradient` at 45 and -45 degrees in `card-back.pattern`, plus a 2px inset border in `card-back.border`.
