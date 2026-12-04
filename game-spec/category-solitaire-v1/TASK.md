# Category Solitaire v1

## Goal
A mobile-first solitaire web game where the cards are categories (a title card plus its item cards), not suits. Players sort cards into 5 holder slots until every category is cleared. The deck is one JSON file, so new decks are a data swap.

## Request (verbatim)
Create a solitaire style mobile responsive web app using React/Vite/MUI components. Instead of a classic playing cards deck, we have a card deck that has several different categories. Make the code modular to easily substitute in new decks, using a clean JSON array for the deck data that separates id, categoryTitle, and itemName so it is easily swappable.

At the top is the source deck of cards that deals out one card at a time into a draft pile of cards where the user can pull a card from the top of the draft pile. Cards in the source deck are face down so we can only see the back of the playing cards' generic design. The draft pile of cards is face up. When all cards are used up in the source deck, an empty card slot is shown. If the user clicks on the empty card slot, the cards in the draft pile are flipped over, the order is inverted so that the card on the top of the draft pile is last and the card that was on the bottom of the draft pile is first. The draft pile shows an empty spot again, and the cards are available to draw one at a time again on the source pile.

Below the source and draft piles are five empty card holder slots (the Foundation). Because there are more categories in the deck than slots, when a category is completed and disappears, that slot becomes empty and receptive to a new category title card.

Below the five empty card holder slots is the play area (the Tableau). The play area has five columns of cards when the game is started. The first column should have four cards, the second column five cards, the third column six cards, the fourth column seven cards, and the fifth column eight cards. All cards are face down except for the bottom card of each column. Whenever a face-up card is moved from a column, the new bottom card of that column must automatically reveal and flip face-up.

Only face-up cards can be moved. The card deck consists of category title cards that list the name of the category and how many cards are in that category. The card deck also consists of category item cards; each category item card will have the text of the item that belongs to the category. If a category title card is at the bottom of one of the columns in the play area, it can only be placed into either an empty column in the play area, on top of a category item card of its same category, or it can be placed into one of the empty five card holder slots. Any other move is considered illegal and the card will make an error sound and drag back to where it started.

Category item cards can only be placed on top of other category item cards of the same category in the play area, or on an empty column in the play area. A correctly stacked sequence of category item cards can be moved together as a single unit to a valid column. In the five empty cardholders area, the player can only drag a category item card to a slot if the same category's category title card already exists in that slot, or on top of a category item card of the same category. All other moves are illegal and will generate a warning noise and bounce back.

To ensure mobile friendliness, implement both drag-and-drop (using a library like @dnd-kit/core or framer-motion) AND tap-to-move functionality (if a user taps a valid card and then taps a valid destination, the card moves there).

If a player places a card on top of another face-up card in the play area, all cards remain face up. Use CSS absolute positioning with a calculated top offset for stacked cards so they overlap, making a smaller version of the category item text visible at the top of the stacked cards while the bottom card shows the full face.

When the player puts category item cards into one of the five holder slots above the play area, a counter will show above the card displaying the category title text as well as how many cards have been collected in an "x/y" number format. When all category item cards for its category have been placed in its holder slot, the deck will glitter and then disappear with a success noise, awarding the user 100 points, and freeing up the slot.

The score should show at the top left of the screen. There should be a basic menu cog option that allows the user to restart the game, quit, or turn off sound. Use the native browser Web Audio API to generate the requested error, warning, and success sound effects procedurally so no external audio files are needed. When all cards from the draw pile and play area have been successfully grouped and cleared, trigger a "Game Over - You Win!" modal with the final score and a button to play again.

Here is an example starter deck configuration. The first level bullet is the category title and the second level bullet is the category item:

