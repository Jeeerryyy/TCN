import React, { useContext, useState, useEffect, useRef, useCallback } from 'react';
import { createHmrContext } from '../utils/hmrContext';
import { Customer, WalletTransaction, MembershipTier } from '../types/customer.types';
import { INITIAL_CUSTOMERS } from '../data/initialCustomers';
import { loadFromStorage, saveToStorage, clearCustomersStorage } from '../utils/storage';
import { dbService, mergeRemoteWithPending, getAdaptivePollMs } from '../services/db';
import { useAuth } from './AuthContext';
import { getLocalDateString, generateEntityId } from '../utils/formatters';

interface AddCustomerInput {
  name: string;
  phone: string;
  email?: string;
  tier?: MembershipTier;
  preferredGame?: 'pool' | 'snooker' | 'both';
  notes?: string;
}

interface CustomerContextType {
  customers: Customer[];
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  filteredCustomers: Customer[];
  getCustomerById: (id: string) => Customer | undefined;
  findCustomerByPhone: (phone: string) => Customer | undefined;
  addCustomer: (input: AddCustomerInput) => Customer;
  updateCustomer: (id: string, updates: Partial<Customer>) => void;
  topUpWallet: (customerId: string, amount: number, notes?: string) => void;
  deductWallet: (
    customerId: string,
    amount: number,
    billId: string,
    options?: { serverNewBalance?: number; txnId?: string }
  ) => boolean;
  clearAllCustomers: () => void;
  deleteCustomer: (id: string) => Promise<void>;
  walletTransactions: WalletTransaction[];
  refreshCustomers: () => Promise<void>;
  isLoading: boolean;
  isSyncing: boolean;
}

const CustomerContext = createHmrContext<CustomerContextType>('CustomerContext');

