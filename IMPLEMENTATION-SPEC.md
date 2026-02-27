# LayerCraft — Implementation Spec

## For use with Claude Code, Cursor, or similar coding agents

> This document contains explicit, unambiguous build instructions. Every decision has been made. Follow the sections in order. Each phase ends with "Done when" criteria — complete all criteria before moving to the next phase.

---

## Technology Choices (Final)

| Component | Choice | Why |
|-----------|--------|-----|
| Experience shell | Vanilla HTML + CSS + JS | Maximum portability; developers keep their existing workflow |
| Runtime script | `layercraft.js` — vanilla JS, no framework | Injects into any HTML page, no build step required |
| Edit mode UI | React (injected by runtime into a shadow DOM container) | Rich UI for the editor panel without polluting the host page's styles |
| Backend | Firebase Realtime Database | NoSQL JSON tree maps directly to content structure; built-in real-time sync; generous free tier |
| Firebase SDK | Firebase JS SDK v9+ (modular, tree-shakeable) loaded via CDN ESM imports | No build step needed for the host page |
| Hosting | Netlify (static files) | Free, drag-and-drop deploy, automatic HTTPS |
| CSS isolation | Shadow DOM for all LayerCraft UI | Prevents style collisions with the host experience |

---

## File Structure

This is the structure of a LayerCraft-enabled experience:

```
my-experience/
├── index.html              # The interactive experience (developer builds this)
├── styles.css              # Experience styles (developer builds this)
├── script.js               # Experience scripts (developer builds this)
├── content.seed.json       # Default/fallback content (developer creates this)
└── layercraft/
    ├── layercraft.js        # Runtime entry point
    ├── layercraft.css       # Styles for the LayerCraft UI (injected into shadow DOM)
    ├── editor.js            # Edit mode panel logic
    ├── comments.js          # Comment mode overlay logic
    ├── firebase-config.js   # Firebase project configuration
    └── utils.js             # Shared helpers
```

---

## Phase 1: Content Binding Engine

### What to build
The core runtime that reads content from a JSON source and binds it to DOM elements.

### Content Schema Format (`content.seed.json`)

```json
{
  "_meta": {
    "experienceId": "campaign-microsite-001",
    "title": "Campaign Microsite",
    "version": "1.0.0"
  },
  "hero": {
    "_label": "Hero Section",
    "_order": 1,
    "headline": {
      "_label": "Headline",
      "_type": "text",
      "_maxLength": 80,
      "value": "The Future of Brand Strategy"
    },
    "subheadline": {
      "_label": "Subheadline",
      "_type": "richtext",
      "_maxLength": 200,
      "value": "A new framework for building brands that last."
    }
  },
  "about": {
    "_label": "About Section",
    "_order": 2,
    "heading": {
      "_label": "Section Heading",
      "_type": "text",
      "_maxLength": 60,
      "value": "Why This Matters"
    },
    "body": {
      "_label": "Body Copy",
      "_type": "richtext",
      "_maxLength": 2000,
      "value": "In an era of fragmented attention, brand strategy is more important than ever."
    }
  }
}
```

**Schema rules:**
- Keys starting with `_` are metadata, not content fields
- `_label`: human-readable name shown in Edit mode
- `_type`: either `"text"` (plain, single line) or `"richtext"` (supports bold, italic, links, line breaks)
- `_maxLength`: optional character limit; Edit mode shows a counter and prevents exceeding
- `_order`: controls the display order of sections in the Edit panel
- `value`: the actual content string. For `richtext` type, this may contain basic HTML tags: `<strong>`, `<em>`, `<a href="">`, `<br>`
- Nesting is exactly two levels deep: `section.field`. No deeper nesting.

### HTML Authoring Convention

Developers mark editable elements with `data-lc` attributes using dot notation:

```html
<section class="hero">
  <h1 data-lc="hero.headline">The Future of Brand Strategy</h1>
  <p data-lc="hero.subheadline">A new framework for building brands that last.</p>
</section>

<section class="about">
  <h2 data-lc="about.heading">Why This Matters</h2>
  <div data-lc="about.body">
    <p>In an era of fragmented attention, brand strategy is more important than ever.</p>
  </div>
</section>
```

The developer also adds the runtime script at the bottom of the `<body>`:

```html
<script type="module" src="layercraft/layercraft.js"></script>
```

### Runtime Binding Logic (`layercraft.js` — Phase 1 scope)

