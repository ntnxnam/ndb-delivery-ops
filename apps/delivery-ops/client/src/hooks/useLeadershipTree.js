/**
 * Draft leadership tree for Edit Team: resolve JIRA handles and save org.
 */
import { useState, useCallback, useEffect } from 'react';
import { authenticatedPost } from '../utils/api';
import { adminAuth, adminErrorMessage } from './useTeamAdmin';
import { useTeamOrg } from './useTeamOrg';

let _seq = 0;
function nextId(prefix) {
  _seq += 1;
  return `${prefix}-${Date.now()}-${_seq}`;
}

function emptyPerson(overrides = {}) {
  return {
    id: nextId('person'),
    name: '',
    jiraHandle: '',
    email: '',
    orgDl: '',
    responsibility: '',
    title: 'other',
    ic: false,
    orgDlStatus: null,
    ...overrides,
  };
}

function seedTree() {
  const head = emptyPerson({ title: 'svp', responsibility: 'Head of department' });
  const dev = emptyPerson({ title: 'dev_leader', responsibility: 'Dev leadership' });
  const qa = emptyPerson({ title: 'qa_leader', responsibility: 'QA leadership' });
  const pm = emptyPerson({ title: 'pm_leader', responsibility: 'PM leadership' });
  return {
    people: [head, dev, qa, pm],
    links: [
      { id: nextId('link'), parentType: 'person', parentId: head.id, childType: 'person', childId: dev.id, dotted: false },
      { id: nextId('link'), parentType: 'person', parentId: dev.id, childType: 'person', childId: qa.id, dotted: true },
      { id: nextId('link'), parentType: 'person', parentId: head.id, childType: 'person', childId: pm.id, dotted: false },
    ],
    depth: 2,
  };
}

function fromOrg(org) {
  if (!org?.people?.length) return seedTree();
  return {
    people: org.people.map((p) => ({
      id: p.id,
      name: p.name || '',
      jiraHandle: p.jiraHandle || '',
      email: p.email || '',
      orgDl: p.orgDl || '',
      responsibility: p.responsibility || '',
      title: p.title || 'other',
      ic: Boolean(p.ic),
      orgDlStatus: null,
    })),
    links: (org.links || []).filter((l) => l.parentType === 'person' && l.childType === 'person'),
    depth: 2,
  };
}

export function useLeadershipTree(teamId) {
  const { org, loadOrg, saveOrg } = useTeamOrg();
  const [draft, setDraft] = useState(() => seedTree());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [resolvingId, setResolvingId] = useState(null);
  const [saveMsg, setSaveMsg] = useState('');

  useEffect(() => {
    if (!teamId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    loadOrg(teamId).then((loaded) => {
      if (cancelled) return;
      setDraft(fromOrg(loaded));
      setLoading(false);
    }).catch((err) => {
      if (cancelled) return;
      setDraft(seedTree());
      setError(adminErrorMessage(err, 'Failed to load org'));
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [teamId, loadOrg]);

  const updatePerson = useCallback((id, patch) => {
    setDraft((prev) => ({
      ...prev,
      people: prev.people.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  }, []);

  const setLinkDotted = useCallback((childId, dotted) => {
    setDraft((prev) => ({
      ...prev,
      links: prev.links.map((l) => (l.childId === childId ? { ...l, dotted: Boolean(dotted) } : l)),
    }));
  }, []);

  const setDepth = useCallback((depth) => {
    setDraft((prev) => ({ ...prev, depth: Math.min(3, Math.max(1, Number(depth) || 1)) }));
  }, []);

  const resolvePerson = useCallback(async (personId) => {
    const person = draft.people.find((p) => p.id === personId);
    if (!person?.jiraHandle?.trim()) {
      setError('Enter a JIRA handle before validating');
      return null;
    }
    setResolvingId(personId);
    setError('');
    try {
      const res = await authenticatedPost(
        '/api/admin/resolve-person',
        { jiraHandle: person.jiraHandle.trim(), ic: Boolean(person.ic), teamId },
        adminAuth()
      );
      const resolved = res.data?.person;
      if (!resolved) throw new Error('Empty resolve response');
      updatePerson(personId, {
        name: resolved.displayName || person.name,
        jiraHandle: resolved.jiraHandle || person.jiraHandle,
        email: resolved.email || '',
        orgDl: person.ic ? '' : (resolved.orgDl || person.orgDl || ''),
        orgDlStatus: resolved.orgDlStatus || null,
      });
      return resolved;
    } catch (err) {
      setError(adminErrorMessage(err, 'Failed to resolve person'));
      return null;
    } finally {
      setResolvingId(null);
    }
  }, [draft.people, teamId, updatePerson]);

  const addChild = useCallback((parentId) => {
    const child = emptyPerson({ responsibility: '' });
    setDraft((prev) => ({
      ...prev,
      people: [...prev.people, child],
      links: [
        ...prev.links,
        {
          id: nextId('link'),
          parentType: 'person',
          parentId,
          childType: 'person',
          childId: child.id,
          dotted: false,
        },
      ],
    }));
  }, []);

  const removePerson = useCallback((personId) => {
    setDraft((prev) => {
      const headId = prev.people[0]?.id;
      if (personId === headId) return prev;
      const drop = new Set([personId]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const l of prev.links) {
          if (drop.has(l.parentId) && !drop.has(l.childId)) {
            drop.add(l.childId);
            changed = true;
          }
        }
      }
      return {
        ...prev,
        people: prev.people.filter((p) => !drop.has(p.id)),
        links: prev.links.filter((l) => !drop.has(l.parentId) && !drop.has(l.childId)),
      };
    });
  }, []);

  const save = useCallback(async () => {
    if (!teamId) return;
    setSaving(true);
    setError('');
    setSaveMsg('');
    try {
      const filled = draft.people.filter((p) => p.jiraHandle.trim());
      if (!filled.length) throw new Error('Add at least one person with a JIRA handle');
      const keep = new Set(filled.map((p) => p.id));
      const people = filled.map(({ orgDlStatus: _s, ...p }) => p);
      const links = draft.links.filter((l) => keep.has(l.parentId) && keep.has(l.childId));
      const existing = org || {};
      await saveOrg(teamId, {
        people,
        links,
        charters: existing.charters || [],
        teamContacts: (existing.teamContacts || []).filter((tc) => keep.has(tc.personId)),
      });
      setSaveMsg('Leadership tree saved');
      setTimeout(() => setSaveMsg(''), 4000);
    } catch (err) {
      setError(err.message || 'Failed to save leadership tree');
    } finally {
      setSaving(false);
    }
  }, [teamId, draft, org, saveOrg]);

  const headId = draft.people[0]?.id || null;

  return {
    draft,
    headId,
    loading,
    saving,
    error,
    saveMsg,
    resolvingId,
    updatePerson,
    setLinkDotted,
    setDepth,
    resolvePerson,
    addChild,
    removePerson,
    save,
  };
}
