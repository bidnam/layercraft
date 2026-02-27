# Authoring LayerCraft Experiences

This document defines the LayerCraft convention — the rules for creating a valid, editable HTML experience. It serves as reference for both humans and AI tools.

---

## What Makes a Valid LayerCraft Experience

A LayerCraft experience is a folder containing:

1. **`index.html`** — the experience HTML with `data-lc` attributes on editable elements
2. **`content.seed.json`** — the content schema with default values
3. **`manifest.json`** — metadata about the experience
4. **`styles.css`** — experience styling (any approach works)
5. **`layercraft/`** — the runtime folder (copied as-is from a reference project)

---

## `data-lc` Attributes

Every editable element in the HTML gets a `data-lc` attribute using dot notation:

```html
<h1 data-lc="hero.headline">Default Headline</h1>
<p data-lc="hero.subheadline">Default subheadline text.</p>
<div data-lc="about.body">Rich text with <strong>HTML</strong> inside.</div>
```

### Rules

- **Two levels only**: `section.field` (e.g., `hero.headline`, `about.body`)
- **Section** = a logical group (hero, about, features, cta, etc.)
- **Field** = a single piece of content within that group
- Keys must be valid JavaScript identifiers: lowercase, no spaces, underscores allowed
- Every `data-lc` key must have a matching entry in `content.seed.json`
- The element's default text should match the `value` in `content.seed.json`

### Examples

```html
<!-- Text field — element.textContent gets replaced -->
<h2 data-lc="features.heading">Our Features</h2>

<!-- Rich text field — element.innerHTML gets replaced -->
<div data-lc="features.body">We offer <em>powerful</em> tools.</div>

<!-- Inside a card or repeated pattern -->
<h3 data-lc="features.card1_title">Speed</h3>
<p data-lc="features.card1_desc">Built for performance.</p>
```

---

## `content.seed.json` Schema

The seed file defines all editable content with metadata for the editor UI.

### Top-level structure

```json
{
  "_meta": {
    "title": "Experience Title",
    "createdAt": "2026-01-01T00:00:00Z",
    "version": "1.0.0"
  },
  "sectionKey": {
    "_label": "Human-Readable Section Name",
    "_order": 1,
    "fieldKey": {
      "_label": "Human-Readable Field Name",
      "_type": "text",
      "_maxLength": 100,
      "value": "Default content here"
    }
  }
}
```

### Section properties

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `_label` | string | Yes | Display name in the editor sidebar |
| `_order` | number | Yes | Sort order (1 = first section in editor) |

### Field properties

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `_label` | string | Yes | Display name shown above the input |
| `_type` | string | Yes | `"text"` or `"richtext"` |
| `_maxLength` | number | No | Character limit (enforced in editor) |
| `value` | string | Yes | Default content |

### Field types

**`text`** — Plain text. Rendered via `element.textContent`. Use for headlines, labels, CTAs, short copy.

**`richtext`** — HTML content. Rendered via `element.innerHTML`. Use for body copy, descriptions, any content needing formatting. Allowed HTML tags:
- `<strong>`, `<em>`, `<a href="...">` — supported in the editor toolbar
- `<br>`, `<span>` — preserved if present
- Block-level tags (`<p>`, `<ul>`, etc.) — avoid; use separate fields instead

---

## `manifest.json` Format

```json
{
  "name": "project-slug",
  "title": "Human-Readable Title",
  "version": "1.0.0",
  "layercraft": "0.1.0",
  "entry": "index.html",
  "content": "content.seed.json"
}
```

| Field | Description |
|-------|-------------|
| `name` | URL-safe slug (lowercase, hyphens) |
| `title` | Display title for the experience |
| `version` | Semantic version of this experience |
| `layercraft` | LayerCraft runtime version |
| `entry` | HTML entry point filename |
| `content` | Seed content filename |

---

## Import Map

The `index.html` must include this import map in `<head>` for the LayerCraft runtime:

```html
<script type="importmap">
{
  "imports": {
    "preact": "https://esm.sh/preact@10.25.4",
    "preact/hooks": "https://esm.sh/preact@10.25.4/hooks",
    "htm/preact": "https://esm.sh/htm@3.1.1/preact?external=preact",
    "firebase/app": "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js",
    "firebase/database": "https://www.gstatic.com/firebasejs/11.0.0/firebase-database.js"
  }
}
</script>
```

And this script at the end of `<body>`:

```html
<script type="module" src="layercraft/layercraft.js"></script>
```

---

## Creating a New Experience — Step by Step

1. **Create the folder** with `manifest.json`, `content.seed.json`, `index.html`, `styles.css`
2. **Copy the `layercraft/` folder** from a reference project (it's the same runtime for all experiences)
3. **Design your HTML** — build the page as you normally would
4. **Add `data-lc` attributes** to every element that should be editable
5. **Create `content.seed.json`** with matching keys, labels, types, and default values
6. **Set the import map** in `<head>` and the script tag at end of `<body>`
7. **Test** — serve locally and verify all elements bind

---

## Validation Checklist

Before deploying, verify:

- [ ] Every `data-lc` attribute in HTML has a matching field in `content.seed.json`
- [ ] Every field in `content.seed.json` has `_label`, `_type`, and `value`
- [ ] Every section has `_label` and `_order`
- [ ] `_meta` block exists with `title` and `version`
- [ ] `manifest.json` has valid `name`, `title`, `entry`, `content`
- [ ] Import map is in `<head>` with correct URLs
- [ ] `layercraft/layercraft.js` is loaded at end of `<body>`
- [ ] Rich text fields use `<div>` or `<span>`, not `<p>` or `<h1>` (those are for text fields)
- [ ] Default text in HTML matches `value` in seed file
- [ ] Page loads and looks correct without JavaScript (progressive enhancement)
- [ ] `npx serve .` — no console errors, all fields bind
