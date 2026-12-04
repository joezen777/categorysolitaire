import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { Board } from './Board';
import { QuitScreen } from './QuitScreen';
import { WinModal } from './WinModal';
import { theme } from './theme';
import { useGame } from './useGame';

export default function App() {
  const game = useGame();
  const { state } = game;

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {state.phase === 'quit' ? (
        <QuitScreen score={state.score} onStart={game.restart} />
      ) : (
        <>
          <Board game={game} dimmed={state.phase === 'won'} />
          <WinModal open={state.phase === 'won'} score={state.score} onPlayAgain={game.restart} />
        </>
      )}
    </ThemeProvider>
  );
}
