import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import Typography from '@mui/material/Typography';

export function WinModal({ open, score, onPlayAgain }: { open: boolean; score: number; onPlayAgain: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={(_, reason) => {
        if (reason !== 'backdropClick') onPlayAgain();
      }}
      aria-labelledby="win-title"
      slotProps={{
        paper: { 'data-testid': 'win-modal', sx: { width: { xs: 'calc(100% - 32px)', md: 420 }, m: 0 } } as object,
        backdrop: { sx: { backgroundColor: 'rgba(0,0,0,0.6)' } },
      }}
    >
      <DialogContent sx={{ p: 6, textAlign: 'center' }}>
        <Typography id="win-title" variant="h4" component="h2" sx={{ mb: 3 }}>
          Game Over - You Win!
        </Typography>
        <Typography sx={{ mb: 6 }}>Final score: {score}</Typography>
        <Button fullWidth variant="contained" onClick={onPlayAgain} sx={{ height: 48 }} autoFocus>
          Play Again
        </Button>
      </DialogContent>
    </Dialog>
  );
}