```
On DOMContentLoaded:
  1. Load content.seed.json via fetch()
  2. Store in memory as `window.__layercraft.content`
  3. Call bindContent(content):
     - querySelectorAll('[data-lc]')
     - For each element:
       - Parse the data-lc value (e.g., "hero.headline") into section + field
       - Look up content[section][field].value
       - If _type is "text": set element.textContent
       - If _type is "richtext": set element.innerHTML
       - If field not found in content: log warning, leave element unchanged
  4. Store a reference map: { "hero.headline": domElement, ... }
```

### Functions to implement

```javascript
// layercraft.js

/**
 * Initialize LayerCraft on the page.
 * Called automatically on DOMContentLoaded.
 */
function init()

/**
 * Load content from a JSON source (local file or Firebase).
 * @param {string} source - URL of the seed JSON file
 * @returns {Promise<Object>} - The parsed content object
 */
async function loadContent(source)

/**
 * Bind content values to all data-lc elements in the DOM.
 * @param {Object} content - The content object (without _meta)
 * @returns {Map<string, HTMLElement>} - Map of content keys to DOM elements
 */
function bindContent(content)

/**
 * Update a single content field and its corresponding DOM element.
 * @param {string} key - Dot-notation key (e.g., "hero.headline")
 * @param {string} newValue - The new text/HTML value
 */
function updateField(key, newValue)

/**
 * Get the current content state as a plain object.
 * @returns {Object}
 */
function getContent()
```

### Done when
- [ ] A sample `index.html` with 3+ sections and 6+ editable fields exists
- [ ] `content.seed.json` matches the schema format above
- [ ] On page load, all `data-lc` elements are populated from the JSON file
- [ ] `updateField("hero.headline", "New Title")` called from the console changes both the in-memory content and the visible DOM element
- [ ] Missing content keys log a warning but don't break the page
- [ ] The sample experience looks like a real, polished microsite (not a wireframe)

---

## Phase 2: Firebase Integration

### What to build
Replace the local JSON file with Firebase Realtime Database as the content source. Keep the seed file as a fallback.

### Firebase Setup

**Firebase project configuration** (`layercraft/firebase-config.js`):

```javascript
// These values come from the Firebase console.
// The developer replaces them when setting up a new experience.
export const firebaseConfig = {
  apiKey: "REPLACE_ME",
  authDomain: "REPLACE_ME.firebaseapp.com",
  databaseURL: "https://REPLACE_ME-default-rtdb.firebaseio.com",
  projectId: "REPLACE_ME",
  storageBucket: "REPLACE_ME.appspot.com",
  messagingSenderId: "REPLACE_ME",
  appId: "REPLACE_ME"
};

export const experienceId = "campaign-microsite-001";
```

### Firebase Database Structure

```
layercraft-db/
  experiences/
    campaign-microsite-001/
      content/
        hero/
          headline/
            _label: "Headline"
            _type: "text"
            _maxLength: 80
            value: "The Future of Brand Strategy"
          subheadline/
            _label: "Subheadline"
            _type: "richtext"
            _maxLength: 200
            value: "A new framework for building brands that last."
        about/
          heading/
            _label: "Section Heading"
            _type: "text"
            _maxLength: 60
            value: "Why This Matters"
          body/
            _label: "Body Copy"
            _type: "richtext"
            _maxLength: 2000
            value: "In an era of fragmented attention..."
      meta/
        title: "Campaign Microsite"
        version: "1.0.0"
        lastEditedAt: "2026-02-26T14:30:00Z"
        lastEditedBy: "Sarah K."
```

### Firebase Security Rules (for development)

```json
{
  "rules": {
    "experiences": {
      "$experienceId": {
        ".read": true,
        ".write": true
      }
    }
  }
}
```

> Note: For production, these rules should require authentication. That is a v2 concern.

### Runtime Changes

```
Updated init() flow:
  1. Import Firebase SDK (ESM from CDN)
  2. Initialize Firebase app with config
  3. Attempt to fetch content from Firebase:
     ref = database.ref(`experiences/${experienceId}/content`)
     snapshot = await ref.once('value')
  4. If Firebase returns data: use it
  5. If Firebase fails (network error, empty): fall back to content.seed.json
  6. Call bindContent() with whichever source succeeded
  7. Set up Firebase real-time listener:
     ref.on('value', (snapshot) => {
       // Re-bind any changed fields
       diffAndUpdate(currentContent, snapshot.val())
     })
```

### Functions to implement

