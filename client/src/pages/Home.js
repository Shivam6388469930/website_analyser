import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ScoreGauge from '../components/ScoreGauge';

const FEATURES = [
  {
    icon: '📊',
    title: 'Deep SEO Audit & SERP Preview',
    description: 'Inspect meta tags, canonicals, robots.txt, sitemaps, JSON-LD structured data, hreflang, keyword density, and live Google search previews.'
  },
  {
    icon: '🛡️',
    title: 'Security & Header Scanner',
    description: 'Verify SSL certificates, HSTS, CSP, X-Frame-Options, cookie flags, mixed content, insecure forms, and exposed server headers.'
  },
  {
    icon: '⚡',
    title: 'Speed & Performance Signals',
    description: 'Measure TTFB response time, HTML payload size, Brotli/Gzip compression, caching headers, render-blocking scripts, and DOM complexity.'
  },
  {
    icon: '🛠️',
    title: 'Tech Stack & Hosting Detection',
    description: 'Automatically identify frameworks, CMS platforms, CDNs, cloud providers, analytics tags, and external script dependencies.'
  },
  {
    icon: '✅',
    title: 'Actionable Fix Recommendations',
    description: 'Every issue is prioritized by impact (High / Medium / Low) with clear, copy-ready guidance to fix it right away.'
  },
  {
    icon: '📁',
    title: 'History, CSV & JSON Exports',
    description: 'Track every audit over time, filter your portfolio by health score, print clean reports, and export CSV or JSON snapshots.'
  }
];

