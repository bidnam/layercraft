// LayerCraft — Core Runtime
import { log, warn, error, debug, parseKey, buildGroupItemKey, createItemFromTemplate } from './utils.js';
import { firebaseConfig, experienceId, isConfigured } from './firebase-config.js';
import {
  initFirebase,
  fetchContent,
  saveField,
  saveGroup,
  saveMeta,
  subscribeToChanges,
  seedIfEmpty,
} from './firebase-client.js';

const state = {
  content: null,
  elements: new Map(),
  mode: 'view',
  firebase: null,
  _lastWrite: null,
  _editor: null,
  _commentMode: null,
  _commentOverlay: false, // comment layer toggle (persists across mode switches)
  _comments: [],          // in-memory comment cache (shared across modes)
  _shadowRoot: null,
  _debouncer: null,
  _previewReady: false,
  _previewQueue: [],
};

// --- Content Loading ---

async function loadContent(source = 'content.seed.json') {
  try {
    const res = await fetch(source);
    if (!res.ok) throw new Error(`Failed to fetch ${source}: ${res.status}`);
    const data = await res.json();
    log('Content loaded from', source);
    return data;
  } catch (err) {
    error('Failed to load content:', err.message);
    return null;
  }
}

// --- Content Binding ---

function bindContent(content) {
  const elements = new Map();
  const nodes = document.querySelectorAll('[data-lc]');

  nodes.forEach((el) => {
    // Skip elements inside a group container — those are handled by bindGroups
    if (el.closest('[data-lc-group]')) return;

    const key = el.getAttribute('data-lc');
    const parsed = parseKey(key);
    if (!parsed) return;

    if (parsed.type !== 'field') return;

    const { section, field } = parsed;
    const sectionData = content[section];
    if (!sectionData) {
      warn(`Section "${section}" not found in content for key "${key}"`);
      return;
    }

    const fieldData = sectionData[field];
    if (!fieldData) {
      warn(`Field "${field}" not found in section "${section}" for key "${key}"`);
      return;
    }

    const value = fieldData.value;
    const type = fieldData._type || 'text';

    if (type === 'richtext') {
      el.innerHTML = value;
    } else {
      el.textContent = value;
    }

    elements.set(key, el);
    debug(`Bound "${key}" (${type})`);
  });

  log(`Bound ${elements.size} elements`);
  return elements;
}

// --- Group Binding ---

function bindGroups(content) {
  const groupContainers = document.querySelectorAll('[data-lc-group]');

  groupContainers.forEach((container) => {
    const groupKey = container.getAttribute('data-lc-group'); // e.g. "approach.pillars"
    const [section, group] = groupKey.split('.');
    const groupData = content[section]?.[group];
    if (!groupData || groupData._type !== 'group') {
      warn(`Group "${groupKey}" not found or not a group type`);
      return;
    }

    const templateEl = document.querySelector(`[data-lc-group-template="${groupKey}"]`);
    if (!templateEl) {
      warn(`No template found for group "${groupKey}"`);
      return;
    }

    renderGroupItems(container, templateEl, groupKey, groupData, content);
  });
}

function renderGroupItems(container, templateEl, groupKey, groupData, content) {
  const [section, group] = groupKey.split('.');
  const items = groupData.items || [];

  // Clear existing items (but not the template)
  const existingItems = container.querySelectorAll('[data-lc-item]');
  existingItems.forEach((el) => el.remove());

  items.forEach((item, index) => {
    const clone = templateEl.content.cloneNode(true);
    const itemEl = clone.firstElementChild;
    itemEl.setAttribute('data-lc-item', String(index));

    // Update number
    const numberEl = itemEl.querySelector('.approach-card-number');
    if (numberEl) {
      numberEl.textContent = String(index + 1).padStart(2, '0');
    }

    // Bind fields within the item
    const fieldEls = itemEl.querySelectorAll('[data-lc]');
    fieldEls.forEach((fieldEl) => {
      const fieldName = fieldEl.getAttribute('data-lc');
      const fieldData = item[fieldName];
      if (!fieldData) return;

      const fullKey = buildGroupItemKey(section, group, index, fieldName);
      const template = groupData._template?.[fieldName];
      const type = template?._type || 'text';

      if (type === 'richtext') {
        fieldEl.innerHTML = fieldData.value;
      } else {
        fieldEl.textContent = fieldData.value;
      }

      // Register in elements map with full key
      state.elements.set(fullKey, fieldEl);
    });

    // Add fade-in class for animations
    itemEl.classList.add('lc-fade-in');

    container.appendChild(itemEl);
  });

  // Re-init animations for newly added elements
  if (typeof window.initAnimations === 'function') {
    window.initAnimations();
  }
}

