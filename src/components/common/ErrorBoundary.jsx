import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Application error caught by ErrorBoundary:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface flex items-center justify-center p-6 text-on-surface">
          <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-6 shadow-sm text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-error/10 text-error flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-[28px]">error_outline</span>
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-on-surface">Something went wrong</h1>
              <p className="text-xs text-secondary leading-relaxed">
                An unexpected error occurred while rendering this view. Your saved data remains intact in your browser.
              </p>
              {this.state.error?.message && (
                <p className="text-[11px] font-mono bg-surface-container-low text-secondary px-3 py-2 rounded-lg break-words">
                  {this.state.error.message}
                </p>
              )}
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="h-9 px-4 bg-primary hover:bg-primary/90 text-on-primary rounded-lg text-xs font-semibold transition"
              >
                Reload Application
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