```javascript
// firebase-client.js

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js';
import { getDatabase, ref, get, set, onValue }
  from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-database.js';

/**
 * Initialize Firebase and return a database reference.
 * @param {Object} config - Firebase config object
 * @returns {Object} - { db, experienceRef }
 */
function initFirebase(config, experienceId)

/**
 * Fetch content from Firebase. Returns null if unavailable.
 * @param {Object} experienceRef - Firebase database reference
 * @returns {Promise<Object|null>}
 */
async function fetchContent(experienceRef)

/**
 * Save a single field value to Firebase.
 * @param {Object} db - Firebase database instance
 * @param {string} experienceId
 * @param {string} key - Dot-notation key (e.g., "hero.headline")
 * @param {string} newValue
 */
async function saveField(db, experienceId, key, newValue)

/**
 * Save metadata (lastEditedAt, lastEditedBy) to Firebase.
 * @param {Object} db - Firebase database instance
 * @param {string} experienceId
 * @param {Object} meta - { lastEditedAt, lastEditedBy }
 */
async function saveMeta(db, experienceId, meta)

/**
 * Subscribe to real-time content updates.
 * Calls onChange(updatedContent) whenever another user saves.
 * @param {Object} experienceRef - Firebase database reference
 * @param {Function} onChange - Callback with the full content object
 * @returns {Function} - Unsubscribe function
 */
function subscribeToChanges(experienceRef, onChange)

/**
 * Seed Firebase with content from the local seed file.
 * Only writes if the experience doesn't already exist in Firebase.
 * @param {Object} db - Firebase database instance
 * @param {string} experienceId
 * @param {Object} seedContent - Parsed content.seed.json
 */
async function seedIfEmpty(db, experienceId, seedContent)
```

### Done when
- [ ] Firebase project created and config values populated in `firebase-config.js`
- [ ] On first load, `seedIfEmpty()` writes content.seed.json to Firebase
- [ ] On subsequent loads, content is fetched from Firebase (not the seed file)
- [ ] `saveField()` writes a value to Firebase and it appears in the Firebase console
- [ ] If Firebase is unreachable (e.g., network off), the page loads with seed content and logs a warning
- [ ] If two browser tabs are open, calling `saveField()` in one tab updates the DOM in the other tab within 3 seconds

---

## Phase 3: Mode Toggle and Edit Mode

### What to build
A persistent toolbar and a split-view Edit mode where non-technical users can modify content fields.

### Mode Toolbar

A fixed-position bar at the bottom of the viewport with three mode buttons:

```
┌──────────────────────────────────────────────┐
│  👁 View    ✏️ Edit    💬 Comment             │
└──────────────────────────────────────────────┘
```

**Behavior:**
- Default mode on page load: **View** (toolbar visible but unobtrusive)
- Toolbar is rendered inside a Shadow DOM container so it doesn't conflict with experience styles
- Active mode button is visually highlighted
- Clicking a mode button switches to that mode
- Keyboard shortcut: `Ctrl+Shift+1` (View), `Ctrl+Shift+2` (Edit), `Ctrl+Shift+3` (Comment)
- Toolbar can be collapsed/hidden with a toggle arrow

### Edit Mode — Split View Layout

When Edit mode is active:

```
┌─────────────────────────┬────────────────────────────┐
│                         │                            │
│    EDIT PANEL           │    LIVE PREVIEW            │
│    (left, 400px)        │    (right, remaining)      │
│                         │                            │
│  ┌───────────────────┐  │   The actual experience    │
│  │ Hero Section      │  │   rendered in an iframe    │
│  │                   │  │   or scaled container,     │
│  │ Headline          │  │   updated in real time     │
│  │ ┌───────────────┐ │  │   as fields are edited.    │
│  │ │ The Future of │ │  │                            │
│  │ │ Brand Strategy│ │  │                            │
│  │ └───────────────┘ │  │                            │
│  │ 28/80 chars       │  │                            │
│  │                   │  │                            │
│  │ Subheadline       │  │                            │
│  │ ┌───────────────┐ │  │                            │
│  │ │ A new framew..│ │  │                            │
│  │ └───────────────┘ │  │                            │
│  │ 47/200 chars      │  │                            │
│  └───────────────────┘  │                            │
│                         │                            │
│  ┌───────────────────┐  │                            │
│  │ About Section     │  │                            │
│  │ ...               │  │                            │
│  └───────────────────┘  │                            │
│                         │                            │
│  [Save] [Revert]        │                            │
│                         │                            │
└─────────────────────────┴────────────────────────────┘
```

