import { ReceiptConfig, DEFAULT_RECEIPT_CONFIG } from '../types/receipt.types';
import { loadFromStorage, saveToStorage } from './storage';

const RECEIPT_CONFIG_STORAGE_KEY = 'tcn_receipt_template_config';
const RECEIPT_CHANNEL_NAME = 'tcn_receipt_updates';

let activeChannel: BroadcastChannel | null = null;
let subscriberCount = 0;

function acquireChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return null;
  if (!activeChannel) {
    try {
      activeChannel = new BroadcastChannel(RECEIPT_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return activeChannel;
}

function releaseChannelIfUnused(): void {
  if (subscriberCount <= 0 && activeChannel) {
    try {
      activeChannel.close();
    } catch {
      // Ignore already-closed channel
    }
    activeChannel = null;
  }
}

export function getReceiptConfig(): ReceiptConfig {
  const loaded = loadFromStorage<Partial<ReceiptConfig>>(
    RECEIPT_CONFIG_STORAGE_KEY,
    DEFAULT_RECEIPT_CONFIG
  );
  return { ...DEFAULT_RECEIPT_CONFIG, ...loaded };
}

export function saveReceiptConfig(config: ReceiptConfig, notifyTabs = true): void {
  saveToStorage(RECEIPT_CONFIG_STORAGE_KEY, config);
  if (!notifyTabs) return;
  const ch = acquireChannel();
  if (!ch) return;
  try {
    ch.postMessage({ type: 'RECEIPT_CONFIG_UPDATED', config });
  } catch {
    // Ignore error
  } finally {
    releaseChannelIfUnused();
  }
}

export function onReceiptConfigChange(callback: (config: ReceiptConfig) => void): () => void {
  const ch = acquireChannel();
  if (!ch) return () => {};
  subscriberCount += 1;

  const handler = (event: MessageEvent) => {
    if (event.data?.type === 'RECEIPT_CONFIG_UPDATED' && event.data.config) {
      callback(event.data.config);
    }
  };

  ch.addEventListener('message', handler);
  return () => {
    ch.removeEventListener('message', handler);
    subscriberCount = Math.max(0, subscriberCount - 1);
    releaseChannelIfUnused();
  };
}
