import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import { AuthProvider } from './context/AuthContext';

// Code-split routes for faster initial loa
const Home = lazy(() => import('./pages/Home'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Products = lazy(() => import('./pages/Products'));
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const CreateProduct = lazy(() => import('./pages/CreateProduct'));
const AnalyzeWebsite = lazy(() => import('./pages/AnalyzeWebsite'));
const MyAnalyses = lazy(() => import('./pages/MyAnalyses'));
const AnalysisDetail = lazy(() => import('./pages/AnalysisDetail'));

const PageLoader = () => (
  <div className="sp-loader-wrap">
    <div className="sp-spinner" />
    <span>Loading WebCheck Pro...</span>
  </div>
);

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="app-shell">
          <Navbar />
          <main className="app-main">
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/products" element={<Products />} />
                <Route path="/products/:id" element={<ProductDetail />} />
                <Route path="/create-product" element={<CreateProduct />} />
                <Route path="/analyze" element={<AnalyzeWebsite />} />
                <Route path="/my-analyses" element={<MyAnalyses />} />
                <Route path="/analysis/:id" element={<AnalysisDetail />} />
              </Routes>
            </Suspense>
          </main>
          <footer className="sp-footer">
            <div className="container" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <strong style={{ color: '#0f172a' }}>WebCheck Pro</strong> — Website Analyzer, SEO Audit &amp; Security Scanner
              </div>
              <div>Built for fast, actionable website intelligence.</div>
            </div>
          </footer>
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;
