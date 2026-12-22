const styles = `
        .rc-page { padding: 20px 24px; }

        .rc-header {
          display: flex; justify-content: space-between; align-items: flex-start;
          margin-bottom: 20px; padding-bottom: 12px; border-bottom: 2px solid #e9ecef;
        }
        .rc-header h1 { margin: 0 0 4px; font-size: 22px; font-weight: 600; color: #222; }
        .rc-header p  { margin: 0; color: #6c757d; font-size: 12px; }

        .rc-loading, .rc-empty { padding: 60px; text-align: center; color: #6c757d; }

        .new-release-bar {
          display: flex; gap: 8px; align-items: center; margin-bottom: 16px;
          padding: 10px 12px; background: #f0f7ff; border: 1px solid #b8d9f8; border-radius: 6px;
        }
        .new-release-input {
          padding: 6px 10px; border: 1px solid #ced4da; border-radius: 4px; font-size: 14px; width: 200px;
        }

        .rc-table-wrap { overflow-x: auto; }
        .rc-table { width: 100%; border-collapse: collapse; font-size: 12px; }
        .rc-table th {
          padding: 8px 12px; background: #f8f9fa; border: 1px solid #dee2e6;
          font-weight: 600; color: #495057; text-align: left;
          font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em;
          white-space: nowrap;
        }
        .rc-table td { padding: 6px 12px; border: 1px solid #dee2e6; vertical-align: top; }
        .rc-table tbody tr:hover { background: #fafafa; }
        .rc-table tbody tr.row-editing { background: #fffbea; }

        .col-version { font-weight: 600; min-width: 90px; white-space: nowrap; display: flex; align-items: center; gap: 6px; }
        .info-btn {
          display: inline-flex; align-items: center; justify-content: center;
          min-width: 22px; min-height: 22px; padding: 0 4px;
          border: 1px solid #ced4da; border-radius: 4px; background: #fff;
          color: #6c757d; font-size: 13px; font-weight: 700; line-height: 1;
          cursor: pointer; transition: all 0.15s;
        }
        .info-btn:hover { border-color: #0d6efd; color: #0d6efd; background: #f0f7ff; }
        .info-btn.has-notes { background: #0d6efd; color: #fff; border-color: #0d6efd; }
        .info-btn.has-notes:hover { background: #0a58ca; }
        .info-meta { margin-bottom: 12px; }
        .info-meta-table { width: 100%; border-collapse: collapse; font-size: 12px; }
        .info-meta-table td { padding: 4px 8px; border: 1px solid #e9ecef; }
        .info-meta-table td:first-child { font-weight: 600; color: #495057; background: #f8f9fa; width: 140px; }
        .info-meta-hint { font-size: 12px; color: #6c757d; font-style: italic; margin: 0 0 8px; }
        .info-jira-link { font-size: 12px; color: #0d6efd; text-decoration: none; }
        .info-jira-link:hover { text-decoration: underline; }
        .info-notes-label { display: block; font-size: 12px; font-weight: 600; color: #495057; margin-bottom: 4px; }
        .col-ga      { background: rgba(40,167,69,0.04); }
        .col-dri     { min-width: 120px; max-width: 180px; }
        .col-actions { min-width: 160px; white-space: nowrap; }
        .date-cell   { min-width: 80px; }
        .dri-input {
          width: 100%; min-width: 110px; padding: 3px 6px;
          border: 1px solid #007bff; border-radius: 3px; font-size: 11px; box-sizing: border-box;
        }
        .dri-text { font-size: 11px; color: #333; word-break: break-word; }

        /* Date stack */
        .date-stack   { display: flex; flex-direction: column; gap: 3px; }
        .date-entry   { display: flex; flex-direction: column; gap: 1px; }

        .date-prev    { color: #adb5bd; font-size: 11px; text-decoration: line-through; }
        .date-reason  { font-size: 10px; font-style: italic; color: #bbb; text-decoration: line-through; }
        .date-current { color: #212529; font-weight: 500; font-size: 12px; }
        .current-reason {
          font-size: 10px; font-style: italic; color: #6c757d;
          text-decoration: none; /* not struck through */
        }
        .date-empty   { color: #dee2e6; }

        /* Quick date entry for empty cells */
        .quick-date-btn {
          background: none; border: 1px dashed #ced4da; border-radius: 3px;
          color: #ced4da; font-size: 11px; width: 20px; height: 18px;
          cursor: pointer; padding: 0; line-height: 1;
          transition: all 0.15s;
        }
        .quick-date-btn:hover { border-color: #007bff; color: #007bff; background: #f0f7ff; }
        .quick-date-input {
          padding: 2px 4px; border: 1px solid #007bff; border-radius: 3px;
          font-size: 10px; width: 108px; color: #333;
        }

        .cell-input {
          padding: 3px 6px; border: 1px solid #007bff; border-radius: 3px;
          font-size: 11px; width: 116px;
        }

        .btn-edit, .btn-delete, .btn-save, .btn-cancel {
          padding: 3px 9px; border: none; border-radius: 3px;
          font-size: 11px; font-weight: 500; cursor: pointer; margin-right: 3px;
        }
        .btn-edit   { background: #e9ecef; color: #495057; }
        .btn-delete { background: #fff0f0; color: #dc3545; }
        .btn-save   { background: #007bff; color: #fff; }
        .btn-cancel { background: #e9ecef; color: #495057; }
        .btn-edit:hover   { background: #dee2e6; }
        .btn-delete:hover { background: #ffd5d5; }
        .btn-save:hover   { background: #0056b3; }
        button:disabled   { opacity: 0.55; cursor: not-allowed; }
        .btn-release { background: #28a745; color: #fff; padding: 3px 9px; border: none; border-radius: 3px; font-size: 11px; font-weight: 600; cursor: pointer; margin-right: 3px; }
        .btn-release:hover { background: #1e7e34; }
        .btn-announce { background: #6f42c1; color: #fff; padding: 3px 9px; border: none; border-radius: 3px; font-size: 11px; font-weight: 600; cursor: pointer; margin-right: 3px; }
        .btn-announce:hover { background: #5a32a3; }
        .released-badge { font-size: 11px; color: #28a745; font-weight: 700; margin-right: 6px; }
        .modal-hint { font-size: 12px; color: #6c757d; margin: 8px 0 0; font-style: italic; }
        .announce-modal { width: 720px; max-width: 96vw; max-height: 90vh; overflow-y: auto; }
        .announce-fields { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; }
        .announce-label { font-size: 12px; font-weight: 600; color: #495057; display: flex; flex-direction: column; gap: 4px; }
        .announce-input { padding: 6px 8px; border: 1px solid #ced4da; border-radius: 4px; font-size: 12px; font-weight: 400; }
        .announce-meta { font-size: 11px; color: #6c757d; margin: 0; }
        .announce-review { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px; }
        @media (max-width: 700px) { .announce-review { grid-template-columns: 1fr; } }
        .announce-pane-title { font-size: 11px; font-weight: 700; color: #495057; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 6px; }
        .announce-preview { border: 1px solid #dee2e6; border-radius: 4px; padding: 12px; max-height: 380px; overflow-y: auto; background: #fff; font-size: 12px; }
        .announce-textarea { width: 100%; min-height: 200px; max-height: 380px; padding: 8px; border: 1px solid #ced4da; border-radius: 4px; font-size: 11px; font-family: monospace; resize: vertical; box-sizing: border-box; }
        .announce-textarea:focus { outline: none; border-color: #6f42c1; box-shadow: 0 0 0 2px rgba(111,66,193,.15); }

        .btn-primary {
          padding: 7px 14px; background: #007bff; color: #fff;
          border: none; border-radius: 4px; font-size: 13px; font-weight: 500; cursor: pointer;
        }
        .btn-primary:hover:not(:disabled) { background: #0056b3; }
        .btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
        .btn-secondary {
          padding: 7px 14px; background: #6c757d; color: #fff;
          border: none; border-radius: 4px; font-size: 13px; font-weight: 500; cursor: pointer;
        }
        .btn-secondary:hover { background: #545b62; }

        .modal-backdrop {
          position: fixed; inset: 0; background: rgba(0,0,0,.45);
          display: flex; align-items: center; justify-content: center; z-index: 1000;
        }
        .modal-box {
          background: #fff; border-radius: 8px; padding: 28px 32px;
          width: 480px; max-width: 95vw; box-shadow: 0 8px 32px rgba(0,0,0,.2);
        }
        .modal-box h3   { margin: 0 0 8px; font-size: 17px; color: #222; }
        .modal-subtitle { font-size: 13px; color: #6c757d; margin: 0 0 8px; }
        .modal-warning  { font-size: 13px; color: #e65100; font-weight: 600; margin: 0 0 12px; }
        .reason-textarea {
          width: 100%; padding: 10px; border: 1px solid #ced4da; border-radius: 4px;
          font-size: 14px; resize: vertical; box-sizing: border-box;
        }
        .reason-textarea:focus { outline: none; border-color: #007bff; box-shadow: 0 0 0 2px rgba(0,123,255,.2); }
        .modal-actions { display: flex; gap: 10px; margin-top: 16px; justify-content: flex-end; }
`;

export default styles;
