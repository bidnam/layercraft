// LayerCraft — Editor (Preact + HTM)
import { html, render, Component } from 'htm/preact';
import { useState, useEffect, useRef, useCallback } from 'preact/hooks';
import { log, debug, buildGroupItemKey } from './utils.js';

// ===== Debounce utility =====

function createDebouncedSaver(delay = 500) {
  const timers = new Map();

  return {
    schedule(key, fn) {
      if (timers.has(key)) clearTimeout(timers.get(key));
      timers.set(
        key,
        setTimeout(() => {
          timers.delete(key);
          fn();
        }, delay)
      );
    },
    flush() {
      // Execute all pending saves immediately
      for (const [key, timer] of timers) {
        clearTimeout(timer);
        timers.delete(key);
      }
    },
    cancel() {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    },
    hasPending() {
      return timers.size > 0;
    },
  };
}

// ===== Comment Badge (read-only, for Edit mode) =====

function CommentBadge({ comments }) {
  const [expanded, setExpanded] = useState(false);

  if (!comments || comments.length === 0) return null;

  return html`
    <div>
      <button class="lc-comment-badge" onClick=${(e) => { e.preventDefault(); setExpanded(!expanded); }}>
        ${'💬'} ${comments.length}
      </button>
      ${expanded && html`
        <div class="lc-comment-badge-list">
          ${comments.map((c, i) => html`
            <div key=${i} class="lc-comment-badge-item ${c.resolved ? 'resolved' : ''}">
              <span class="lc-comment-badge-item-author">${c.author}</span>
              <span class="lc-comment-badge-item-text">${c.text}</span>
            </div>
          `)}
        </div>
      `}
    </div>
  `;
}

// ===== Character Counter =====

function CharCounter({ current, max }) {
  if (!max) return null;
  const remaining = max - current;
  const cls =
    remaining < 0 ? 'lc-char-counter over' : remaining <= 10 ? 'lc-char-counter warn' : 'lc-char-counter';
  return html`<span class=${cls}>${current} / ${max}</span>`;
}

// ===== Text Field =====

function TextField({ fieldKey, field, onChange, commentData }) {
  const [value, setValue] = useState(field.value || '');

  // Sync if external value changes
  useEffect(() => {
    setValue(field.value || '');
  }, [field.value]);

  const handleInput = (e) => {
    const newVal = e.target.value;
    if (field._maxLength && newVal.length > field._maxLength) return;
    setValue(newVal);
    onChange(fieldKey, newVal);
  };

  return html`
    <div class="lc-field">
      <label class="lc-field-label">${field._label || fieldKey}</label>
      <input
        type="text"
        class="lc-field-input"
        value=${value}
        onInput=${handleInput}
        maxLength=${field._maxLength || undefined}
      />
      <${CharCounter} current=${value.length} max=${field._maxLength} />
      <${CommentBadge} comments=${commentData} />
    </div>
  `;
}

// ===== Rich Text Field =====

function RichTextField({ fieldKey, field, onChange, commentData }) {
  const editorRef = useRef(null);
  const [charCount, setCharCount] = useState(0);

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = field.value || '';
      setCharCount(editorRef.current.textContent.length);
    }
  }, []);

  // Sync external changes
  useEffect(() => {
    if (editorRef.current && document.activeElement !== editorRef.current) {
      editorRef.current.innerHTML = field.value || '';
      setCharCount(editorRef.current.textContent.length);
    }
  }, [field.value]);

  const handleInput = () => {
    if (!editorRef.current) return;
    const newHtml = editorRef.current.innerHTML;
    const textLen = editorRef.current.textContent.length;

    if (field._maxLength && textLen > field._maxLength) return;

    setCharCount(textLen);
    onChange(fieldKey, newHtml);
  };

  const execCmd = (cmd, value = null) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    handleInput();
  };

  const handleLink = () => {
    const url = prompt('Enter URL:');
    if (url) execCmd('createLink', url);
  };

  return html`
    <div class="lc-field">
      <label class="lc-field-label">${field._label || fieldKey}</label>
      <div class="lc-richtext-wrapper">
        <div class="lc-richtext-toolbar">
          <button class="lc-richtext-btn" onClick=${() => execCmd('bold')} title="Bold">
            <strong>B</strong>
          </button>
          <button class="lc-richtext-btn" onClick=${() => execCmd('italic')} title="Italic">
            <em>I</em>
          </button>
          <button class="lc-richtext-btn" onClick=${handleLink} title="Link">
            🔗
          </button>
        </div>
        <div
          ref=${editorRef}
          class="lc-richtext-editor"
          contenteditable="true"
          onInput=${handleInput}
        ></div>
      </div>
      <${CharCounter} current=${charCount} max=${field._maxLength} />
      <${CommentBadge} comments=${commentData} />
    </div>
  `;
}

// ===== Group Item =====

