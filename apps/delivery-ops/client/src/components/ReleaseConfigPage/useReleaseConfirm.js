import { useState } from 'react';

export function useReleaseConfirm({ loadConfigs, notifySuccess, notifyError }) {
  const [releaseConfirm, setReleaseConfirm] = useState(null);
  const [releasing, setReleasing] = useState(false);

  async function openReleasePreview(version) {
    setReleaseConfirm({ version, preview: null, loading: true });
    try {
      const res = await fetch(`/api/config/releases/${encodeURIComponent(version)}/release-preview`, { headers: { 'X-Username': localStorage.getItem('username') || '' } });
      const data = await res.json();
      setReleaseConfirm({ version, preview: data, loading: false });
    } catch (e) {
      setReleaseConfirm({ version, preview: { error: e.message }, loading: false });
    }
  }

  async function confirmMarkReleased() {
    if (!releaseConfirm) return;
    const version = releaseConfirm.version;
    setReleasing(true);
    try {
      const res = await fetch(`/api/config/releases/${encodeURIComponent(version)}/mark-released`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Username': localStorage.getItem('username') || '' }, body: JSON.stringify({}) });
      const data = await res.json();
      if (!res.ok) throw new Error(String(data.error || 'Failed').split('\n')[0].slice(0, 300));
      setReleaseConfirm(null);
      await loadConfigs();
      const moved = data.tickets?.moved ?? 0;
      const draft = data.announcementDraft;
      let hint = '';
      if (draft?.skipped) hint = ' Use Announce to send release notes.';
      else if (draft?.error) hint = ` Announcement: ${String(draft.error).split('\n')[0].slice(0, 120)}`;
      notifySuccess(`${version} marked as Released — moved ${moved} open tickets to master.${hint}`);
    } catch (e) {
      const msg = String(e.message).split('\n')[0].slice(0, 300);
      notifyError('Mark released failed: ' + msg);
    } finally { setReleasing(false); }
  }

  return { releaseConfirm, setReleaseConfirm, releasing, openReleasePreview, confirmMarkReleased };
}
