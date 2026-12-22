import React from 'react';

export const getScoreColor = (score = 0) => {
  if (score >= 85) return '#059669'; // emerald
  if (score >= 70) return '#d97706'; // amber
  return '#dc2626'; // red
};

export const getScoreBg = (score = 0) => {
  if (score >= 85) return '#ecfdf5';
  if (score >= 70) return '#fffbeb';
  return '#fef2f2';
};

const ScoreGauge = ({ score = 0, label, size = 96, strokeWidth = 8, subtitle }) => {
  const safeScore = Math.max(0, Math.min(100, Math.round(score || 0)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (safeScore / 100) * circumference;
  const color = getScoreColor(safeScore);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <div style={{ position: 'relative', width: size, height: size }}>
        <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 0.7s ease' }}
          />
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <span style={{ fontSize: size >= 110 ? '1.65rem' : '1.25rem', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>
            {safeScore}
          </span>
          {subtitle && (
            <span style={{ fontSize: '0.68rem', fontWeight: 700, color, marginTop: 2 }}>
              {subtitle}
            </span>
          )}
        </div>
      </div>
      {label && (
        <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', textAlign: 'center' }}>
          {label}
        </span>
      )}
    </div>
  );
};

export default ScoreGauge;