function GroupItem({ sectionKey, groupKey, index, item, template, totalItems, min, onFieldChange, onGroupChange, commentsByField }) {
  const [expanded, setExpanded] = useState(false);

  const fullGroupKey = `${sectionKey}.${groupKey}`;

  // Use first text field value as preview title
  const firstFieldKey = Object.keys(template)[0];
  const previewTitle = item[firstFieldKey]?.value || `(empty)`;

  const canRemove = totalItems > (min || 0);
  const canMoveUp = index > 0;
  const canMoveDown = index < totalItems - 1;

  const handleMoveUp = (e) => {
    e.stopPropagation();
    onGroupChange(fullGroupKey, 'reorder', { from: index, to: index - 1 });
  };

  const handleMoveDown = (e) => {
    e.stopPropagation();
    onGroupChange(fullGroupKey, 'reorder', { from: index, to: index + 1 });
  };

  const handleRemove = (e) => {
    e.stopPropagation();
    onGroupChange(fullGroupKey, 'remove', { index });
  };

  return html`
    <div class="lc-group-item ${expanded ? 'expanded' : ''}">
      <div class="lc-group-item-header" onClick=${() => setExpanded(!expanded)}>
        <span class="lc-group-item-number">${String(index + 1).padStart(2, '0')}</span>
        <span class="lc-group-item-title">${previewTitle}</span>
        <div class="lc-group-item-actions">
          ${canMoveUp && html`
            <button class="lc-group-item-action" onClick=${handleMoveUp} title="Move up">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 10l4-4 4 4"/></svg>
            </button>
          `}
          ${canMoveDown && html`
            <button class="lc-group-item-action" onClick=${handleMoveDown} title="Move down">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6l4 4 4-4"/></svg>
            </button>
          `}
          ${canRemove && html`
            <button class="lc-group-item-action remove" onClick=${handleRemove} title="Remove">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4l8 8M12 4l-8 8"/></svg>
            </button>
          `}
        </div>
        <svg class="lc-group-item-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </div>
      ${expanded && html`
        <div class="lc-group-item-fields">
          ${Object.entries(template).map(([fieldName, fieldDef]) => {
            const fullKey = buildGroupItemKey(sectionKey, groupKey, index, fieldName);
            const fieldValue = item[fieldName]?.value || '';
            const field = {
              _label: fieldDef._label || fieldName,
              _type: fieldDef._type || 'text',
              _maxLength: fieldDef._maxLength,
              value: fieldValue,
            };

            if (field._type === 'richtext') {
              return html`<${RichTextField}
                key=${fullKey}
                fieldKey=${fullKey}
                field=${field}
                onChange=${onFieldChange}
                commentData=${commentsByField?.[fullKey]}
              />`;
            }
            return html`<${TextField}
              key=${fullKey}
              fieldKey=${fullKey}
              field=${field}
              onChange=${onFieldChange}
              commentData=${commentsByField?.[fullKey]}
            />`;
          })}
        </div>
      `}
    </div>
  `;
}

// ===== Group Field =====

function GroupField({ sectionKey, groupKey, groupData, onFieldChange, onGroupChange, commentsByField }) {
  const items = groupData.items || [];
  const template = groupData._template || {};
  const label = groupData._label || groupKey;
  const itemLabel = groupData._itemLabel || 'Item';
  const min = groupData._min || 0;
  const max = groupData._max || Infinity;
  const canAdd = items.length < max;

  const fullGroupKey = `${sectionKey}.${groupKey}`;

  return html`
    <div class="lc-group-field">
      <div class="lc-group-header">
        <span class="lc-group-label">${label}</span>
        <span class="lc-group-count">${items.length}</span>
      </div>
      <div class="lc-group-items">
        ${items.map((item, index) => html`
          <${GroupItem}
            key=${`${fullGroupKey}.${index}`}
            sectionKey=${sectionKey}
            groupKey=${groupKey}
            index=${index}
            item=${item}
            template=${template}
            totalItems=${items.length}
            min=${min}
            onFieldChange=${onFieldChange}
            onGroupChange=${onGroupChange}
            commentsByField=${commentsByField}
          />
        `)}
      </div>
      ${canAdd && html`
        <button
          class="lc-group-add-btn"
          onClick=${() => onGroupChange(fullGroupKey, 'add')}
        >
          + Add ${itemLabel}
        </button>
      `}
    </div>
  `;
}

// ===== Section Group =====

