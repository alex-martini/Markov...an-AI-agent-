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
      message: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F8F5] dark:bg-[#0E1411] p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#DCE2D9] dark:border-[#233128] bg-white dark:bg-[#141D18] p-6 space-y-4">
            <h1 className="font-display text-xl font-semibold text-[#17201B] dark:text-[#EDF2EE]">
              Workspace Interrupted
            </h1>
            <p className="text-sm text-[#4A5A50] dark:text-[#A9B9AE] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#1B5E43] text-white text-sm font-medium hover:bg-[#154A35] transition-colors"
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