King
Scepter
Orb
Throne
Chimera
Goat
Lion
Snake
Ceramic
Vase
Mug
Plate
Tile
Bowl
Jupiter
Io
Ganymedes
Callisto
Europa
Think
Consider
Suppose
Imagine
Ponder
Suggestion
Smell
Nose
Odor
Perfume
Bouquet
Aroma
Scent
Winds
Vendavel
Mistral
Bora
Breeze
Piteraq
Chinook
Zephyr
Sirocco
Refuge
Den
Hideout
Hideaway
Safety
Lair
Security
Shelter
Beds
Bunk
Crib
Cradle
Berth
Sofa bed
Futon
Cot
Hammock
Wine
Riesling
Prosecco
Merlot
Cabernet
Rose
Cava
Neck
Bowtie
Dress Shirt
Scarf
Tie
Pirate
Rum
Pegleg
Treasure
Cannon
Cutlass
Parrot
Aviation
Jet
Runway
Flight
Airport
Pilot
Fuselage
Airline
Airship

## Requirements
- FR-1 (deck data): The deck is one JSON array in `app/src/decks/starter.json`. Each entry has `id`, `categoryTitle`, `itemName`. Title cards are marked by an explicit field (documented in `app/README.md`). Swapping the file changes the deck with no other code change.
- FR-2 (starter deck): The starter deck holds the 13 categories above: 13 title cards and 73 item cards, 86 cards total. Each title card shows its category name and its item count.
- FR-3 (layout): Top row: score (top left), cog menu, source pile, draft pile. Below: 5 foundation slots. Below: 5 tableau columns. Works on phone and desktop widths.
- FR-4 (deal): New game shuffles the deck. Tableau columns get 4/5/6/7/8 cards. Only the bottom card of each column is face up. The remaining 56 cards form the source pile.
- FR-5 (draw): Tapping the source pile moves one card face up onto the draft pile. Only the top draft card can be moved. The source shows only a generic card back.
- FR-6 (recycle): When the source is empty it shows an empty slot. Tapping it moves the draft pile back to the source in reversed order (first draft card is drawn first again). The draft pile is then empty.
- FR-7 (move rules, title card): A face-up title card can go to an empty tableau column, onto an item card of its own category in the tableau, or to an empty foundation slot.
- FR-8 (move rules, item cards): An item card can go onto an item card of the same category in the tableau, or to an empty tableau column. A face-up run of same-category item cards moves as one unit to a legal tableau target.
- FR-9 (foundation rules): An item card can go to a foundation slot only if that slot holds its category's title card. It can also go onto an item card of that category in the slot.
- FR-10 (illegal move): An illegal move plays an error or warning sound, the card bounces back, and the game state does not change.
- FR-11 (reveal): After a move leaves a face-down card at the bottom of a tableau column, that card flips face up.
- FR-12 (stacking look): Stacked tableau cards overlap with a calculated top offset. A smaller item label stays visible on each covered card. The bottom card shows its full face.
- FR-13 (input): Every move works by drag-and-drop (`@dnd-kit/core`) and by tap source then tap target. Both use the same rule check.
- FR-14 (foundation counter): A slot with a title card shows the category title and "x/y" above the card (x = items collected, y = items in category).
- FR-15 (clear and score): When x equals y, the stack glitters, then disappears with a success sound. Score rises by 100, once per category. The slot is empty again.
- FR-16 (menu): The cog menu has Restart, Quit, and Sound on/off. Restart starts a fresh shuffled game. Quit ends the game and shows a screen with a way to start again. Sound off silences all sounds.
- FR-17 (audio): Error, warning, and success sounds come from the Web Audio API. No audio files.
- FR-18 (win): When the source, draft pile, tableau and foundation hold no cards, a modal "Game Over - You Win!" shows the final score and a Play Again button. Play Again starts a new game.

## Constraints
- Stack: npm, React, TypeScript (strict), Vite, MUI, `@dnd-kit/core`, Vitest. Lockfile committed.
- App lives in `app/`. Rules are pure functions in `app/src/game/`. One shared `tryMove(state, from, to)` for drag and tap.
- Static single-page app. No backend, no network calls at runtime, no accounts, no saved data.
- Task branch `kirocrew.auto.spec` only. Never touch `main`.

## Out of scope
- Backend, accounts, saving progress, high scores.
- Audio files. Music.
- Undo, hints, difficulty levels, extra game modes.
- Deck editor in the UI.