// --- Field Updates ---

function updateField(key, newValue) {
  const parsed = parseKey(key);
  if (!parsed) return false;

  if (parsed.type === 'field') {
    const { section, field } = parsed;

    if (state.content?.[section]?.[field]) {
      state.content[section][field].value = newValue;
    } else {
      warn(`Cannot update content for "${key}" — path not found`);
      return false;
    }

    const el = state.elements.get(key);
    if (el) {
      const type = state.content[section][field]._type || 'text';
      if (type === 'richtext') {
        el.innerHTML = newValue;
      } else {
        el.textContent = newValue;
      }
      debug(`Updated "${key}"`);
      return true;
    }

    warn(`No DOM element found for "${key}"`);
    return false;
  }

  if (parsed.type === 'groupItem') {
    const { section, group, index, field } = parsed;
    const groupData = state.content?.[section]?.[group];
    if (!groupData || !groupData.items?.[index]) {
      warn(`Cannot update group item for "${key}" — path not found`);
      return false;
    }

    if (!groupData.items[index][field]) {
      groupData.items[index][field] = { value: '' };
    }
    groupData.items[index][field].value = newValue;

    const el = state.elements.get(key);
    if (el) {
      const template = groupData._template?.[field];
      const type = template?._type || 'text';
      if (type === 'richtext') {
        el.innerHTML = newValue;
      } else {
        el.textContent = newValue;
      }
      debug(`Updated group item "${key}"`);
      return true;
    }

    warn(`No DOM element found for "${key}"`);
    return false;
  }

  return false;
}

function getContent() {
  return state.content;
}

// --- Group CRUD Operations ---

function addGroupItem(groupKey) {
  const [section, group] = groupKey.split('.');
  const groupData = state.content?.[section]?.[group];
  if (!groupData) return false;

  const max = groupData._max || Infinity;
  if (groupData.items.length >= max) {
    warn(`Cannot add item — group "${groupKey}" is at max (${max})`);
    return false;
  }

  const newItem = createItemFromTemplate(groupData._template);
  groupData.items.push(newItem);
  rebindGroup(groupKey);
  return true;
}

function removeGroupItem(groupKey, index) {
  const [section, group] = groupKey.split('.');
  const groupData = state.content?.[section]?.[group];
  if (!groupData) return false;

  const min = groupData._min || 0;
  if (groupData.items.length <= min) {
    warn(`Cannot remove item — group "${groupKey}" is at min (${min})`);
    return false;
  }

  groupData.items.splice(index, 1);
  rebindGroup(groupKey);
  return true;
}

function reorderGroupItems(groupKey, from, to) {
  const [section, group] = groupKey.split('.');
  const groupData = state.content?.[section]?.[group];
  if (!groupData) return false;

  const items = groupData.items;
  if (from < 0 || from >= items.length || to < 0 || to >= items.length) return false;

  const [moved] = items.splice(from, 1);
  items.splice(to, 0, moved);
  rebindGroup(groupKey);
  return true;
}

