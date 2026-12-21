import { getApiBase } from '../../shared/services/apiService';

export const API_BASE = getApiBase();

export const CARD_STYLES = {
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
    gap: '1.25rem',
    marginTop: '1.5rem'
  },
  card: {
    background: 'linear-gradient(145deg, #ffffff 0%, #f8f9fa 100%)',
    borderRadius: '12px',
    boxShadow: '0 4px 14px rgba(0,0,0,0.08)',
    border: '1px solid rgba(0,0,0,0.06)',
    overflow: 'hidden'
  },
  cardHeader: {
    padding: '0.5rem 0.75rem',
    background: 'linear-gradient(180deg, #f1f3f5 0%, #e9ecef 100%)',
    color: '#212529',
    fontSize: '0.8125rem',
    fontWeight: 600,
    letterSpacing: '0.01em',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.5rem',
    borderBottom: '1px solid #dee2e6'
  },
  cardBody: {
    padding: '1rem'
  },
  countBig: {
    fontSize: '2.5rem',
    fontWeight: 700,
    color: '#0d6efd',
    lineHeight: 1.2
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '0.8rem'
  },
  th: {
    textAlign: 'left',
    padding: '0.35rem 0.5rem',
    borderBottom: '1px solid #dee2e6',
    color: '#6c757d',
    fontWeight: 600
  },
  td: {
    padding: '0.4rem 0.5rem',
    borderBottom: '1px solid #f1f3f5'
  },
  keyLink: {
    color: '#0d6efd',
    textDecoration: 'none',
    fontWeight: 500
  },
  loading: {
    color: '#6c757d',
    fontSize: '0.875rem'
  },
  error: {
    color: '#dc3545',
    fontSize: '0.875rem'
  }
};

export const PHASE_LABELS = {
  postRelease: 'Post-release',
  execution: 'During Execution',
  release: 'At Release',
  overall: 'Overall',
};
export const PHASE_ORDER = ['postRelease', 'execution', 'release', 'overall'];
export const PHASE_SUBTITLE = {
  postRelease: 'CFDs / CFIs / OnCalls — did we ship cleanly?',
  execution: 'P0 / P1 / E-W Projects — is the build on track?',
  release: 'Regression / System Test / Pre-Commits — can we ship?',
  overall: 'SLA / CVE / Deferral — are we meeting promises?',
};

export const LIST_PAGE_SIZE = 5;