const Home = () => {
  const [url, setUrl] = useState('');
  const navigate = useNavigate();

  const handleQuickAnalyze = (e) => {
    e.preventDefault();
    const cleaned = url.trim();
    if (cleaned) {
      navigate(`/analyze?url=${encodeURIComponent(cleaned)}`);
    } else {
      navigate('/analyze');
    }
  };

  return (
    <div>
      {/* Hero */}
      <section
        style={{
          background: 'radial-gradient(circle at 15% 15%, #eef2ff 0%, transparent 45%), radial-gradient(circle at 85% 25%, #e0f2fe 0%, transparent 40%), #ffffff',
          borderBottom: '1px solid var(--border)',
          padding: '72px 0 64px'
        }}
      >
        <div className="container">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: 48,
              alignItems: 'center'
            }}
          >
            <div>
              <span className="badge badge-brand" style={{ marginBottom: 18, padding: '5px 12px' }}>
                ✨ SitePulse v2.0 — Built for modern teams
              </span>
              <h1
                style={{
                  fontSize: 'clamp(2.2rem, 4.4vw, 3.4rem)',
                  fontWeight: 800,
                  lineHeight: 1.08,
                  letterSpacing: '-0.03em',
                  color: '#0f172a',
                  marginBottom: 18
                }}
              >
                Audit SEO, speed &amp; security for any website.
              </h1>
              <p style={{ fontSize: '1.08rem', color: '#475569', maxWidth: 520, marginBottom: 28, lineHeight: 1.65 }}>
                Paste any URL to get an instant health grade, Google SERP preview, security header scan, performance diagnostics, and prioritized fix recommendations.
              </p>

              <form onSubmit={handleQuickAnalyze} style={{ display: 'flex', gap: 10, maxWidth: 520, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="input"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="Enter domain (e.g. stripe.com)"
                  aria-label="Website URL to analyze"
                  style={{ flex: '1 1 240px', padding: '13px 16px', fontSize: '0.98rem' }}
                />
                <button type="submit" className="btn btn-primary btn-lg">
                  Analyze Free →
                </button>
              </form>

              <div style={{ display: 'flex', gap: 20, marginTop: 18, flexWrap: 'wrap', fontSize: '0.84rem', color: '#64748b' }}>
                <span>✓ Instant parallel checks</span>
                <span>✓ SSRF-protected scanner</span>
                <span>✓ Export CSV &amp; JSON</span>
              </div>
            </div>

            {/* Live Preview Card */}
            <div
              className="card"
              style={{
                padding: 26,
                borderRadius: 18,
                boxShadow: 'var(--shadow-lg)',
                borderColor: '#e2e8f0'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Sample Audit Report
                  </div>
                  <div className="mono" style={{ fontSize: '0.95rem', fontWeight: 600, color: '#0f172a', marginTop: 2 }}>
                    https://example-saas.com
                  </div>
                </div>
                <span className="badge badge-success" style={{ fontSize: '0.8rem', padding: '5px 12px' }}>
                  Grade A+
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, padding: '16px 0', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                <ScoreGauge score={94} label="SEO" size={72} strokeWidth={6} />
                <ScoreGauge score={91} label="Security" size={72} strokeWidth={6} />
                <ScoreGauge score={88} label="Speed" size={72} strokeWidth={6} />
                <ScoreGauge score={96} label="A11y" size={72} strokeWidth={6} />
              </div>

              <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[
                  { badge: 'badge-success', tag: 'PASS', text: 'Valid TLS certificate & HSTS enforced' },
                  { badge: 'badge-success', tag: 'PASS', text: 'Open Graph & JSON-LD schema detected' },
                  { badge: 'badge-warning', tag: 'FIX', text: 'Add Content-Security-Policy header' }
                ].map((item, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.84rem', color: '#334155', background: '#f8fafc', padding: '8px 12px', borderRadius: 8 }}>
                    <span className={`badge ${item.badge}`}>{item.tag}</span>
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section className="container" style={{ paddingTop: 72, paddingBottom: 32 }}>
        <div style={{ textAlign: 'center', maxWidth: 640, margin: '0 auto 40px' }}>
          <span className="badge badge-info" style={{ marginBottom: 10 }}>Everything you need</span>
          <h2 style={{ fontSize: '2rem', fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 10 }}>
            One dashboard for complete site health
          </h2>
          <p style={{ color: '#64748b', fontSize: '1rem' }}>
            Replace scattered checkers with a single fast, structured audit built for developers, founders, and SEO agencies.
          </p>
        </div>

        <div className="grid-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="card card-hover" style={{ padding: 24 }}>
              <div style={{ width: 42, height: 42, borderRadius: 10, background: 'var(--brand-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.25rem', marginBottom: 14 }}>
                {f.icon}
              </div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: 8 }}>{f.title}</h3>
              <p style={{ fontSize: '0.9rem', color: '#64748b', lineHeight: 1.6 }}>{f.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="container" style={{ paddingTop: 48, paddingBottom: 40 }}>
        <div className="card" style={{ padding: '40px 32px', background: '#0f172a', color: '#fff', border: 'none', borderRadius: 18 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 28, alignItems: 'center' }}>
            <div>
              <h2 style={{ fontSize: '1.65rem', fontWeight: 800, marginBottom: 10 }}>Ready to audit your site?</h2>
              <p style={{ color: '#94a3b8', fontSize: '0.95rem', marginBottom: 20 }}>
                Create a free account to save audit history, compare scores, and export CSV &amp; JSON reports.
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Link to="/register" className="btn btn-primary">Create Free Account</Link>
                <Link to="/analyze" className="btn btn-secondary" style={{ background: 'rgba(255,255,255,0.08)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}>
                  Run an Audit
                </Link>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, textAlign: 'center' }}>
              {[
                { val: '40+', label: 'SEO & Sec Checks' },
                { val: '0–100', label: 'Health Scoring' },
                { val: 'Parallel', label: 'Fast Scanning' }
              ].map((stat) => (
                <div key={stat.label} style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 12, padding: '18px 10px' }}>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#a5b4fc' }}>{stat.val}</div>
                  <div style={{ fontSize: '0.78rem', color: '#cbd5e1', marginTop: 4 }}>{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