### Edit Panel Specifications

**Section groups:**
- Sections are rendered in the order specified by `_order` in the content schema
- Each section is a collapsible group with the `_label` as its header
- Sections start expanded

**Field inputs:**
- `_type: "text"` → `<input type="text">` (single line)
- `_type: "richtext"` → `<textarea>` with a minimal formatting toolbar (bold, italic, link). Store values as HTML strings.
- Each field shows its `_label` above the input
- If `_maxLength` is set: show `currentLength / maxLength` below the input. Turn red when within 10 characters of the limit. Prevent typing beyond the limit.

**Save behavior:**
- Every field change saves to Firebase automatically after a 500ms debounce
- The "Save" button is a manual trigger that forces an immediate save of all fields
- The "Revert" button reloads content from Firebase (discards any unsaved local changes)
- After a save: update `meta.lastEditedAt` to current ISO timestamp, `meta.lastEditedBy` to the editor's name

**Editor identity:**
- On first entering Edit mode, prompt for a name (stored in localStorage as `layercraft_editor_name`)
- Use this name for `lastEditedBy` metadata and comment authorship

**Live preview:**
- The right side renders the actual experience
- Use an `<iframe>` pointing to the same page with a `?mode=preview` query parameter
- When in `?mode=preview`, the LayerCraft toolbar and edit panel are hidden
- Content updates are pushed to the iframe via `postMessage`:
  ```javascript
  iframe.contentWindow.postMessage({
    type: 'layercraft:update',
    key: 'hero.headline',
    value: 'New Title'
  }, '*');
  ```
- The iframe listens for these messages and calls `updateField()` accordingly

### Functions to implement

```javascript
// editor.js

/**
 * Render the edit panel inside the Shadow DOM container.
 * @param {Object} content - Current content object
 * @param {Map<string, HTMLElement>} elementMap - Map of content keys to DOM elements
 * @param {Function} onFieldChange - Callback(key, newValue) when a field is edited
 */
function renderEditPanel(content, elementMap, onFieldChange)

/**
 * Create a field input element based on the field's _type.
 * @param {string} key - Dot-notation key
 * @param {Object} field - Field object with _label, _type, _maxLength, value
 * @param {Function} onChange - Callback(newValue) on input change
 * @returns {HTMLElement}
 */
function createFieldInput(key, field, onChange)

/**
 * Create a minimal rich text toolbar (bold, italic, link).
 * Attaches to a textarea or contenteditable element.
 * @param {HTMLElement} targetElement
 * @returns {HTMLElement}
 */
function createRichTextToolbar(targetElement)

/**
 * Prompt the user for their editor name if not already stored.
 * @returns {string}
 */
function getEditorName()

/**
 * Set up the iframe-based live preview.
 * @param {HTMLElement} container - The right-side container
 * @returns {HTMLIFrameElement}
 */
function setupPreviewIframe(container)

/**
 * Send a content update to the preview iframe.
 * @param {HTMLIFrameElement} iframe
 * @param {string} key
 * @param {string} value
 */
function pushUpdateToPreview(iframe, key, value)
```

### Mode Toggle Functions

```javascript
// layercraft.js (additions)

/**
 * Render the mode toggle toolbar in the Shadow DOM.
 * @param {Function} onModeChange - Callback(mode) where mode is 'view' | 'edit' | 'comment'
 */
function renderToolbar(onModeChange)

/**
 * Switch to a new mode. Handles showing/hiding the edit panel,
 * comment overlay, and adjusting the experience layout.
 * @param {'view' | 'edit' | 'comment'} mode
 */
function switchMode(mode)
```

### Done when
- [ ] Mode toolbar renders at the bottom of the page in a Shadow DOM container
- [ ] Clicking "Edit" enters split-view: edit panel on left, live preview iframe on right
- [ ] All sections and fields from the content schema appear in the edit panel with correct labels
- [ ] Editing a text field updates the preview iframe within 500ms
- [ ] Character counter works and enforces `_maxLength`
- [ ] Changes auto-save to Firebase after 500ms debounce
- [ ] "Revert" button restores content from Firebase
- [ ] Editor name is prompted on first Edit mode entry and persisted in localStorage
- [ ] Clicking "View" exits Edit mode and returns to the full-width experience
- [ ] Keyboard shortcuts work (Ctrl+Shift+1/2/3)

---

## Phase 4: Comment Mode

