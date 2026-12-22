import React, { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api, { getErrorMessage } from '../utils/api';
import { AuthContext } from '../context/AuthContext';
import ScoreGauge from '../components/ScoreGauge';

const TABS = [
  { id: 'overview', label: 'Overview & Fixes' },
  { id: 'seo', label: 'SEO & SERP Preview' },
  { id: 'security', label: 'Security' },
  { id: 'performance', label: 'Performance' },
  { id: 'assets', label: 'Assets & Tech' },
  { id: 'headers', label: 'Raw Headers' }
];

const CheckRow = ({ label, ok, value, okText = 'Passed', failText = 'Missing' }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '11px 0', borderBottom: '1px solid var(--border)' }}>
    <span style={{ fontSize: '0.88rem', fontWeight: 500, color: '#334155' }}>{label}</span>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, textAlign: 'right' }}>
      {value && <span className="mono" style={{ fontSize: '0.8rem', color: '#64748b', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>}
      <span className={`badge ${ok ? 'badge-success' : 'badge-danger'}`}>{ok ? okText : failText}</span>
    </div>
  </div>
);

const AnalysisDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [issueFilter, setIssueFilter] = useState('all');

  useEffect(() => {
    const fetchAnalysis = async () => {
      try {
        const { data } = await api.get(`/api/websites/${id}`);
        setAnalysis(data);
      } catch (err) {
        setError(getErrorMessage(err, 'Failed to load analysis report.'));
      } finally {
        setLoading(false);
      }
    };

    if (user) fetchAnalysis();
    else setLoading(false);
  }, [id, user]);

  const handleExportJSON = async () => {
    try {
      const response = await api.get(`/api/websites/${id}/export`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `webcheck_pro_report_${id}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(getErrorMessage(err, 'Failed to export JSON report.'));
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this audit report?')) return;
    try {
      await api.delete(`/api/websites/${id}`);
      navigate('/my-analyses');
    } catch (err) {
      alert(getErrorMessage(err, 'Failed to delete analysis.'));
    }
  };

  if (!user) {
    return (
      <div className="container" style={{ paddingTop: 48 }}>
        <div className="alert alert-info">Please sign in to view analysis details.</div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="sp-loader-wrap">
        <div className="sp-spinner" />
        <span>Loading full audit report...</span>
      </div>
    );
  }

  if (error || !analysis) {
    return (
      <div className="container" style={{ paddingTop: 48 }}>
        <div className="alert alert-error">{error || 'Analysis report not found.'}</div>
        <Link to="/my-analyses" className="btn btn-secondary">← Back to My Reports</Link>
      </div>
    );
  }

  const scores = analysis.scores || { overall: 0, seo: 0, security: 0, performance: 0, accessibility: 0, grade: '-' };
  const seo = analysis.seo || {};
  const sec = analysis.security || {};
  const sh = sec.securityHeaders || {};
  const perf = analysis.performance || {};
  const issues = analysis.issues || [];
  const filteredIssues = issueFilter === 'all' ? issues : issues.filter((i) => i.type === issueFilter);

  const serpTitle = analysis.title || 'Untitled Page';
  const serpDesc = analysis.description || 'No meta description provided. Search engines will generate a snippet from page content.';
  const og = seo.openGraph || {};
  const tw = seo.twitterCard || {};
  const rawHeaders = analysis.httpHeaders?.allHeaders || {};

  return (
    <div className="container" style={{ paddingTop: 28, paddingBottom: 56 }}>
      {/* Breadcrumb & Actions */}
      <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <Link to="/my-analyses" className="btn btn-ghost btn-sm">← Back to My Reports</Link>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link to={`/analyze?url=${encodeURIComponent(analysis.url)}`} className="btn btn-secondary btn-sm">↻ Re-analyze</Link>
          <button onClick={handleExportJSON} className="btn btn-secondary btn-sm">⬇ Export JSON</button>
          <button onClick={() => window.print()} className="btn btn-secondary btn-sm">🖨 Print / PDF</button>
          <button onClick={handleDelete} className="btn btn-danger btn-sm">Delete</button>
        </div>
      </div>

      {/* Hero Summary Card */}
      <div className="card" style={{ padding: 26, marginBottom: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            {analysis.favicon && (
              <img
                src={analysis.favicon}
                alt=""
                style={{ width: 44, height: 44, borderRadius: 10, border: '1px solid var(--border)', objectFit: 'contain', background: '#fff' }}
                onError={(e) => { e.target.style.display = 'none'; }}
              />
            )}
            <div style={{ minWidth: 0 }}>
              <h1 style={{ fontSize: '1.45rem', fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 3 }}>
                {analysis.title || 'Website Audit Report'}
              </h1>
              <a
                href={analysis.finalUrl || analysis.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mono"
                style={{ fontSize: '0.84rem', color: 'var(--brand)', wordBreak: 'break-all' }}
              >
                {analysis.finalUrl || analysis.url}
              </a>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="badge badge-success">HTTP {analysis.statusCode}</span>
            <span className="badge badge-info">{analysis.responseTime}ms TTFB</span>
            <span className={`badge ${sec.hasSSL ? 'badge-success' : 'badge-danger'}`}>
              {sec.hasSSL ? '🔒 HTTPS / SSL Valid' : '⚠ SSL Invalid'}
            </span>
            <span className="badge badge-neutral">
              {new Date(analysis.createdAt).toLocaleString()}
            </span>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            gap: 18,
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
      </div>

      {/* Tabs */}
      <div className="sp-tabs no-print" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={activeTab === t.id}
            className={`sp-tab ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
            {t.id === 'overview' && issues.length > 0 && (
              <span className="badge badge-neutral" style={{ marginLeft: 6 }}>{issues.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW & FIXES */}
      {activeTab === 'overview' && (
        <div className="card" style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 700 }}>Issues &amp; Actionable Recommendations</h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {['all', 'critical', 'warning', 'info'].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setIssueFilter(f)}
                  className={`btn btn-sm ${issueFilter === f ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ textTransform: 'capitalize' }}
                >
                  {f} ({f === 'all' ? issues.length : issues.filter((i) => i.type === f).length})
                </button>
              ))}
            </div>
          </div>

          {filteredIssues.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 36, color: '#059669', fontWeight: 600 }}>
              ✓ No issues in this category. Great work!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {filteredIssues.map((issue, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '14px 16px',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    borderLeft: `4px solid ${issue.type === 'critical' ? '#dc2626' : issue.type === 'warning' ? '#d97706' : '#0284c7'}`,
                    background: '#fafbfc'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
                    <strong style={{ fontSize: '0.96rem', color: '#0f172a' }}>{issue.title || issue.message}</strong>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <span className="badge badge-neutral">{issue.category}</span>
                      {issue.impact && <span className="badge badge-brand">{issue.impact} impact</span>}
                      <span className={`badge ${issue.type === 'critical' ? 'badge-danger' : issue.type === 'warning' ? 'badge-warning' : 'badge-info'}`}>
                        {issue.type}
                      </span>
                    </div>
                  </div>
                  <p style={{ fontSize: '0.88rem', color: '#475569', marginBottom: issue.recommendation ? 6 : 0 }}>{issue.message}</p>
                  {issue.recommendation && (
                    <p style={{ fontSize: '0.86rem', color: '#0f172a', background: '#eef2ff', padding: '8px 12px', borderRadius: 8 }}>
                      <strong>How to fix:</strong> {issue.recommendation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: SEO & SERP PREVIEW */}
      {activeTab === 'seo' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="grid-2">
            {/* Google SERP Preview */}
            <div className="card" style={{ padding: 24 }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: 14 }}>Google Search Preview</h3>
              <div style={{ padding: 16, borderRadius: 10, border: '1px solid var(--border)', background: '#fff' }}>
                <div style={{ fontSize: '0.78rem', color: '#4d5156', marginBottom: 4 }}>{analysis.finalUrl || analysis.url}</div>
                <div style={{ fontSize: '1.15rem', color: '#1a0dab', fontWeight: 500, marginBottom: 4, lineHeight: 1.3 }}>
                  {serpTitle.slice(0, 62)}{serpTitle.length > 62 ? '...' : ''}
                </div>
                <div style={{ fontSize: '0.85rem', color: '#4d5156', lineHeight: 1.45 }}>
                  {serpDesc.slice(0, 160)}{serpDesc.length > 160 ? '...' : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 16, marginTop: 12, fontSize: '0.78rem', color: '#64748b' }}>
                <span>Title: <strong>{serpTitle.length}</strong> chars (opt 30–60)</span>
                <span>Desc: <strong>{(analysis.description || '').length}</strong> chars (opt 120–160)</span>
              </div>
            </div>

            {/* Social Share Card Preview */}
            <div className="card" style={{ padding: 24 }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: 14 }}>Social Share Preview (Open Graph)</h3>
              <div style={{ borderRadius: 10, border: '1px solid var(--border)', overflow: 'hidden', background: '#fff' }}>
                {(og.image || tw.image) ? (
                  <img
                    src={og.image || tw.image}
                    alt="Social preview"
                    style={{ width: '100%', height: 150, objectFit: 'cover', display: 'block', background: '#f1f5f9' }}
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                ) : (
                  <div style={{ height: 100, background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.84rem' }}>
                    No og:image set
                  </div>
                )}
                <div style={{ padding: 12 }}>
                  <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', marginBottom: 2 }}>
                    {og.siteName || (() => { try { return new URL(analysis.url).hostname; } catch { return analysis.url; } })()}
                  </div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a', marginBottom: 2 }}>{og.title || tw.title || serpTitle}</div>
                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{(og.description || tw.description || serpDesc).slice(0, 100)}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid-2">
            {/* Core SEO Signals */}
            <div className="card" style={{ padding: 24 }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 10 }}>Technical SEO Signals</h3>
              <CheckRow label="Meta Title" ok={Boolean(analysis.title)} value={`${(analysis.title || '').length} chars`} />
              <CheckRow label="Meta Description" ok={Boolean(analysis.description)} value={`${(analysis.description || '').length} chars`} />
              <CheckRow label="Canonical URL" ok={Boolean(seo.canonicalUrl)} value={seo.canonicalUrl} />
              <CheckRow label="Indexable (meta robots)" ok={seo.isIndexable !== false} value={seo.metaRobots || 'default (index, follow)'} />
              <CheckRow label="robots.txt" ok={Boolean(seo.hasRobotsTxt)} value={seo.robotsTxtInfo?.hasSitemapDirective ? 'Links sitemap' : ''} />
              <CheckRow label="sitemap.xml" ok={Boolean(seo.hasSitemap)} value={seo.sitemapUrlCount ? `${seo.sitemapUrlCount} URLs` : ''} />
              <CheckRow label="Viewport (Mobile)" ok={Boolean(seo.viewport)} value={seo.viewport} />
              <CheckRow label="HTML lang attribute" ok={Boolean(seo.language)} value={seo.language} />
              <CheckRow label="JSON-LD Structured Data" ok={Boolean(seo.structuredData?.present)} value={(seo.structuredData?.types || []).join(', ')} />
            </div>

            {/* Headings & Top Keywords */}
            <div className="card" style={{ padding: 24 }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 12 }}>Heading Hierarchy &amp; Top Keywords</h3>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 18 }}>
                <span className={`badge ${seo.headingAudit?.h1Count === 1 ? 'badge-success' : 'badge-warning'}`}>H1: {seo.headingAudit?.h1Count ?? (analysis.headings?.h1?.length || 0)}</span>
                <span className="badge badge-neutral">H2: {seo.headingAudit?.h2Count ?? (analysis.headings?.h2?.length || 0)}</span>
                <span className="badge badge-neutral">H3: {seo.headingAudit?.h3Count ?? (analysis.headings?.h3?.length || 0)}</span>
                <span className="badge badge-neutral">H4: {analysis.headings?.h4Count || 0}</span>
              </div>

              {(analysis.headings?.h1 || []).length > 0 && (
                <div style={{ marginBottom: 18, padding: 12, background: '#f8fafc', borderRadius: 8, fontSize: '0.86rem' }}>
                  <strong>H1:</strong> {analysis.headings.h1.join(' | ')}
                </div>
              )}

              <h4 style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: 10 }}>Top Keywords ({seo.wordCount || 0} total words)</h4>
              {(seo.topKeywords || []).length === 0 ? (
                <p style={{ fontSize: '0.85rem', color: '#94a3b8' }}>No keyword density data available.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {seo.topKeywords.slice(0, 8).map((kw) => (
                    <div key={kw.word} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.83rem' }}>
                      <span className="mono" style={{ width: 110, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{kw.word}</span>
                      <div style={{ flex: 1, height: 8, background: '#e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
                        <div style={{ width: `${Math.min(100, kw.density * 14)}%`, height: '100%', background: 'var(--brand)' }} />
                      </div>
                      <span style={{ width: 70, textAlign: 'right', color: '#64748b' }}>{kw.count} ({kw.density}%)</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: SECURITY */}
      {activeTab === 'security' && (
        <div className="grid-2">
          <div className="card" style={{ padding: 24 }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 10 }}>HTTP Security Headers</h3>
            <CheckRow label="Strict-Transport-Security (HSTS)" ok={Boolean(sh.strictTransportSecurity)} />
            <CheckRow label="Content-Security-Policy (CSP)" ok={Boolean(sh.contentSecurityPolicy)} />
            <CheckRow label="X-Frame-Options" ok={Boolean(sh.xFrameOptions)} />
            <CheckRow label="X-Content-Type-Options" ok={Boolean(sh.xContentTypeOptions)} />
            <CheckRow label="Referrer-Policy" ok={Boolean(sh.referrerPolicy)} />
            <CheckRow label="Permissions-Policy" ok={Boolean(sh.permissionsPolicy)} />
            <CheckRow label="Cross-Origin-Opener-Policy" ok={Boolean(sh.crossOriginOpenerPolicy)} />
            <CheckRow label="X-XSS-Protection (legacy)" ok={Boolean(sh.xXSSProtection)} />
          </div>

          <div className="card" style={{ padding: 24 }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 10 }}>SSL, Cookies &amp; Risk Checks</h3>
            <CheckRow label="HTTPS Enforced" ok={Boolean(sec.isHTTPS)} />
            <CheckRow label="Valid SSL Certificate" ok={Boolean(sec.hasSSL)} value={sec.sslDaysRemaining ? `${sec.sslDaysRemaining} days left` : ''} />
            <CheckRow label="Mixed Content Free" ok={(sec.mixedContentCount || 0) === 0} value={`${sec.mixedContentCount || 0} found`} okText="Clean" failText="Risk" />
            <CheckRow label="Secure Form Actions" ok={(sec.insecureFormsCount || 0) === 0} value={`${sec.insecureFormsCount || 0} insecure`} okText="Clean" failText="Risk" />
            <CheckRow label="Safe target=_blank Links" ok={(sec.unsafeTargetBlankCount || 0) === 0} value={`${sec.unsafeTargetBlankCount || 0} unsafe`} okText="Clean" failText="Warn" />
            <CheckRow label="No Exposed Server Headers" ok={(sec.exposedHeaders || []).length === 0} value={(sec.exposedHeaders || []).join(', ')} okText="Clean" failText="Exposed" />
            {sec.cookieAudit && (
              <div style={{ marginTop: 16, padding: 14, background: '#f8fafc', borderRadius: 10, fontSize: '0.84rem' }}>
                <strong>Cookie Audit ({sec.cookieAudit.total} cookies):</strong>{' '}
                Secure: {sec.cookieAudit.secureCount} · HttpOnly: {sec.cookieAudit.httpOnlyCount} · SameSite: {sec.cookieAudit.sameSiteCount}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: PERFORMANCE */}
      {activeTab === 'performance' && (
        <div className="card" style={{ padding: 24 }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 14 }}>Performance Diagnostics</h3>
          <div className="grid-4" style={{ marginBottom: 20 }}>
            <div style={{ padding: 16, background: '#f8fafc', borderRadius: 10 }}>
              <div style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 600 }}>Response Time</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 2 }}>{analysis.responseTime}ms</div>
              <span className={`badge ${perf.rating === 'fast' ? 'badge-success' : perf.rating === 'moderate' ? 'badge-warning' : 'badge-danger'}`} style={{ marginTop: 6, textTransform: 'capitalize' }}>
                {perf.rating || 'measured'}
              </span>
            </div>
            <div style={{ padding: 16, background: '#f8fafc', borderRadius: 10 }}>
              <div style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 600 }}>HTML Size</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 2 }}>{perf.htmlSizeKB || 0} KB</div>
            </div>
            <div style={{ padding: 16, background: '#f8fafc', borderRadius: 10 }}>
              <div style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 600 }}>DOM Nodes</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 2 }}>{perf.domNodeCount || 0}</div>
            </div>
            <div style={{ padding: 16, background: '#f8fafc', borderRadius: 10 }}>
              <div style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 600 }}>Render-Blocking JS</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 2 }}>{perf.renderBlockingScripts || 0}</div>
            </div>
          </div>

          <CheckRow label="Text Compression (Gzip/Brotli)" ok={Boolean(perf.isCompressed)} value={perf.compressionType} />
          <CheckRow label="Browser Caching (Cache-Control)" ok={Boolean(perf.cacheEnabled)} value={analysis.httpHeaders?.cacheControl} />
          <CheckRow label="ETag Header Present" ok={Boolean(perf.hasETag)} />
          <CheckRow label="Preconnect Hints" ok={(perf.resourceHints?.preconnect || 0) > 0} value={`${perf.resourceHints?.preconnect || 0}`} />
          <CheckRow label="Preload Hints" ok={(perf.resourceHints?.preload || 0) > 0} value={`${perf.resourceHints?.preload || 0}`} />
          <CheckRow label="DNS-Prefetch Hints" ok={(perf.resourceHints?.dnsPrefetch || 0) > 0} value={`${perf.resourceHints?.dnsPrefetch || 0}`} />
        </div>
      )}

      {/* TAB: ASSETS & TECH */}
      {activeTab === 'assets' && (
        <div className="grid-2">
          <div className="card" style={{ padding: 24 }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 12 }}>Detected Technologies</h3>
            {(analysis.technologies || []).length > 0 ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
                {analysis.technologies.map((tech) => (
                  <span key={tech} className="badge badge-brand" style={{ fontSize: '0.82rem', padding: '5px 12px' }}>{tech}</span>
                ))}
              </div>
            ) : (
              <p style={{ color: '#94a3b8', fontSize: '0.86rem', marginBottom: 20 }}>No specific technologies fingerprinted.</p>
            )}

            <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 10 }}>Server &amp; Domain Info</h3>
            <div style={{ fontSize: '0.88rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div><strong>IP Address:</strong> <span className="mono">{analysis.serverInfo?.ipAddress || 'N/A'}</span></div>
              <div><strong>Server:</strong> {analysis.serverInfo?.serverType || 'Unknown'}</div>
              <div><strong>Hosting:</strong> {analysis.serverInfo?.hosting || 'Unknown'}</div>
              <div><strong>Cloud / CDN:</strong> {[analysis.serverInfo?.cloudProvider, analysis.serverInfo?.cdn].filter(Boolean).join(' · ') || 'None detected'}</div>
              {analysis.domainInfo?.registrar && <div><strong>Registrar:</strong> {analysis.domainInfo.registrar}</div>}
              {analysis.domainInfo?.expirationDate && <div><strong>Domain Expires:</strong> {analysis.domainInfo.expirationDate}</div>}
            </div>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 10 }}>Links, Images &amp; Contact</h3>
            <div style={{ fontSize: '0.88rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
              <div><strong>Images:</strong> {analysis.imageDetails?.total || 0} total ({analysis.imageDetails?.withAlt || 0} with alt, {analysis.imageDetails?.withoutAlt || 0} missing, {analysis.imageDetails?.altCoveragePercent ?? 100}% coverage)</div>
              <div><strong>Links:</strong> {seo.linkDetails?.total || analysis.links?.length || 0} total ({seo.linkDetails?.internal || 0} internal, {seo.linkDetails?.external || 0} external, {seo.linkDetails?.nofollow || 0} nofollow)</div>
              <div><strong>External Resources:</strong> {analysis.externalResourceDetails?.totalExternal || 0} ({analysis.externalResourceDetails?.scriptCount || 0} scripts, {analysis.externalResourceDetails?.stylesheetCount || 0} CSS, {analysis.externalResourceDetails?.fontCount || 0} fonts)</div>
            </div>

            {(analysis.contactInfo?.email?.length > 0 || analysis.contactInfo?.phone?.length > 0) && (
              <div style={{ padding: 12, background: '#f8fafc', borderRadius: 8, fontSize: '0.84rem', marginBottom: 14 }}>
                {analysis.contactInfo.email?.length > 0 && <div><strong>Emails:</strong> {analysis.contactInfo.email.join(', ')}</div>}
                {analysis.contactInfo.phone?.length > 0 && <div><strong>Phones:</strong> {analysis.contactInfo.phone.join(', ')}</div>}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {Object.entries(analysis.socialMedia || {}).filter(([, v]) => Boolean(v)).map(([platform, link]) => (
                <a key={platform} href={link} target="_blank" rel="noopener noreferrer" className="badge badge-info" style={{ textTransform: 'capitalize' }}>
                  {platform} ↗
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: RAW HEADERS */}
      {activeTab === 'headers' && (
        <div className="card" style={{ padding: 24, overflowX: 'auto' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 14 }}>HTTP Response Headers</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border)' }}>
                <th style={{ padding: '8px 12px', color: '#64748b' }}>Header</th>
                <th style={{ padding: '8px 12px', color: '#64748b' }}>Value</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(rawHeaders).map(([key, val]) => (
                <tr key={key} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td className="mono" style={{ padding: '8px 12px', fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap' }}>{key}</td>
                  <td className="mono" style={{ padding: '8px 12px', color: '#475569', wordBreak: 'break-all' }}>
                    {Array.isArray(val) ? val.join('; ') : String(val)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AnalysisDetail;
