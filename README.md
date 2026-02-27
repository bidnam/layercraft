# LayerCraft

LayerCraft turns bespoke HTML experiences into editable documents. It adds an editing layer on top of any static HTML site — no build step, no framework lock-in. The goal: replace slide decks with living, shareable web experiences that anyone can edit.

## Quick Start

```bash
# Clone and serve
git clone <repo-url> && cd layercraft
npx serve .
```

Open `http://localhost:3000`. You'll see the Meridian brand strategy microsite with a floating toolbar at the bottom.

- **View** — read-only mode (default)
- **Edit** — split view with form panel + live preview
- **Comment** — coming soon

## Firebase Setup

LayerCraft uses Firebase Realtime Database for persistence and real-time sync. Without Firebase, it falls back to `content.seed.json` (read-only).

### 1. Create a Firebase project

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Create a new project (or use an existing one)
3. Go to **Build > Realtime Database** and create a database
4. Start in **test mode** for development

### 2. Copy config

1. Go to **Project Settings > General > Your apps**
2. Click **Add app** (web) if you haven't already
3. Copy the config object
4. Paste into `layercraft/firebase-config.js`, replacing the `REPLACE_ME` values

### 3. Set database rules

For development (open access):
```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

For production, restrict to your domain:
```json
{
  "rules": {
    "experiences": {
      "$experienceId": {
        ".read": true,
        ".write": "auth != null"
      }
    }
  }
}
```

## Deploying to Netlify

1. Drag the project folder to [Netlify Drop](https://app.netlify.com/drop)
2. Done. No build step needed.

For CLI deployment:
```bash
npm i -g netlify-cli
netlify deploy --dir=. --prod
```

## Project Structure

```
├── index.html              # Experience HTML with data-lc attributes
├── styles.css              # Experience styles
├── script.js               # Scroll animations
├── content.seed.json       # Content schema + default values
├── manifest.json           # Experience metadata
├── AUTHORING.md            # Convention reference (for humans + AI)
├── CREATING-EXPERIENCES.md # AI-assisted creation guide
└── layercraft/
    ├── layercraft.js       # Core runtime
    ├── layercraft.css      # Shadow DOM styles
    ├── editor.js           # Edit panel (Preact + HTM)
    ├── firebase-config.js  # Firebase config
    ├── firebase-client.js  # Firebase operations
    ├── utils.js            # Logging, parsing utilities
    └── comments.js         # Comment mode (future)
```

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+Shift+1` | Switch to View mode |
| `Ctrl+Shift+2` | Switch to Edit mode |

## Troubleshooting

**Page loads but content doesn't bind**
- Check browser console for `LayerCraft:` warnings
- Verify `content.seed.json` field keys match `data-lc` attributes in HTML

**Firebase not connecting**
- Verify config values in `layercraft/firebase-config.js`
- Check that Realtime Database is created (not Firestore)
- Ensure database rules allow read/write

**Import map errors**
- Use a local server (`npx serve .`), not `file://` protocol
- Check that CDN URLs are accessible (esm.sh, gstatic.com)

**Edit mode doesn't show preview**
- The preview loads in an iframe — some ad blockers may interfere
- Check console for postMessage errors
