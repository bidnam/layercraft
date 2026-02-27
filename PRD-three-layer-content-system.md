# Product Requirements Document: LayerCraft

## A Three-Layer Interactive Content System

**Version:** 0.1 (Draft)
**Date:** February 26, 2026
**Status:** Discovery / Pre-Build

---

## 1. Problem Statement

Our team creates bespoke, interactive HTML experiences — brand microsites, strategy presentations, campaign landing pages — that look polished and perform well. But the moment anyone needs to change a headline, fix a typo, or swap a paragraph, they hit a wall. The only path to editing is opening the code. This creates three compounding problems:

- **Collaboration bottleneck:** Strategists, writers, and account leads can't make copy changes without a developer.
- **Client feedback friction:** Clients can't interact with the content as editors — only as viewers. Feedback comes via email, Slack, or marked-up screenshots with no shared context.
- **Velocity drag:** Small copy tweaks that should take 30 seconds require a round-trip through whoever built the experience.

No existing tool solves this cleanly. Webflow and Framer are full design platforms with steep learning curves. Headless CMS tools like Sanity, Storyblok, and Contentful solve the architecture but require developer infrastructure to set up and maintain. Notion and Google Docs are collaborative but can't produce bespoke interactive web experiences.

The gap: **a lightweight system that pairs a polished interactive web experience with a dead-simple editing layer for non-technical collaborators, and a commenting layer for visual feedback — all in one package.**

---

## 2. Product Vision

LayerCraft is a three-layer content system for interactive web experiences:

**Layer 1 — View Mode (the experience)**
The polished, interactive HTML/CSS/JS output. Scroll animations, branded layouts, responsive design — the thing the audience sees. Indistinguishable from a hand-built microsite.

**Layer 2 — Edit Mode (the content)**
A structured content editor where non-technical users can see and modify every editable text field in the experience. Fields are labeled by section (e.g., "Hero Headline," "Section 2 Body Copy"). Edits update the View layer in real time. No code, no markdown syntax — just labeled text inputs.

**Layer 3 — Code Layer (the engine)**
The actual HTML, CSS, and JavaScript that powers the experience. This layer is invisible to editors and viewers. Only developers interact with it. This is where layout, animation, interactivity, and the content-binding logic live.

**Bonus: Comment Mode**
An annotation overlay on the View layer where team members and clients can click on any element and leave contextual feedback — similar to Figma commenting but on a live web experience.

---

## 3. User Personas

### 3.1 Developer (Builder)
- Builds the interactive experience in HTML/CSS/JS
- Defines which content fields are editable and how they map to the presentation
- Deploys and maintains the hosted experience
- **Needs:** Full code control, a clean content-binding API, easy deployment

### 3.2 Strategist / Writer (Internal Editor)
- Writes and refines the copy that lives inside the experience
- Needs to make changes quickly without waiting for a developer
- May reorder or restructure sections (stretch goal)
- **Needs:** A simple, labeled editing interface with instant preview

### 3.3 Client (External Reviewer)
- Views the finished experience
- Provides feedback on copy, visuals, and flow
- Should not be able to break anything
- **Needs:** Contextual commenting on the live experience, read-only or limited edit access

---

## 4. Core Requirements

### 4.1 Content-Presentation Separation
The system must enforce a clean boundary between content (text, images, metadata) and presentation (layout, styling, interactivity). All editable content lives in a structured data layer (a JSON object or equivalent) that the presentation layer reads from.

**Acceptance criteria:**
- Every editable text string in the experience is sourced from the content data layer, not hardcoded in HTML
- Changing a value in the content layer immediately updates the rendered experience
- The content layer is human-readable and organized by section

### 4.2 Edit Mode Interface
A toggle-accessible interface where editors see all editable content fields, labeled by their location/purpose in the experience.

**Acceptance criteria:**
- Toggle between View and Edit modes via a persistent UI control
- Each field shows a clear label (e.g., "Hero — Headline", "About Section — Paragraph 1")
- Fields support rich text basics: bold, italic, line breaks
- Changes are reflected in View mode in real time (or on save)
- No code, markdown syntax, or technical knowledge required to edit

### 4.3 Comment / Annotation Mode
An overlay on the View layer that allows users to leave contextual, pinned comments on specific elements.

**Acceptance criteria:**
- Users can click on any visible element to attach a comment
- Comments are threaded (replies supported)
- Comments are visible as pins/markers in Comment mode but hidden in normal View mode
- Comments include author name and timestamp

