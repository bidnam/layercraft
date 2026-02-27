// LayerCraft — Comment Mode (Preact + HTM)
import { html, render } from 'htm/preact';
import { useState, useEffect, useRef, useCallback } from 'preact/hooks';
import { log, warn, debug, generateId } from './utils.js';

// ===== Firebase Comment Operations =====

async function getFirebaseRefs(db, experienceId) {
  const { ref } = await import('firebase/database');
  return {
    commentsRef: ref(db, `experiences/${experienceId}/comments`),
    commentRef: (id) => ref(db, `experiences/${experienceId}/comments/${id}`),
    replyRef: (commentId, replyId) =>
      ref(db, `experiences/${experienceId}/comments/${commentId}/replies/${replyId}`),
  };
}

export async function saveComment(db, experienceId, commentData) {
  try {
    const { set } = await import('firebase/database');
    const refs = await getFirebaseRefs(db, experienceId);
    const id = generateId('c');
    const comment = {
      id,
      targetKey: commentData.targetKey,
      text: commentData.text,
      author: commentData.author,
      createdAt: Date.now(),
      resolved: false,
    };
    await set(refs.commentRef(id), comment);
    debug(`Saved comment "${id}" on "${commentData.targetKey}"`);
    return comment;
  } catch (err) {
    warn('Failed to save comment:', err.message);
    return null;
  }
}

export async function saveReply(db, experienceId, commentId, replyData) {
  try {
    const { set } = await import('firebase/database');
    const refs = await getFirebaseRefs(db, experienceId);
    const id = generateId('r');
    const reply = {
      id,
      text: replyData.text,
      author: replyData.author,
      createdAt: Date.now(),
    };
    await set(refs.replyRef(commentId, id), reply);
    debug(`Saved reply "${id}" on comment "${commentId}"`);
    return reply;
  } catch (err) {
    warn('Failed to save reply:', err.message);
    return null;
  }
}

export async function toggleResolved(db, experienceId, commentId, resolved) {
  try {
    const { ref, update } = await import('firebase/database');
    const commentRef = ref(db, `experiences/${experienceId}/comments/${commentId}`);
    await update(commentRef, { resolved });
    debug(`Comment "${commentId}" resolved: ${resolved}`);
  } catch (err) {
    warn('Failed to toggle resolved:', err.message);
  }
}

export async function subscribeToComments(db, experienceId, onChange) {
  try {
    const { ref, onValue } = await import('firebase/database');
    const commentsRef = ref(db, `experiences/${experienceId}/comments`);
    const unsubscribe = onValue(commentsRef, (snapshot) => {
      const data = snapshot.val();
      const comments = data ? normalizeComments(data) : [];
      onChange(comments);
    });
    log('Subscribed to comments');
    return unsubscribe;
  } catch (err) {
    warn('Comment subscription failed:', err.message);
    return () => {};
  }
}

export async function fetchComments(db, experienceId) {
  try {
    const { ref, get } = await import('firebase/database');
    const commentsRef = ref(db, `experiences/${experienceId}/comments`);
    const snapshot = await get(commentsRef);
    const data = snapshot.val();
    return data ? normalizeComments(data) : [];
  } catch (err) {
    warn('Failed to fetch comments:', err.message);
    return [];
  }
}

export async function fetchCommentCounts(db, experienceId) {
  const comments = await fetchComments(db, experienceId);
  const counts = {};
  for (const c of comments) {
    if (!c.resolved) {
      counts[c.targetKey] = (counts[c.targetKey] || 0) + 1;
    }
  }
  return counts;
}

function normalizeComments(data) {
  return Object.values(data)
    .filter((c) => c && c.id)
    .map((c) => ({
      ...c,
      replies: c.replies ? Object.values(c.replies).sort((a, b) => a.createdAt - b.createdAt) : [],
    }))
    .sort((a, b) => a.createdAt - b.createdAt);
}

// ===== Time Formatting =====

