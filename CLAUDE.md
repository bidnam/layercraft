# LayerCraft

A three-layer interactive content system: **View** (polished experience), **Edit** (structured content editor), **Comment** (annotation overlay). Lets non-technical collaborators edit copy and leave feedback on bespoke HTML experiences without touching code.

## Architecture

- **Experience shell**: Vanilla HTML + CSS + JS (no framework, no build step)
- **Runtime**: `layercraft.js` — vanilla JS, injected into any HTML page
- **Edit mode UI**: React, injected into a Shadow DOM container
- **Backend**: Firebase Realtime Database (NoSQL JSON tree maps to content structure)
- **Hosting**: Static files on Netlify/Vercel; content is dynamic via Firebase
- **CSS isolation**: All LayerCraft UI lives in Shadow DOM (toolbar, edit panel, comments, pins)

## File Structure

```
my-experience/
├── index.html              # The experience (developer builds)
├── styles.css              # Experience styles
├── script.js               # Experience scripts
├── content.seed.json       # Default/fallback content
└── layercraft/
    ├── layercraft.js        # Runtime entry point
    ├── layercraft.css       # Styles for LayerCraft UI (Shadow DOM)
    ├── editor.js            # Edit mode panel logic
    ├── comments.js          # Comment mode overlay logic
    ├── firebase-config.js   # Firebase project configuration
    └── utils.js             # Shared helpers
```

## Content Schema Rules

### Simple fields (2-level key: `section.field`)
- Content keys use dot notation: `section.field`
- Keys starting with `_` are metadata, not content fields
- `_label`: human-readable name shown in Edit mode
- `_type`: `"text"` (plain, single line) or `"richtext"` (bold, italic, links, line breaks)
- `_maxLength`: optional character limit
- `_order`: display order of sections in the Edit panel
- `value`: the actual content string. For richtext: may contain `<strong>`, `<em>`, `<a href="">`, `<br>`

### Repeatable groups (4-level key: `section.group.index.field`)
- `_type: "group"` marks a field as a repeatable group
- `_repeatable: true`, `_min`, `_max` control add/remove constraints
- `_itemLabel`: human-readable name for each item (e.g. "Pillar")
- `_template`: defines the fields each item contains (with `_label`, `_type`, `_maxLength`)
- `items`: array of item objects, each containing field objects with `value`
- 4-level keys: `section.group.index.field` (e.g. `approach.pillars.0.title`)

## HTML Authoring Convention

Mark editable elements with `data-lc` attributes:

```html
<h1 data-lc="hero.headline">Default Headline</h1>
<p data-lc="hero.subheadline">Default subheadline.</p>
```

For repeatable groups, use `data-lc-group` on the container, `data-lc-item` on each item, and relative `data-lc` inside items:

```html
<div class="grid" data-lc-group="approach.pillars">
  <div data-lc-item="0">
    <h3 data-lc="title">...</h3>
    <p data-lc="desc">...</p>
  </div>
</div>
<template data-lc-group-template="approach.pillars">
  <div><h3 data-lc="title"></h3><p data-lc="desc"></p></div>
</template>
```

Include the runtime at the bottom of `<body>`:

```html
<script type="module" src="layercraft/layercraft.js"></script>
```

## Global Rules (apply to ALL code in this project)

1. **No build step.** Must work by opening index.html via a local server (`npx serve` or `python -m http.server`) or deploying the folder to Netlify. No webpack, no Vite, no compilation.

2. **Shadow DOM isolation.** All LayerCraft UI renders inside a Shadow DOM container on `document.body`. Host CSS must never break LayerCraft UI and vice versa.

3. **Firebase SDK via CDN.** Import using ESM browser modules from `https://www.gstatic.com/firebasejs/`. No npm install.

4. **Graceful degradation.** If Firebase is unreachable, render using `content.seed.json`. Edit/Comment modes show a warning but still function in-memory.

5. **No localStorage for content.** Content lives in Firebase (production) or in memory (offline). Only `layercraft_editor_name` goes in localStorage.

6. **Mobile behavior.** Viewports < 768px: Edit mode shows full-screen panel (no split view). Comment mode and toolbar still work.

7. **Console logging.** Prefix all messages with `LayerCraft:`. Support `data-lc-debug="true"` on the script tag for verbose logging.

8. **Error isolation.** Never let a LayerCraft error break the host experience. Wrap all initialization in try/catch. On failure, log and let the experience render normally.

## Implementation Phases

1. **Content Binding Engine** — Runtime reads `content.seed.json`, binds to `data-lc` elements. Sample microsite with 3+ sections, 6+ fields.
2. **Firebase Integration** — Replace local JSON with Firebase. Seed file as fallback. Real-time sync between tabs.
3. **Mode Toggle & Edit Mode** — Bottom toolbar (View/Edit/Comment). Split-view editor with labeled fields, live preview iframe, auto-save with 500ms debounce.
4. **Comment Mode** — Click-to-pin comments on `data-lc` elements. Sidebar list. Threaded replies. Resolve toggle. Firebase persistence.
5. **Sample Experience** — Polished "Meridian" brand strategy microsite demonstrating all features.
6. **Developer Documentation** — README.md and AUTHORING.md.

## Key Decisions (resolved)

- **Content storage**: Firebase Realtime Database (not file-based) — editors save, everyone sees immediately
- **Edit UI**: Split view on desktop (editor panel left, iframe preview right), full-screen panel on mobile
- **Comment system**: Custom lightweight overlay, backed by Firebase (same backend as content)
- **Framework**: Vanilla HTML for experiences + React injected via Shadow DOM for edit/comment UI
- **Hosting**: Static host (Netlify) for shell; content served dynamically from Firebase

## Reference Documents

- `PRD-three-layer-content-system.md` — Full product requirements, personas, competitive landscape
- `IMPLEMENTATION-SPEC.md` — Phase-by-phase build instructions with function signatures and done-when criteria
