// LayerCraft — Shared Utilities

const PREFIX = 'LayerCraft:';

export function log(...args) {
  console.log(PREFIX, ...args);
}

export function warn(...args) {
  console.warn(PREFIX, ...args);
}

export function error(...args) {
  console.error(PREFIX, ...args);
}

export function isDebug() {
  const script = document.querySelector('script[data-lc-debug]');
  return script?.getAttribute('data-lc-debug') === 'true';
}

export function debug(...args) {
  if (isDebug()) {
    console.debug(PREFIX, '[debug]', ...args);
  }
}

/**
 * Parse a LayerCraft key into its components.
 * Supports two formats:
 *   2-level: "section.field"       → { type: 'field', section, field }
 *   4-level: "section.group.0.field" → { type: 'groupItem', section, group, index, field }
 */
export function parseKey(key) {
  const parts = key.split('.');
  if (parts.length === 2) {
    return { type: 'field', section: parts[0], field: parts[1] };
  }
  if (parts.length === 4) {
    const index = parseInt(parts[2], 10);
    if (isNaN(index)) {
      warn(`Invalid group index in key: "${key}"`);
      return null;
    }
    return { type: 'groupItem', section: parts[0], group: parts[1], index, field: parts[3] };
  }
  warn(`Invalid key format: "${key}". Expected "section.field" or "section.group.index.field".`);
  return null;
}

export function buildGroupItemKey(section, group, index, field) {
  return `${section}.${group}.${index}.${field}`;
}

export function createItemFromTemplate(template) {
  const item = {};
  for (const [fieldKey, fieldDef] of Object.entries(template)) {
    item[fieldKey] = { value: '' };
  }
  return item;
}

export function generateId(prefix = 'lc') {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 8; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${id}`;
}
