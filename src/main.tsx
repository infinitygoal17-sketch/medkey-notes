import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { Analytics } from '@vercel/analytics/react';
import './fonts.css';
import './style.css';
import './tw.css';
import './v5.css';
import './v7.css';

class Boundary extends React.Component<{ children: React.ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return <div style={{ padding: 32, fontFamily: 'system-ui', maxWidth: 520, margin: '0 auto' }}>
      <h2>Something went wrong</h2><p>Please reload the page. If it keeps happening, tell the site owner.</p>
      <pre data-error style={{ whiteSpace: 'pre-wrap', fontSize: 12, opacity: .6 }}>{String(this.state.err.message)}</pre>
      <button onClick={() => location.reload()} style={{ minHeight: 44, padding: '0 20px' }}>Reload</button></div>;
  }
}
createRoot(document.getElementById('root')!).render(<Boundary><BrowserRouter><App /></BrowserRouter><Analytics /></Boundary>);