function rebindGroup(groupKey) {
  const [section, group] = groupKey.split('.');
  const groupData = state.content[section][group];
  const container = document.querySelector(`[data-lc-group="${groupKey}"]`);
  const templateEl = document.querySelector(`[data-lc-group-template="${groupKey}"]`);

  if (!container || !templateEl) return;

  // Clear old element registrations for this group
  for (const key of [...state.elements.keys()]) {
    if (key.startsWith(`${section}.${group}.`)) {
      state.elements.delete(key);
    }
  }

  renderGroupItems(container, templateEl, groupKey, groupData, state.content);
}

// --- Real-time Change Handler ---

function handleRemoteChanges(remoteContent) {
  if (!state.content) return;

  for (const [sectionKey, section] of Object.entries(remoteContent)) {
    if (sectionKey.startsWith('_')) continue;
    if (!state.content[sectionKey]) continue;

    for (const [fieldKey, fieldData] of Object.entries(section)) {
      if (fieldKey.startsWith('_')) continue;

      // Handle group types
      if (fieldData?._type === 'group') {
        const currentItems = state.content[sectionKey]?.[fieldKey]?.items;
        const remoteItems = fieldData.items;

        if (JSON.stringify(currentItems) !== JSON.stringify(remoteItems)) {
          debug(`Remote group change detected: "${sectionKey}.${fieldKey}"`);
          state.content[sectionKey][fieldKey].items = remoteItems;
          rebindGroup(`${sectionKey}.${fieldKey}`);
        }
        continue;
      }

      if (!fieldData?.value) continue;

      const currentValue = state.content[sectionKey]?.[fieldKey]?.value;
      if (currentValue !== fieldData.value) {
        const key = `${sectionKey}.${fieldKey}`;
        debug(`Remote change detected: "${key}"`);
        updateField(key, fieldData.value);
      }
    }
  }

  // Re-render edit panel if active
  if (state._editor) {
    state._editor.update(state.content);
  }

  // Update comment mode elements if active
  if (state._commentMode) {
    state._commentMode.update(state.elements);
  }
}

// --- Shadow DOM + Toolbar ---

function createShadowHost() {
  const host = document.createElement('div');
  host.id = 'layercraft-root';
  document.body.appendChild(host);
  const shadowRoot = host.attachShadow({ mode: 'open' });

  // Load stylesheet into shadow DOM
  try {
    const sheet = new CSSStyleSheet();
    const cssUrl = new URL('./layercraft.css', import.meta.url).href;
    fetch(cssUrl)
      .then((r) => r.text())
      .then((css) => {
        sheet.replaceSync(css);
        shadowRoot.adoptedStyleSheets = [sheet];
      });
  } catch {
    // Fallback: inject <style> tag
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./layercraft.css', import.meta.url).href;
    shadowRoot.appendChild(link);
  }

  state._shadowRoot = shadowRoot;
  return shadowRoot;
}

function renderToolbar(shadowRoot, onModeChange, onToggleComment) {
  const toolbar = document.createElement('div');
  toolbar.className = 'lc-toolbar';

  const viewIcon = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M1 8s3-5 7-5 7 5 7 5-3 5-7 5-7-5-7-5z"/><circle cx="8" cy="8" r="2"/></svg>`;
  const editIcon = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M11.5 1.5l3 3L5 14H2v-3L11.5 1.5z"/></svg>`;
  const commentIcon = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 2h12v9H5l-3 3V2z"/></svg>`;

  const listIcon = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 4h12M2 8h12M2 12h12"/></svg>`;

  toolbar.innerHTML = `
    <button class="lc-toolbar-btn active" data-mode="view">
      ${viewIcon}
      <span>View</span>
    </button>
    <button class="lc-toolbar-toggle" data-action="toggle-comment" aria-pressed="false" aria-label="Comments">
      ${commentIcon}
    </button>
    <button class="lc-toolbar-toggle lc-sidebar-toggle" data-action="toggle-sidebar" aria-label="Comment list" style="display:none">
      ${listIcon}
    </button>
    <div class="lc-toolbar-divider"></div>
    <button class="lc-toolbar-btn" data-mode="edit">
      ${editIcon}
      <span>Edit</span>
    </button>
    <div class="lc-save-status" style="display:none">
      <span class="lc-save-dot"></span>
      <span class="lc-save-label">Saved</span>
    </div>
  `;

  // Mode buttons (View / Edit) — mutually exclusive
  toolbar.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      toolbar.querySelectorAll('.lc-toolbar-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      onModeChange(mode);
    });
  });

  // Comment toggle — independent overlay
  const commentToggle = toolbar.querySelector('[data-action="toggle-comment"]');
  commentToggle.addEventListener('click', () => {
    onToggleComment();
  });

  // Sidebar toggle
  const sidebarToggle = toolbar.querySelector('[data-action="toggle-sidebar"]');
  sidebarToggle.addEventListener('click', () => {
    toggleSidebarFromApp();
  });

  shadowRoot.appendChild(toolbar);
  return toolbar;
}