function SectionGroup({ sectionKey, section, onFieldChange, onGroupChange, commentsByField }) {
  const [collapsed, setCollapsed] = useState(false);

  const label = section._label || sectionKey;
  const fields = Object.entries(section).filter(([k]) => !k.startsWith('_'));

  const chevron = html`
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M4 6l4 4 4-4" />
    </svg>
  `;

  return html`
    <div class="lc-section-group">
      <button
        class="lc-section-toggle ${collapsed ? 'collapsed' : ''}"
        onClick=${() => setCollapsed(!collapsed)}
      >
        ${chevron}
        ${label}
      </button>
      <div class="lc-section-fields ${collapsed ? 'collapsed' : ''}">
        ${fields.map(([fieldKey, field]) => {
          // Route group types to GroupField
          if (field._type === 'group') {
            return html`<${GroupField}
              key=${`${sectionKey}.${fieldKey}`}
              sectionKey=${sectionKey}
              groupKey=${fieldKey}
              groupData=${field}
              onFieldChange=${onFieldChange}
              onGroupChange=${onGroupChange}
              commentsByField=${commentsByField}
            />`;
          }

          const fullKey = `${sectionKey}.${fieldKey}`;
          if (field._type === 'richtext') {
            return html`<${RichTextField}
              key=${fullKey}
              fieldKey=${fullKey}
              field=${field}
              onChange=${onFieldChange}
              commentData=${commentsByField?.[fullKey]}
            />`;
          }
          return html`<${TextField}
            key=${fullKey}
            fieldKey=${fullKey}
            field=${field}
            onChange=${onFieldChange}
            commentData=${commentsByField?.[fullKey]}
          />`;
        })}
      </div>
    </div>
  `;
}

// ===== Editor Name Prompt =====

function EditorNamePrompt({ onSubmit }) {
  const [name, setName] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (name.trim()) {
      localStorage.setItem('layercraft_editor_name', name.trim());
      onSubmit(name.trim());
    }
  };

  return html`
    <div class="lc-name-overlay" onClick=${(e) => e.target === e.currentTarget && null}>
      <div class="lc-name-dialog">
        <h3>Welcome to Edit Mode</h3>
        <p>Enter your name so others know who's editing.</p>
        <form onSubmit=${handleSubmit}>
          <input
            type="text"
            class="lc-name-input"
            placeholder="Your name"
            value=${name}
            onInput=${(e) => setName(e.target.value)}
            autofocus
          />
          <button type="submit" class="lc-name-submit" disabled=${!name.trim()}>
            Start Editing
          </button>
        </form>
      </div>
    </div>
  `;
}

// ===== Edit Panel =====

function EditPanel({ content, onFieldChange, onGroupChange, onRevert, saveStatus, commentsByField }) {
  if (!content) return null;

  // Sort sections by _order
  const sections = Object.entries(content)
    .filter(([k]) => !k.startsWith('_'))
    .sort((a, b) => (a[1]._order || 99) - (b[1]._order || 99));

  return html`
    <div class="lc-panel">
      <div class="lc-panel-header">
        <span class="lc-panel-title">Edit Content</span>
        <div class="lc-panel-actions">
          <button class="lc-btn-sm" onClick=${onRevert}>Revert</button>
        </div>
      </div>
      <div class="lc-panel-scroll">
        ${sections.map(
          ([sectionKey, section]) => html`
            <${SectionGroup}
              key=${sectionKey}
              sectionKey=${sectionKey}
              section=${section}
              onFieldChange=${onFieldChange}
              onGroupChange=${onGroupChange}
              commentsByField=${commentsByField}
            />
          `
        )}
      </div>
    </div>
  `;
}

// ===== Main Editor App =====

export function createEditor({
  shadowRoot,
  content,
  onFieldChange,
  onGroupChange,
  onRevert,
  onReady,
  saveStatus,
  commentsByField: initialComments,
}) {
  const container = document.createElement('div');
  container.className = 'lc-edit-layout';
  shadowRoot.appendChild(container);

  let editorName = localStorage.getItem('layercraft_editor_name');
  let readyFired = false;
  let commentsByField = initialComments || null;

  function renderEditor() {
    if (!editorName) {
      render(
        html`<${EditorNamePrompt}
          onSubmit=${(name) => {
            editorName = name;
            log('Editor name set:', name);
            renderEditor();
          }}
        />`,
        container
      );
      return;
    }

    render(
      html`
        <${EditPanel}
          content=${content}
          onFieldChange=${onFieldChange}
          onGroupChange=${onGroupChange}
          onRevert=${onRevert}
          saveStatus=${saveStatus}
          commentsByField=${commentsByField}
        />
        <div class="lc-preview-container">
          <iframe id="lc-preview-iframe" class="lc-preview-iframe"></iframe>
        </div>
      `,
      container
    );

    if (!readyFired && onReady) {
      readyFired = true;
      onReady();
    }
  }

  renderEditor();

  return {
    container,
    getEditorName: () => editorName,
    update(newContent) {
      content = newContent;
      renderEditor();
    },
    updateCommentData(newCommentsByField) {
      commentsByField = newCommentsByField;
      renderEditor();
    },
    destroy() {
      render(null, container);
      container.remove();
    },
  };
}

export { createDebouncedSaver };
