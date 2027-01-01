<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/logo-dark.svg" />
  <img src="brand/logo.svg" alt="Chess Tutor" width="420" />
</picture>

Type in your chess.com username. Chess Tutor pulls in your games, replays them with Stockfish, works out which habits are costing you the most, and drills you on the exact positions you got wrong. It also teaches openings, move by move.

It's styled like a fighting game, because losing a rook should feel like it.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev
```

Then open the address it prints.

## What's in it

| Room | What it does |
| --- | --- |
| **Today** | Three short rounds a day, picked for you: the worst moment of your last game, five rematches from your costliest habit, and an opening line you've been getting wrong. On top of those, a bonus round when there's a game to win back. It's where the app opens once you've signed in |
| **Report** | Names your costliest habit, then breaks down mistakes by type, game phase, time spent and opening |
| **Progress** | An update each week on how you played, a log of every week since you started, and whether each kind of mistake is going away |
| **Games** | Every game you've played. Open one and its stats come first: accuracy for both sides, and how many moves of each kind you both played, from Brilliant to Blunder. Tap a number to see those moves. Then watch it back with win chance as health bars, a black and white graph of which side was ahead, and a coach explaining each mistake. When you blunder, it stops, takes the move back and asks you to find a better one. Drag a piece at any point to try your own idea, or press **Play from here** to carry on against Stockfish |
| **Won games** | The games you were winning and didn't win, opened from the top of Games. Take over at the last moment you had it and finish the job against Stockfish, at a strength you choose |
| **Openings** | 12 openings, 36 lines, and a reason for every move. Learn a line, play it from memory, then play it out against Stockfish |
| **Rematch** | Your own mistakes as puzzles, ten at a time, with a hint if you're stuck. Solved ones come back after 1, 3, 7, 21 and 60 days |

On a phone, every room fits one screen: the Report turns into pages you swipe, Today, Progress, Won games and the Games list scroll down, and the board sizes itself around the words.

To keep it on a phone like an app, tap **Get the app** on the title screen. It shows the steps for that phone's browser, and it's gone once you open Chess Tutor from the Home Screen. On an iPhone the app keeps its own saved games, separate from Safari's.

Your 20 newest games are checked automatically, and so are up to 20 from each of your last four weeks. The Report, Progress and Games rooms have a button to check more.

Chess Tutor notes the day you first sign in, and your weeks count from then. When one ends, a red mark on **Progress** says its update is ready. Mistakes are counted per checked game, so a busy week doesn't look like a bad one, and a change is only called a trend when it's bigger than luck would explain. The log is worked out from your saved games and compared with the last 20 you played before you started. It's kept on one device. To see it on another, set the date you started at the bottom of Progress there.

There are 50 trophies to win, for milestones, checkmates, clean games, rating, practice and steady improvement. **Open the cabinet** on Progress shows them all. Click one to see what it takes, when you won it and the game that did it. Games you played before you started here count too, and those trophies carry the date of the game. For practice done before the cabinet existed there's no date to find, so it says "by" the day it was noticed. Once won, a trophy is never taken away. They're kept on one device, like the log.

To count only some of your games, click your name in the top bar and set the dates. Everything then works from those games, and older months aren't downloaded. The dates are saved in your browser, separately for each username.

A game counts as won when you had a win chance of 85% or more and still had it on your next turn. If you didn't win it, it goes on the Won games list, starting from your last turn with 85% or more. Checkmate ticks it off, and it remembers how many moves you took back. You can close the app halfway through one and carry on later.

## How it decides what went wrong

1. Every position gets a quick Stockfish search. Anything that looks like a mistake is searched again, deeper.
2. Scores become win chances, so dropping a pawn counts for more in an equal game than in a won one.
3. Losing 5, 10 or 15 points of win chance makes a move an inaccuracy, a mistake or a blunder.
4. Each one is matched to a cause: a hung piece, a missed fork, a bad trade, a lost defender and so on. See `src/lib/tactics.ts`.
5. When no single capture explains it, the coach looks for a quieter reason: a threat you allowed or passed up, a pawn left on the board, material that goes a few moves later, or a king about to be chased. If there's none, it says so and tells you what the better move was for. See `src/lib/why.ts`.

The stats sort every move into one of twelve kinds. See `src/lib/grade.ts`.

| Kind | What it means |
| --- | --- |
| Brilliant | The best move, and it offers a piece, in a game that wasn't already won |
| Great | The only good move: the next best one would have cost 10 points or more. Taking back, or taking something left there, doesn't count |
| Tricky | Costs 2 to 10 points, but offers a piece, threatens mate or hits two things at once, where the best move didn't |
| Best | The engine's first choice |
| Excellent, Good | Within 2 points of it, and within 5 |
| Book, Forced | A known opening move, and the only legal one |
| Inaccuracy, Mistake, Blunder | 5, 10 and 15 points lost, as above |
| Miss | A mistake or blunder that hands back what the other side had just given away |

Chess.com has names like these too, but it also goes by your rating and doesn't publish all its rules, so its counts for the same game can differ. Brilliant and Great need a second look from the engine, which happens the first time you open a game. Trophies and the weekly log count a miss by what it cost, as a mistake or a blunder.

Causes are worked out by rules, so now and then one will be labelled oddly. The engine's best move and the size of the drop don't depend on the label.

## Privacy

There's no server and no account. Games come straight from chess.com's public API to your browser, the engine runs on your computer, and everything is saved in that browser.

## Working on it

```bash
npm test                   # unit tests, plus the full analysis pipeline on real Stockfish
npm run typecheck
npm run build              # static site in dist/
npm run verify:openings    # plays every lesson line through Stockfish
npm run book               # rebuilds the opening name database
```

The games in `tests/fixtures` are synthetic. `scripts/make-fixture.mjs` generates them.

## Logo

The `brand` folder has the full logo for light and dark backgrounds, as SVG and PNG, and a 1024px square icon. The top bar uses `src/assets/mark.svg`, and `public` holds the browser tab and home screen icons. `icon-maskable-512.png` has extra room around the knight, because Android crops it to a circle on some phones.

## Credits

- [Stockfish](https://stockfishchess.org), through [stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0). It's installed from npm, not stored in this repository
- Opening names from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0)
- Win chance and accuracy formulas published by [Lichess](https://lichess.org/page/accuracy)
- Move rules by [chess.js](https://github.com/jhlywa/chess.js)

Not affiliated with chess.com.