function updateSaveStatus(status) {
  const statusEl = state._shadowRoot?.querySelector('.lc-save-status');
  if (!statusEl) return;

  const dot = statusEl.querySelector('.lc-save-dot');
  const label = statusEl.querySelector('.lc-save-label');

  if (status === 'idle') {
    statusEl.style.display = 'none';
  } else {
    statusEl.style.display = 'flex';
    dot.className = 'lc-save-dot ' + (status === 'saving' ? 'saving' : status === 'saved' ? 'saved' : '');
    label.textContent = status === 'saving' ? 'Saving...' : 'Saved';
    if (status === 'saved') {
      setTimeout(() => updateSaveStatus('idle'), 2000);
    }
  }
}

// --- Preview iframe + PostMessage ---

function setupPreviewIframe(iframe) {
  const currentUrl = new URL(window.location.href);
  currentUrl.searchParams.set('mode', 'preview');
  iframe.src = currentUrl.href;

  // Listen for READY handshake
  window.addEventListener('message', (event) => {
    if (event.data?.type === 'layercraft:ready') {
      state._previewReady = true;
      // Flush queued updates
      for (const msg of state._previewQueue) {
        iframe.contentWindow.postMessage(msg, event.origin);
      }
      state._previewQueue = [];
      debug('Preview iframe ready');
    }
  });
}

function pushUpdateToPreview(key, value) {
  const iframe = state._shadowRoot?.querySelector('#lc-preview-iframe');
  if (!iframe?.contentWindow) return;

  const msg = { type: 'layercraft:update', key, value };

  if (state._previewReady) {
    iframe.contentWindow.postMessage(msg, '*');
  } else {
    state._previewQueue.push(msg);
  }
}

function pushGroupUpdateToPreview(groupKey) {
  const iframe = state._shadowRoot?.querySelector('#lc-preview-iframe');
  if (!iframe?.contentWindow) return;

  const [section, group] = groupKey.split('.');
  const items = state.content[section][group].items;
  const msg = { type: 'layercraft:groupUpdate', groupKey, items };

  if (state._previewReady) {
    iframe.contentWindow.postMessage(msg, '*');
  } else {
    state._previewQueue.push(msg);
  }
}

// --- Mode Switching ---

async function switchMode(mode) {
  if (state.mode === mode) return;
  log(`Switching to ${mode} mode`);

  // Exit the current mode first
  if (state.mode === 'edit') exitEditMode();

  state.mode = mode;

  if (mode === 'edit') {
    // Auto-hide comment overlay when entering edit (but remember it was on)
    if (state._commentMode) {
      exitCommentMode();
    }
    await enterEditMode();
  } else if (mode === 'view') {
    // Restore comment overlay if it was toggled on
    if (state._commentOverlay && !state._commentMode) {
      await enterCommentMode();
      updateCommentToggleUI(true);
    }
  }
}

// --- Comment Overlay Toggle ---

