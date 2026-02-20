
import React, { Component, ErrorInfo, ReactNode } from 'react';
import { RotateCcw, AlertTriangle } from 'lucide-react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="h-full min-h-[50vh] flex flex-col items-center justify-center p-6 bg-slate-50 text-center rounded-3xl">
          <div className="bg-white p-8 rounded-3xl shadow-xl max-w-sm w-full">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <AlertTriangle size={32} />
            </div>
            <h1 className="text-xl font-bold text-slate-800 mb-2">Something went wrong</h1>
            <p className="text-slate-500 text-sm mb-6">
              The application encountered an unexpected error. Your data is safe.
            </p>
            
            {this.state.error && (
                <div className="bg-gray-100 p-3 rounded-lg text-left mb-6 overflow-auto max-h-32">
                    <code className="text-xs text-gray-600 font-mono break-all">
                        {this.state.error.toString()}
                    </code>
                </div>
            )}

            <button
              onClick={() => window.location.reload()}
              className="w-full py-3 rounded-xl bg-slate-900 text-white font-bold flex items-center justify-center gap-2 active:scale-95 transition-all"
            >
              <RotateCcw size={18} /> Reload Application
            </button>
          </div>
        </div>
      );
    }

    // Cast this to any to access props safely if type definition is missing props
    return (this as any).props.children;
  }
}

export default ErrorBoundary;
