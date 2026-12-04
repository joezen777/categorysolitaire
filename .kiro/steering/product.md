---
inclusion: always
---
# Product

Category Solitaire: mobile-first React/Vite/MUI solitaire. Cards are categories (title card + item cards), not suits.
- Source of truth for rules: "Starting prompt" in `/home/kirocrew/workplace/categorysolitaire/README.md` and `experiments/kirocrew-auto-spec/TASK.md`. Follow it verbatim.
- Layout: score (top left) + cog menu (restart, quit, sound); source + draft piles; 5 foundation slots; 5 tableau columns (4/5/6/7/8 cards, only bottom face-up).
- Each category clears for 100 points. Win modal: "Game Over - You Win!" with score and Play Again.
- Out of scope: backend, accounts, persistence, external audio files, extra game features.
