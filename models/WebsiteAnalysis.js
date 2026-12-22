const mongoose = require('mongoose');

const websiteAnalysisSchema = new mongoose.Schema({
  // Basic Info
  url: { type: String, required: true, trim: true },
  finalUrl: { type: String, default: '' },
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  keywords: { type: String, default: '' },
  author: { type: String, default: '' },
  favicon: { type: String, default: '' },

  // Health Scores (0-100)
  scores: {
    overall: { type: Number, default: 0 },
    seo: { type: Number, default: 0 },
    security: { type: Number, default: 0 },
    performance: { type: Number, default: 0 },
    accessibility: { type: Number, default: 0 },
    grade: { type: String, default: 'C' }
  },

  // Links
  links: [{ type: String }],

  // Images
  images: [{
    src: { type: String, required: true },
    alt: { type: String, default: '' },
    type: { type: String, enum: ['standard', 'lazy', 'css', 'picture', 'svg'], default: 'standard' }
  }],
  imageDetails: {
    total: { type: Number, default: 0 },
    withAlt: { type: Number, default: 0 },
    withoutAlt: { type: Number, default: 0 },
    altCoveragePercent: { type: Number, default: 100 },
    external: { type: Number, default: 0 },
    internal: { type: Number, default: 0 },
    modernFormatCount: { type: Number, default: 0 },
    formats: { type: Map, of: Number, default: {} },
    lazyLoaded: { type: Number, default: 0 },
    cssBackgrounds: { type: Number, default: 0 },
    pictureElements: { type: Number, default: 0 }
  },

  // Paragraphs & Content
  paragraphs: [{
    text: String,
    wordCount: Number,
    charCount: Number
  }],
  paragraphDetails: {
    total: { type: Number, default: 0 },
    totalWords: { type: Number, default: 0 },
    totalChars: { type: Number, default: 0 },
    averageWordCount: { type: Number, default: 0 },
    averageCharCount: { type: Number, default: 0 },
    longestParagraph: { type: Number, default: 0 },
    shortestParagraph: { type: Number, default: 0 }
  },

  // External Resources
  externalResources: {
    scripts: [{
      url: String,
      cdn: String,
      async: Boolean,
      defer: Boolean
    }],
    stylesheets: [{
      url: String,
      cdn: String,
      media: String
    }],
    fonts: [{
      url: String,
      cdn: String
    }],
    videos: [{
      url: { type: String },
      type: { type: String }
    }],
    iframes: [{
      url: String,
      width: String,
      height: String
    }],
    apis: [String]
  },
  externalResourceDetails: {
    totalExternal: { type: Number, default: 0 },
    scriptCount: { type: Number, default: 0 },
    stylesheetCount: { type: Number, default: 0 },
    fontCount: { type: Number, default: 0 },
    videoCount: { type: Number, default: 0 },
    iframeCount: { type: Number, default: 0 },
    cdnProviders: { type: Map, of: Number, default: {} }
  },

  // Headings
  headings: {
    h1: [String],
    h2: [String],
    h3: [String],
    h4Count: { type: Number, default: 0 },
    h5Count: { type: Number, default: 0 },
    h6Count: { type: Number, default: 0 }
  },

  // Technologies
  technologies: [String],

  // Performance
  responseTime: { type: Number, default: 0 },
  statusCode: { type: Number, default: 0 },
  performance: {
    rating: { type: String, enum: ['fast', 'moderate', 'slow'], default: 'moderate' },
    htmlSizeBytes: { type: Number, default: 0 },
    htmlSizeKB: { type: Number, default: 0 },
    isCompressed: { type: Boolean, default: false },
    compressionType: { type: String, default: '' },
    cacheEnabled: { type: Boolean, default: false },
    hasETag: { type: Boolean, default: false },
    renderBlockingScripts: { type: Number, default: 0 },
    inlineStyleCount: { type: Number, default: 0 },
    inlineScriptCount: { type: Number, default: 0 },
    domNodeCount: { type: Number, default: 0 },
    resourceHints: {
      preconnect: { type: Number, default: 0 },
      preload: { type: Number, default: 0 },
      dnsPrefetch: { type: Number, default: 0 }
    }
  },

  // HTTP Headers
  httpHeaders: {
    server: String,
    contentType: String,
    contentLength: String,
    connection: String,
    cacheControl: String,
    etag: String,
    vary: String,
    xPoweredBy: String,
    date: String,
    contentEncoding: String,
    transferEncoding: String,
    setCookie: [String],
    allHeaders: mongoose.Schema.Types.Mixed
  },

  // Domain Info
  domainInfo: {
    registrar: String,
    registrationDate: String,
    expirationDate: String,
    updatedDate: String,
    nameServers: [String],
    registrantCountry: String,
    registrantOrg: String,
    status: [String]
  },

  // Server Info
  serverInfo: {
    ipAddress: String,
    allIPs: [String],
    serverType: String,
    hosting: String,
    cloudProvider: String,
    cdn: String
  },

  // Security
  security: {
    hasSSL: { type: Boolean, default: false },
    isHTTPS: { type: Boolean, default: false },
    sslIssuer: String,
    sslValidFrom: String,
    sslValidTo: String,
    sslDaysRemaining: Number,
    securityHeaders: {
      strictTransportSecurity: Boolean,
      contentSecurityPolicy: Boolean,
      xFrameOptions: Boolean,
      xContentTypeOptions: Boolean,
      xXSSProtection: Boolean,
      referrerPolicy: Boolean,
      permissionsPolicy: Boolean,
      crossOriginOpenerPolicy: Boolean
    },
    exposedHeaders: [String],
    cookieAudit: {
      total: { type: Number, default: 0 },
      secureCount: { type: Number, default: 0 },
      httpOnlyCount: { type: Number, default: 0 },
      sameSiteCount: { type: Number, default: 0 }
    },
    mixedContentCount: { type: Number, default: 0 },
    insecureFormsCount: { type: Number, default: 0 },
    unsafeTargetBlankCount: { type: Number, default: 0 }
  },

  // SEO
  seo: {
    hasRobotsTxt: Boolean,
    robotsTxtInfo: {
      hasSitemapDirective: Boolean,
      disallowCount: { type: Number, default: 0 },
      sizeBytes: { type: Number, default: 0 }
    },
    hasSitemap: Boolean,
    sitemapUrlCount: { type: Number, default: 0 },
    canonicalUrl: String,
    canonicalMatches: Boolean,
    metaRobots: String,
    isIndexable: { type: Boolean, default: true },
    viewport: String,
    language: String,
    charset: String,
    hreflangs: [{
      lang: String,
      href: String
    }],
    openGraph: {
      title: { type: String },
      description: { type: String },
      image: { type: String },
      type: { type: String },
      url: { type: String },
      siteName: { type: String }
    },
    twitterCard: {
      card: String,
      title: String,
      description: String,
      image: String,
      site: String
    },
    structuredData: {
      present: { type: Boolean, default: false },
      count: { type: Number, default: 0 },
      types: [String]
    },
    wordCount: { type: Number, default: 0 },
    readingTimeMinutes: { type: Number, default: 0 },
    topKeywords: [{
      word: String,
      count: Number,
      density: Number
    }],
    linkDetails: {
      total: { type: Number, default: 0 },
      internal: { type: Number, default: 0 },
      external: { type: Number, default: 0 },
      nofollow: { type: Number, default: 0 },
      empty: { type: Number, default: 0 }
    },
    headingAudit: {
      h1Count: { type: Number, default: 0 },
      h2Count: { type: Number, default: 0 },
      h3Count: { type: Number, default: 0 },
      hasSingleH1: { type: Boolean, default: false },
      skippedLevels: { type: Boolean, default: false }
    }
  },

  // Social Media
  socialMedia: {
    facebook: String,
    twitter: String,
    instagram: String,
    linkedin: String,
    youtube: String
  },

  // Contact Info
  contactInfo: {
    email: [String],
    phone: [String]
  },

  // Actionable Issues & Recommendations
  issues: [{
    type: { type: String, enum: ['critical', 'warning', 'info'] },
    category: String,
    title: String,
    message: String,
    recommendation: String,
    impact: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' }
  }],

  // Analyzer Metadata
  analyzedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  analysisDurationMs: { type: Number, default: 0 }

}, { timestamps: true });

// Indexes for fast lookups & dashboard queries
websiteAnalysisSchema.index({ analyzedBy: 1, createdAt: -1 });
websiteAnalysisSchema.index({ url: 1 });
websiteAnalysisSchema.index({ 'scores.overall': -1 });

// Clean empty top-level values without dropping falsy booleans or 0 numbers
websiteAnalysisSchema.set('toJSON', {
  transform: (_, ret) => {
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.model('WebsiteAnalysis', websiteAnalysisSchema);
