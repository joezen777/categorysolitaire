import { useState } from 'react';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import type { GameApi } from './useGame';

export function MenuCog({ game }: { game: GameApi }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);

  return (
    <>
      <IconButton
        data-testid="menu-button"
        aria-label="Game menu"
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={{ width: 44, height: 44, fontSize: 24, color: 'text.primary' }}
      >
        <span aria-hidden>⚙</span>
      </IconButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={close} slotProps={{ paper: { sx: { width: 200 } } }}>
        <MenuItem
          onClick={() => {
            close();
            game.restart();
          }}
        >
          Restart
        </MenuItem>
        <MenuItem
          onClick={() => {
            close();
            game.quit();
          }}
        >
          Quit
        </MenuItem>
        <MenuItem onClick={game.toggleSound}>{game.muted ? 'Sound: Off' : 'Sound: On'}</MenuItem>
      </Menu>
    </>
  );
}
