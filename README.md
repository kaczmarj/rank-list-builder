# Rank List Builder

*Create your list using tournament-style choices.*

This app builds your NRMP rank list by asking "Which would you rather match at?" about two programs at a time. No program is eliminated: every one gets a place on the list. It works for any specialty, residency or fellowship.

It runs entirely in your browser. Your programs, notes, answers and results are saved only on your device and are not sent anywhere. There is no account or tracking.

## Run it

You need Node.js 22.12 or newer.

```
npm install
npm run dev
```

Open the address it prints.

## Use it

A short tutorial opens on your first visit. Click **How it works** at the top to see it again.

The circles at the top change the app's color palette: Retro sunset, Jewel box, Glowing horizon, Cotton candy skies, Iris garden, Hydrangea, California beaches, Electropop or Breakfast tea, from [Figma's color combinations](https://www.figma.com/resource-library/color-combinations/). Each follows your device's light or dark mode, and your choice is remembered.

### 1. Load your programs

The app opens with placeholder programs (Program A, Program B and so on). To use your own, do one of these:

- Click **Paste a list** and paste your programs, one per line.
- Click **Import list from a file** and choose a text or CSV file.
- Click **Clear list** and add programs by hand.

A pasted list or text file has one program per line:

```
Program A
Program B
Program C, North Campus
```

A CSV file has column headings, in any order. Only `Program` is required (`Institution` or `Name` also work):

```
Program,Label,Notes
Program A,Research,Good food
Program A,Categorical,
"Program C, North Campus",,
```

A `Track`, `Specialty` or `Program type` column is read as the label too. `Color` and `Notes` columns are optional, and other columns are ignored.

From Excel or Numbers, copy the cells and paste them, or export the list as CSV first.

You see a preview before anything changes. If you already have your own programs, you can replace them or add to them. Duplicates are skipped.

You can also paste or import a list after you start comparing, or once your rank list is finished. **Add to list** keeps your answers and only asks about the new programs. **Replace current list** starts over with the new list.

#### Labels and colors

Select one or more programs to give them a label, a color or both. A label can be any text, such as Categorical, Preliminary or Research. If other programs already have that label and a color, the new ones get the same color. You can also set both when you add or edit a program.

In a long list, type in the filter box to show only programs whose name, label or notes match. **Select all** then selects just those. Programs stay selected when you change the filter, so you can pick some from several searches.

Labels and colors are only for you: they never affect the ranking. Two programs at one institution can share a name if their labels differ.

### 2. Compare

Pick the program you prefer, or **Too close to call**. Nine programs take at most 21 questions to sort, then usually about 8 more to double-check neighbors.

| Key | Action |
| --- | --- |
| ← / → | Pick the left or right program |
| ↓ | Too close to call |
| Backspace, Ctrl/Cmd+Z | Undo the last choice |

To go back to your programs, click **← Your programs** or the app's name. Your answers are kept, and **Continue comparing** picks up where you left off. While you're there, you can add programs, and edit names and notes. To remove programs before you finish, use **Start over**, which deletes your answers but keeps your programs and notes.

On a phone or tablet, swipe left or right toward the program you prefer, or tap it.

### 3. Adjust the result

| If you want to... | Use |
| --- | --- |
| Rethink one program | **Reset**: forgets its answers and manual moves, then places it again with new questions |
| Rethink one pair of neighbors | **Re-check**: asks about that pair again |
| Put a program in a specific place | Drag it, or use ↑ / ↓ |
| See which decisions were hardest | **Your hardest choices**, above the list |
| See the answers behind a program's position | **Why it's here** |
| Add or drop a program | **Add program**, **Paste a list** or **Remove** |
| Take back a change | **Undo**, or Ctrl/Cmd+Z |

**Why it's here**, **Edit**, **Reset** and **Remove** are the icons on each program. Hover over one to see its name.

Reset keeps the program's notes and the order of all the others.

When you're happy with the list, copy it as text, download it as CSV or print it. The app doesn't submit anything to NRMP, so you still need to enter and certify your list there.

#### Your hardest choices

This lists the pairs you seemed to struggle with, hardest first, and says why each one is there:

- You switched your pick when the pair came up again, or moved a program by hand against an earlier answer.
- You said it was too close to call.
- Your answer conflicts with the final order, because your answers went in a circle.
- You took at least twice as long as your typical answer, and at least 5 seconds. This counts least. Time with the page hidden isn't counted, and anything over 3 minutes is treated as a break.

Only pairs you were actually asked about can appear. Neighbors have a **Re-check** button. For answers given before the app recorded times, the time is estimated from the gap between answers and shown as "about".

## Save and back up

Progress is saved after every answer, but only in the browser you're using. Clearing its site data deletes it.

- **Export session** downloads a backup with your programs, notes and answers.
- **Import session** restores that backup, in this browser or another. It replaces your current progress.
- **Reset everything** deletes it all and can't be undone. Export first if you might want it back.

## How the ranking works

Programs meet in head-to-head matchups, like a tournament, but there is no bracket and nobody is knocked out. Each answer narrows down a program's place in the list.

1. **Sorting.** Programs are shuffled, then placed one by one with a binary search. A tie puts the new program directly below the other one and marks a near-tie.
2. **Checking neighbors.** Each adjacent pair is asked once more to catch misclicks and coin-flip answers. If your answer changes, the new one counts: one of the two programs is taken out and placed again, reusing your other answers, and its new neighbors are checked. After three passes, any pair still open is marked **Unsettled**.

Moving a program by hand fixes its order relative to every program it passed. Later checks respect that unless you re-check one of those pairs or reset one of the programs.

## Publish your own copy

The app is a static site, so GitHub Pages can host it. `.github/workflows/deploy.yml` tests, builds and publishes it on every push to `main`.

1. Create a GitHub repository.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push `main`.

Each visitor's list stays in their own browser. A list made on another address, such as the local development server, doesn't carry over: use **Export session** there and **Import session** on the new site.

## Development

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm test` | Runs the tests |
| `npm run build` | Type-checks and builds to `dist/` |
| `npm run preview` | Serves the built version |

| Path | What it contains |
| --- | --- |
| `src/ranking/ranking.ts` | The ranking algorithm, with no UI or browser code |
| `src/ranking/difficulty.ts` | Finding the hardest choices |
| `src/import.ts` | Reading program lists from CSV and text files |
| `src/filter.ts` | Filtering the program list |
| `src/export.ts` | Text and CSV output |
| `src/state/` | Saving, loading and session actions |
| `src/components/` | The screens |
| `src/data/programs.ts` | The placeholder programs |

Edits to `src/data/programs.ts` show up only while the browser has no saved session. Otherwise, click **Reset everything** to load them.

## License

[MIT](LICENSE)
