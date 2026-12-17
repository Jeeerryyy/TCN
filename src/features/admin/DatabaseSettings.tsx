/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState, useEffect, useRef } from 'react';
import {
  getSupabaseClient,
  testDatabaseConnection,
  setCustomDatabaseCredentials,
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
} from '../../services/supabaseClient';
import { dbService } from '../../services/db';
import { useTables } from '../../context/TableContext';
import { clearAllStorageData } from '../../utils/storage';
import { logger } from '../../utils/logger';
import {
  Database,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Server,
  Zap,
  Trash2,
  Save,
  FileCode,
  ExternalLink,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

export const DatabaseSettings: React.FC = () => {
  const { tables } = useTables();
  const isDevOverrideAllowed = Boolean(import.meta.env?.DEV);
  const [url, setUrl] = useState(() =>
    (isDevOverrideAllowed ? localStorage.getItem('tcn_live_db_url') : '') || SUPABASE_URL || ''
  );
  const [key, setKey] = useState(() =>
    (isDevOverrideAllowed ? localStorage.getItem('tcn_live_db_key') : '') || SUPABASE_ANON_KEY || ''
  );
  const [isTesting, setIsTesting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; latencyMs?: number } | null>(null);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [queueDepth, setQueueDepth] = useState<number>(() => dbService.getPendingQueueCount());
  const [isWipeConfirmOpen, setIsWipeConfirmOpen] = useState(false);

  const isConnected = !!getSupabaseClient();
  const projectRef = (() => {
    try {
      const parsed = new URL(url || SUPABASE_URL || '');
      return parsed.hostname.split('.')[0] || 'unconfigured';
    } catch {
      return 'unconfigured';
    }
  })();

  const initialProbeRef = useRef({ url, key });

  useEffect(() => {
    const unsubQ = dbService.onQueueCountChange((count) => setQueueDepth(count));
    const { url: initUrl, key: initKey } = initialProbeRef.current;
    if (initUrl && initKey && !initUrl.includes('mock-tcn')) {
      void (async () => {
        setIsTesting(true);
        const res = await testDatabaseConnection(initUrl, initKey);
        setTestResult(res);
        setIsTesting(false);
      })();
    }
    return () => unsubQ();
  }, []);

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    const res = await testDatabaseConnection(url, key);
    setTestResult(res);
    setIsTesting(false);
  };

  const handleSaveCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomDatabaseCredentials(url, key);
    handleTestConnection();
  };

  const handleSyncTablesToLiveDb = async () => {
    setIsSyncing(true);
    setSyncStatus('Synchronizing tables with live database...');
    try {
      for (const t of tables) {
        await dbService.syncTable(t);
      }
      setSyncStatus(`Successfully synchronized ${tables.length} tables to live database.`);
    } catch {
      setSyncStatus('Error synchronizing tables.');
    } finally {
      setIsSyncing(false);
      setTimeout(() => setSyncStatus(null), 4000);
    }
  };

  const handleWipeData = () => {
    setIsWipeConfirmOpen(true);
  };

  const confirmWipeData = () => {
    clearAllStorageData();
    window.location.reload();
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs uppercase font-semibold text-[#C44200] tracking-wider flex items-center gap-1.5 mb-1">
            <Database className="w-3.5 h-3.5 text-[#FF5900]" aria-hidden="true" /> Cloud Infrastructure
          </div>
          <h2 className="text-xl font-medium text-[#000000]">
            Database Connection & Live Status
          </h2>
          <p className="text-xs text-[#60646C] mt-0.5">
            Configure live PostgreSQL database (Supabase), test connection latency, and manage live data sync.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isConnected ? (
            <Badge variant="emerald" dot size="sm">
              Live Cloud Connected
            </Badge>
          ) : (
            <Badge variant="amber" dot size="sm">
              Local Offline Storage Mode
            </Badge>
          )}
        </div>
      </div>

      {/* Connection Status Card */}
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 sm:p-6 space-y-4 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#B9BBC6] gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-[6px] shrink-0 flex items-center justify-center ${
              isConnected ? 'bg-[#D1F4D2] text-[#096B1A]' : 'bg-[#FFA500]/15 text-[#875200]'
            }`}>
              <Server className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-medium text-[#000000]">
                {isConnected ? 'PostgreSQL Cloud Database Active' : 'Operating in Sanitized Local Mode'}
              </div>
              <div className="text-xs text-[#60646C]">
                {isConnected
                  ? 'All table sessions, orders, and settlements are synchronized with your cloud database.'
                  : 'System is running on sanitized local storage. Enter your live Supabase credentials below to connect.'}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isTesting}
            onClick={handleTestConnection}
            className="min-h-[44px] px-3.5 rounded-[8px] border border-[#15191E] bg-[#FFFFFF] hover:bg-[#15191E]/[0.05] text-xs font-normal text-[#15191E] transition-colors flex items-center justify-center gap-2 w-full sm:w-auto active:scale-[0.98]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
            <span>Test Connection</span>
          </button>
        </div>

        {/* Live Test Results Alert */}
        {testResult && (
          <div
            className={`p-4 rounded-[6px] text-xs font-medium border flex items-start gap-3 ${
              testResult.success
                ? 'bg-[#D1F4D2] border-[#096B1A]/30 text-[#096B1A]'
                : 'bg-[#FFF1F0] border-[#CF1322]/30 text-[#CF1322]'
            }`}
          >
            {testResult.success ? (
              <CheckCircle2 className="w-4 h-4 text-[#096B1A] shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <XCircle className="w-4 h-4 text-[#CF1322] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <div className="font-semibold">{testResult.message}</div>
              {testResult.latencyMs && (
                <div className="text-[12px] text-[#096B1A] font-mono tabular-nums mt-0.5 flex items-center gap-1">
                  <Zap className="w-3 h-3" aria-hidden="true" /> Round-trip Latency: {testResult.latencyMs}ms
                </div>
              )}
            </div>
          </div>
        )}

        {/* Credentials Form (Dev override only; read-only env status in production) */}
        {isDevOverrideAllowed ? (
          <form onSubmit={handleSaveCredentials} className="space-y-4 pt-2 text-xs">
            <div>
              <label htmlFor="db-supabase-url" className="block font-medium text-xs text-[#15191E] mb-1">
                Supabase Project URL
              </label>
              <input
                id="db-supabase-url"
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Enter your website URL"
                className="tcn-input font-mono"
              />
              <p className="text-[12px] text-[#60646C] mt-1">
                Find this in your Supabase Dashboard under Project Settings &gt; API.
              </p>
            </div>

            <div>
              <label htmlFor="db-supabase-key" className="block font-medium text-xs text-[#15191E] mb-1">
                Supabase Anon Public API Key
              </label>
              <input
                id="db-supabase-key"
                type="password"
                required
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="Enter your API key"
                className="tcn-input font-mono"
              />
              <p className="text-[12px] text-[#60646C] mt-1">
                Safe public anonymous key used for client authentication and row-level security.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-[8px] bg-[#C44200] hover:bg-[#B84100] active:bg-[#9E3400] text-white font-medium transition-colors border border-[rgba(66,87,138,0.15)] flex items-center justify-center gap-2 shadow-none w-full sm:w-auto"
              >
                <Save className="w-4 h-4" aria-hidden="true" /> Save &amp; Connect Database
              </button>

              {isConnected && (
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={handleSyncTablesToLiveDb}
                  className="min-h-[44px] px-4 rounded-[8px] border border-[#15191E] bg-[#FFFFFF] hover:bg-[#15191E]/[0.05] text-[#15191E] font-medium transition-colors flex items-center justify-center gap-2 w-full sm:w-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>Upload Sanitized Tables to Cloud</span>
                </button>
              )}
            </div>

            {syncStatus && (
              <div className="bg-[#D5E8FB] border border-[#0052CC]/30 p-3 rounded-[6px] text-xs font-semibold text-[#0052CC]">
                {syncStatus}
              </div>
            )}
          </form>
        ) : (
          <div className="pt-2 space-y-3 text-xs">
            <div className="bg-[#F3F3F7] border border-[#B9BBC6] rounded-[6px] p-3 space-y-1">
              <div className="font-semibold text-[#15191E]">
                Managed via Environment Variables
              </div>
              <p className="text-[#60646C]">
                Production builds lock database credentials to compile-time environment variables (
                <span className="font-mono text-[#15191E]">VITE_SUPABASE_URL</span> /{' '}
                <span className="font-mono text-[#15191E]">VITE_SUPABASE_ANON_KEY</span>) to prevent runtime override tampering.
              </p>
            </div>

            {isConnected && (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={handleSyncTablesToLiveDb}
                  className="min-h-[44px] px-4 rounded-[8px] border border-[#15191E] bg-[#FFFFFF] hover:bg-[#15191E]/[0.05] text-[#15191E] font-medium transition-colors flex items-center justify-center gap-2 w-full sm:w-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>Upload Sanitized Tables to Cloud</span>
                </button>
              </div>
            )}

            {syncStatus && (
              <div className="bg-[#D5E8FB] border border-[#0052CC]/30 p-3 rounded-[6px] text-xs font-semibold text-[#0052CC]">
                {syncStatus}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Supabase Cloud Project & Schema Card */}
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 sm:p-6 space-y-4 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#B9BBC6] gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[6px] shrink-0 bg-[#D5E8FB] text-[#0052CC] flex items-center justify-center">
              <FileCode className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-[#000000]">
                Connected Cloud Project: <span className="font-mono text-[#0052CC]">{projectRef}</span>
              </div>
              <div className="text-xs text-[#60646C]">
                Pending Offline Queue: <span className="font-mono tabular-nums text-[#15191E]">{queueDepth}</span> · Recent Errors:{' '}
                <span className="font-mono tabular-nums text-[#15191E]">{logger.getRecentDiagnostics().filter((e) => e.level === 'error').length}</span>
              </div>
              <div className="text-xs text-[#60646C] mt-0.5 break-words">
                PostgreSQL schema setup script is prepared in <span className="font-mono text-[#15191E]">supabase/full_schema_setup.sql</span>
              </div>
            </div>
          </div>

          {projectRef !== 'unconfigured' && !projectRef.includes('127') && (
            <a
              href={`https://supabase.com/dashboard/project/${projectRef}/sql/new`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-3.5 rounded-[6px] border border-[#0052CC] bg-[#D5E8FB]/40 hover:bg-[#D5E8FB]/80 text-xs font-medium text-[#0052CC] transition-colors flex items-center justify-center gap-2 w-full sm:w-auto whitespace-nowrap shrink-0"
            >
              <span>Open Supabase SQL Editor</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}
        </div>

        <div className="text-xs text-[#60646C] space-y-1.5 bg-[#F3F3F7] p-3 rounded-[6px] border border-[#B9BBC6]">
          <div className="font-semibold text-[#15191E]">Quick 1-Click Sync Instructions:</div>
          <ol className="list-decimal list-inside space-y-1">
            <li>Click <strong>Open Supabase SQL Editor</strong> above.</li>
            <li>Copy and paste the contents of <span className="font-mono text-[#15191E]">supabase/full_schema_setup.sql</span>.</li>
            <li>Click <strong>Run</strong> in Supabase. All tables, RLS policies, and realtime publications will instantly be created!</li>
          </ol>
        </div>
      </div>

      {/* Data Hygiene & Sanitization Utility Card */}
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 sm:p-6 space-y-4 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium text-[#000000]">
              Data Sanitization &amp; Reset
            </h3>
            <p className="text-xs text-[#60646C] mt-0.5">
              Reset cached browser storage to guarantee 100% clean venue state without test artifacts.
            </p>
          </div>

          <button
            type="button"
            onClick={handleWipeData}
            className="min-h-[44px] px-4 rounded-[8px] bg-[#FFF1F0] hover:bg-[#FFCCC7]/60 text-[#CF1322] border border-[#FFCCC7] text-xs font-medium transition-colors flex items-center justify-center gap-1.5 w-full sm:w-auto shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Purge Cache &amp; Reset
          </button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={isWipeConfirmOpen}
        onClose={() => setIsWipeConfirmOpen(false)}
        onConfirm={confirmWipeData}
        title="Purge Local Browser Cache"
        message="This will clear all local browser storage sessions, transactions, and bookings and reload into default sanitized local data."
        confirmLabel="Purge Cache & Reload"
        variant="danger"
        requireTypedText="RESET"
      />
    </div>
  );
};
