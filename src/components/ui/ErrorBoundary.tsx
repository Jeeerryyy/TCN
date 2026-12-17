/* Brex Design System – Enterprise Error Boundary & Crash Recovery */

import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Download, Home } from 'lucide-react';
import { logger } from '../../utils/logger';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  backupFeedback?: { type: 'success' | 'error'; message: string } | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    backupFeedback: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    logger.error('ErrorBoundary', error.message || 'Unhandled render exception', {
      name: error.name,
      componentStack: errorInfo?.componentStack?.slice(0, 300),
    });
    this.setState({ errorInfo });
  }

  public componentDidUpdate(prevProps: Props) {
    if (prevProps.fallbackTitle !== this.props.fallbackTitle) {
      if (this.state.hasError) {
        this.setState({ hasError: false, error: null, errorInfo: null });
      }
    }
  }

  private handleReload = () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister());
      });
    }
    if ('caches' in window) {
      caches.keys().then((keys) => keys.forEach((k) => caches.delete(k)));
    }
    window.location.reload();
  };

  private handleResetState = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  private handleExportBackup = () => {
    try {
      const backupData: Record<string, string | null> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('tcn_')) {
          backupData[key] = localStorage.getItem(key);
        }
      }
      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tcn_crash_recovery_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.setState({ backupFeedback: { type: 'success', message: 'Local recovery backup downloaded.' } });
    } catch {
      this.setState({ backupFeedback: { type: 'error', message: 'Unable to export local storage backup.' } });
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F3F3F7] flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[10px] p-6 sm:p-8 max-w-lg w-full shadow-[0px_12px_32px_rgba(0,0,0,0.15)] text-center space-y-5">
            <div className="w-14 h-14 rounded-full bg-[#FF5900]/10 border border-[#FF5900]/20 text-[#FF5900] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div>
              <h2 className="text-[18px] font-semibold text-[#000000]">
                {this.props.fallbackTitle || 'Terminal Interrupted'}
              </h2>
              <p className="text-[14px] text-[#60646C] mt-2 leading-relaxed">
                A rendering glitch occurred in this view. Don't worry—all live tables, ongoing timers, and orders remain safely persisted in your local storage.
              </p>
            </div>

            {this.state.error && (
              <div className="bg-[#F3F3F7] p-3 rounded-[6px] text-left border border-[#B9BBC6]/40 max-h-48 overflow-y-auto space-y-1">
                <p className="text-[12px] font-mono text-[#CF1322] break-words font-semibold">
                  {this.state.error.name}: {this.state.error.message}
                </p>
                {import.meta.env.DEV && this.state.error.stack && (
                  <pre className="text-[12px] font-mono text-[#60646C] whitespace-pre-wrap max-h-24 overflow-y-auto">
                    {this.state.error.stack}
                  </pre>
                )}
                {import.meta.env.DEV && this.state.errorInfo?.componentStack && (
                  <pre className="text-[12px] font-mono text-[#0052CC] whitespace-pre-wrap max-h-24 overflow-y-auto">
                    {this.state.errorInfo.componentStack}
                  </pre>
                )}
              </div>
            )}

            {this.state.backupFeedback && (
              <div
                role={this.state.backupFeedback.type === 'error' ? 'alert' : 'status'}
                className={`p-3 rounded-[6px] text-xs font-medium border ${
                  this.state.backupFeedback.type === 'error'
                    ? 'bg-[#FFF1F0] border-[#CF1322]/30 text-[#CF1322]'
                    : 'bg-[#D1F4D2] border-[#096B1A]/30 text-[#096B1A]'
                }`}
              >
                {this.state.backupFeedback.message}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
              <button
                type="button"
                onClick={this.handleResetState}
                className="min-h-[44px] px-4 rounded-[8px] bg-[#C44200] hover:bg-[#B84100] active:bg-[#9E3400] text-white text-[14px] font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                Resume View
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="min-h-[44px] px-4 rounded-[8px] border border-[#B9BBC6] hover:bg-[#F3F3F7] text-[#15191E] text-[14px] font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Home className="w-4 h-4" />
                Reload Terminal
              </button>
              <button
                type="button"
                onClick={this.handleExportBackup}
                title="Download JSON copy of all local game sessions and orders"
                className="min-h-[44px] px-3 rounded-[8px] border border-[#B9BBC6] hover:bg-[#F3F3F7] text-[#60646C] text-[14px] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Save Backup
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