async function toggleCommentOverlay() {
  // If in edit mode, switch to view first then toggle comment on
  if (state.mode === 'edit') {
    // Update mode button UI
    const toolbar = state._shadowRoot?.querySelector('.lc-toolbar');
    if (toolbar) {
      toolbar.querySelectorAll('.lc-toolbar-btn').forEach((b) => b.classList.remove('active'));
      const viewBtn = toolbar.querySelector('[data-mode="view"]');
      if (viewBtn) viewBtn.classList.add('active');
    }
    await switchMode('view');
    // Now turn on the overlay
    state._commentOverlay = true;
    await enterCommentMode();
    updateCommentToggleUI(true);
    return;
  }

  if (state._commentOverlay) {
    // Turn off
    state._commentOverlay = false;
    exitCommentMode();
    updateCommentToggleUI(false);
  } else {
    // Turn on
    state._commentOverlay = true;
    await enterCommentMode();
    updateCommentToggleUI(true);
  }
}

function updateCommentToggleUI(active) {
  const toggle = state._shadowRoot?.querySelector('[data-action="toggle-comment"]');
  if (!toggle) return;
  toggle.classList.toggle('active', active);
  toggle.setAttribute('aria-pressed', String(active));

  // Show/hide sidebar toggle button
  const sidebarToggle = state._shadowRoot?.querySelector('[data-action="toggle-sidebar"]');
  if (sidebarToggle) {
    sidebarToggle.style.display = active ? 'flex' : 'none';
    if (!active) sidebarToggle.classList.remove('active');
  }
}

async function enterEditMode() {
  const { createEditor, createDebouncedSaver } = await import('./editor.js');

  // Fetch comment data for inline badges
  let commentsByField = null;
  try {
    let comments = [];
    if (state.firebase) {
      const { fetchComments } = await import('./comments.js');
      comments = await fetchComments(state.firebase.db, experienceId);
      state._comments = comments;
    } else {
      comments = state._comments || [];
    }
    if (comments.length > 0) {
      commentsByField = {};
      for (const c of comments) {
        if (!commentsByField[c.targetKey]) commentsByField[c.targetKey] = [];
        commentsByField[c.targetKey].push({ author: c.author, text: c.text, resolved: c.resolved });
      }
    }
  } catch {
    // Comment fetch failed — proceed without badges
  }

  const debouncer = createDebouncedSaver(500);
  state._debouncer = debouncer;

  const editor = createEditor({
    shadowRoot: state._shadowRoot,
    content: state.content,
    commentsByField,
    onFieldChange: (key, value) => {
      // Update main page DOM
      updateField(key, value);
      // Push to preview iframe
      pushUpdateToPreview(key, value);
      // Debounced save to Firebase
      updateSaveStatus('saving');
      debouncer.schedule(key, async () => {
        if (state.firebase) {
          await saveField(state.firebase.db, experienceId, key, value);
          const editorName = editor.getEditorName();
          if (editorName) {
            await saveMeta(state.firebase.db, experienceId, {
              lastEditedBy: editorName,
            });
          }
        }
        updateSaveStatus('saved');
      });
    },
    onGroupChange: (groupKey, action, payload) => {
      let changed = false;
      if (action === 'add') {
        changed = addGroupItem(groupKey);
      } else if (action === 'remove') {
        changed = removeGroupItem(groupKey, payload.index);
      } else if (action === 'reorder') {
        changed = reorderGroupItems(groupKey, payload.from, payload.to);
      }

      if (changed) {
        // Push full group update to preview
        pushGroupUpdateToPreview(groupKey);

        // Save entire group to Firebase
        updateSaveStatus('saving');
        const [section, group] = groupKey.split('.');
        const items = state.content[section][group].items;

        debouncer.schedule(groupKey, async () => {
          if (state.firebase) {
            await saveGroup(state.firebase.db, experienceId, groupKey, items);
            const editorName = editor.getEditorName();
            if (editorName) {
              await saveMeta(state.firebase.db, experienceId, {
                lastEditedBy: editorName,
              });
            }
          }
          updateSaveStatus('saved');
        });

        // Re-render editor with new content
        editor.update(state.content);
      }
    },
    onRevert: async () => {
      debouncer.cancel();
      // Reload from Firebase or seed
      let freshContent = null;
      if (state.firebase) {
        const fbData = await fetchContent(state.firebase.experienceRef);
        if (fbData?.content) freshContent = fbData.content;
      }
      if (!freshContent) {
        freshContent = await loadContent();
      }
      if (freshContent) {
        state.content = freshContent;
        state.elements = bindContent(freshContent);
        bindGroups(freshContent);
        editor.update(freshContent);
        log('Reverted to saved content');
      }
    },
    onReady: () => {
      const iframe = state._shadowRoot.querySelector('#lc-preview-iframe');
      if (iframe) {
        setupPreviewIframe(iframe);
      }
    },
    saveStatus: 'idle',
  });

  state._editor = editor;
}

