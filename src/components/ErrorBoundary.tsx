import { Component, type ErrorInfo, type ReactNode } from 'react';
import { t } from '../i18n/translations';
import type { Lang } from '../types/catalog';
import { resetFailedLazyViews } from './lazyWithRetry';

interface ErrorBoundaryProps {
  children: ReactNode;
  lang?: Lang;
  /** overlay: the failed part was a drawer or dialog, so the message floats where the reader is looking. */
  scope?: 'root' | 'panel' | 'overlay';
  contained?: boolean;
  sectionName?: string;
  resetKey?: string | number;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

function detectFallbackLang(): Lang {
  try {
    const saved = localStorage.getItem('ohp_lang');
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    if (new URLSearchParams(window.location.search).get('ui') === 'en') return 'en';
    const docLang = document.documentElement.lang?.toLowerCase();
    if (docLang?.startsWith('en')) return 'en';
  }
  return 'zh';
}

/**
 * Self-contained bilingual React ErrorBoundary styled purely with plain CSS variables
 * and inline fallbacks so it renders reliably even if theme or glass components fail.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', this.props.sectionName || this.props.scope || 'panel', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      resetFailedLazyViews();
      this.setState({ hasError: false, error: null });
    }
  }

  private handleRetry = () => {
    resetFailedLazyViews();
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  private handleResetAndReload = () => {
    // Without the query string: a filter or entry in the URL may be what broke the page
    window.location.assign(window.location.pathname);
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const lang = this.props.lang ?? detectFallbackLang();
    const isRoot = this.props.scope === 'root';
    const title = isRoot
      ? t(lang, 'boundaryRootTitle')
      : t(lang, 'boundaryPanelTitle', { section: this.props.sectionName || 'Section' });
    const description = isRoot ? t(lang, 'boundaryRootDesc') : t(lang, 'boundaryPanelDesc');
    const technicalDetail = this.state.error?.message || String(this.state.error ?? '');

    const card = (
      <div
        role="alert"
        data-error-boundary={this.props.scope || 'panel'}
        style={{
          backgroundColor: 'var(--bg-surface, #ffffff)',
          border: '1px solid var(--border-default, #e7e7ea)',
          color: 'var(--text-primary, #0a0a0a)',
          borderRadius: isRoot ? '24px' : '16px',
          padding: isRoot ? '32px' : '24px',
          maxWidth: isRoot ? '520px' : '100%',
          width: '100%',
          margin: isRoot ? '64px auto' : '0',
          boxSizing: 'border-box',
          boxShadow: 'var(--shadow-card, 0 1px 2px rgba(10, 10, 10, 0.04))',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--accent-amber, #b45309)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ flexShrink: 0, marginTop: '2px' }}
          >
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2
              style={{
                margin: 0,
                fontSize: isRoot ? '16px' : '14px',
                fontWeight: 600,
                lineHeight: 1.4,
                color: 'var(--text-primary, #0a0a0a)',
              }}
            >
              {title}
            </h2>
            <p
              style={{
                margin: '6px 0 0',
                fontSize: '13px',
                lineHeight: 1.6,
                color: 'var(--text-muted, #6b6b73)',
              }}
            >
              {description}
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '16px' }}>
              <button
                type="button"
                onClick={this.handleRetry}
                style={{
                  height: '36px',
                  padding: '0 16px',
                  borderRadius: '9999px',
                  border: 'none',
                  backgroundColor: 'var(--accent-primary, #0a0a0a)',
                  color: 'var(--accent-primary-fg, #ffffff)',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {t(lang, 'retry')}
              </button>
              <button
                type="button"
                onClick={this.handleResetAndReload}
                style={{
                  height: '36px',
                  padding: '0 16px',
                  borderRadius: '9999px',
                  border: '1px solid var(--border-default, #e7e7ea)',
                  backgroundColor: 'var(--bg-canvas, #fafafa)',
                  color: 'var(--text-primary, #0a0a0a)',
                  fontSize: '13px',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                {t(lang, 'resetAndReload')}
              </button>
            </div>

            {technicalDetail && (
              <details
                style={{
                  marginTop: '14px',
                  fontSize: '12px',
                  color: 'var(--text-muted, #6b6b73)',
                }}
              >
                <summary style={{ cursor: 'pointer', userSelect: 'none' }}>
                  {t(lang, 'technicalDetails')}
                </summary>
                <pre
                  style={{
                    marginTop: '8px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    backgroundColor: 'var(--bg-surface-alt, #f4f4f5)',
                    border: '1px solid var(--border-default, #e7e7ea)',
                    color: 'var(--text-secondary, #3f3f46)',
                    fontSize: '11px',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    overflowX: 'auto',
                  }}
                >
                  {technicalDetail}
                </pre>
              </details>
            )}
          </div>
        </div>
      </div>
    );

    if (isRoot) {
      return (
        <div
          style={{
            minHeight: '100vh',
            padding: '16px',
            backgroundColor: 'var(--bg-canvas, #fafafa)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
          }}
        >
          {card}
        </div>
      );
    }

    if (this.props.scope === 'overlay') {
      return (
        <div style={{ position: 'fixed', right: '16px', bottom: '16px', zIndex: 60, width: 'min(420px, calc(100vw - 32px))' }}>
          {card}
        </div>
      );
    }

    if (this.props.contained) {
      return (
        <div
          style={{
            maxWidth: '1360px',
            width: '100%',
            margin: '0 auto',
            padding: '24px 16px',
            boxSizing: 'border-box',
          }}
        >
          {card}
        </div>
      );
    }

    return card;
  }
}
