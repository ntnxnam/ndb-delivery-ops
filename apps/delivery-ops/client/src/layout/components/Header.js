import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { useAuth } from '../../auth/hooks/useAuth';
import { LogoutButton } from '../../auth/components/LogoutButton';
import { useNotifications } from '../../shared/services/notificationService';
import { useSelectedRelease } from '../../contexts/SelectedReleaseContext';
import { useTeam } from '../../contexts/TeamContext';
import { syncReleasesToConfig } from '../../release/services/releaseBriefService';
import { TeamSelector } from './TeamSelector';
import TeamJqlPopup from '../../components/AdminPanel/TeamJqlPopup';

export const Header = () => {
  const { user, testConnectionAndRefreshPermissions } = useAuth();
  const { refreshVersionsAndResetDefault } = useSelectedRelease();
  const { selectedTeamId } = useTeam();
  const { success: showSuccess, error: showError } = useNotifications();
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState(null);
  const [teamConfigOpen, setTeamConfigOpen] = useState(false);

  // Test JIRA connection — on success, also re-fetches versions and re-picks
  // the default release using the GA-date logic (clears stale localStorage).
  const testConnection = async () => {
    setTestingConnection(true);
    setConnectionStatus(null);

    try {
      const result = await testConnectionAndRefreshPermissions();
      
      if (result.success) {
        setConnectionStatus({
          success: true,
          message: result.message + (result.permissionsRefreshed ? ' • Permissions refreshed' : '')
        });
        showSuccess(result.permissionsRefreshed ? 'JIRA connection successful • Permissions updated' : 'JIRA connection successful');
        // Re-fetch versions and reset the default release to the nearest GA date.
        refreshVersionsAndResetDefault().catch(() => {});
        // Non-blocking: sync any JIRA versions not yet in runtime config
        try {
          const jiraToken = localStorage.getItem('jiraToken') || '';
          const username = localStorage.getItem('username') || localStorage.getItem('userEmail') || '';
          syncReleasesToConfig({ teamId: selectedTeamId || undefined, jiraToken, username })
            .then((r) => {
              if (r?.created?.length) {
                showSuccess(`Synced ${r.created.length} new release(s): ${r.created.join(', ')}`);
                window.dispatchEvent(new CustomEvent('releaseConfigSynced', { detail: r }));
              }
            })
            .catch(() => {});
        } catch (_) {}
      } else {
        throw new Error(result.message || 'Connection test failed');
      }
    } catch (error) {
      const errorMessage = error.message || 'Connection test failed';
      setConnectionStatus({
        success: false,
        message: errorMessage
      });
      showError(errorMessage);
    } finally {
      setTestingConnection(false);
      
      // Clear status after 5 seconds
      setTimeout(() => setConnectionStatus(null), 5000);
    }
  };

  return (
    <header className="app-header">
      <div className="header-content">
        <div className="header-left">
          <h1 className="app-title">Nutanix Lighthouse</h1>
        </div>

        <div className="header-center">
          <TeamSelector variant="page" id="header-team-select" />
        </div>

        <div className="header-right">
          {user && (
            <div className="user-info">
              <span className="user-label">Logged in as:</span>
              <strong className="username">{user.username}</strong>
            </div>
          )}

          <div className="header-actions">
            <button type="button" onClick={() => setTeamConfigOpen(true)} style={{ background: '#fff', color: '#343a40', border: '1px solid #dee2e6', padding: '6px 10px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px', fontWeight: 600 }} title="Team Config — Text + JQL per team">⚙ Team Config</button>
            <a href="/docs/" target="_blank" rel="noopener noreferrer" className="docs-link" title="Open Lighthouse documentation"><BookOpen size={14} strokeWidth={2} aria-hidden="true" /> Lighthouse Documentation</a>
            <button
              type="button"
              onClick={testConnection}
              disabled={testingConnection}
              className="test-connection-button"
              title="Test JIRA connection and token validity"
            >
              {testingConnection ? 'Testing...' : 'Test Connection'}
            </button>

            {connectionStatus && (
              <div className={`connection-status ${connectionStatus.success ? 'success' : 'error'}`}>
                {connectionStatus.message}
              </div>
            )}

            <LogoutButton className="logout-button" />
          </div>
        </div>
      </div>

      <style>{`
        .app-header {
          background: #343a40;
          color: white;
          padding: 16px 24px;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
        }

        .header-content {
          display: flex;
          align-items: center;
          justify-content: space-between;
          max-width: 1200px;
          margin: 0 auto;
          gap: 24px;
        }

        .header-left {
          flex-shrink: 0;
        }

        .app-title {
          margin: 0;
          font-size: 20px;
          font-weight: 600;
          color: white;
        }

        .header-center {
          flex: 1;
          display: flex;
          justify-content: center;
        }

        .team-selector {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .team-selector label {
          color: #ccc;
          font-size: 14px;
          white-space: nowrap;
        }

        .team-select {
          padding: 4px 8px;
          border-radius: 4px;
          border: 1px solid #6c757d;
          background: white;
          color: #333;
          font-size: 14px;
          min-width: 120px;
        }

        .team-select:focus {
          outline: none;
          border-color: #007bff;
          box-shadow: 0 0 0 2px rgba(0, 123, 255, 0.25);
        }

        .team-select:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .team-select.transitioning {
          background-color: #f8f9fa;
        }

        .transition-indicator {
          margin-left: 8px;
          font-size: 12px;
          animation: pulse 1.5s ease-in-out infinite;
        }

        .teams-loading {
          color: #ccc;
          font-size: 14px;
          font-style: italic;
        }

        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }

        .header-right {
          display: flex;
          align-items: center;
          gap: 16px;
          flex-shrink: 0;
        }

        .user-info {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 14px;
        }

        .user-label {
          color: #ccc;
        }

        .username {
          color: white;
        }

        .header-actions {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .test-connection-button {
          background: #007bff;
          color: white;
          border: none;
          padding: 6px 12px;
          border-radius: 4px;
          cursor: pointer;
          font-size: 12px;
          font-weight: 500;
          white-space: nowrap;
          transition: background-color 0.2s;
        }

        .test-connection-button:hover:not(:disabled) {
          background: #0056b3;
        }

        .test-connection-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .docs-link {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          color: #e9ecef;
          font-size: 13px;
          text-decoration: none;
          padding: 6px 10px;
          border: 1px solid #6c757d;
          border-radius: 4px;
        }
        .docs-link:hover { background: rgba(255,255,255,0.1); color: #fff; }

        .connection-status {
          padding: 4px 8px;
          border-radius: 4px;
          font-size: 11px;
          font-weight: 500;
          white-space: nowrap;
          max-width: 200px;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .connection-status.success {
          background: #d4edda;
          color: #155724;
        }

        .connection-status.error {
          background: #f8d7da;
          color: #721c24;
        }

        .logout-button {
          background: #dc3545;
          color: white;
          border: none;
          padding: 6px 12px;
          border-radius: 4px;
          cursor: pointer;
          font-size: 12px;
          font-weight: 500;
          transition: background-color 0.2s;
        }

        .logout-button:hover {
          background: #c82333;
        }

        @media (max-width: 768px) {
          .header-content {
            flex-direction: column;
            gap: 12px;
            align-items: stretch;
          }

          .header-center {
            order: 3;
          }

          .header-right {
            justify-content: space-between;
          }

          .user-info {
            flex: 1;
          }
        }

        @media (max-width: 576px) {
          .app-header {
            padding: 12px 16px;
          }

          .app-title {
            font-size: 18px;
          }

          .header-actions {
            flex-direction: column;
            align-items: stretch;
            gap: 8px;
          }

          .test-connection-button,
          .logout-button {
            width: 100%;
          }

          .connection-status {
            max-width: none;
          }
        }
      `}</style>
      {teamConfigOpen && <TeamJqlPopup open={teamConfigOpen} onClose={() => setTeamConfigOpen(false)} />}
    </header>
  );
};