function exitEditMode() {
  // Flush pending saves
  if (state._debouncer) {
    state._debouncer.flush();
    state._debouncer = null;
  }

  // Destroy editor
  if (state._editor) {
    state._editor.destroy();
    state._editor = null;
  }

  state._previewReady = false;
  state._previewQueue = [];
  updateSaveStatus('idle');
}

// --- Comment Mode ---

async function enterCommentMode() {
  const { createCommentMode } = await import('./comments.js');

  const commentMode = createCommentMode({
    shadowRoot: state._shadowRoot,
    elements: state.elements,
    db: state.firebase?.db || null,
    experienceId,
    onCommentsChange: (comments) => {
      state._comments = comments;
    },
    onToggleSidebar: () => {
      toggleSidebarFromApp();
    },
  });

  state._commentMode = commentMode;
}

function exitCommentMode() {
  if (state._commentMode) {
    state._commentMode.destroy();
    state._commentMode = null;
  }

  // Clean up sidebar toggle UI
  const sidebarToggle = state._shadowRoot?.querySelector('[data-action="toggle-sidebar"]');
  if (sidebarToggle) {
    sidebarToggle.style.display = 'none';
    sidebarToggle.classList.remove('active');
  }
  const toolbar = state._shadowRoot?.querySelector('.lc-toolbar');
  if (toolbar) {
    toolbar.classList.remove('lc-toolbar-shifted');
  }
}

function toggleSidebarFromApp() {
  if (!state._commentMode) return;
  state._commentMode.toggleSidebar();

  const sidebarToggle = state._shadowRoot?.querySelector('[data-action="toggle-sidebar"]');
  const toolbar = state._shadowRoot?.querySelector('.lc-toolbar');
  const isOpen = state._commentMode.isSidebarOpen();

  if (sidebarToggle) sidebarToggle.classList.toggle('active', isOpen);
  if (toolbar) toolbar.classList.toggle('lc-toolbar-shifted', isOpen);
}

// --- Keyboard Shortcuts ---

function setupKeyboardShortcuts(onModeChange, onToggleComment) {
  document.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || !e.shiftKey) return;
    if (e.key === '1' || e.code === 'Digit1') {
      e.preventDefault();
      onModeChange('view');
    } else if (e.key === '2' || e.code === 'Digit2') {
      e.preventDefault();
      onModeChange('edit');
    } else if (e.key === '3' || e.code === 'Digit3') {
      e.preventDefault();
      onToggleComment();
    }
  });
}

// --- Preview Mode (iframe) ---

function isPreviewMode() {
  return new URLSearchParams(window.location.search).get('mode') === 'preview';
}

function setupPreviewListener() {
  // Send READY signal to parent
  if (window.parent !== window) {
    window.parent.postMessage({ type: 'layercraft:ready' }, '*');
  }

  // Listen for updates from parent
  window.addEventListener('message', (event) => {
    if (event.data?.type === 'layercraft:update') {
      const { key, value } = event.data;
      updateField(key, value);
    }

    if (event.data?.type === 'layercraft:groupUpdate') {
      const { groupKey, items } = event.data;
      const [section, group] = groupKey.split('.');

      if (state.content?.[section]?.[group]) {
        state.content[section][group].items = items;
        rebindGroup(groupKey);
      }
    }
  });
}

