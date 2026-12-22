import React, { useState, useEffect, useContext, useMemo } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../utils/api';
import { AuthContext } from '../context/AuthContext';
import { getScoreColor, getScoreBg } from '../components/ScoreGauge';

const MyAnalyses = () => {
  const { user } = useContext(AuthContext);
  const [analyses, setAnalyses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const fetchAnalyses = async () => {
      try {
        const { data } = await api.get('/api/websites?limit=100');
        setAnalyses(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(getErrorMessage(err, 'Failed to fetch your analyses.'));
      } finally {
        setLoading(false);
      }
    };

    if (user) fetchAnalyses();
    else setLoading(false);
  }, [user]);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this audit report? This cannot be undone.')) return;
    try {
      await api.delete(`/api/websites/${id}`);
      setAnalyses((prev) => prev.filter((a) => a._id !== id));
    } catch (err) {
      alert(getErrorMessage(err, 'Failed to delete analysis.'));
    }
  };

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const response = await api.get('/api/websites/export/mine', { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = 'webcheck_pro_analyses.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      alert(getErrorMessage(err, 'Failed to export CSV.'));
    } finally {
      setExporting(false);
    }
  };

  const stats = useMemo(() => {
    if (!analyses.length) return { total: 0, avgScore: 0, avgSeo: 0, avgTime: 0 };
    const scored = analyses.filter((a) => typeof a.scores?.overall === 'number');
    const avgScore = scored.length
      ? Math.round(scored.reduce((s, a) => s + a.scores.overall, 0) / scored.length)
      : 0;
    const avgSeo = scored.length
      ? Math.round(scored.reduce((s, a) => s + (a.scores.seo || 0), 0) / scored.length)
      : 0;
    const avgTime = Math.round(analyses.reduce((s, a) => s + (a.responseTime || 0), 0) / analyses.length);
    return { total: analyses.length, avgScore, avgSeo, avgTime };
  }, [analyses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = q
      ? analyses.filter(
          (a) =>
            (a.url || '').toLowerCase().includes(q) ||
            (a.title || '').toLowerCase().includes(q)
        )
      : [...analyses];

    if (sortBy === 'score-desc') list.sort((a, b) => (b.scores?.overall || 0) - (a.scores?.overall || 0));
    else if (sortBy === 'score-asc') list.sort((a, b) => (a.scores?.overall || 0) - (b.scores?.overall || 0));
    else if (sortBy === 'fastest') list.sort((a, b) => (a.responseTime || 99999) - (b.responseTime || 99999));
    else list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return list;
  }, [analyses, search, sortBy]);

  if (!user) {
    return (
      <div className="container" style={{ paddingTop: 48 }}>
        <div className="alert alert-info" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <span>Please sign in to view your saved audit reports.</span>
          <Link to="/login" className="btn btn-primary btn-sm">Sign in</Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="sp-loader-wrap">
        <div className="sp-spinner" />
        <span>Loading your audit reports...</span>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 48 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: '1.85rem', fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 4 }}>
            My Audit Reports
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.94rem' }}>
            Review past website scans, compare scores, and export results.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {analyses.length > 0 && (
            <button onClick={handleExportCSV} disabled={exporting} className="btn btn-secondary">
              {exporting ? 'Exporting...' : '⬇ Export CSV'}
            </button>
          )}
          <Link to="/analyze" className="btn btn-primary">+ New Audit</Link>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {/* KPI Strip */}
      {analyses.length > 0 && (
        <div className="grid-4" style={{ marginBottom: 24 }}>
          <div className="card">
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>Total Audits</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: 4 }}>{stats.total}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>Avg Health Score</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: 4, color: getScoreColor(stats.avgScore) }}>
              {stats.avgScore}/100
            </div>
          </div>
          <div className="card">
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>Avg SEO Score</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: 4, color: getScoreColor(stats.avgSeo) }}>
              {stats.avgSeo}/100
            </div>
          </div>
          <div className="card">
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>Avg Response Time</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: 4 }}>{stats.avgTime}ms</div>
          </div>
        </div>
      )}

      {/* Search & Sort Bar */}
      {analyses.length > 0 && (
        <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
          <input
            type="text"
            className="input"
            placeholder="Search by domain or page title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: '1 1 260px' }}
          />
          <select
            className="input"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            style={{ width: 'auto', minWidth: 180 }}
          >
            <option value="newest">Sort: Newest first</option>
            <option value="score-desc">Sort: Highest score</option>
            <option value="score-asc">Sort: Lowest score</option>
            <option value="fastest">Sort: Fastest response</option>
          </select>
        </div>
      )}

      {analyses.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '56px 24px' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: 12 }}>🔍</div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: 6 }}>No audits yet</h3>
          <p style={{ color: '#64748b', marginBottom: 20 }}>Run your first website audit to get scores, SEO checks, and security insights.</p>
          <Link to="/analyze" className="btn btn-primary btn-lg">Analyze Your First Website</Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
          No audit reports match &ldquo;{search}&rdquo;.
        </div>
      ) : (
        <div className="grid-3">
          {filtered.map((a) => {
            const score = a.scores?.overall;
            const hasScore = typeof score === 'number';
            return (
              <div key={a._id} className="card card-hover" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    {a.favicon && (
                      <img
                        src={a.favicon}
                        alt=""
                        style={{ width: 28, height: 28, borderRadius: 6, border: '1px solid var(--border)', flexShrink: 0 }}
                        onError={(e) => { e.target.style.display = 'none'; }}
                      />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <h3 style={{ fontSize: '0.98rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {a.title || 'Untitled Page'}
                      </h3>
                      <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--brand)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {a.finalUrl || a.url}
                      </div>
                    </div>
                  </div>
                  {hasScore && (
                    <span
                      style={{
                        background: getScoreBg(score),
                        color: getScoreColor(score),
                        fontWeight: 800,
                        fontSize: '0.88rem',
                        padding: '4px 10px',
                        borderRadius: 8,
                        flexShrink: 0
                      }}
                    >
                      {score}
                    </span>
                  )}
                </div>

                <p style={{ fontSize: '0.84rem', color: '#64748b', lineHeight: 1.5, minHeight: 38 }}>
                  {a.description ? `${a.description.slice(0, 95)}${a.description.length > 95 ? '...' : ''}` : 'No meta description provided.'}
                </p>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="badge badge-neutral">{a.responseTime}ms</span>
                  <span className={`badge ${a.security?.hasSSL ? 'badge-success' : 'badge-danger'}`}>
                    {a.security?.hasSSL ? 'SSL' : 'No SSL'}
                  </span>
                  {a.seo?.hasRobotsTxt && <span className="badge badge-info">robots.txt</span>}
                  {a.seo?.hasSitemap && <span className="badge badge-info">sitemap</span>}
                </div>

                <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                  Audited {new Date(a.createdAt).toLocaleDateString()}
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 4 }}>
                  <Link to={`/analysis/${a._id}`} className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                    View Report →
                  </Link>
                  <button onClick={() => handleDelete(a._id)} className="btn btn-danger btn-sm">
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MyAnalyses;