### 4.4 Hosting and Shareability
The experience must be deployable to a URL that can be shared with team members and clients.

**Acceptance criteria:**
- Each experience has a unique, shareable URL
- Access controls: at minimum, a simple password or link-based access
- Works on modern desktop and mobile browsers

### 4.5 Developer Authoring Workflow
Developers need a clear, low-friction workflow for building a new experience and defining its editable content fields.

**Acceptance criteria:**
- Developer writes HTML/CSS/JS as they normally would
- A clear convention or API for marking content as editable (e.g., data attributes, a content schema file)
- Content schema is auto-generated or easy to define manually
- Developer can preview all three modes locally before deploying

---

## 5. Technical Architecture

### 5.1 High-Level Structure

```
┌──────────────────────────────────────────────────────┐
│                     LayerCraft                       │
│                                                      │
│  ┌─────────┐  ┌──────────┐  ┌───────────┐           │
│  │  VIEW   │  │   EDIT   │  │  COMMENT  │           │
│  │  MODE   │◄─┤   MODE   │  │   MODE    │           │
│  │         │  │          │  │           │           │
│  │ (HTML/  │  │(Structured│  │(Annotation│           │
│  │  CSS/JS)│  │  Editor)  │  │  Overlay) │           │
│  └────┬────┘  └────┬─────┘  └─────┬─────┘           │
│       │            │              │                  │
│       └────────────┼──────────────┘                  │
│                    │                                 │
│          ┌─────────▼─────────┐                       │
│          │   CONTENT LAYER   │                       │
│          │   (JSON / State)  │                       │
│          └─────────┬─────────┘                       │
│                    │                                 │
│          ┌─────────▼─────────┐     ┌──────────────┐  │
│          │  CONTENT STORE    │     │ COMMENT STORE │  │
│          │  (Firebase /      │     │ (Firebase /   │  │
│          │   Supabase)       │     │  Supabase)    │  │
│          └───────────────────┘     └──────────────┘  │
│                                                      │
│  ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─   │
│  Static hosting (Netlify/Vercel): HTML, CSS, JS,     │
│  layercraft.js runtime. Content & comments are       │
│  fetched from the backend on page load.              │
└──────────────────────────────────────────────────────┘
```

**Key architectural principle:** The static host serves the experience shell (HTML, CSS, JS, and the LayerCraft runtime). On page load, the runtime fetches the latest content from the backend and hydrates the `data-content` elements. Edits write back to the backend immediately. Comments are stored the same way. This means the experience never needs to be re-deployed for content changes — only for layout, design, or code changes.

### 5.2 Content Layer Schema (Example)

```json
{
  "meta": {
    "title": "Campaign Microsite",
    "version": "1.0",
    "lastEdited": "2026-02-26T10:30:00Z",
    "editedBy": "Sarah K."
  },
  "sections": {
    "hero": {
      "label": "Hero Section",
      "fields": {
        "headline": {
          "type": "text",
          "label": "Headline",
          "value": "The Future of Brand Strategy"
        },
        "subheadline": {
          "type": "richtext",
          "label": "Subheadline",
          "value": "A new framework for building brands that last."
        }
      }
    },
    "about": {
      "label": "About Section",
      "fields": {
        "heading": {
          "type": "text",
          "label": "Section Heading",
          "value": "Why This Matters"
        },
        "body": {
          "type": "richtext",
          "label": "Body Copy",
          "value": "In an era of fragmented attention..."
        }
      }
    }
  }
}
```

### 5.3 Backend Architecture (Firebase / Supabase)

The backend is intentionally thin — a managed database service with no custom server code. All reads and writes happen directly from the frontend via the service's JavaScript SDK.

**Data structure (Firebase Realtime Database example):**

```
layercraft/
  experiences/
    {experience-id}/
      meta/
        title: "Campaign Microsite"
        createdAt: "2026-02-26T10:00:00Z"
        lastEditedAt: "2026-02-26T14:30:00Z"
        lastEditedBy: "Sarah K."
      content/
        hero/
          headline/
            _label: "Headline"
            value: "The Future of Brand Strategy"
          subheadline/
            _label: "Subheadline"
            value: "A new framework for building brands that last."
        about/
          heading/
            _label: "Section Heading"
            value: "Why This Matters"
      comments/
        {comment-id}/
          targetSelector: "[data-content='hero.headline']"
          targetLabel: "Hero — Headline"
          text: "Can we make this shorter?"
          author: "Jamie R."
          createdAt: "2026-02-26T15:00:00Z"
          resolved: false
          replies/
            {reply-id}/
              text: "Done — shortened to 5 words."
              author: "Sarah K."
              createdAt: "2026-02-26T15:10:00Z"
```

