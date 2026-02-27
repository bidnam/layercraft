# Creating LayerCraft Experiences with AI

This guide covers how to use AI tools (Claude, ChatGPT, etc.) to generate new LayerCraft experiences.

---

## The Workflow

1. **Describe what you want** — the topic, audience, tone, sections
2. **Give the AI the spec** — paste or reference `AUTHORING.md`
3. **Generate the experience** — AI produces all required files
4. **Validate** — check the output against the validation checklist
5. **Connect Firebase** — add your config for persistence
6. **Deploy** — drag to Netlify or push to a hosting service

---

## How to Prompt AI

Include these elements in your prompt:

### 1. Reference the spec

```
Use the LayerCraft convention described in AUTHORING.md to create a new experience.
```

Or paste the full contents of `AUTHORING.md` into the conversation as context.

### 2. Describe the experience

Be specific about:
- **Topic**: "Q4 brand refresh for Acme Corp"
- **Sections**: "hero, problem statement, 3 solution pillars, team, CTA"
- **Tone**: "professional but warm, not corporate-speak"
- **Visual style**: "dark mode, tech-forward, Inter font"

### 3. Specify the output

Ask for all required files:
- `manifest.json`
- `content.seed.json`
- `index.html` (with import map + `data-lc` attributes)
- `styles.css`
- `script.js` (optional — scroll animations, etc.)

### Example Prompt

```
Create a LayerCraft experience for a product launch announcement.

Topic: "Nova" — a new AI-powered analytics platform
Audience: Tech executives and product leaders
Sections:
- Hero with product name and tagline
- Problem section (why current analytics fails)
- 3 feature cards (real-time, AI-native, team-first)
- Social proof / testimonial
- CTA to request demo

Style: Dark background, accent color #00d4aa, modern and clean.

Follow the LayerCraft convention from AUTHORING.md. Generate:
1. manifest.json
2. content.seed.json (with all fields, labels, types, maxLengths)
3. index.html (import map, data-lc attributes, polished layout)
4. styles.css (responsive, production quality)
5. script.js (scroll animations)
```

---

## Validating AI Output

After the AI generates files, check:

### Quick checks
1. Open `index.html` in a browser — does it look right?
2. Count `data-lc` attributes in HTML — do they all have matching fields in `content.seed.json`?
3. Does `content.seed.json` have `_meta`, `_label`, `_order` on sections, `_label`/`_type`/`value` on fields?

### Structural checks
4. Is the import map present in `<head>` with the correct CDN URLs?
5. Is `<script type="module" src="layercraft/layercraft.js"></script>` at end of `<body>`?
6. Does `manifest.json` reference the correct filenames?

### Content checks
7. Does the default text in HTML match `value` fields in the seed file?
8. Are rich text fields using `_type: "richtext"` and plain text using `_type: "text"`?
9. Are `_maxLength` values reasonable for each field?

---

## Connecting Firebase

1. Copy the `layercraft/` folder from this reference project into your new experience
2. Update `layercraft/firebase-config.js` with your Firebase project config
3. The experience ID in `firebase-config.js` should match the `name` in `manifest.json`

---

## Deploying

### Netlify (easiest)
Drag your experience folder to [app.netlify.com/drop](https://app.netlify.com/drop).

### Any static host
LayerCraft has no build step. Upload the folder to any static file host:
- Netlify, Vercel, Cloudflare Pages
- GitHub Pages
- S3 + CloudFront
- Any web server

The only requirement: the server must serve files with correct MIME types (`.js` as `application/javascript`).

---

## Tips for Better AI Output

- **Be specific about sections** — "5 sections" is vague; "hero, problem, solution with 3 cards, testimonial, CTA" is clear
- **Provide real copy** if you have it — the AI will use it as `value` fields
- **Specify the visual style** — dark/light, accent color, typography preferences
- **Ask for responsive design** — mention breakpoints (mobile, tablet, desktop)
- **Request realistic placeholder content** — "use consulting-industry copy" vs generic lorem ipsum