### What to build
An annotation overlay on the View layer where users can pin comments to specific elements.

### Comment Data Structure (Firebase)

```
experiences/
  {experienceId}/
    comments/
      {commentId}/
        id: "c_abc123"
        targetKey: "hero.headline"       # data-lc value of the target element
        targetSelector: "[data-lc='hero.headline']"  # CSS selector fallback
        text: "Can we make this shorter?"
        author: "Jamie R."
        createdAt: "2026-02-26T15:00:00Z"
        resolved: false
        replies/
          {replyId}/
            id: "r_def456"
            text: "Done — shortened to 5 words."
            author: "Sarah K."
            createdAt: "2026-02-26T15:10:00Z"
```

**ID generation:** Use `c_` prefix + 8 random alphanumeric characters for comments, `r_` prefix for replies.

### Comment Mode Behavior

**Entering Comment mode:**
1. All `data-lc` elements get a subtle highlight on hover (light blue outline, 2px)
2. Cursor changes to crosshair
3. Existing comments render as numbered pins positioned near their target element
4. A comment sidebar (right side, 320px wide) lists all comments

**Creating a comment:**
1. User clicks on any `data-lc` element
2. A small popover appears near the click point with a text input and "Post" button
3. On post: save to Firebase under `comments/`, add a pin to the element
4. The comment appears in the sidebar list

**Viewing comments:**
- Pins are numbered (1, 2, 3...) in order of creation
- Clicking a pin scrolls the sidebar to that comment
- Clicking a comment in the sidebar scrolls the page to that element and highlights it

**Replying:**
- Each comment in the sidebar has a "Reply" link
- Clicking Reply shows an inline text input below the comment
- Replies save under `comments/{commentId}/replies/`

**Resolving:**
- Each comment has a "Resolve" checkbox
- Resolved comments fade to 50% opacity in both the pin and sidebar
- A toggle at the top of the sidebar: "Show resolved" (default off)

### Functions to implement

```javascript
// comments.js

/**
 * Initialize comment mode. Fetch existing comments from Firebase,
 * render pins and sidebar.
 * @param {Object} db - Firebase database instance
 * @param {string} experienceId
 * @param {Map<string, HTMLElement>} elementMap
 */
async function initComments(db, experienceId, elementMap)

/**
 * Render a comment pin positioned near the target element.
 * @param {Object} comment - Comment data object
 * @param {HTMLElement} targetElement
 * @param {number} index - Pin number
 * @returns {HTMLElement} - The pin element
 */
function renderPin(comment, targetElement, index)

/**
 * Render the comment sidebar listing all comments.
 * @param {Array<Object>} comments - Array of comment objects
 * @param {Function} onClickComment - Callback(commentId) to scroll to element
 * @returns {HTMLElement}
 */
function renderCommentSidebar(comments, onClickComment)

/**
 * Show the new-comment popover near a clicked element.
 * @param {HTMLElement} targetElement
 * @param {string} targetKey - The data-lc value
 * @param {Function} onPost - Callback(text) when the user posts
 * @returns {HTMLElement}
 */
function showCommentPopover(targetElement, targetKey, onPost)

/**
 * Save a new comment to Firebase.
 * @param {Object} db
 * @param {string} experienceId
 * @param {Object} commentData - { targetKey, targetSelector, text, author }
 * @returns {Promise<string>} - The generated comment ID
 */
async function saveComment(db, experienceId, commentData)

/**
 * Save a reply to an existing comment in Firebase.
 * @param {Object} db
 * @param {string} experienceId
 * @param {string} commentId
 * @param {Object} replyData - { text, author }
 * @returns {Promise<string>} - The generated reply ID
 */
async function saveReply(db, experienceId, commentId, replyData)

/**
 * Toggle the resolved status of a comment.
 * @param {Object} db
 * @param {string} experienceId
 * @param {string} commentId
 * @param {boolean} resolved
 */
async function toggleResolved(db, experienceId, commentId, resolved)

/**
 * Subscribe to real-time comment updates from Firebase.
 * @param {Object} db
 * @param {string} experienceId
 * @param {Function} onChange - Callback(comments) with full comment list
 * @returns {Function} - Unsubscribe function
 */
function subscribeToComments(db, experienceId, onChange)
```