// --- beforeunload + visibilitychange ---

function setupSaveGuards() {
  window.addEventListener('beforeunload', (e) => {
    if (state._debouncer?.hasPending()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && state._debouncer?.hasPending()) {
      state._debouncer.flush();
    }
  });
}

// --- Initialization ---

async function init() {
  try {
    log('Initializing...');

    let content = null;
    let firebaseReady = false;

    // 1. Try Firebase first
    if (isConfigured()) {
      const fb = await initFirebase(firebaseConfig, experienceId);
      if (fb) {
        state.firebase = fb;
        const fbContent = await fetchContent(fb.experienceRef);
        if (fbContent?.content) {
          content = fbContent.content;
          firebaseReady = true;
          log('Using Firebase content');
        }
      }
    } else {
      debug('Firebase not configured — using seed file');
    }

    // 2. Fall back to seed file
    if (!content) {
      const seedData = await loadContent();
      if (!seedData) {
        error('No content available. Aborting init.');
        return;
      }
      content = seedData;
      if (isConfigured()) {
        warn('Firebase unavailable — loaded from seed file');
      }
    }

    // 3. Bind content to DOM
    state.content = content;
    state.elements = bindContent(content);
    bindGroups(content);

    // 4. Seed Firebase if it was empty
    if (state.firebase && !firebaseReady) {
      await seedIfEmpty(state.firebase.db, experienceId, content);
    }

    // 5. Subscribe to real-time changes
    if (state.firebase) {
      await subscribeToChanges(state.firebase.experienceRef, handleRemoteChanges);
    }

    // 6. If this is a preview iframe, just listen for postMessage
    if (isPreviewMode()) {
      setupPreviewListener();
      log('Preview mode — listening for updates');
      // Expose API but skip toolbar
      window.__layercraft = { updateField, getContent, state, _lastWrite: null };
      return;
    }

    // 7. Setup Shadow DOM + Toolbar
    const shadowRoot = createShadowHost();

    const handleModeChange = (mode) => {
      switchMode(mode);
      // Update toolbar mode button active state
      const toolbar = shadowRoot.querySelector('.lc-toolbar');
      if (toolbar) {
        toolbar.querySelectorAll('.lc-toolbar-btn').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.mode === mode);
        });
      }
      // If switching to edit, hide comment toggle active state
      if (mode === 'edit') {
        updateCommentToggleUI(false);
      }
    };

    const handleToggleComment = () => {
      toggleCommentOverlay();
    };

    renderToolbar(shadowRoot, handleModeChange, handleToggleComment);
    setupKeyboardShortcuts(handleModeChange, handleToggleComment);
    setupSaveGuards();

    // Expose API on window
    window.__layercraft = {
      updateField,
      getContent,
      getElements: () => state.elements,
      switchMode,
      addGroupItem,
      removeGroupItem,
      reorderGroupItems,
      saveField: state.firebase
        ? (key, value) => saveField(state.firebase.db, experienceId, key, value)
        : () => warn('Firebase not configured — save skipped'),
      saveMeta: state.firebase
        ? (meta) => saveMeta(state.firebase.db, experienceId, meta)
        : () => warn('Firebase not configured — meta save skipped'),
      // Comment API (lazy-loaded)
      async saveComment(data) {
        const { saveComment } = await import('./comments.js');
        if (state.firebase) return saveComment(state.firebase.db, experienceId, data);
        warn('Firebase not configured — comment save skipped');
      },
      async fetchComments() {
        const { fetchComments } = await import('./comments.js');
        if (state.firebase) return fetchComments(state.firebase.db, experienceId);
        return [];
      },
      state,
      _lastWrite: null,
    };

    log('Ready. ' + state.elements.size + ' elements bound.');
  } catch (err) {
    error('Init failed:', err.message);
    console.error(err);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

export { init, loadContent, bindContent, updateField, getContent, state };
