import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendly = `Database sync permission check: ${parsed.error} (${parsed.operationType} on ${parsed.path ?? 'workspace'}).`;
        }
      } catch {
        // non-JSON error message
      }

      return (
        <div className="min-h-screen bg-[#EEEEEE] text-[#373A40] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#D6D8DC] rounded-lg p-6 space-y-4">
            <h1 className="text-lg font-semibold text-[#373A40]">
              Workspace Error
            </h1>
            <p className="text-sm text-[#686D76] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium bg-[#373A40] text-white rounded-md hover:bg-[#2a2d32] transition-colors"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