**How it works at runtime:**

1. Page loads → LayerCraft runtime reads `experience-id` from a config attribute or URL parameter
2. Runtime fetches `/experiences/{id}/content` from Firebase
3. Content is bound to all `data-content` elements in the DOM
4. In Edit mode: changes write back to `/experiences/{id}/content/{path}` on save (or in real time via Firebase's `set()`)
5. In Comment mode: new comments write to `/experiences/{id}/comments/`
6. Firebase's real-time listeners mean if two people have the page open simultaneously, one person's edits appear for the other within seconds

**Firebase vs. Supabase decision:**

| Factor | Firebase | Supabase |
|--------|----------|----------|
| Real-time sync | Native, built into core SDK | Supported via Realtime subscriptions |
| Free tier | Generous (1GB storage, 10GB transfer/mo) | Generous (500MB database, 5GB transfer/mo) |
| Auth (for future access control) | Built-in Firebase Auth | Built-in Supabase Auth |
| Data model | NoSQL (JSON tree) — maps naturally to content.json | PostgreSQL (relational) — more structured but requires schema |
| Setup complexity | Very low (create project, add SDK, done) | Low (create project, define tables, add SDK) |
| Offline support | Built-in offline persistence | Requires additional handling |

**Recommendation:** Firebase for v1, primarily because its NoSQL data model maps directly to the JSON content structure (no schema migration needed), and its real-time sync is the most seamless for the live-editing use case. Supabase is a strong alternative if the team prefers SQL or anticipates needing complex queries later.

### 5.4 Content Binding in HTML

The developer marks editable elements with data attributes that reference the content schema:

```html
<!-- Developer writes this -->
<section class="hero">
  <h1 data-content="hero.headline">The Future of Brand Strategy</h1>
  <p data-content="hero.subheadline">A new framework for building brands that last.</p>
</section>
```

At runtime, the LayerCraft engine reads the content JSON, finds all `data-content` elements, and populates them. The Edit mode UI is auto-generated from the schema.

---

## 6. Decision Points

The following are open architectural and product decisions that need to be resolved before or during the build.

### Decision 1: Content Storage — File-Based vs. Backend

| Option | Description | Pros | Cons |
|--------|------------|------|------|
| **A. File-based (JSON in repo)** | Content lives as a JSON file alongside the HTML. Edits write back to the file (requires a save/export mechanism). | Simple, portable, version-controllable via Git, no server needed | No real-time collaboration, requires a deployment step to publish edits |
| **B. Lightweight backend (Firebase, Supabase)** | Content stored in a cloud database. Edits save in real time. | Real-time sync, multi-user editing, no deployment step | Added complexity, dependency on external service, cost |
| **C. Hybrid (local JSON + optional sync)** | Start with JSON files, add optional cloud sync later. | Best of both to start, defers complexity | More engineering surface area long-term |

**Recommendation:** **Option B (lightweight backend)** using a managed service like Firebase Realtime Database or Supabase. The file-based approach creates a bottleneck where every content edit requires a manual export and re-deploy — which doesn't meaningfully solve the collaboration problem the tool exists to fix. A managed backend service eliminates this: editors save changes, everyone sees them immediately. Firebase and Supabase both offer generous free tiers, require no custom server code (just frontend API calls), and provide real-time sync out of the box. The experience itself still deploys as a static site (Netlify/Vercel); only the content layer is dynamic. This keeps infrastructure minimal while delivering the core value of instant, shared content updates.

### Decision 2: Edit Mode Interface — Form Fields vs. Inline Editing

| Option | Description | Pros | Cons |
|--------|------------|------|------|
| **A. Side panel with labeled fields** | A panel (sidebar or full-screen tab) showing all content fields as labeled text inputs | Clear, organized, impossible to accidentally break layout, scales well | Less "WYSIWYG" — editors don't see changes in context while typing |
| **B. Inline editing on the experience** | Click on any editable element in the View to edit it in place | Highly intuitive, immediate visual feedback | Harder to build, risk of editors accidentally affecting layout, complex with animations/scroll effects |
| **C. Split view (editor panel + live preview)** | Side-by-side: labeled fields on left, live preview on right | Best of both worlds, clear editing with contextual preview | Requires more screen real estate, may not work well on mobile |

**Recommendation:** **Option C** (split view) for desktop, falling back to **Option A** (panel-only) on mobile. Inline editing (Option B) is a stretch goal.

### Decision 3: Comment System — Built-in vs. Third-Party

| Option | Description | Pros | Cons |
|--------|------------|------|------|
| **A. Built-in annotation layer** | Custom commenting system pinned to DOM elements | Full control, no external dependencies, can integrate with edit workflow | Significant engineering effort, need to build persistence, threading, notifications |
| **B. Third-party tool (Superflow, Markup.io, BugHerd)** | Embed a script from an existing feedback tool | Proven UX, minimal build effort, includes features like screen recording and task management | Monthly cost per project, less integration with Edit mode, another tool for users to learn |
| **C. Lightweight custom + export** | Simple pin-and-comment overlay, comments stored in JSON alongside content, exportable | Low complexity, self-contained, good enough for most workflows | No real-time collaboration unless paired with a backend |

**Recommendation:** **Option C, backed by the same database as content.** Since we're already using Firebase/Supabase for the content layer, comments should live there too. This gives us persistence across deploys, shared visibility across users, and the foundation for real-time threading — all without adding a second infrastructure dependency. Keep the comment UI lightweight and custom-built, but store comments in the backend from day one. If the commenting needs outgrow the custom implementation later, a third-party tool (Option B) can replace the UI while keeping the same data layer.

### Decision 4: Hosting Strategy

| Option | Description | Pros | Cons |
|--------|------------|------|------|
| **A. Static hosting (Netlify, Vercel, Cloudflare Pages)** | Deploy as a static site with Git-based CI/CD | Free or low-cost, fast global CDN, simple deployment | Requires Git workflow, no dynamic server (comments need alternative storage) |
| **B. Simple file hosting (S3 + CloudFront)** | Upload built files to a bucket | Full control, very cheap, no platform lock-in | More manual setup, no built-in CI/CD |
| **C. All-in-one platform (Vercel with serverless functions)** | Static hosting + lightweight API endpoints for content saves and comments | Supports both static delivery and dynamic features | Slightly more complex, potential cost at scale |

**Recommendation:** **Option C (Vercel or Netlify + backend service).** Since the content and comments now live in Firebase/Supabase, the static host only needs to serve the experience shell. Netlify's free tier and drag-and-drop deploy remain the simplest option for getting the HTML/CSS/JS live. If we later need serverless functions (e.g., for access control or webhook notifications), Vercel's function support makes it easy to add without migrating.

### Decision 5: Framework Choice

| Option | Description | Pros | Cons |
|--------|------------|------|------|
| **A. Vanilla JS (no framework)** | The LayerCraft engine is a lightweight JS library added to any HTML page | Maximum portability, works with any existing HTML, tiny footprint | More manual DOM management, harder to build the Edit mode UI |
| **B. React (single-page app)** | Entire experience is a React app with content-driven components | Excellent for the Edit/View/Comment mode toggling, rich ecosystem, easy state management | Requires React knowledge to build experiences, larger bundle size, less portable |
| **C. Hybrid (vanilla HTML + React edit panel)** | The experience itself is vanilla HTML/CSS/JS. The Edit and Comment overlays are injected as a React app on top. | Best portability (developers build in plain HTML), rich UI for editing tools | Two runtimes in one page, potential conflicts, more complex build |

**Recommendation:** **Option C** for maximum flexibility. The core value prop is that developers keep building in whatever they want (vanilla HTML, simple JS) and LayerCraft adds the editing and commenting layers as an injected overlay. This also means existing experiences can be retrofitted.

---

## 7. Technical Research Summary

### 7.1 Content Editing Approaches

The industry standard for separating content from presentation is the **headless CMS** model, where a backend stores structured content and a frontend consumes it via API. The key players (Sanity, Contentful, Storyblok, Strapi) all require significant setup and are designed for ongoing, high-volume content operations — not one-off bespoke experiences.

For lighter-weight approaches, **MDX** (markdown + JSX) allows mixing prose content with interactive components. MDXEditor is an open-source React component that provides WYSIWYG markdown editing. However, MDX requires editors to be comfortable with a document format that includes component syntax, which is a barrier for non-technical users.

The most relevant pattern for LayerCraft is the **structured content + data attributes** approach: content lives in a JSON file, the HTML references content keys via `data-*` attributes, and a thin runtime binds them. This is essentially what lightweight CMS tools like DecapCMS do, but without the Git-based editorial workflow overhead.

### 7.2 Visual Annotation Tools

The web annotation/feedback space is mature. Tools like **Superflow**, **Markup.io**, **BugHerd**, and **Filestage** all provide click-to-comment overlays on live websites. Most work by injecting a script that captures DOM coordinates and attaches comments to elements.

Key patterns to borrow:
- Pin comments to DOM elements (not pixel coordinates) so they survive responsive layout changes
- Support threaded replies
- Toggle comment visibility via a mode switch
- Capture element metadata (section name, element type) for context

For v1, a custom lightweight implementation is feasible. The core mechanism is: click handler → identify target element → store comment keyed to a CSS selector or `data-content` ID → render as overlay pins.

### 7.3 Static Hosting

Both **Netlify** and **Vercel** offer free tiers that support the v1 use case: static file hosting with global CDN, automatic HTTPS, custom domains, and drag-and-drop or Git-based deployment. Netlify is slightly simpler for pure static sites and offers built-in form handling. Vercel is optimized for Next.js but works with any static site.

For a self-contained, file-based v1, **Netlify's drag-and-drop deploy** is the simplest path: zip the experience folder, drop it on the Netlify dashboard, get a URL. No Git, no CLI, no build step.

---

## 8. MVP Scope (v1)

### In Scope
- Single-file or single-folder experience format (HTML + CSS + JS + content schema)
- LayerCraft runtime script that fetches content from the backend and binds it to `data-content` elements
- Lightweight backend (Firebase or Supabase) for content and comment storage — no custom server code
- View / Edit / Comment mode toggle (persistent bar at top or bottom of page)
- Edit mode: split-view with labeled content fields and live preview
- Edits save to the backend immediately; all users see the latest content on page load
- Comment mode: click-to-pin comments on elements, stored in the backend
- Fallback: content.json file used as initial seed data and as a local development default
- Works as a static site (HTML/CSS/JS) deployable to Netlify or any static host, with content served dynamically from the backend

### Out of Scope (v2+)
- Real-time multi-user collaboration (requires backend)
- User authentication and role-based access
- Version history / undo across sessions
- Image and media editing within the Edit mode
- Drag-and-drop section reordering
- Custom component library / template system
- CMS-style publishing workflows (drafts, approvals)
- Mobile-optimized Edit mode

---

## 9. Content Authoring Convention

Developers building a LayerCraft experience follow this convention:

**Step 1:** Build the experience normally in HTML/CSS/JS.

**Step 2:** For any text element that should be editable, add a `data-content` attribute with a dot-notation key:

```html
<h1 data-content="hero.headline">Default Headline</h1>
<p data-content="hero.body">Default body copy goes here.</p>
```

**Step 3:** Create a `content.json` file that mirrors the structure:

```json
{
  "hero": {
    "_label": "Hero Section",
    "headline": { "_label": "Headline", "value": "Default Headline" },
    "body": { "_label": "Body Copy", "value": "Default body copy goes here." }
  }
}
```

**Step 4:** Include the LayerCraft runtime script:

```html
<script src="layercraft.js"></script>
```

The runtime reads `content.json`, populates all `data-content` elements, and injects the mode toggle + edit panel + comment overlay.

---

## 10. Open Questions

1. **How do we handle rich text?** Simple fields (headlines) are plain text. But body copy may need bold, italic, links. Do we support a subset of HTML in the content.json values, or use markdown-to-HTML conversion at render time?

2. **What happens when a developer updates the code but the content.json has been edited by someone else?** We need a merge strategy or at minimum a clear workflow (e.g., content.json is the source of truth for text, code is the source of truth for layout).

3. **Should the Edit mode auto-generate a schema from `data-content` attributes, or require a separate `content.json` to be maintained manually?** Auto-generation is simpler for developers but less flexible for labeling and field types.

4. **~~How do comments persist across deploys?~~** Resolved: comments live in the backend (Firebase/Supabase), not in flat files. Redeploying the experience has no effect on comments.

5. **What's the right level of access control for v1?** Password-protected URLs? Unique shareable links? Role-based (viewer vs. editor vs. commenter)?

6. **How do we handle experiences with dynamic content (e.g., data-driven charts, API-fetched content)?** These can't be represented in a static content.json. Do we scope v1 to static copy only and address dynamic content later?

---

## 11. Success Metrics

- **Time to edit:** A non-technical team member can change a headline and see it reflected in under 30 seconds (vs. current: requires developer, 1+ hour round-trip).
- **Client feedback quality:** Feedback is pinned to specific elements with context (vs. current: emails with vague descriptions like "the second paragraph on the page").
- **Adoption:** 3+ internal projects use LayerCraft within the first quarter of availability.
- **Developer setup time:** A developer can convert an existing HTML experience to LayerCraft-enabled in under 30 minutes.

---

## 12. Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Content binding is too fragile (breaks when HTML changes) | Editors lose confidence, developers spend time debugging | Use stable, semantic selectors; auto-validate bindings on load |
| Editors make changes that break visual layout (e.g., very long headlines) | Experience looks broken to viewers | Add character limits, preview warnings, or automatic text scaling |
| Scope creep toward building a full CMS | Delays delivery, overcomplicates the tool | Stick ruthlessly to the MVP scope; the goal is a lightweight content layer, not a platform |
| Comment system is too limited to replace existing feedback tools | Team reverts to emails and screenshots | Start with lightweight comments, monitor usage, integrate third-party tool if needed |
| Low adoption if developers see it as extra work | Tool goes unused | Make the authoring convention minimal (just data attributes + one JSON file) and demonstrate time savings |
| Firebase/Supabase dependency introduces a point of failure | Experiences break if the backend is down or the free tier is exceeded | Use the local content.json as a fallback — if the backend is unreachable, the experience renders with the last-deployed default content. Monitor usage against free tier limits. |
| Content conflicts when two editors change the same field simultaneously | One person's edit overwrites the other's | Firebase's real-time sync reduces this risk significantly. For v1, last-write-wins is acceptable. For v2, consider field-level locking or change notifications. |

---

## 13. Implementation Phases

### Phase 1: Backend Setup + Proof of Concept (2–3 weeks)
Set up a Firebase or Supabase project with a simple schema for content and comments. Build a single working example: one interactive microsite with View/Edit/Comment modes, content fetched from the backend, edits saving in real time. Validate the core UX with the internal team.

### Phase 2: Extract the Runtime (2–3 weeks)
Refactor the proof of concept into a reusable `layercraft.js` runtime script that can be dropped into any HTML experience. The runtime handles: backend connection, content hydration, mode toggling, edit UI, and comment overlay. Document the authoring convention. Test with 2–3 real projects.

### Phase 3: Hosting and Sharing (1–2 weeks)
Establish a deployment workflow (Netlify or equivalent) for the static experience shell. Set up shareable URLs with basic access control (link-based or password). Create a simple "new experience" starter template that includes the backend configuration.

### Phase 4: Polish and Iterate (ongoing)
Refine Edit mode UX based on internal usage. Add features from the v2 backlog based on demand. Evaluate whether the product has legs as an internal tool or a broader offering.

---

## Appendix A: Competitive Landscape

| Tool | Content Editing | Interactive Output | Commenting | Lightweight | Self-Contained |
|------|----------------|-------------------|------------|-------------|----------------|
| Webflow | Visual editor | Yes | No | No | No (platform) |
| Framer | Visual editor | Yes | Yes | No | No (platform) |
| Storyblok | Structured fields | Via frontend | No | No | No (CMS + frontend) |
| Sanity | Structured fields | Via frontend | No | No | No (CMS + frontend) |
| Notion | Rich text | No (pages only) | Comments | Yes | No (platform) |
| Gamma | Structured | Slides/pages | Comments | Yes | No (platform) |
| **LayerCraft** | **Labeled fields** | **Yes (any HTML)** | **Yes (overlay)** | **Yes** | **Yes (folder)** |

The differentiator: LayerCraft is the only option that pairs bespoke interactive HTML with a non-technical editing layer and contextual commenting, all in a lightweight, self-contained package.

---

## Appendix B: Glossary

- **Content Layer:** The structured JSON data that holds all editable text content for an experience.
- **Content Binding:** The mechanism that connects a `data-content` attribute in HTML to a field in the content layer.
- **Experience:** A single interactive web page or microsite built with LayerCraft.
- **Runtime:** The `layercraft.js` script that powers content binding, mode toggling, and the edit/comment interfaces.
- **Mode:** One of three states — View (presentation), Edit (content editing), Comment (annotation overlay).
