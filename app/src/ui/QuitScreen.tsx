import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

export function QuitScreen({ score, onStart }: { score: number; onStart: () => void }) {
  return (
    <Box
      data-testid="quit-screen"
      sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, p: 4 }}
    >
      <Typography variant="h4" component="h1">
        Game ended
      </Typography>
      <Typography>Final score: {score}</Typography>
      <Button variant="contained" onClick={onStart} sx={{ height: 48, width: { xs: '100%', sm: 240 } }}>
        Start New Game
      </Button>
    </Box>
  );
}