### Done when
- [ ] Entering Comment mode highlights `data-lc` elements on hover
- [ ] Clicking an element opens a popover to create a comment
- [ ] Posted comments appear as numbered pins on the element and in the sidebar
- [ ] Clicking a pin scrolls the sidebar to that comment
- [ ] Clicking a sidebar comment scrolls the page to the target element
- [ ] Replies can be added to existing comments
- [ ] Comments can be marked as resolved (pins and sidebar entries fade)
- [ ] "Show resolved" toggle works
- [ ] Comments persist in Firebase and appear when the page is reloaded
- [ ] Real-time: a comment posted in one browser tab appears in another within 3 seconds

---

## Phase 5: Sample Experience

### What to build
A polished, realistic sample microsite that demonstrates all LayerCraft features. This serves as both a demo and a template for future experiences.

### Sample Content: "Meridian — Brand Strategy Microsite"

A fictional brand strategy presentation with these sections:
1. **Hero** — Full-bleed headline, subheadline, and a brief intro paragraph
2. **The Challenge** — Problem statement with a pull quote
3. **Our Approach** — Three-column feature grid with headings and descriptions
4. **Key Insight** — Large-text callout section with a supporting paragraph
5. **What's Next** — CTA section with heading and body copy

### Design Requirements
- Clean, modern, professional aesthetic (think Stripe or Linear marketing pages)
- Responsive: works on desktop (1200px+) and tablet (768px+)
- Subtle scroll animations (fade-in on scroll using Intersection Observer)
- Dark header section, light body sections, alternating backgrounds
- Typography: system font stack (Inter if available, fallback to -apple-system, sans-serif)
- At least 10 editable fields across the 5 sections

### Done when
- [ ] Sample microsite looks polished and professional (not a wireframe or placeholder)
- [ ] All three modes work: View (clean experience), Edit (split view with all fields), Comment (annotation overlay)
- [ ] A non-technical person could open Edit mode and change any headline or paragraph
- [ ] Comments can be posted and viewed on any section
- [ ] The experience is deployable to Netlify by dragging the folder to the Netlify dashboard
- [ ] A README.md in the project root documents: setup steps, Firebase configuration, and the authoring convention

---

## Phase 6: Developer Documentation

### What to build
A `README.md` and a `AUTHORING.md` that document everything a developer needs to create a new LayerCraft experience.

### README.md contents
1. What LayerCraft is (2-3 sentences)
2. Quick start (step-by-step to run the sample locally)
3. Firebase setup (how to create a project, get config values, set rules)
4. Deploying to Netlify
5. Troubleshooting common issues

### AUTHORING.md contents
1. How to add `data-lc` attributes to your HTML
2. How to create and structure `content.seed.json`
3. Content field types and their behavior (`text` vs `richtext`)
4. How `_maxLength` and `_order` work
5. How to seed Firebase from the local JSON file
6. How to test all three modes locally

### Done when
- [ ] A new developer can go from zero to a working LayerCraft experience by following README.md
- [ ] AUTHORING.md covers all content schema conventions with examples
- [ ] No undocumented steps or assumptions

---

## Global Rules

These rules apply across all phases:

1. **No build step required.** The experience must work by opening `index.html` in a browser (served via a local server like `npx serve` or `python -m http.server`) or by deploying the folder to Netlify. No webpack, no Vite, no compilation.

2. **Shadow DOM isolation.** All LayerCraft UI (toolbar, edit panel, comment overlay, pins, sidebar) must render inside a Shadow DOM container attached to `document.body`. This prevents the host experience's CSS from breaking LayerCraft UI, and prevents LayerCraft styles from leaking into the experience.

3. **Firebase SDK via CDN.** Import Firebase using ESM browser modules from `https://www.gstatic.com/firebasejs/`. Do not install via npm. This keeps the zero-build-step promise.

4. **Graceful degradation.** If Firebase is unreachable, the experience must still render using `content.seed.json`. Edit and Comment modes should show a warning ("Changes won't be saved — offline mode") but still function locally (in-memory only).

5. **No localStorage for content.** Content state lives either in Firebase (production) or in memory (offline fallback). The only thing stored in localStorage is the editor's name (`layercraft_editor_name`).

6. **Mobile behavior.** On viewports < 768px: Edit mode shows the edit panel full-screen (no split view). Comment mode works normally. The toolbar is still visible.

7. **Console logging.** Use a `LayerCraft:` prefix for all console messages. Support a `data-lc-debug="true"` attribute on the `<script>` tag to enable verbose logging.

8. **Error handling.** Never let a LayerCraft error break the host experience. Wrap all LayerCraft initialization in a try/catch. If anything fails, log the error and let the experience render normally without LayerCraft features.
