import React, { useState, useRef, useEffect, useCallback } from 'react';
import { authenticatedGet } from '../../shared/services/apiService';
import { adminAuth } from '../../hooks/useTeamAdmin';

export default function JiraHandleAutocomplete({ value, onChange, onSelectSuggestion, placeholder, ariaLabel, onBlur: onBlurProp, teamId }) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [queried, setQueried] = useState(false);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const debounceRef = useRef(null);
  const abortRef = useRef(0);

  const close = useCallback(() => {
    setOpen(false);
    setHighlight(-1);
  }, []);

  const select = useCallback(
    (item) => {
      onChange(item.handle);
      if (typeof onSelectSuggestion === 'function') onSelectSuggestion(item);
      close();
      setSuggestions([]);
      setQueried(false);
    },
    [onChange, onSelectSuggestion, close]
  );

  const fetchSuggestions = useCallback(async (q) => {
    const trimmed = String(q || '').trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setOpen(false);
      setQueried(false);
      return;
    }
    const seq = (abortRef.current += 1);
    setLoading(true);
    setQueried(false);
    try {
      const tid = teamId;
      const qp = tid ? `&teamId=${encodeURIComponent(tid)}` : '';
      const res = await authenticatedGet(
        `/api/admin/search-users?query=${encodeURIComponent(trimmed)}${qp}`,
        {},
        adminAuth()
      );
      if (seq !== abortRef.current) return;
      const users = res?.data?.users || res?.data?.data || [];
      // backend returns {success, users}; handle either shape
      const list = Array.isArray(users) ? users : Array.isArray(res?.data) ? res.data : [];
      setSuggestions(list.slice(0, 8));
      setOpen(true);
      setHighlight(-1);
      setQueried(true);
    } catch (_) {
      if (seq !== abortRef.current) return;
      setSuggestions([]);
      setOpen(true);
      setQueried(true);
    } finally {
      if (seq === abortRef.current) setLoading(false);
    }
  }, [teamId]);

  const onInputChange = (e) => {
    const v = e.target.value;
    onChange(v);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (String(v).trim().length < 2) {
      setSuggestions([]);
      setOpen(false);
      setQueried(false);
      setLoading(false);
      return;
    }
    debounceRef.current = setTimeout(() => fetchSuggestions(v), 300);
  };

  const onKeyDown = (e) => {
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => (h + 1) % Math.max(suggestions.length, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => (h <= 0 ? suggestions.length - 1 : h - 1));
    } else if (e.key === 'Enter') {
      if (highlight >= 0 && suggestions[highlight]) {
        e.preventDefault();
        select(suggestions[highlight]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };

  const onBlur = () => {
    setTimeout(() => { close(); if (typeof onBlurProp === 'function') onBlurProp(); }, 150);
  };

  const onFocus = () => {
    if (suggestions.length > 0) setOpen(true);
    else if (String(value || '').trim().length >= 2 && queried) setOpen(true);
  };

  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  useEffect(() => {
    if (highlight < 0 || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-index="${highlight}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [highlight]);

  return (
    <div style={{ position: 'relative' }}>
      <input
        ref={inputRef}
        value={value || ''}
        onChange={onInputChange}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
        onFocus={onFocus}
        placeholder={placeholder}
        aria-label={ariaLabel}
        role="combobox"
        aria-expanded={open && (suggestions.length > 0 || loading || queried)}
        aria-autocomplete="list"
        aria-controls="jira-handle-listbox"
        autoComplete="off"
        style={{ width: '100%', boxSizing: 'border-box', padding: '6px 10px', fontSize: '13px', border: '1px solid #d1d5db', borderRadius: '4px' }}
      />
      {open && (
        <div
          id="jira-handle-listbox"
          role="listbox"
          ref={listRef}
          style={{
            position: 'absolute', left: 0, right: 0, top: '100%', marginTop: '2px',
            background: '#fff', border: '1px solid #d1d5db', borderRadius: '4px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.08)', zIndex: 20,
            maxHeight: '160px', overflowY: 'auto',
          }}
        >
          {loading && <div style={{ padding: '8px 10px', fontSize: '12px', color: '#6b7280' }}>Searching…</div>}
          {!loading && suggestions.length === 0 && queried && (
            <div style={{ padding: '8px 10px', fontSize: '12px', color: '#6b7280' }}>No matches</div>
          )}
          {!loading && suggestions.map((s, idx) => (
            <div
              key={`${s.handle}-${idx}`}
              role="option"
              aria-selected={highlight === idx}
              data-index={idx}
              onMouseDown={(e) => { e.preventDefault(); select(s); }}
              onMouseEnter={() => setHighlight(idx)}
              style={{
                padding: '6px 10px', fontSize: '12px', cursor: 'pointer',
                background: highlight === idx ? '#eff6ff' : '#fff',
                color: s.active === false ? '#9ca3af' : '#111827',
                display: 'flex', justifyContent: 'space-between', gap: '8px',
                borderBottom: idx < suggestions.length - 1 ? '1px solid #f3f4f6' : 'none',
              }}
            >
              <span style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.displayName || s.handle}</span>
              <span style={{ color: '#6b7280', whiteSpace: 'nowrap', flexShrink: 0 }}>{s.handle}{s.active === false ? ' (inactive)' : ''}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
