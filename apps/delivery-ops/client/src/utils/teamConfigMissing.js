export function isTeamConfigMissingError(err) {
  if (!err) return false;
  const code = err.code || err?.response?.data?.code;
  if (code === 'TEAM_CONFIG_MISSING') return true;
  const msg = String(err.message || err.error || (err.response && err.response.data && err.response.data.error) || '');
  return msg.includes('TEAM_CONFIG_MISSING') || msg.includes('has no sprintCalendar') || msg.includes('has no releaseProjects');
}

export function teamConfigMissingMessage(err, fallback) {
  if (!err) return fallback || '';
  const data = err.response?.data || err;
  if (data && data.code === 'TEAM_CONFIG_MISSING' && data.message) return data.message;
  if (data && data.message && data.message.includes('Set ') && data.message.includes(' in Admin')) return data.message;
  const msg = String(data.error || data.message || err.message || '');
  if (msg.includes('TEAM_CONFIG_MISSING')) return msg;
  if (msg.includes('has no sprintCalendar') || msg.includes('has no releaseProjects')) {
    const field = msg.includes('sprintCalendar') ? 'sprintCalendar' : 'releaseProjects.primary';
    return `Set ${field} for team in Admin`;
  }
  return fallback || msg || '';
}


