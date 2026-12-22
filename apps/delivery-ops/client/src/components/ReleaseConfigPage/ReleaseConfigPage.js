import React, { useState, useEffect, useCallback } from 'react';
import { PageLoading } from '../../shared/components/PageLoading';
import { useNotifications } from '../../shared/services/notificationService';
import { GATE_COLUMNS } from './gateColumns';
import { driListEqual } from './utils';
import InfoNotesModal from './InfoNotesModal';
import ReasonModal from './ReasonModal';
import ReleaseConfigLayout from './ReleaseConfigLayout';
import { ReleaseConfirmModal, AnnounceModal } from './ReleaseModals';
import { useAnnounce } from './useAnnounce';
import { useReleaseConfirm } from './useReleaseConfirm';
import styles from './styles';

const ReleaseConfigPage = () => {
  const [releases, setReleases]         = useState({});
  const [editingRow, setEditingRow]     = useState(null);
  const [pendingEdits, setPendingEdits] = useState({});
  const [showModal, setShowModal]       = useState(null);
  const [infoModal, setInfoModal]       = useState(null);
  const [showNewForm, setShowNewForm]   = useState(false);
  const [newVersion, setNewVersion]     = useState('');
  const [loading, setLoading]           = useState(true);
  const [saving, setSaving]             = useState(false);
  const { success: notifySuccess, error: notifyError } = useNotifications();

  const loadConfigs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/config/release-dates');
      if (!res.ok) throw new Error('Failed to load');
      const data = await res.json();
      setReleases(data.releases || {});
    } catch (e) {
      notifyError('Failed to load: ' + e.message);
    } finally {
      setLoading(false);
    }
  }, [notifyError]);

  useEffect(() => { loadConfigs(); }, [loadConfigs]);

  useEffect(() => {
    const handler = () => loadConfigs();
    window.addEventListener('releaseConfigSynced', handler);
    return () => window.removeEventListener('releaseConfigSynced', handler);
  }, [loadConfigs]);

  const { announce, setAnnounce, announceHtml, setAnnounceHtml, announceSubject, setAnnounceSubject, announceTo, setAnnounceTo, openAnnouncement, sendAnnouncementDraft } = useAnnounce({ notifySuccess, notifyError });
  const { releaseConfirm, setReleaseConfirm, releasing, openReleasePreview, confirmMarkReleased } = useReleaseConfirm({ loadConfigs, notifySuccess, notifyError });

  function startEdit(version) {
    setEditingRow(version);
    setPendingEdits(prev => ({ ...prev, [version]: JSON.parse(JSON.stringify(releases[version] || {})) }));
  }

  function cancelEdit(version) {
    setEditingRow(null);
    setPendingEdits(prev => { const n = { ...prev }; delete n[version]; return n; });
  }

  function updateCell(version, col, value) {
    setPendingEdits(prev => ({
      ...prev,
      [version]: col.setCurrent(prev[version] || JSON.parse(JSON.stringify(releases[version] || {})), value),
    }));
  }

  function detectChangedCols(version) {
    const original = releases[version] || {};
    const edited   = pendingEdits[version] || {};
    return GATE_COLUMNS.filter(col => col.getCurrent(edited) !== col.getCurrent(original));
  }

  function drisChanged(version) {
    const original = releases[version] || {};
    const edited = pendingEdits[version] || {};
    return (
      !driListEqual(original.devDRIs, edited.devDRIs) ||
      !driListEqual(original.qaDRIs, edited.qaDRIs)
    );
  }

  function requestSave(version) {
    const changed = detectChangedCols(version);
    const driOnly = drisChanged(version);
    if (!changed.length && !driOnly) { cancelEdit(version); return; }
    if (!changed.length && driOnly) {
      doSave(version, pendingEdits[version] || releases[version] || {}, '');
      return;
    }
    setShowModal({ version, changedCols: changed });
  }

  function updateDriField(version, field, value) {
    setPendingEdits((prev) => ({
      ...prev,
      [version]: {
        ...(prev[version] || JSON.parse(JSON.stringify(releases[version] || {}))),
        [field]: value,
      },
    }));
  }

  async function confirmSave(reason) {
    const { version, changedCols } = showModal;
    setShowModal(null);
    let cfg = pendingEdits[version] || releases[version] || {};
    for (const col of changedCols) {
      cfg = col.stampReason(cfg, reason);
    }
    await doSave(version, cfg, reason);
  }

  async function doSave(version, cfg, reason) {
    try {
      setSaving(true);
      const body = { version, reason, ...cfg };
      const res = await fetch('/api/config/release-dates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Username': localStorage.getItem('username') || '' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Save failed');
      await loadConfigs();
      cancelEdit(version);
      notifySuccess(`${version} saved.`);
    } catch (e) {
      notifyError('Save failed: ' + e.message);
    } finally {
      setSaving(false);
    }
  }

  async function saveNewRelease() {
    if (!newVersion.trim()) { notifyError('Version is required'); return; }
    await doSave(newVersion.trim(), {}, '');
    setShowNewForm(false);
    setNewVersion('');
  }

  async function handleInfoSave(version, notes) {
    const cfg = releases[version] || {};
    const payload = { ...cfg, notes, version, reason: '' };
    if (cfg._jira) payload._jira = cfg._jira;
    if (cfg.jiraMeta) payload.jiraMeta = cfg.jiraMeta;
    if (cfg._source) payload._source = cfg._source;
    if (cfg._syncedAt) payload._syncedAt = cfg._syncedAt;
    try {
      const res = await fetch('/api/config/release-dates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Username': localStorage.getItem('username') || '' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Save failed');
      await loadConfigs();
      setInfoModal(null);
      notifySuccess(`${version} notes saved.`);
    } catch (e) {
      notifyError('Save failed: ' + e.message);
    }
  }

  async function handleDelete(version) {
    if (!window.confirm(`Delete config for ${version}?`)) return;
    try {
      setSaving(true);
      const res = await fetch(`/api/config/release-dates/${encodeURIComponent(version)}`, {
        method: 'DELETE',
        headers: { 'X-Username': localStorage.getItem('username') || '' },
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Delete failed');
      await loadConfigs();
      notifySuccess(`${version} deleted.`);
    } catch (e) {
      notifyError('Delete failed: ' + e.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <PageLoading message="Loading release config…" />;

  const versions = Object.keys(releases);

  return (
    <div className="rc-page">
      <ReleaseConfigLayout
        releases={releases}
        versions={versions}
        pendingEdits={pendingEdits}
        editingRow={editingRow}
        saving={saving}
        showNewForm={showNewForm}
        newVersion={newVersion}
        setNewVersion={setNewVersion}
        setShowNewForm={setShowNewForm}
        onSaveNewRelease={saveNewRelease}
        onStartEdit={startEdit}
        onCancelEdit={cancelEdit}
        onRequestSave={requestSave}
        onUpdateCell={updateCell}
        onUpdateDriField={updateDriField}
        onOpenInfo={(version, cfg) => setInfoModal({ version, cfg })}
        onOpenReleasePreview={openReleasePreview}
        onOpenAnnouncement={openAnnouncement}
        onDelete={handleDelete}
      />

      {showModal && (
        <ReasonModal
          version={showModal.version}
          changedCols={showModal.changedCols}
          onConfirm={confirmSave}
          onCancel={() => setShowModal(null)}
        />
      )}

      <ReleaseConfirmModal
        releaseConfirm={releaseConfirm}
        releasing={releasing}
        onConfirm={confirmMarkReleased}
        onClose={() => setReleaseConfirm(null)}
      />

      {infoModal && (
        <InfoNotesModal
          version={infoModal.version}
          cfg={releases[infoModal.version] || infoModal.cfg}
          onSave={handleInfoSave}
          onClose={() => setInfoModal(null)}
        />
      )}

      <AnnounceModal
        announce={announce}
        announceHtml={announceHtml}
        announceSubject={announceSubject}
        announceTo={announceTo}
        onChangeHtml={setAnnounceHtml}
        onChangeSubject={setAnnounceSubject}
        onChangeTo={setAnnounceTo}
        onSend={sendAnnouncementDraft}
        onClose={() => setAnnounce(null)}
      />

      <style>{styles}</style>
    </div>
  );
};

export default ReleaseConfigPage;
