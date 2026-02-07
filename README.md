# Hacker Tycoon

Browser incremental game with Telegram WebApp compatibility.

## Local development

1. Run the dev server:

```bash
npm run dev
```

2. Open `http://localhost:5173`.

## Project structure

- `index.html` - app shell and main UI containers
- `src/main.js` - UI wiring, loop, Telegram bridge, hooks
- `src/game.js` - game state and rules
- `src/style.css` - game styling

## Git workflow (safe for PRs)

```bash
git checkout main
git pull origin main
git checkout -b codex/my-change
# edit files
git add .
git commit -m "Describe your change"
git push -u origin codex/my-change
```

Then open a Pull Request from `codex/my-change` into `main`.
