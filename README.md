# Lumina Spirit School Game

A single-player card collection game with a binder, card enhancement, stories, duels, and three playable raids.

## Run locally

Open `index.html` in a browser, or serve this directory with a local static server:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Browser storage is tied to the origin, so use the same address to retain progress.

## Project layout

- `index.html` — game entry point
- `js/` — game logic, UI, stories, duels, and audio
- `css/` — styles
- `img/` — shared card and story artwork
- `raids/` — maze, turn-based hunt, and real-time boss battle
- `audio/` and `video/` — music and story videos
- `tools/verify.cjs` — offline checks
- `_archive/` — local historical material, excluded from Git

## Verify

With Node.js installed, run:

```sh
node tools/verify.cjs
```

The checks cover script syntax, asset paths, simulated saves, and raid reward deduplication. Play and audio should also be checked in a browser.

## Documentation

The project handover, design, and balance documents are `인수인계.md`, `기획서.md`, and `수치표.md`. These documents are in Korean.

The standalone storybook is at [lumischool](https://github.com/starful/lumischool).
