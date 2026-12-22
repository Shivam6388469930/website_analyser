import React from 'react';
import { Link } from 'react-router-dom';
import ScoreGauge from './ScoreGauge';

const AnalysisResults = ({ result }) => {
  if (!result) return null;

  const scores = result.scores || {
    overall: 0,
    seo: 0,
    security: 0,
    performance: 0,
    accessibility: 0,
    grade: '-'
  };

  const issues = result.issues || [];
  const criticalCount = issues.filter((i) => i.type === 'critical').length;
  const warningCount = issues.filter((i) => i.type === 'warning').length;
  const infoCount = issues.filter((i) => i.type === 'info').length;

  return (
    <div style={{ marginTop: 28, display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header Summary */}
      <div className="card" style={{ padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            {result.favicon && (
              <img
                src={result.favicon}
                alt=""
                style={{ width: 40, height: 40, borderRadius: 10, border: '1px solid var(--border)', background: '#fff', objectFit: 'contain' }}
                onError={(e) => { e.target.style.display = 'none'; }}
              />
            )}
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', marginBottom: 2 }}>
                {result.title || 'Untitled Page'}
              </h2>
              <a
                href={result.finalUrl || result.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mono"
                style={{ fontSize: '0.84rem', color: 'var(--brand)', wordBreak: 'break-all' }}
              >
                {result.finalUrl || result.url}
              </a>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="badge badge-success">HTTP {result.statusCode}</span>
            <span className="badge badge-info">{result.responseTime}ms</span>
            <span className={`badge ${result.security?.hasSSL ? 'badge-success' : 'badge-danger'}`}>
              {result.security?.hasSSL ? '🔒 SSL Valid' : '⚠ No SSL'}
            </span>
          </div>
        </div>

        {/* Score Gauges */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            gap: 20,
            padding: '20px 12px',
            background: '#f8fafc',
            borderRadius: 12,
            border: '1px solid var(--border)'
          }}
        >
          <ScoreGauge score={scores.overall} label="Overall Health" subtitle={`Grade ${scores.grade}`} size={108} strokeWidth={9} />
          <ScoreGauge score={scores.seo} label="SEO" size={88} strokeWidth={7} />
          <ScoreGauge score={scores.security} label="Security" size={88} strokeWidth={7} />
          <ScoreGauge score={scores.performance} label="Performance" size={88} strokeWidth={7} />
          <ScoreGauge score={scores.accessibility} label="Accessibility" size={88} strokeWidth={7} />
        </div>

        {/* Quick Stats */}
        <div className="grid-4" style={{ marginTop: 18 }}>
          <div style={{ padding: 14, background: '#fff', border: '1px solid var(--border)', borderRadius: 10 }}>
            <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Payload Size</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 2 }}>{result.performance?.htmlSizeKB || 0} KB</div>
          </div>
          <div style={{ padding: 14, background: '#fff', border: '1px solid var(--border)', borderRadius: 10 }}>
            <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Images / Alt Coverage</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 2 }}>
              {result.imageDetails?.total || 0} <span style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 500 }}>({result.imageDetails?.altCoveragePercent ?? 100}%)</span>
            </div>
          </div>
          <div style={{ padding: 14, background: '#fff', border: '1px solid var(--border)', borderRadius: 10 }}>
            <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Word Count</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 2 }}>
              {result.seo?.wordCount || 0} <span style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 500 }}>({result.seo?.readingTimeMinutes || 1}m read)</span>
            </div>
          </div>
          <div style={{ padding: 14, background: '#fff', border: '1px solid var(--border)', borderRadius: 10 }}>
            <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Issues Found</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 5, flexWrap: 'wrap' }}>
              {criticalCount > 0 && <span className="badge badge-danger">{criticalCount} Critical</span>}
              {warningCount > 0 && <span className="badge badge-warning">{warningCount} Warn</span>}
              {infoCount > 0 && <span className="badge badge-info">{infoCount} Info</span>}
              {issues.length === 0 && <span className="badge badge-success">Clean!</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Top Issues */}
      {issues.length > 0 && (
        <div className="card" style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Top Priority Fixes</h3>
            <span style={{ fontSize: '0.82rem', color: '#64748b' }}>Showing top {Math.min(5, issues.length)} of {issues.length}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {issues.slice(0, 5).map((issue, idx) => (
              <div
                key={idx}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  borderLeft: `4px solid ${issue.type === 'critical' ? '#dc2626' : issue.type === 'warning' ? '#d97706' : '#0284c7'}`,
                  background: '#fafbfc'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                  <strong style={{ fontSize: '0.92rem' }}>{issue.title || issue.message}</strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <span className="badge badge-neutral">{issue.category}</span>
                    <span className={`badge ${issue.type === 'critical' ? 'badge-danger' : issue.type === 'warning' ? 'badge-warning' : 'badge-info'}`}>
                      {issue.type}
                    </span>
                  </div>
                </div>
                {issue.recommendation && (
                  <p style={{ fontSize: '0.84rem', color: '#475569' }}>
                    <strong>Fix:</strong> {issue.recommendation}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action Bar */}
      <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
        {result._id && (
          <Link to={`/analysis/${result._id}`} className="btn btn-primary btn-lg">
            Open Full Audit Report →
          </Link>
        )}
        <Link to="/my-analyses" className="btn btn-secondary btn-lg">
          View Saved Reports
        </Link>
      </div>
    </div>
  );
};

export default AnalysisResults;