export const CustomerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isAdmin } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>(() =>
    loadFromStorage('customers', INITIAL_CUSTOMERS)
  );
  const customersRef = useRef<Customer[]>(customers);
  customersRef.current = customers;

  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>(() =>
    loadFromStorage('wallet_txns', [])
  );

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');

  const refreshCustomers = useCallback(async () => {
    setIsSyncing(true);
    try {
      const [remoteCustomers, remoteTxns] = await Promise.all([
        dbService.fetchCustomers(),
        dbService.fetchWalletTransactions(),
      ]);
      if (remoteCustomers) {
        const pending = dbService.getPendingEntityIds('customer');
        setCustomers((prev) => {
          const merged = mergeRemoteWithPending(remoteCustomers, prev, pending);
          saveToStorage('customers', merged);
          return merged;
        });
      }
      if (remoteTxns) {
        const pendingTopups = dbService.getPendingEntityIds('wallet_topup');
        const pendingDeducts = dbService.getPendingEntityIds('wallet_deduct');
        setWalletTransactions((prev) => {
          const remoteIds = new Set(remoteTxns.map((t) => t.id));
          const localPending = prev.filter(
            (t) =>
              !remoteIds.has(t.id) &&
              (pendingTopups.upserts.has(t.id) || pendingDeducts.upserts.has(t.id))
          );
          const merged = [...localPending, ...remoteTxns].slice(0, 1000);
          saveToStorage('wallet_txns', merged);
          return merged;
        });
      }
    } finally {
      setIsLoading(false);
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setIsLoading(false);
      setIsSyncing(false);
      return;
    }

    // Initial fetch from cloud on mount
    refreshCustomers();

    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleNext = () => {
      pollTimer = setTimeout(() => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          refreshCustomers();
        }
        scheduleNext();
      }, getAdaptivePollMs());
    };
    scheduleNext();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshCustomers();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    // Listen to live customer changes
    const unsubCustomer = dbService.onCustomerChange((cust, action) => {
      if (action === 'DELETE') {
        setCustomers((prev) => {
          const next = prev.filter((c) => c.id !== cust.id);
          saveToStorage('customers', next);
          return next;
        });
      } else {
        setCustomers((prev) => {
          const idx = prev.findIndex((c) => c.id === cust.id);
          let next: Customer[];
          if (idx > -1) {
            next = [...prev];
            next[idx] = { ...next[idx], ...cust };
          } else {
            next = [cust, ...prev];
          }
          saveToStorage('customers', next);
          return next;
        });
      }
    });

    const unsubWalletTxn = dbService.onWalletTransactionChange((txn, action) => {
      if (action === 'DELETE') return;
      setWalletTransactions((prev) => {
        if (prev.some((t) => t.id === txn.id)) return prev;
        const next = [txn, ...prev].slice(0, 1000);
        saveToStorage('wallet_txns', next);
        return next;
      });
    });

    return () => {
      if (pollTimer) clearTimeout(pollTimer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', handleVisibility);
      unsubCustomer();
      unsubWalletTxn();
    };
  }, [currentUser?.id]);

  useEffect(() => {
    saveToStorage('customers', customers);
  }, [customers]);

  useEffect(() => {
    saveToStorage('wallet_txns', walletTransactions);
  }, [walletTransactions]);

  const filteredCustomers = customers.filter((c) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      (c.email && c.email.toLowerCase().includes(q))
    );
  });

  const getCustomerById = (id: string) => customers.find((c) => c.id === id);

  const findCustomerByPhone = (phone: string) => {
    const clean = phone.replace(/[\s-]/g, '');
    return customers.find((c) => c.phone.replace(/[\s-]/g, '').includes(clean));
  };

  const addCustomer = (input: AddCustomerInput): Customer => {
    const newCustomer: Customer = {
      id: generateEntityId('cust'),
      name: input.name,
      phone: input.phone,
      email: input.email,
      tier: input.tier || 'standard',
      walletBalance: 0,
      totalVisits: 1,
      totalSpent: 0,
      preferredGame: input.preferredGame || 'both',
      memberSince: getLocalDateString(),
      lastVisit: getLocalDateString(),
      notes: input.notes,
    };

    setCustomers((prev) => [newCustomer, ...prev]);
    dbService.syncCustomer(newCustomer);
    return newCustomer;
  };

  const updateCustomer = (id: string, updates: Partial<Customer>) => {
    customersRef.current = customersRef.current.map((c) => (c.id === id ? { ...c, ...updates } : c));
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const updated = { ...c, ...updates };
          dbService.syncCustomer(updated);
          return updated;
        }
        return c;
      })
    );
  };

  const topUpWallet = (customerId: string, amount: number, notes?: string) => {
    if (amount <= 0 || !Number.isFinite(amount)) return;
    const target = customersRef.current.find((c) => c.id === customerId);
    if (!target) return;
    const txnId = generateEntityId('wtx');
    const description = notes || 'Prepaid Wallet Recharge';
    const performedBy = currentUser?.name || 'Operator';
    const optimisticBal = target.walletBalance + amount;
    const updatedCustomer: Customer = { ...target, walletBalance: optimisticBal };
    customersRef.current = customersRef.current.map((c) =>
      c.id === customerId ? updatedCustomer : c
    );

    const txn: WalletTransaction = {
      id: txnId,
      customerId,
      type: 'credit',
      amount,
      description,
      timestamp: new Date().toISOString(),
      balanceAfter: optimisticBal,
      performedBy,
    };

    setCustomers((prev) =>
      prev.map((c) => (c.id === customerId ? { ...c, walletBalance: c.walletBalance + amount } : c))
    );
    setWalletTransactions((txns) => [txn, ...txns]);

    void dbService
      .topUpWalletSafe(customerId, amount, txnId, description, performedBy)
      .then((res) => {
        if (!res.ok) {
          setCustomers((prev) => prev.map((c) => (c.id === customerId ? target : c)));
          setWalletTransactions((txns) => txns.filter((t) => t.id !== txnId));
          return;
        }
        if (res.newBalance !== undefined) {
          const authBal = res.newBalance;
          customersRef.current = customersRef.current.map((c) =>
            c.id === customerId ? { ...c, walletBalance: authBal } : c
          );
          setCustomers((prev) =>
            prev.map((c) => (c.id === customerId ? { ...c, walletBalance: authBal } : c))
          );
          setWalletTransactions((txns) =>
            txns.map((t) => (t.id === txnId ? { ...t, balanceAfter: authBal } : t))
          );
        }
      });
  };

  const deductWallet = (
    customerId: string,
    amount: number,
    billId: string,
    options?: { serverNewBalance?: number; txnId?: string }
  ): boolean => {
    if (amount < 0 || !Number.isFinite(amount)) return false;
    const customer = customersRef.current.find((c) => c.id === customerId);
    const hasAuthoritativeBalance = options?.serverNewBalance !== undefined;
    if (!hasAuthoritativeBalance && (!customer || customer.walletBalance < amount)) {
      return false;
    }

    const updatedBalance = hasAuthoritativeBalance
      ? Math.max(0, options!.serverNewBalance!)
      : Math.max(0, (customer?.walletBalance ?? 0) - amount);
    const txnId = options?.txnId || generateEntityId('wtx');
    const description = `Payment for Bill #${billId}`;
    const performedBy = currentUser?.name || 'Operator';

    if (customer) {
      const updatedCustomer: Customer = { ...customer, walletBalance: updatedBalance };
      customersRef.current = customersRef.current.map((c) =>
        c.id === customerId ? updatedCustomer : c
      );
    }

    const txn: WalletTransaction = {
      id: txnId,
      customerId,
      type: 'debit',
      amount,
      description,
      timestamp: new Date().toISOString(),
      balanceAfter: updatedBalance,
      referenceBillId: billId,
      performedBy,
    };

    setCustomers((prev) =>
      prev.map((c) => (c.id === customerId ? { ...c, walletBalance: updatedBalance } : c))
    );
    setWalletTransactions((txns) => (txns.some((t) => t.id === txnId) ? txns : [txn, ...txns]));

    // Only enqueue an offline RPC mutation when server deduction didn't run; never blind-upsert full customer row
    if (!hasAuthoritativeBalance && amount > 0) {
      dbService.enqueueOfflineWalletDeduct({
        id: txnId,
        customerId,
        amount,
        billId,
        description,
        performedBy,
      });
    }

    return true;
  };

  const deleteCustomer = async (id: string) => {
    if (!isAdmin) return;
    setCustomers((prev) => {
      const next = prev.filter((c) => c.id !== id);
      saveToStorage('customers', next);
      return next;
    });
    await dbService.deleteCustomerRemote(id);
  };

  const clearAllCustomers = () => {
    if (!isAdmin) return;
    setCustomers([]);
    setWalletTransactions([]);
    clearCustomersStorage();
    dbService.clearAllCustomersRemote();
  };

  return (
    <CustomerContext.Provider
      value={{
        customers,
        searchQuery,
        setSearchQuery,
        filteredCustomers,
        getCustomerById,
        findCustomerByPhone,
        addCustomer,
        updateCustomer,
        topUpWallet,
        deductWallet,
        deleteCustomer,
        clearAllCustomers,
        walletTransactions,
        refreshCustomers,
        isLoading,
        isSyncing,
      }}
    >
      {children}
    </CustomerContext.Provider>
  );
};

export const useCustomers = (): CustomerContextType => {
  const context = useContext(CustomerContext);
  if (!context) {
    throw new Error('useCustomers must be used within a CustomerProvider');
  }
  return context;
};
