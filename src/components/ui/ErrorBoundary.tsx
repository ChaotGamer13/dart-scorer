import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Ein unerwarteter Fehler ist aufgetreten.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Unhandled UI error:', error, info.componentStack);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-canvas text-ink p-4">
          <div className="terminal-panel border-2 border-board-red rounded-lg p-6 w-full max-w-md text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-board-red mb-1">
              Systemfehler
            </p>
            <h1 className="text-2xl font-black text-ink mb-2">Dart Scorer Pro</h1>
            <p className="text-sm text-ink-muted mb-5 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] bg-board-green hover:bg-board-green-hover text-sisal font-bold uppercase tracking-wider text-sm rounded-md transition-colors"
            >
              Anwendung neu laden
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