## Assumptions
- A-1: The starter deck has 13 categories. The earlier experiment note in `experiments/kirocrew-auto-spec/TASK.md` says 15, but the deck in the request has 13 (86 cards). The request wins. (changeable at G1)
- A-2: Win means every category was cleared, so the score is 1300 with the starter deck.
- A-3: Item order inside a category does not matter. Any same-category item can go on any same-category item.
- A-4: Score starts at 0 and has no penalties.
- A-5: Quit shows an "ended" screen with a Start New Game button. It does not close the browser tab.
- A-6: Sound is on by default and starts after the first tap (browser rule).
- A-7: A card tapped twice, or a tap on an illegal target, clears the selection. An illegal target also plays the warning sound.
- A-8: Items placed on a title card in the tableau are not allowed (the request lists only item-on-item and empty column).
- A-9: Glitter is a short CSS animation of about 1 second.

## Acceptance criteria
Run from `app/` unless noted.
- AC-1 (FR-1, FR-2): `npm test` includes a deck test: `starter.json` parses, has 13 categories, 13 title cards, 73 item cards, unique ids, and every card has `id`, `categoryTitle`, `itemName`.
- AC-2 (FR-1): A test loads a small alternate deck JSON (different counts) and deals and plays it with no code change.
- AC-3 (FR-4): Test: after a new game, column sizes are 4/5/6/7/8, only the last card per column is face up, source holds the other 56 cards, all 86 ids appear exactly once.
- AC-4 (FR-5, FR-6): Tests: draw moves one card face up to draft. Recycle with an empty source reverses the draft order and empties the draft. Cards are drawable again in that order.
- AC-5 (FR-7): Tests: a title card is legal on an empty column, on an item of its category, on an empty foundation slot. It is illegal on other items, on other title cards, and on an occupied slot.
- AC-6 (FR-8): Tests: an item is legal on a same-category item or an empty column, illegal elsewhere. A same-category face-up run moves as one unit and keeps its order. A mixed or face-down run cannot move.
- AC-7 (FR-9): Tests: an item is legal in a slot only if the slot has its category title. It is illegal in an empty slot or a slot with another category.
- AC-8 (FR-10): Test: for each illegal case, state before equals state after (deep equal). A browser check shows the card bouncing back with a sound.
- AC-9 (FR-11): Test: moving the bottom card away flips the new bottom card face up. An already face-up card stays face up.
- AC-10 (FR-14): Test: the counter reads "x/y" and x rises by one per item added. UI shows it above the title card.
- AC-11 (FR-15): Test: the last item of a category removes the stack, frees the slot, and adds exactly 100 points. Repeated calls or taps add no more. Restart during the glitter leaves no delayed effect on the new game.
- AC-12 (FR-18): Test: win is true only when source, draft, tableau and foundation are all empty. A UI check shows the modal text "Game Over - You Win!", the score, and a working Play Again.
- AC-13 (FR-13): Test: the drag handler and the tap handler both call `tryMove` and give the same result for the same from/to. Browser check on a 390px-wide viewport: one move by drag, one by tap.
- AC-14 (FR-16): Browser check: cog menu shows Restart, Quit, Sound. Restart gives a new deal and score 0. Quit shows the ended screen. Sound off makes no audio.
- AC-15 (FR-17): `grep -rE "\.(mp3|wav|ogg)" app/src app/index.html` finds nothing. Sounds are created with `AudioContext`.
- AC-16 (FR-12, FR-3): Browser check at 390px and 1280px width: no horizontal scroll, layout order is source/draft, 5 slots, 5 columns, score top left. Covered cards show a small label.
- AC-17 (constraints): `npm ci`, `npm run build`, `npm test` all exit 0. `npm run dev -- --host 127.0.0.1 --port 5173` answers HTTP 200 on `/` (curl). No network calls in `app/src`.
- AC-18 (constraints): `app/README.md` explains run, test, and how to swap the deck.

## Design
<!-- architect -->

## Plan
<!-- architect -->

## Open questions

## Sign-off
- G1 spec: approved by business user, 2026-12-04
- G3 release: pending
- G4 acceptance: pending

## Change requests