function timeAgo(ts) {
  const seconds = Math.floor((Date.now() - ts) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

// ===== Preact Components =====

function ReplyCard({ reply }) {
  return html`
    <div class="lc-reply-card">
      <div class="lc-reply-card-header">
        <span class="lc-reply-card-author">${reply.author}</span>
        <span class="lc-reply-card-time">${timeAgo(reply.createdAt)}</span>
      </div>
      <div class="lc-reply-card-text">${reply.text}</div>
    </div>
  `;
}

function ReplyInput({ onSubmit }) {
  const [text, setText] = useState('');
  const inputRef = useRef(null);

  const handleSubmit = () => {
    if (text.trim()) {
      onSubmit(text.trim());
      setText('');
    }
  };

  const handleKeyDown = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  return html`
    <div class="lc-reply-input-wrapper">
      <textarea
        ref=${inputRef}
        class="lc-reply-input"
        placeholder="Reply..."
        value=${text}
        onInput=${(e) => setText(e.target.value)}
        onKeyDown=${handleKeyDown}
        rows="1"
      ></textarea>
      <button
        class="lc-reply-submit"
        onClick=${handleSubmit}
        disabled=${!text.trim()}
      >Post</button>
    </div>
  `;
}

function CommentCard({ comment, onResolve }) {
  return html`
    <div class="lc-comment-card">
      <div class="lc-comment-card-header">
        <span class="lc-comment-card-author">${comment.author}</span>
        <span class="lc-comment-card-time">${timeAgo(comment.createdAt)}</span>
      </div>
      <div class="lc-comment-card-target">${comment.targetKey}</div>
      <div class="lc-comment-card-text">${comment.text}</div>
      <div class="lc-comment-card-actions">
        ${comment.resolved
          ? html`<button class="lc-comment-action-btn unresolve" onClick=${(e) => { e.stopPropagation(); onResolve(false); }}>Unresolve</button>`
          : html`<button class="lc-comment-action-btn resolve" onClick=${(e) => { e.stopPropagation(); onResolve(true); }}>Resolve</button>`
        }
      </div>
    </div>
  `;
}

function CommentThread({ comment, isActive, onSelect, onResolve, onReply }) {
  const [showReplyInput, setShowReplyInput] = useState(false);
  const threadRef = useRef(null);

  const handleReply = (text) => {
    onReply(text);
    setShowReplyInput(false);
  };

  return html`
    <div
      ref=${threadRef}
      class="lc-comment-thread ${isActive ? 'active' : ''} ${comment.resolved ? 'resolved' : ''}"
      data-comment-id=${comment.id}
      onClick=${() => onSelect(comment)}
    >
      <${CommentCard}
        comment=${comment}
        onResolve=${onResolve}
      />
      ${comment.replies.length > 0 && html`
        <div class="lc-comment-replies">
          ${comment.replies.map((r) => html`<${ReplyCard} key=${r.id} reply=${r} />`)}
        </div>
      `}
      ${showReplyInput
        ? html`<${ReplyInput} onSubmit=${handleReply} />`
        : html`
          <div class="lc-comment-card-actions" style="padding: 0 14px 10px;">
            <button
              class="lc-comment-action-btn"
              onClick=${(e) => { e.stopPropagation(); setShowReplyInput(true); }}
            >Reply</button>
          </div>
        `
      }
    </div>
  `;
}

function CommentSidebar({ comments, activeCommentId, showResolved, onToggleResolved, onSelectComment, onResolve, onReply, firebaseConnected, onClose }) {
  const listRef = useRef(null);

  const visibleComments = showResolved
    ? comments
    : comments.filter((c) => !c.resolved);

  const unresolvedCount = comments.filter((c) => !c.resolved).length;

  // Scroll to active comment
  useEffect(() => {
    if (activeCommentId && listRef.current) {
      const el = listRef.current.querySelector(`[data-comment-id="${activeCommentId}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }, [activeCommentId]);

  return html`
    <div class="lc-comment-sidebar">
      <div class="lc-comment-sidebar-header">
        <div style="display:flex;align-items:center;">
          <span class="lc-comment-sidebar-title">Comments</span>
          <span class="lc-comment-sidebar-count">${unresolvedCount}</span>
        </div>
        <div class="lc-comment-sidebar-actions">
          <button
            class="lc-comment-toggle-resolved ${showResolved ? 'active' : ''}"
            onClick=${onToggleResolved}
          >
            ${showResolved ? 'Hide' : 'Show'} resolved
          </button>
          ${onClose && html`
            <button class="lc-sidebar-close" onClick=${onClose} aria-label="Close sidebar">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 4l8 8M12 4l-8 8"/></svg>
            </button>
          `}
        </div>
      </div>
      ${!firebaseConnected && html`
        <div class="lc-comment-offline-warn">
          Offline — changes won't be saved
        </div>
      `}
      <div class="lc-comment-list" ref=${listRef}>
        ${visibleComments.length === 0
          ? html`<div class="lc-comment-empty">
              No comments yet.<br />Click on any content element to add one.
            </div>`
          : visibleComments.map((c) => html`
              <${CommentThread}
                key=${c.id}
                comment=${c}
                isActive=${c.id === activeCommentId}
                onSelect=${onSelectComment}
                onResolve=${(resolved) => onResolve(c.id, resolved)}
                onReply=${(text) => onReply(c.id, text)}
              />
            `)
        }
      </div>
    </div>
  `;
}

// ===== Pin Overlay =====

function PinOverlay({ comments, elements, activeCommentId, showResolved, onPinClick, onPinPositions }) {
  const [positions, setPositions] = useState([]);
  const rafRef = useRef(null);

  const calcPositions = useCallback(() => {
    const pins = [];
    // Group comments by targetKey
    const byTarget = new Map();
    for (const c of comments) {
      if (!showResolved && c.resolved) continue;
      if (!byTarget.has(c.targetKey)) byTarget.set(c.targetKey, []);
      byTarget.get(c.targetKey).push(c);
    }

    let pinNumber = 1;
    for (const [targetKey, targetComments] of byTarget) {
      const el = elements.get(targetKey);
      if (!el || !el.isConnected) {
        // Element not found — assign number but skip positioning
        for (const c of targetComments) {
          c._pinNumber = pinNumber++;
          c._missing = true;
        }
        continue;
      }

      const rect = el.getBoundingClientRect();
      let offsetY = 0;

      for (const c of targetComments) {
        c._pinNumber = pinNumber++;
        c._missing = false;
        pins.push({
          id: c.id,
          number: c._pinNumber,
          resolved: c.resolved,
          x: rect.right + 4,
          y: rect.top + 12 + offsetY,
        });
        offsetY += 30; // Stack vertically
      }
    }
    setPositions(pins);

    // Report pin positions to parent
    if (onPinPositions) {
      const posMap = new Map();
      for (const p of pins) {
        posMap.set(p.id, { x: p.x, y: p.y });
      }
      onPinPositions(posMap);
    }
  }, [comments, elements, showResolved]);

  useEffect(() => {
    calcPositions();

    const onScrollResize = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(calcPositions);
    };

    window.addEventListener('scroll', onScrollResize, { passive: true });
    window.addEventListener('resize', onScrollResize, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScrollResize);
      window.removeEventListener('resize', onScrollResize);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [calcPositions]);

  return html`
    <div class="lc-pin-overlay">
      ${positions.map((p) => html`
        <div
          key=${p.id}
          class="lc-pin ${p.id === activeCommentId ? 'active' : ''} ${p.resolved ? 'resolved' : ''}"
          style="left:${p.x}px;top:${p.y}px;"
          onClick=${(e) => { e.stopPropagation(); onPinClick(p.id); }}
        >${p.number}</div>
      `)}
    </div>
  `;
}

// ===== Comment Popover =====

function CommentPopover({ targetKey, position, onPost, onCancel, sidebarOpen }) {
  const [text, setText] = useState('');
  const textareaRef = useRef(null);

  useEffect(() => {
    // Focus textarea on mount
    setTimeout(() => textareaRef.current?.focus(), 50);
  }, []);

  const handlePost = () => {
    if (text.trim()) {
      onPost(text.trim());
    }
  };

  const handleKeyDown = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handlePost();
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  };

  // Smart positioning: keep within viewport, avoid sidebar if open
  const style = {};
  const availableRight = sidebarOpen ? window.innerWidth - 320 : window.innerWidth;
  if (position.x + 310 > availableRight) {
    style.right = `${window.innerWidth - position.x + 10}px`;
  } else {
    style.left = `${position.x + 10}px`;
  }
  if (position.y + 220 > window.innerHeight) {
    style.bottom = `${window.innerHeight - position.y + 10}px`;
  } else {
    style.top = `${position.y + 10}px`;
  }

  return html`
    <div class="lc-comment-popover" style=${style} onClick=${(e) => e.stopPropagation()}>
      <div class="lc-comment-popover-target">${targetKey}</div>
      <textarea
        ref=${textareaRef}
        placeholder="Add a comment..."
        value=${text}
        onInput=${(e) => setText(e.target.value)}
        onKeyDown=${handleKeyDown}
      ></textarea>
      <div class="lc-comment-popover-actions">
        <button class="lc-comment-popover-cancel" onClick=${onCancel}>Cancel</button>
        <button
          class="lc-comment-popover-post"
          onClick=${handlePost}
          disabled=${!text.trim()}
        >Post</button>
      </div>
    </div>
  `;
}

// ===== Highlight Overlay =====

function HighlightOverlay({ targetRect, flash }) {
  if (!targetRect) return null;

  const style = {
    left: `${targetRect.left - 4}px`,
    top: `${targetRect.top - 4}px`,
    width: `${targetRect.width + 8}px`,
    height: `${targetRect.height + 8}px`,
  };

  return html`
    <div class="lc-pin-overlay">
      <div class="lc-highlight-rect ${flash ? 'flash' : ''}" style=${style}></div>
    </div>
  `;
}

// ===== Connector SVG =====

function ConnectorSVG({ pinPos, cardPos }) {
  if (!pinPos || !cardPos) return null;

  return html`
    <svg class="lc-connector-svg" width="100%" height="100%">
      <line
        x1=${pinPos.x}
        y1=${pinPos.y}
        x2=${cardPos.x}
        y2=${cardPos.y}
        stroke="var(--lc-accent)"
        stroke-width="1.5"
        stroke-dasharray="4 3"
        opacity="0.5"
      />
    </svg>
  `;
}

// ===== Inline Comment Card =====

function InlineCommentCard({ comment, pinPos, onClose, onResolve, onReply, onPositionChange }) {
  const [cardPos, setCardPos] = useState(() => {
    // Initial position: to the right and slightly above the pin
    const x = Math.min(pinPos.x + 40, window.innerWidth - 320);
    const y = Math.max(20, Math.min(pinPos.y - 20, window.innerHeight - 400));
    return { x, y };
  });
  const [isDragging, setIsDragging] = useState(false);
  const [showReplyInput, setShowReplyInput] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const headerRef = useRef(null);

  // Notify parent of position for SVG connector
  useEffect(() => {
    if (onPositionChange) onPositionChange(cardPos);
  }, [cardPos]);

  // Reset position when comment changes
  useEffect(() => {
    const x = Math.min(pinPos.x + 40, window.innerWidth - 320);
    const y = Math.max(20, Math.min(pinPos.y - 20, window.innerHeight - 400));
    setCardPos({ x, y });
    setShowReplyInput(false);
  }, [comment.id]);

  // Drag handlers
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e) => {
      const newX = e.clientX - dragOffset.current.x;
      const newY = e.clientY - dragOffset.current.y;
      setCardPos({ x: newX, y: newY });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  const handleMouseDown = (e) => {
    e.preventDefault();
    dragOffset.current = {
      x: e.clientX - cardPos.x,
      y: e.clientY - cardPos.y,
    };
    setIsDragging(true);
  };

  const handleReply = (text) => {
    onReply(text);
    setShowReplyInput(false);
  };

  const closeIcon = html`<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 4l8 8M12 4l-8 8"/></svg>`;

  return html`
    <div
      class="lc-inline-card"
      style="left:${cardPos.x}px;top:${cardPos.y}px;"
      onClick=${(e) => e.stopPropagation()}
    >
      <div
        ref=${headerRef}
        class="lc-inline-card-header ${isDragging ? 'dragging' : ''}"
        onMouseDown=${handleMouseDown}
      >
        <span class="lc-inline-card-drag-handle">⠿</span>
        <span class="lc-inline-card-author">${comment.author}</span>
        <span class="lc-inline-card-time">${timeAgo(comment.createdAt)}</span>
        <button class="lc-inline-card-close" onClick=${(e) => { e.stopPropagation(); onClose(); }}>
          ${closeIcon}
        </button>
      </div>
      <div class="lc-inline-card-body">
        <div class="lc-comment-card-target">${comment.targetKey}</div>
        <div class="lc-comment-card-text">${comment.text}</div>
        <div class="lc-comment-card-actions">
          ${comment.resolved
            ? html`<button class="lc-comment-action-btn unresolve" onClick=${() => onResolve(false)}>Unresolve</button>`
            : html`<button class="lc-comment-action-btn resolve" onClick=${() => onResolve(true)}>Resolve</button>`
          }
        </div>
        ${comment.replies.length > 0 && html`
          <div class="lc-comment-replies" style="margin-top:8px;border-radius:var(--lc-radius);overflow:hidden;">
            ${comment.replies.map((r) => html`<${ReplyCard} key=${r.id} reply=${r} />`)}
          </div>
        `}
        ${showReplyInput
          ? html`<div style="margin-top:8px;"><${ReplyInput} onSubmit=${handleReply} /></div>`
          : html`
            <div class="lc-comment-card-actions" style="padding-top:4px;">
              <button
                class="lc-comment-action-btn"
                onClick=${() => setShowReplyInput(true)}
              >Reply</button>
            </div>
          `
        }
      </div>
    </div>
  `;
}

// ===== Author Name Prompt (reuses editor pattern) =====

function CommentNamePrompt({ onSubmit }) {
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
        <h3>Welcome to Comment Mode</h3>
        <p>Enter your name so others know who's commenting.</p>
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
            Start Commenting
          </button>
        </form>
      </div>
    </div>
  `;
}

// ===== Main Comment Mode App =====

function CommentApp({ elements, db, experienceId, authorName, onAuthorSet, onCommentsChange, sidebarOpen, onToggleSidebar }) {
  const [comments, setComments] = useState([]);
  const [activeCommentId, setActiveCommentId] = useState(null);
  const [expandedCommentId, setExpandedCommentId] = useState(null);
  const [showResolved, setShowResolved] = useState(false);
  const [popover, setPopover] = useState(null); // { targetKey, position }
  const [hoverRect, setHoverRect] = useState(null);
  const [flashRect, setFlashRect] = useState(null);
  const [pinPositions, setPinPositions] = useState(new Map());
  const [cardPosition, setCardPosition] = useState(null); // current card pos for SVG

  const unsubRef = useRef(null);
  const listenersRef = useRef([]);

  const firebaseConnected = !!db;

  // Sync comments to parent whenever they change
  useEffect(() => {
    if (onCommentsChange) onCommentsChange(comments);
  }, [comments]);

  // Subscribe to comments
  useEffect(() => {
    if (db && experienceId) {
      subscribeToComments(db, experienceId, (data) => {
        setComments(data);
      }).then((unsub) => {
        unsubRef.current = unsub;
      });
    }
    return () => {
      if (unsubRef.current) unsubRef.current();
    };
  }, [db, experienceId]);

  // Setup host page listeners for data-lc elements
  useEffect(() => {
    if (!authorName) return;

    const cleanup = [];

    const allElements = document.querySelectorAll('[data-lc]');
    allElements.forEach((el) => {
      // Crosshair cursor
      const prevCursor = el.style.cursor;
      el.style.cursor = 'crosshair';
      cleanup.push(() => { el.style.cursor = prevCursor; });

      const handleMouseEnter = () => {
        const rect = el.getBoundingClientRect();
        setHoverRect({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
      };

      const handleMouseLeave = () => {
        setHoverRect(null);
      };

      const handleClick = (e) => {
        e.preventDefault();
        e.stopPropagation();

        // Find the data-lc key for this element
        let targetKey = el.getAttribute('data-lc');
        // If inside a group, build full key
        const groupContainer = el.closest('[data-lc-group]');
        if (groupContainer) {
          const itemEl = el.closest('[data-lc-item]');
          if (itemEl) {
            const groupKey = groupContainer.getAttribute('data-lc-group');
            const index = itemEl.getAttribute('data-lc-item');
            targetKey = `${groupKey}.${index}.${targetKey}`;
          }
        }

        setPopover({
          targetKey,
          position: { x: e.clientX, y: e.clientY },
        });
        setHoverRect(null);
      };

      el.addEventListener('mouseenter', handleMouseEnter);
      el.addEventListener('mouseleave', handleMouseLeave);
      el.addEventListener('click', handleClick);

      cleanup.push(() => {
        el.removeEventListener('mouseenter', handleMouseEnter);
        el.removeEventListener('mouseleave', handleMouseLeave);
        el.removeEventListener('click', handleClick);
      });
    });

    listenersRef.current = cleanup;

    return () => {
      for (const fn of cleanup) fn();
      listenersRef.current = [];
    };
  }, [authorName]);

  // Close popover on escape (global)
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape' && popover) {
        setPopover(null);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [popover]);

  // Click outside popover to close
  useEffect(() => {
    if (!popover) return;
    const handler = () => setPopover(null);
    // Delay to avoid immediate close from the same click
    const timer = setTimeout(() => {
      document.addEventListener('click', handler);
    }, 100);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('click', handler);
    };
  }, [popover]);

  const handlePostComment = async (text) => {
    if (!popover) return;
    const commentData = {
      targetKey: popover.targetKey,
      text,
      author: authorName,
    };

    if (db && experienceId) {
      await saveComment(db, experienceId, commentData);
    } else {
      // In-memory fallback
      const id = generateId('c');
      setComments((prev) => [
        ...prev,
        { id, ...commentData, createdAt: Date.now(), resolved: false, replies: [] },
      ]);
    }

    setPopover(null);
  };

  const handleResolve = async (commentId, resolved) => {
    if (db && experienceId) {
      await toggleResolved(db, experienceId, commentId, resolved);
    } else {
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, resolved } : c))
      );
    }
  };

  const handleReply = async (commentId, text) => {
    const replyData = { text, author: authorName };
    if (db && experienceId) {
      await saveReply(db, experienceId, commentId, replyData);
    } else {
      const id = generateId('r');
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? { ...c, replies: [...c.replies, { id, ...replyData, createdAt: Date.now() }] }
            : c
        )
      );
    }
  };

  const handleSelectComment = (comment) => {
    setActiveCommentId(comment.id);
    setExpandedCommentId(comment.id);
    // Scroll page to target element
    const el = elements.get(comment.targetKey);
    if (el && el.isConnected) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      // Flash highlight
      const rect = el.getBoundingClientRect();
      setFlashRect({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
      setTimeout(() => setFlashRect(null), 1000);
    }
  };

  const handlePinClick = (commentId) => {
    setActiveCommentId(commentId);
    // Toggle inline card — clicking same pin closes, different pin switches
    setExpandedCommentId((prev) => prev === commentId ? null : commentId);
  };

  const handleCloseInlineCard = () => {
    setExpandedCommentId(null);
    setCardPosition(null);
  };

  const handleCardPositionChange = (pos) => {
    setCardPosition(pos);
  };

  const handlePinPositions = useCallback((posMap) => {
    setPinPositions(posMap);
    // Auto-close inline card if its pin scrolled out of viewport
    if (expandedCommentId) {
      const pinPos = posMap.get(expandedCommentId);
      if (!pinPos || pinPos.y < 0 || pinPos.y > window.innerHeight || pinPos.x < 0 || pinPos.x > window.innerWidth) {
        setExpandedCommentId(null);
        setCardPosition(null);
      }
    }
  }, [expandedCommentId]);

  const handleClickOutside = () => {
    setActiveCommentId(null);
  };

  if (!authorName) {
    return html`<${CommentNamePrompt} onSubmit=${onAuthorSet} />`;
  }

  // Find expanded comment object and its pin position
  const expandedComment = expandedCommentId
    ? comments.find((c) => c.id === expandedCommentId)
    : null;
  const expandedPinPos = expandedCommentId
    ? pinPositions.get(expandedCommentId)
    : null;

  // Compute connector line endpoints
  const connectorPinPos = expandedPinPos || null;
  const connectorCardPos = cardPosition
    ? { x: cardPosition.x, y: cardPosition.y + 60 } // left-edge, vertically centered-ish
    : null;

  return html`
    <${PinOverlay}
      comments=${comments}
      elements=${elements}
      activeCommentId=${activeCommentId}
      showResolved=${showResolved}
      onPinClick=${handlePinClick}
      onPinPositions=${handlePinPositions}
    />
    <${HighlightOverlay} targetRect=${hoverRect} />
    <${HighlightOverlay} targetRect=${flashRect} flash=${true} />
    <${ConnectorSVG}
      pinPos=${connectorPinPos}
      cardPos=${connectorCardPos}
    />
    ${expandedComment && expandedPinPos && html`
      <${InlineCommentCard}
        key=${expandedComment.id}
        comment=${expandedComment}
        pinPos=${expandedPinPos}
        onClose=${handleCloseInlineCard}
        onResolve=${(resolved) => handleResolve(expandedComment.id, resolved)}
        onReply=${(text) => handleReply(expandedComment.id, text)}
        onPositionChange=${handleCardPositionChange}
      />
    `}
    ${popover && html`
      <${CommentPopover}
        targetKey=${popover.targetKey}
        position=${popover.position}
        onPost=${handlePostComment}
        onCancel=${() => setPopover(null)}
        sidebarOpen=${sidebarOpen}
      />
    `}
    ${sidebarOpen && html`
      <${CommentSidebar}
        comments=${comments}
        activeCommentId=${activeCommentId}
        showResolved=${showResolved}
        onToggleResolved=${() => setShowResolved(!showResolved)}
        onSelectComment=${handleSelectComment}
        onResolve=${handleResolve}
        onReply=${handleReply}
        firebaseConnected=${firebaseConnected}
        onClose=${onToggleSidebar}
      />
    `}
  `;
}

// ===== Factory: createCommentMode =====

export function createCommentMode({ shadowRoot, elements, db, experienceId, onCommentsChange, onToggleSidebar }) {
  const container = document.createElement('div');
  container.className = 'lc-comment-layout';
  shadowRoot.appendChild(container);

  let authorName = localStorage.getItem('layercraft_editor_name');
  let sidebarOpen = false;
  const prevPaddingRight = document.body.style.paddingRight;

  function renderApp() {
    render(
      html`<${CommentApp}
        elements=${elements}
        db=${db}
        experienceId=${experienceId}
        authorName=${authorName}
        onCommentsChange=${onCommentsChange}
        sidebarOpen=${sidebarOpen}
        onToggleSidebar=${() => {
          if (onToggleSidebar) onToggleSidebar();
        }}
        onAuthorSet=${(name) => {
          authorName = name;
          log('Comment author set:', name);
          renderApp();
        }}
      />`,
      container
    );
  }

  renderApp();

  return {
    container,
    getAuthorName: () => authorName,
    isSidebarOpen: () => sidebarOpen,
    update(newElements) {
      elements = newElements;
      renderApp();
    },
    toggleSidebar() {
      sidebarOpen = !sidebarOpen;
      // Smooth body padding transition
      document.body.style.transition = 'padding-right 0.35s cubic-bezier(0.16, 1, 0.3, 1)';
      if (sidebarOpen) {
        document.body.style.paddingRight = '320px';
      } else {
        document.body.style.paddingRight = prevPaddingRight;
      }
      renderApp();
    },
    destroy() {
      render(null, container);
      container.remove();
      document.body.style.transition = 'padding-right 0.35s cubic-bezier(0.16, 1, 0.3, 1)';
      document.body.style.paddingRight = prevPaddingRight;
    },
  };
}
