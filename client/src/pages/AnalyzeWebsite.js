import React, { useState, useContext, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { getErrorMessage } from '../utils/api';
import { AuthContext } from '../context/AuthContext';
import AnalysisResults from '../components/AnalysisResults';

const SAMPLE_URLS = ['github.com', 'vercel.com', 'stripe.com', 'wikipedia.org'];

const AnalyzeWebsite = () => {
  const { user } = useContext(AuthContext);
  const [searchParams] = useSearchParams();
  const [url, setUrl] = useState(searchParams.get('url') || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    const paramUrl = searchParams.get('url');
    if (paramUrl) setUrl(paramUrl);
  }, [searchParams]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      setError('Please sign in to run a website audit and save your report.');
      return;
    }

    const trimmed = url.trim();
    if (!trimmed) {
      setError('Please enter a website URL.');
      return;
    }

    setError('');
    setLoading(true);
    setResult(null);

    try {
      const { data } = await api.post('/api/websites/analyze', { url: trimmed });
      setResult(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to analyze website.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container" style={{ paddingTop: 40, paddingBottom: 48 }}>
      <div style={{ maxWidth: 820, margin: '0 auto', textAlign: 'center', marginBottom: 28 }}>
        <span className="badge badge-brand" style={{ marginBottom: 12 }}>Parallel Multi-Layer Audit</span>
        <h1 style={{ fontSize: 'clamp(1.8rem, 3.4vw, 2.4rem)', fontWeight: 800, letterSpacing: '-0.025em', marginBottom: 10 }}>
          Analyze Any Website
        </h1>
        <p style={{ color: '#64748b', fontSize: '1rem' }}>
          Run a comprehensive SEO, security, performance, and tech stack audit in seconds.
        </p>
      </div>

      {!user && (
        <div className="alert alert-info" style={{ maxWidth: 820, margin: '0 auto 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <span>Sign in to run live website audits and save your report history.</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <Link to="/login" className="btn btn-secondary btn-sm">Sign in</Link>
            <Link to="/register" className="btn btn-primary btn-sm">Create free account</Link>
          </div>
        </div>
      )}

      <div className="card" style={{ maxWidth: 820, margin: '0 auto', padding: 26, boxShadow: 'var(--shadow-md)' }}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <input
            type="text"
            className="input"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com or domain.com"
            aria-label="Website URL"
            disabled={loading}
            style={{ flex: '1 1 300px', padding: '13px 16px', fontSize: '1rem' }}
          />
          <button type="submit" className="btn btn-primary btn-lg" disabled={loading || !user}>
            {loading ? 'Scanning...' : 'Run Audit →'}
          </button>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, flexWrap: 'wrap', fontSize: '0.82rem', color: '#64748b' }}>
          <span>Try:</span>
          {SAMPLE_URLS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setUrl(sample)}
              disabled={loading}
              style={{
                background: 'var(--surface-alt)',
                border: '1px solid var(--border)',
                borderRadius: 999,
                padding: '4px 10px',
                fontSize: '0.78rem',
                fontWeight: 500,
                color: '#334155',
                cursor: 'pointer'
              }}
            >
              {sample}
            </button>
          ))}
        </div>

        {error && <div className="alert alert-error" style={{ marginTop: 16, marginBottom: 0 }}>{error}</div>}
      </div>

      {loading && (
        <div className="card" style={{ maxWidth: 820, margin: '24px auto 0', textAlign: 'center', padding: 40 }}>
          <div className="sp-spinner" style={{ margin: '0 auto 16px' }} />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: 6 }}>Scanning website in parallel...</h3>
          <p style={{ color: '#64748b', fontSize: '0.9rem' }}>
            Checking SSL &amp; DNS, HTTP security headers, robots.txt, sitemap.xml, Open Graph, JSON-LD schema, and page performance.
          </p>
        </div>
      )}

      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <AnalysisResults result={result} />
      </div>
    </div>
  );
};

export default AnalyzeWebsite;
