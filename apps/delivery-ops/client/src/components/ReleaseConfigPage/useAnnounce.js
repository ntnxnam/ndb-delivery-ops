import { useState } from 'react';

export function useAnnounce({ notifySuccess, notifyError }) {
  const [announce, setAnnounce] = useState(null);
  const [announceHtml, setAnnounceHtml] = useState('');
  const [announceSubject, setAnnounceSubject] = useState('');
  const [announceTo, setAnnounceTo] = useState('');

  async function openAnnouncement(version) {
    setAnnounce({ version, loading: true, error: null, html: '', subject: '', to: '' });
    setAnnounceHtml('');
    setAnnounceSubject('');
    setAnnounceTo('');
    try {
      const res = await fetch(`/api/config/releases/${encodeURIComponent(version)}/announcement-preview`, { headers: { 'X-Username': localStorage.getItem('username') || '' } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to preview announcement');
      setAnnounce({ version, loading: false, error: null, ...data });
      setAnnounceHtml(data.html || '');
      setAnnounceSubject(data.subject || '');
      setAnnounceTo(data.to || '');
    } catch (e) {
      setAnnounce({ version, loading: false, error: String(e.message).split('\n')[0].slice(0, 400), html: '' });
    }
  }

  async function sendAnnouncementDraft() {
    if (!announce || !announce.version) return;
    const version = announce.version;
    setAnnounce(prev => prev ? { ...prev, sending: true } : prev);
    try {
      const res = await fetch(`/api/config/releases/${encodeURIComponent(version)}/announcement-send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Username': localStorage.getItem('username') || '' },
        body: JSON.stringify({ html: announceHtml, subject: announceSubject, to: announceTo })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Send failed');
      setAnnounce(null);
      notifySuccess(`Announcement draft sent to ${data.to} — ${data.subject}`);
    } catch (e) {
      notifyError('Send announcement failed: ' + String(e.message).split('\n')[0].slice(0, 400));
    } finally {
      setAnnounce(prev => prev ? { ...prev, sending: false } : prev);
    }
  }

  return {
    announce, setAnnounce,
    announceHtml, setAnnounceHtml,
    announceSubject, setAnnounceSubject,
    announceTo, setAnnounceTo,
    openAnnouncement,
    sendAnnouncementDraft,
  };
}
