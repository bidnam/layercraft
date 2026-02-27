// LayerCraft — Firebase Client
import { log, warn, error, debug } from './utils.js';

let firebaseApp = null;
let db = null;

export async function initFirebase(config, experienceId) {
  try {
    const { initializeApp } = await import('firebase/app');
    const { getDatabase, ref } = await import('firebase/database');

    firebaseApp = initializeApp(config);
    db = getDatabase(firebaseApp);
    const experienceRef = ref(db, `experiences/${experienceId}`);

    log('Firebase initialized');
    return { db, experienceRef };
  } catch (err) {
    error('Firebase init failed:', err.message);
    return null;
  }
}

export async function fetchContent(experienceRef) {
  try {
    const { get } = await import('firebase/database');
    const snapshot = await get(experienceRef);

    if (snapshot.exists()) {
      log('Content fetched from Firebase');
      return snapshot.val();
    }

    log('No content in Firebase — will seed');
    return null;
  } catch (err) {
    warn('Firebase fetch failed:', err.message);
    return null;
  }
}

export async function saveField(dbRef, experienceId, key, newValue) {
  try {
    const { ref, set } = await import('firebase/database');
    const parts = key.split('.');
    let fieldRef;

    if (parts.length === 4) {
      // 4-level: section.group.index.field
      const [section, group, index, field] = parts;
      fieldRef = ref(dbRef, `experiences/${experienceId}/content/${section}/${group}/items/${index}/${field}/value`);
    } else {
      // 2-level: section.field
      const [section, field] = parts;
      fieldRef = ref(dbRef, `experiences/${experienceId}/content/${section}/${field}/value`);
    }

    await set(fieldRef, newValue);

    // Set write marker to prevent feedback loop
    if (window.__layercraft) {
      window.__layercraft._lastWrite = { key, timestamp: Date.now() };
    }

    debug(`Saved "${key}" to Firebase`);
    return true;
  } catch (err) {
    error(`Failed to save "${key}":`, err.message);
    return false;
  }
}

export async function saveGroup(dbRef, experienceId, groupKey, items) {
  try {
    const { ref, set } = await import('firebase/database');
    const [section, group] = groupKey.split('.');
    const itemsRef = ref(dbRef, `experiences/${experienceId}/content/${section}/${group}/items`);

    await set(itemsRef, items);

    if (window.__layercraft) {
      window.__layercraft._lastWrite = { key: groupKey, timestamp: Date.now() };
    }

    debug(`Saved group "${groupKey}" to Firebase`);
    return true;
  } catch (err) {
    error(`Failed to save group "${groupKey}":`, err.message);
    return false;
  }
}

export async function saveMeta(dbRef, experienceId, meta) {
  try {
    const { ref, update } = await import('firebase/database');
    const metaRef = ref(dbRef, `experiences/${experienceId}/meta`);
    await update(metaRef, {
      lastEditedAt: Date.now(),
      ...meta,
    });
    debug('Meta updated');
  } catch (err) {
    warn('Failed to save meta:', err.message);
  }
}

export async function subscribeToChanges(experienceRef, onChange) {
  try {
    const { onValue } = await import('firebase/database');

    const unsubscribe = onValue(experienceRef, (snapshot) => {
      if (!snapshot.exists()) return;

      // Check write marker — skip if this is our own recent write
      const lastWrite = window.__layercraft?._lastWrite;
      if (lastWrite && Date.now() - lastWrite.timestamp < 2000) {
        debug('Skipping own write echo');
        return;
      }

      const data = snapshot.val();
      if (data?.content) {
        onChange(data.content);
      }
    });

    log('Subscribed to real-time changes');
    return unsubscribe;
  } catch (err) {
    warn('Real-time subscription failed:', err.message);
    return () => {};
  }
}

export async function seedIfEmpty(dbRef, experienceId, seedContent) {
  try {
    const { ref, get, set } = await import('firebase/database');
    const contentRef = ref(dbRef, `experiences/${experienceId}/content`);
    const snapshot = await get(contentRef);

    if (!snapshot.exists()) {
      await set(contentRef, seedContent);
      log('Seeded Firebase with content.seed.json');
      return true;
    }

    return false;
  } catch (err) {
    warn('Failed to seed Firebase:', err.message);
    return false;
  }
}
