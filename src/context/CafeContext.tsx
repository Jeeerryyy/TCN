import React, { useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { createHmrContext } from '../utils/hmrContext';
import {
  MenuItem,
  CafeOrder,
  OrderItem,
  KitchenStatus,
  StockUnit,
  StockMovement,
  StockMovementType,
  STOCK_UNIT_OPTIONS,
} from '../types/cafe.types';
import { INITIAL_MENU_ITEMS, INITIAL_ORDERS } from '../data/initialMenu';
import { loadFromStorage, saveToStorage } from '../utils/storage';
import { useTables } from './TableContext';
import {
  dbService,
  mergeRemoteWithPending,
  getAdaptivePollMs,
  StockAdjustRequest,
  StockAdjustResult,
} from '../services/db';
import { useAuth } from './AuthContext';
import { generateEntityId, getLocalDateString } from '../utils/formatters';
import { isItemLowStock, isItemOutOfStock } from '../utils/tableType';

interface CartItem extends OrderItem {
  id: string; // generated client cart entry key
}

export interface ReconcileItemsStockParams {
  prevItems: { menuItemId?: string; name: string; quantity: number }[];
  nextItems: { menuItemId?: string; name: string; quantity: number }[];
  referenceId: string;
  mode: 'sale' | 'order_edit' | 'bill_edit' | 'bill_void';
  reasonPrefix?: string;
  movementKeySuffix?: string;
  enforceStock?: boolean;
}

export interface AdjustItemStockParams {
  itemId: string;
  delta: number;
  movementType: StockMovementType;
  reason?: string;
  referenceId?: string;
  unitCost?: number;
  supplierName?: string;
  movementDate?: string;
  unit?: StockUnit;
  lowStockThreshold?: number;
  allowDecimal?: boolean;
  movementId?: string;
}

interface CafeContextType {
  menu: MenuItem[];
  orders: CafeOrder[];
  stockMovements: StockMovement[];
  lowStockItems: MenuItem[];
  cart: CartItem[];
  cartDestination: 'table' | 'counter' | 'takeaway';
  selectedTableId: string;
  cartCustomerName: string;
  cartCustomerPhone: string;

  // Cart Actions
  addToCart: (item: MenuItem, notes?: string) => boolean;
  removeFromCart: (cartItemId: string) => void;
  updateCartQuantity: (cartItemId: string, quantity: number) => boolean;
  clearCart: () => void;
  setCartDestination: (dest: 'table' | 'counter' | 'takeaway') => void;
  setSelectedTableId: (tableId: string) => void;
  setCartCustomerName: (name: string) => void;
  setCartCustomerPhone: (phone: string) => void;
  submitCartOrder: () => Promise<{ ok: boolean; order?: CafeOrder; error?: string }>;

  // Stock & Inventory Actions
  getAvailableStockForMenuItem: (menuItemId: string) => number | null;
  adjustItemStock: (params: AdjustItemStockParams) => Promise<StockAdjustResult>;
  reconcileItemsStockDelta: (params: ReconcileItemsStockParams) => Promise<{ ok: boolean; error?: string }>;

  // Menu Admin Actions
  toggleItemAvailability: (itemId: string) => void;
  addMenuItem: (item: Omit<MenuItem, 'id'>) => void;
  updateMenuItem: (itemId: string, updates: Partial<MenuItem>) => void;
  deleteMenuItem: (itemId: string) => void;
  resetMenuToDefault: () => void;

  // Kitchen KOT Actions
  updateOrderStatus: (orderId: string, status: KitchenStatus) => void;
  markOrdersBilled: (orderIds: string[], billId?: string) => void;
  deleteOrder: (orderId: string) => Promise<void>;
  softDeleteOrder: (orderId: string, reason: string, adminPin: string, staffName: string) => Promise<{ success: boolean; error?: string }>;

  // Table Attached Orders Management
  addItemToTableOrder: (
    tableId: string,
    item: { menuItemId?: string; name: string; price: number; quantity: number; notes?: string }
  ) => Promise<{ ok: boolean; order?: CafeOrder; error?: string }>;
  updateTableOrderItemQty: (
    orderId: string,
    itemIndex: number,
    delta: number
  ) => Promise<{ ok: boolean; error?: string }>;
  removeTableOrderItem: (orderId: string, itemIndex: number) => void;

  activeKitchenOrders: CafeOrder[];
  refreshCafe: () => Promise<void>;
  isLoading: boolean;
  isSyncing: boolean;
}

const CafeContext = createHmrContext<CafeContextType>('CafeContext');

function mergeInventoryPatchesOntoMenu(
  baseMenu: MenuItem[],
  patches: (Partial<MenuItem> & { id: string })[]
): MenuItem[] {
  if (!patches || patches.length === 0) return baseMenu;
  const patchMap = new Map(patches.map((p) => [p.id, p]));
  return baseMenu.map((item) => {
    const patch = patchMap.get(item.id);
    if (!patch) return item;
    return {
      ...item,
      trackStock: patch.trackStock ?? item.trackStock,
      unit: patch.unit ?? item.unit,
      allowDecimal: patch.allowDecimal ?? item.allowDecimal,
      openingStock: patch.openingStock ?? item.openingStock,
      currentStock: patch.currentStock ?? item.currentStock,
      lowStockThreshold: patch.lowStockThreshold ?? item.lowStockThreshold,
      costPrice: patch.costPrice ?? item.costPrice,
      supplierName: patch.supplierName ?? item.supplierName,
      isAvailable: patch.trackStock
        ? (patch.currentStock ?? 0) > 0 && (patch.isAvailable ?? item.isAvailable)
        : (patch.isAvailable ?? item.isAvailable),
    };
  });
}

function roundQty(val: number, allowDecimal?: boolean): number {
  if (allowDecimal) return Math.round(val * 1000) / 1000;
  return Math.round(val);
}

export const CafeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { tables, linkCafeOrderToTable } = useTables();
  const { currentUser, pins } = useAuth();

  const [menu, setMenu] = useState<MenuItem[]>(() => {
    const loaded = loadFromStorage('menu', INITIAL_MENU_ITEMS);
    const existingIds = new Set(loaded.map((m: MenuItem) => m.id));
    const missing = INITIAL_MENU_ITEMS.filter((item) => !existingIds.has(item.id));
    if (missing.length > 0) {
      const merged = [...loaded, ...missing];
      saveToStorage('menu', merged);
      return merged;
    }
    return loaded;
  });

  const [orders, setOrders] = useState<CafeOrder[]>(() =>
    loadFromStorage('orders', INITIAL_ORDERS)
  );

  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() =>
    loadFromStorage<StockMovement[]>('stock_movements', [])
  );

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Active POS cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartDestination, setCartDestination] = useState<'table' | 'counter' | 'takeaway'>('counter');
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [cartCustomerName, setCartCustomerName] = useState<string>('');
  const [cartCustomerPhone, setCartCustomerPhone] = useState<string>('');

  const menuRef = useRef<MenuItem[]>(menu);
  const ordersRef = useRef<CafeOrder[]>(orders);
  const cartRef = useRef<CartItem[]>(cart);
  const stockMovementsRef = useRef<StockMovement[]>(stockMovements);
  const inFlightCartOrderRef = useRef<boolean>(false);

  menuRef.current = menu;
  ordersRef.current = orders;
  cartRef.current = cart;
  stockMovementsRef.current = stockMovements;

  const commitMenu = useCallback((updater: (prev: MenuItem[]) => MenuItem[]) => {
    const next = updater(menuRef.current);
    menuRef.current = next;
    setMenu(next);
    saveToStorage('menu', next);
    return next;
  }, []);

  const commitOrders = useCallback((updater: (prev: CafeOrder[]) => CafeOrder[]) => {
    const next = updater(ordersRef.current);
    ordersRef.current = next;
    setOrders(next);
    saveToStorage('orders', next);
    return next;
  }, []);

  const commitStockMovements = useCallback((updater: (prev: StockMovement[]) => StockMovement[]) => {
    const next = updater(stockMovementsRef.current).slice(0, 500);
    stockMovementsRef.current = next;
    setStockMovements(next);
    saveToStorage('stock_movements', next);
    return next;
  }, []);

  const refreshCafe = useCallback(async () => {
    setIsSyncing(true);
    try {
      const [remoteMenu, remoteOrders, remoteInventory, remoteMovements] = await Promise.all([
        dbService.fetchMenu(),
        dbService.fetchOrders(),
        dbService.fetchInventory(),
        dbService.fetchStockMovements(),
      ]);

      commitMenu((prevMenu) => {
        const prevStockById = new Map(prevMenu.map((m) => [m.id, m]));
        const base =
          remoteMenu && remoteMenu.length > 0
            ? remoteMenu.map((rm) => {
                const local = prevStockById.get(rm.id);
                if (!local) return rm;
                return {
                  ...rm,
                  trackStock: rm.trackStock ?? local.trackStock,
                  unit: rm.unit ?? local.unit,
                  allowDecimal: rm.allowDecimal ?? local.allowDecimal,
                  openingStock: local.openingStock ?? rm.openingStock,
                  currentStock: local.currentStock ?? rm.currentStock,
                  lowStockThreshold: rm.lowStockThreshold ?? local.lowStockThreshold,
                  costPrice: rm.costPrice ?? local.costPrice,
                  supplierName: rm.supplierName ?? local.supplierName,
                };
              })
            : prevMenu;

        return remoteInventory && remoteInventory.length > 0
          ? mergeInventoryPatchesOntoMenu(base, remoteInventory)
          : base;
      });

      if (remoteOrders) {
        const pending = dbService.getPendingEntityIds('order');
        commitOrders((prev) => mergeRemoteWithPending(remoteOrders, prev, pending));
      }

      if (remoteMovements) {
        commitStockMovements((prev) => {
          const remoteIds = new Set(remoteMovements.map((m) => m.id));
          const localOnly = prev.filter((m) => !remoteIds.has(m.id));
          return [...localOnly, ...remoteMovements].sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          );
        });
      }
    } finally {
      setIsLoading(false);
      setIsSyncing(false);
    }
  }, [commitMenu, commitOrders, commitStockMovements]);

  useEffect(() => {
    if (!currentUser) {
      setIsLoading(false);
      setIsSyncing(false);
      return;
    }

    // Initial mount sync
    refreshCafe();

    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleNext = () => {
      pollTimer = setTimeout(() => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          refreshCafe();
        }
        scheduleNext();
      }, getAdaptivePollMs());
    };
    scheduleNext();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshCafe();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    // Listen to live cafe orders
    const unsubOrder = dbService.onOrderChange((order, action) => {
      if (action === 'DELETE') {
        commitOrders((prev) => prev.filter((o) => o.id !== order.id));
      } else {
        commitOrders((prev) => {
          const idx = prev.findIndex((o) => o.id === order.id);
          if (idx > -1) {
            const next = [...prev];
            next[idx] = order;
            return next;
          }
          return [order, ...prev];
        });
      }
    });

    // Listen to live menu changes while preserving live inventory quantities
    const unsubMenu = dbService.onMenuChange((newMenu) => {
      if (newMenu && newMenu.length > 0) {
        commitMenu((prev) => {
          const stockPatches = prev
            .filter((m) => m.trackStock || m.currentStock !== undefined)
            .map((m) => ({
              id: m.id,
              trackStock: m.trackStock,
              unit: m.unit,
              allowDecimal: m.allowDecimal,
              openingStock: m.openingStock,
              currentStock: m.currentStock,
              lowStockThreshold: m.lowStockThreshold,
              costPrice: m.costPrice,
              supplierName: m.supplierName,
            }));
          return mergeInventoryPatchesOntoMenu(newMenu, stockPatches);
        });
      }
    });

    // Listen to live stock updates from Postgres / cross-tab BroadcastChannel
    const unsubInventory = dbService.onInventoryChange((patch, action) => {
      if (action === 'DELETE') return;
      commitMenu((prev) => mergeInventoryPatchesOntoMenu(prev, [patch]));
    });

    const unsubMovement = dbService.onStockMovementChange((mov, action) => {
      if (action === 'DELETE') return;
      commitStockMovements((prev) => {
        if (prev.some((m) => m.id === mov.id)) return prev;
        return [mov, ...prev];
      });
    });

    return () => {
      if (pollTimer) clearTimeout(pollTimer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', handleVisibility);
      unsubOrder();
      unsubMenu();
      unsubInventory();
      unsubMovement();
    };
  }, [currentUser?.id, refreshCafe, commitMenu, commitOrders, commitStockMovements]);

  useEffect(() => {
    saveToStorage('menu', menu);
  }, [menu]);

  useEffect(() => {
    saveToStorage('orders', orders);
  }, [orders]);

  useEffect(() => {
    saveToStorage('stock_movements', stockMovements);
  }, [stockMovements]);

  const getAvailableStockForMenuItem = useCallback((menuItemId: string): number | null => {
    const item = menuRef.current.find((m) => m.id === menuItemId);
    if (!item || !item.trackStock) return null;
    return Number(item.currentStock ?? 0);
  }, []);

  const resolveMenuItemMatch = useCallback(
    (itemRef: { menuItemId?: string; name: string }): MenuItem | undefined => {
      if (itemRef.menuItemId) {
        const byId = menuRef.current.find((m) => m.id === itemRef.menuItemId);
        if (byId) return byId;
      }
      const norm = itemRef.name.trim().toLowerCase();
      if (!norm) return undefined;
      return menuRef.current.find((m) => m.name.trim().toLowerCase() === norm);
    },
    []
  );

  const adjustItemStock = useCallback(
    async (params: AdjustItemStockParams): Promise<StockAdjustResult> => {
      const targetItem = menuRef.current.find((m) => m.id === params.itemId);
      if (!targetItem) {
        return { ok: false, error: 'Menu item not found' };
      }

      const movementId = params.movementId || generateEntityId('stk');

      // Local idempotency guard
      const alreadyApplied = stockMovementsRef.current.find((m) => m.id === movementId);
      if (alreadyApplied) {
        return {
          ok: true,
          skipped: false,
          newStock: alreadyApplied.stockAfter,
          stockBefore: alreadyApplied.stockBefore,
          movementId,
        };
      }

      // Automatic POS deduct/restore only applies to stock-tracked items
      if (
        !targetItem.trackStock &&
        (params.movementType === 'sale_deduct' ||
          params.movementType === 'order_restore' ||
          params.movementType === 'bill_void_restore')
      ) {
        return {
          ok: true,
          skipped: true,
          newStock: targetItem.currentStock ?? 0,
          stockBefore: targetItem.currentStock ?? 0,
        };
      }

      const allowDecimal = params.allowDecimal ?? targetItem.allowDecimal ?? false;
      const effUnit = params.unit ?? targetItem.unit ?? 'piece';
      const stockBefore = Number(targetItem.currentStock ?? 0);
      let effectiveDelta = 0;
      let stockAfter = stockBefore;

      if (params.movementType === 'opening') {
        if (params.delta < 0) {
          return { ok: false, error: 'Opening stock cannot be negative.' };
        }
        stockAfter = roundQty(params.delta, allowDecimal);
        effectiveDelta = roundQty(stockAfter - stockBefore, allowDecimal);
      } else {
        effectiveDelta = roundQty(params.delta, allowDecimal);
        stockAfter = roundQty(stockBefore + effectiveDelta, allowDecimal);
      }

      if (stockAfter < 0) {
        return {
          ok: false,
          error: `Insufficient stock for ${targetItem.name} (Available: ${stockBefore} ${effUnit})`,
        };
      }

      const effThreshold = params.lowStockThreshold ?? targetItem.lowStockThreshold ?? 5;
      const effDate = params.movementDate || getLocalDateString();
      const effUnitCost =
        params.unitCost !== undefined
          ? params.unitCost
          : params.movementType === 'restock' || params.movementType === 'opening'
          ? targetItem.costPrice
          : undefined;
      const performer = currentUser?.name || 'Operator';
      const role: 'admin' | 'staff' = currentUser?.role === 'admin' ? 'admin' : 'staff';

      // Optimistic local state + audit entry update immediately
      const newMovement: StockMovement = {
        id: movementId,
        menuItemId: targetItem.id,
        itemName: targetItem.name,
        movementType: params.movementType,
        qtyDelta: effectiveDelta,
        stockBefore,
        stockAfter,
        unit: effUnit,
        unitCost: effUnitCost,
        totalCost:
          effUnitCost !== undefined ? Math.round(Math.abs(effectiveDelta) * effUnitCost * 100) / 100 : undefined,
        supplierName: params.supplierName ?? targetItem.supplierName,
        referenceId: params.referenceId,
        reason: params.reason,
        performedBy: performer,
        performedRole: role,
        movementDate: effDate,
        createdAt: new Date().toISOString(),
      };

      const updatedItem: MenuItem = {
        ...targetItem,
        trackStock: true,
        unit: effUnit,
        allowDecimal,
        openingStock:
          params.movementType === 'opening' ? stockAfter : targetItem.openingStock ?? stockAfter,
        currentStock: stockAfter,
        lowStockThreshold: effThreshold,
        costPrice:
          params.unitCost !== undefined && (params.movementType === 'restock' || params.movementType === 'opening')
            ? params.unitCost
            : targetItem.costPrice,
        supplierName: params.supplierName || targetItem.supplierName,
        isAvailable: stockAfter > 0,
      };

      commitMenu((prev) => prev.map((m) => (m.id === updatedItem.id ? updatedItem : m)));
      commitStockMovements((prev) => [newMovement, ...prev]);

      const rpcReq: StockAdjustRequest = {
        movementId,
        itemId: targetItem.id,
        delta: params.delta,
        movementType: params.movementType,
        performedBy: performer,
        performedRole: role,
        reason: params.reason,
        referenceId: params.referenceId,
        unitCost: effUnitCost,
        supplierName: params.supplierName,
        movementDate: effDate,
        unit: effUnit,
        lowStockThreshold: effThreshold,
        allowDecimal,
      };

      let result = await dbService.adjustStockAtomic(rpcReq);
      if (!result.ok && result.error?.toLowerCase().includes('not found')) {
        await dbService.upsertMenuItemMeta({ ...updatedItem, currentStock: stockBefore });
        result = await dbService.adjustStockAtomic(rpcReq);
      }

      if (!result.ok) {
        // Rollback local optimistic mutation on authoritative server rejection (e.g. concurrent sale depleted stock)
        commitMenu((prev) => prev.map((m) => (m.id === targetItem.id ? targetItem : m)));
        commitStockMovements((prev) => prev.filter((m) => m.id !== movementId));
        return result;
      }

      if (result.newStock !== undefined && !result.queuedOffline && result.newStock !== stockAfter) {
        const authoritativeStock = result.newStock;
        commitMenu((prev) =>
          prev.map((m) =>
            m.id === targetItem.id
              ? { ...m, currentStock: authoritativeStock, isAvailable: authoritativeStock > 0 }
              : m
          )
        );
      }

      return { ...result, stockBefore, newStock: result.newStock ?? stockAfter, movementId };
    },
    [commitMenu, commitStockMovements, currentUser]
  );

  const reconcileItemsStockDelta = useCallback(
    async (params: ReconcileItemsStockParams): Promise<{ ok: boolean; error?: string }> => {
      const prevQtyByItem = new Map<string, number>();
      const nextQtyByItem = new Map<string, number>();
      const itemMap = new Map<string, MenuItem>();

      for (const p of params.prevItems) {
        const match = resolveMenuItemMatch(p);
        if (!match || !match.trackStock) continue;
        itemMap.set(match.id, match);
        prevQtyByItem.set(match.id, (prevQtyByItem.get(match.id) || 0) + (p.quantity || 0));
      }

      for (const n of params.nextItems) {
        const match = resolveMenuItemMatch(n);
        if (!match || !match.trackStock) continue;
        itemMap.set(match.id, match);
        nextQtyByItem.set(match.id, (nextQtyByItem.get(match.id) || 0) + (n.quantity || 0));
      }

      const diffs: { item: MenuItem; diff: number }[] = [];
      for (const [id, item] of itemMap.entries()) {
        const prevQty = prevQtyByItem.get(id) || 0;
        const nextQty = nextQtyByItem.get(id) || 0;
        const diff = roundQty(nextQty - prevQty, item.allowDecimal);
        if (diff !== 0) {
          if (diff > 0 && params.enforceStock !== false && (item.currentStock ?? 0) < diff) {
            return {
              ok: false,
              error: `Insufficient stock for ${item.name} (Available: ${item.currentStock ?? 0} ${item.unit || 'pcs'})`,
            };
          }
          diffs.push({ item, diff });
        }
      }

      for (const { item, diff } of diffs) {
        const movementType: StockMovementType =
          diff > 0
            ? 'sale_deduct'
            : params.mode === 'bill_void'
            ? 'bill_void_restore'
            : 'order_restore';

        const suffix = params.movementKeySuffix
          ? `_${params.movementKeySuffix}_${item.id}`
          : `_${generateEntityId('').slice(0, 6)}`;

        const res = await adjustItemStock({
          itemId: item.id,
          delta: -diff,
          movementType,
          referenceId: params.referenceId,
          reason:
            params.reasonPrefix ||
            (diff > 0 ? `POS sale deduction (${params.referenceId})` : `Stock restored (${params.referenceId})`),
          movementId: `stk_${params.referenceId}${suffix}`,
        });

        if (!res.ok) {
          return { ok: false, error: res.error };
        }
      }

      return { ok: true };
    },
    [adjustItemStock, resolveMenuItemMatch]
  );

  const addToCart = (item: MenuItem, notes?: string): boolean => {
    const freshMenuItem = menuRef.current.find((m) => m.id === item.id) || item;
    if (isItemOutOfStock(freshMenuItem) || !freshMenuItem.isAvailable) {
      return false;
    }

    const inCartQty = cartRef.current
      .filter((ci) => ci.menuItemId === item.id)
      .reduce((sum, ci) => sum + ci.quantity, 0);

    if (freshMenuItem.trackStock && inCartQty + 1 > (freshMenuItem.currentStock ?? 0)) {
      return false;
    }

    const prev = cartRef.current;
    const existingIndex = prev.findIndex(
      (ci) => ci.menuItemId === item.id && (ci.notes || '') === (notes || '')
    );

    let next: CartItem[];
    if (existingIndex > -1) {
      next = [...prev];
      next[existingIndex] = { ...next[existingIndex], quantity: next[existingIndex].quantity + 1 };
    } else {
      next = [
        ...prev,
        {
          id: generateEntityId('ci'),
          menuItemId: item.id,
          name: item.name,
          price: item.price,
          quantity: 1,
          notes,
        },
      ];
    }
    cartRef.current = next;
    setCart(next);
    return true;
  };

  const removeFromCart = (cartItemId: string) => {
    const next = cartRef.current.filter((ci) => ci.id !== cartItemId);
    cartRef.current = next;
    setCart(next);
  };

  const updateCartQuantity = (cartItemId: string, quantity: number): boolean => {
    if (quantity <= 0) {
      removeFromCart(cartItemId);
      return true;
    }

    const target = cartRef.current.find((ci) => ci.id === cartItemId);
    if (!target) return false;

    const menuItem = menuRef.current.find((m) => m.id === target.menuItemId);
    if (menuItem?.trackStock) {
      const otherQty = cartRef.current
        .filter((ci) => ci.id !== cartItemId && ci.menuItemId === target.menuItemId)
        .reduce((sum, ci) => sum + ci.quantity, 0);
      if (otherQty + quantity > (menuItem.currentStock ?? 0)) {
        return false;
      }
    }

    const next = cartRef.current.map((ci) => (ci.id === cartItemId ? { ...ci, quantity } : ci));
    cartRef.current = next;
    setCart(next);
    return true;
  };

  const clearCart = () => {
    cartRef.current = [];
    setCart([]);
    setCartCustomerName('');
    setCartCustomerPhone('');
  };

  const submitCartOrder = async (): Promise<{ ok: boolean; order?: CafeOrder; error?: string }> => {
    if (inFlightCartOrderRef.current) {
      return { ok: false, error: 'Order dispatch already in progress.' };
    }
    const currentCart = cartRef.current;
    if (currentCart.length === 0) {
      return { ok: false, error: 'Cart is empty.' };
    }

    inFlightCartOrderRef.current = true;
    try {
      // Local pre-check across aggregated cart lines
      const neededById = new Map<string, number>();
      for (const ci of currentCart) {
        neededById.set(ci.menuItemId, (neededById.get(ci.menuItemId) || 0) + ci.quantity);
      }
      for (const [id, needed] of neededById.entries()) {
        const mi = menuRef.current.find((m) => m.id === id);
        if (mi?.trackStock && (mi.currentStock ?? 0) < needed) {
          return {
            ok: false,
            error: `Insufficient stock for ${mi.name} (Available: ${mi.currentStock ?? 0} ${mi.unit || 'pcs'})`,
          };
        }
      }

      const subtotal = currentCart.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const orderNumber = `ORD-${generateEntityId('').slice(0, 6).toUpperCase()}`;

      let tableName: string | undefined;
      if (cartDestination === 'table' && selectedTableId) {
        tableName = tables.find((t) => t.id === selectedTableId)?.name;
      }

      const newOrder: CafeOrder = {
        id: generateEntityId('ord'),
        orderNumber,
        destination: cartDestination,
        tableId: cartDestination === 'table' ? selectedTableId : undefined,
        tableName,
        customerName: cartCustomerName || (tableName ? `Guest @ ${tableName}` : 'Counter Guest'),
        customerPhone: cartCustomerPhone || undefined,
        items: currentCart.map(({ menuItemId, name, price, quantity, notes }) => ({
          menuItemId,
          name,
          price,
          quantity,
          notes,
        })),
        subtotal,
        status: 'pending',
        isBilled: false,
        createdAt: new Date().toISOString(),
      };

      // Verify & reserve inventory stock on Postgres BEFORE syncing KOT order across devices
      const stockRes = await reconcileItemsStockDelta({
        prevItems: [],
        nextItems: newOrder.items,
        referenceId: newOrder.id,
        mode: 'sale',
        reasonPrefix: `POS KOT #${newOrder.orderNumber}`,
        movementKeySuffix: 'kot',
        enforceStock: true,
      });
      if (!stockRes.ok) {
        void refreshCafe();
        return {
          ok: false,
          error: stockRes.error || 'Insufficient stock — another terminal may have sold the remaining quantity.',
        };
      }

      commitOrders((prev) => [newOrder, ...prev]);

      // Attach order directly to the table session so it rolls into the final bill
      if (cartDestination === 'table' && selectedTableId) {
        linkCafeOrderToTable(selectedTableId, newOrder.id);
      }

      dbService.syncOrder(newOrder);
      clearCart();
      return { ok: true, order: newOrder };
    } finally {
      inFlightCartOrderRef.current = false;
    }
  };

  const toggleItemAvailability = (itemId: string) => {
    const next = commitMenu((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, isAvailable: !item.isAvailable } : item))
    );
    dbService.syncMenu(next);
    const updated = next.find((m) => m.id === itemId);
    if (updated) {
      void dbService.upsertMenuItemMeta(updated);
    }
  };

  const addMenuItem = (itemData: Omit<MenuItem, 'id'>) => {
    const unit: StockUnit = itemData.unit || 'piece';
    const unitDef = STOCK_UNIT_OPTIONS.find((u) => u.value === unit);
    const trackStock = Boolean(itemData.trackStock);
    const openingStock = trackStock ? Math.max(0, Number(itemData.openingStock ?? itemData.currentStock ?? 0)) : 0;

    const newItem: MenuItem = {
      ...itemData,
      id: generateEntityId('m'),
      trackStock,
      unit,
      allowDecimal: itemData.allowDecimal ?? unitDef?.defaultDecimal ?? false,
      openingStock,
      currentStock: trackStock ? 0 : undefined,
      lowStockThreshold: itemData.lowStockThreshold ?? 5,
      costPrice: itemData.costPrice ?? 0,
      supplierName: itemData.supplierName,
    };

    const next = commitMenu((prev) => [newItem, ...prev]);
    dbService.syncMenu(next);
    void dbService.upsertMenuItemMeta(newItem).then(() => {
      if (trackStock && openingStock > 0) {
        void adjustItemStock({
          itemId: newItem.id,
          delta: openingStock,
          movementType: 'opening',
          reason: 'Initial opening stock',
          unitCost: newItem.costPrice,
          supplierName: newItem.supplierName,
          unit,
          lowStockThreshold: newItem.lowStockThreshold,
          allowDecimal: newItem.allowDecimal,
          movementId: `stk_open_${newItem.id}`,
        });
      }
    });
  };

  const updateMenuItem = (itemId: string, updates: Partial<MenuItem>) => {
    const next = commitMenu((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, ...updates } : item))
    );
    dbService.syncMenu(next);
    const updated = next.find((m) => m.id === itemId);
    if (updated) {
      void dbService.upsertMenuItemMeta(updated);
    }
  };

  const deleteMenuItem = (itemId: string) => {
    const next = commitMenu((prev) => prev.filter((item) => item.id !== itemId));
    dbService.syncMenu(next);
    void dbService.deleteMenuItemMeta(itemId);
  };

  const resetMenuToDefault = () => {
    commitMenu(() => INITIAL_MENU_ITEMS);
    dbService.syncMenu(INITIAL_MENU_ITEMS);
  };

  const updateOrderStatus = (orderId: string, status: KitchenStatus) => {
    let changed: CafeOrder | undefined;
    commitOrders((prev) =>
      prev.map((order) => {
        if (order.id === orderId) {
          changed = {
            ...order,
            status,
            servedAt: status === 'served' && !order.servedAt ? new Date().toISOString() : order.servedAt,
          };
          return changed;
        }
        return order;
      })
    );
    if (changed) {
      dbService.syncOrder(changed);
    }
  };

  const markOrdersBilled = (orderIds: string[], billId?: string) => {
    if (!orderIds || orderIds.length === 0) return;
    const idSet = new Set(orderIds);
    const touched: CafeOrder[] = [];
    commitOrders((prev) =>
      prev.map((order) => {
        if (idSet.has(order.id)) {
          const updated: CafeOrder = {
            ...order,
            status: 'served',
            isBilled: true,
            billId: billId || order.billId,
            servedAt: order.servedAt || new Date().toISOString(),
          };
          touched.push(updated);
          return updated;
        }
        return order;
      })
    );
    touched.forEach((o) => dbService.syncOrder(o));
  };

  const deleteOrder = async (orderId: string) => {
    commitOrders((prev) => prev.filter((o) => o.id !== orderId));
    await dbService.deleteOrderRemote(orderId);
  };

  const softDeleteOrder = async (
    orderId: string,
    reason: string,
    adminPin: string,
    staffName: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (adminPin.trim() !== pins.admin) {
      return { success: false, error: 'Incorrect Administrator PIN. Authorization denied.' };
    }
    if (!reason.trim()) {
      return { success: false, error: 'A valid audit reason is required to delete a café order.' };
    }
    const target = ordersRef.current.find((o) => o.id === orderId);
    if (!target) return { success: false, error: 'Order not found' };

    const updated: CafeOrder = {
      ...target,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: staffName,
      deleteReason: reason,
    };

    commitOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
    await dbService.syncOrder(updated);

    // Restore stock for unbilled, active orders cleanly
    if (!target.isDeleted && !target.isBilled && target.status !== 'cancelled') {
      await reconcileItemsStockDelta({
        prevItems: target.items,
        nextItems: [],
        referenceId: target.id,
        mode: 'order_edit',
        reasonPrefix: `Order voided #${target.orderNumber}: ${reason.trim()}`,
        movementKeySuffix: `softdel_${target.id}`,
      });
    }

    return { success: true };
  };

  const addItemToTableOrder = async (
    tableId: string,
    item: { menuItemId?: string; name: string; price: number; quantity: number; notes?: string }
  ): Promise<{ ok: boolean; order?: CafeOrder; error?: string }> => {
    const matchedMenu = resolveMenuItemMatch(item);
    if (matchedMenu) {
      if (!matchedMenu.isAvailable || isItemOutOfStock(matchedMenu)) {
        return { ok: false, error: `${matchedMenu.name} is out of stock.` };
      }
      if (matchedMenu.trackStock && (matchedMenu.currentStock ?? 0) < item.quantity) {
        return {
          ok: false,
          error: `Insufficient stock for ${matchedMenu.name} (Available: ${matchedMenu.currentStock ?? 0}).`,
        };
      }
    }

    const tableName = tables.find((t) => t.id === tableId)?.name || 'Active Table';
    const currentOrders = ordersRef.current;

    // Find active unbilled order for this table
    const existingOrderIndex = currentOrders.findIndex(
      (o) => o.tableId === tableId && !o.isBilled && !o.isDeleted && o.status !== 'cancelled'
    );

    const existing = existingOrderIndex > -1 ? currentOrders[existingOrderIndex] : null;
    const targetOrderId = existing ? existing.id : generateEntityId('ord');
    const targetOrderNumber = existing
      ? existing.orderNumber
      : `ORD-${generateEntityId('').slice(0, 6).toUpperCase()}`;

    if (matchedMenu?.trackStock) {
      const stockRes = await adjustItemStock({
        itemId: matchedMenu.id,
        delta: -item.quantity,
        movementType: 'sale_deduct',
        referenceId: targetOrderId,
        reason: `Added to ${tableName} (#${targetOrderNumber})`,
      });
      if (!stockRes.ok) {
        void refreshCafe();
        return {
          ok: false,
          error: stockRes.error || `Insufficient stock for ${matchedMenu.name}.`,
        };
      }
    }

    let updatedOrder: CafeOrder;

    if (existing) {
      const existingItemIndex = existing.items.findIndex(
        (i) => i.name.toLowerCase() === item.name.toLowerCase()
      );

      const nextItems = [...existing.items];
      if (existingItemIndex > -1) {
        nextItems[existingItemIndex] = {
          ...nextItems[existingItemIndex],
          quantity: nextItems[existingItemIndex].quantity + item.quantity,
        };
      } else {
        nextItems.push({
          menuItemId: item.menuItemId || matchedMenu?.id || generateEntityId('custom'),
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          notes: item.notes,
        });
      }

      const nextSubtotal = nextItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
      updatedOrder = {
        ...existing,
        items: nextItems,
        subtotal: nextSubtotal,
      };

      commitOrders((prev) => prev.map((o) => (o.id === existing.id ? updatedOrder : o)));
    } else {
      updatedOrder = {
        id: targetOrderId,
        orderNumber: targetOrderNumber,
        destination: 'table',
        tableId,
        tableName,
        customerName: `Guest @ ${tableName}`,
        items: [
          {
            menuItemId: item.menuItemId || matchedMenu?.id || generateEntityId('custom'),
            name: item.name,
            price: item.price,
            quantity: item.quantity,
            notes: item.notes,
          },
        ],
        subtotal: item.price * item.quantity,
        status: 'pending',
        isBilled: false,
        createdAt: new Date().toISOString(),
      };

      commitOrders((prev) => [updatedOrder, ...prev]);
      linkCafeOrderToTable(tableId, updatedOrder.id);
    }

    dbService.syncOrder(updatedOrder);
    return { ok: true, order: updatedOrder };
  };

  const updateTableOrderItemQty = async (
    orderId: string,
    itemIndex: number,
    delta: number
  ): Promise<{ ok: boolean; error?: string }> => {
    const orderIdx = ordersRef.current.findIndex((o) => o.id === orderId);
    if (orderIdx === -1) return { ok: false, error: 'Order not found' };
    const order = ordersRef.current[orderIdx];
    const targetItem = order.items[itemIndex];
    if (!targetItem) return { ok: false, error: 'Order line item not found' };

    const matchedMenu = resolveMenuItemMatch(targetItem);
    if (delta > 0 && matchedMenu?.trackStock && (matchedMenu.currentStock ?? 0) < delta) {
      return {
        ok: false,
        error: `Not enough remaining stock for ${matchedMenu.name}.`,
      };
    }

    const nextItems = [...order.items];
    const newQty = targetItem.quantity + delta;
    const actualDelta = newQty <= 0 ? -targetItem.quantity : delta;

    if (matchedMenu?.trackStock && actualDelta !== 0) {
      const stockRes = await adjustItemStock({
        itemId: matchedMenu.id,
        delta: -actualDelta,
        movementType: actualDelta > 0 ? 'sale_deduct' : 'order_restore',
        referenceId: order.id,
        reason:
          actualDelta > 0
            ? `Table qty increased (#${order.orderNumber})`
            : `Table qty decreased (#${order.orderNumber})`,
      });
      if (!stockRes.ok) {
        void refreshCafe();
        return { ok: false, error: stockRes.error || `Insufficient stock for ${matchedMenu.name}.` };
      }
    }

    if (newQty <= 0) {
      nextItems.splice(itemIndex, 1);
    } else {
      nextItems[itemIndex] = {
        ...targetItem,
        quantity: newQty,
      };
    }

    const nextSubtotal = nextItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const updatedOrder: CafeOrder = {
      ...order,
      items: nextItems,
      subtotal: nextSubtotal,
      status: nextItems.length === 0 ? 'cancelled' : order.status,
    };

    commitOrders((prev) => prev.map((o) => (o.id === order.id ? updatedOrder : o)));
    dbService.syncOrder(updatedOrder);
    return { ok: true };
  };

  const removeTableOrderItem = (orderId: string, itemIndex: number) => {
    const orderIdx = ordersRef.current.findIndex((o) => o.id === orderId);
    if (orderIdx === -1) return;
    const order = ordersRef.current[orderIdx];
    const removedItem = order.items[itemIndex];
    if (!removedItem) return;

    const nextItems = order.items.filter((_, idx) => idx !== itemIndex);
    const nextSubtotal = nextItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const updatedOrder: CafeOrder = {
      ...order,
      items: nextItems,
      subtotal: nextSubtotal,
      status: nextItems.length === 0 ? 'cancelled' : order.status,
    };

    commitOrders((prev) => {
      const nextOrders = [...prev];
      nextOrders[orderIdx] = updatedOrder;
      return nextOrders;
    });
    dbService.syncOrder(updatedOrder);

    const matchedMenu = resolveMenuItemMatch(removedItem);
    if (matchedMenu?.trackStock && removedItem.quantity > 0) {
      void adjustItemStock({
        itemId: matchedMenu.id,
        delta: removedItem.quantity,
        movementType: 'order_restore',
        referenceId: order.id,
        reason: `Removed ${removedItem.name} from #${order.orderNumber}`,
      });
    }
  };

  // Orders that are currently pending, cooking, or ready in kitchen
  const activeKitchenOrders = useMemo(
    () =>
      orders.filter(
        (o) => !o.isDeleted && (o.status === 'pending' || o.status === 'cooking' || o.status === 'ready')
      ),
    [orders]
  );

  const lowStockItems = useMemo(
    () => menu.filter((m) => isItemLowStock(m) || (m.trackStock && isItemOutOfStock(m))),
    [menu]
  );

  return (
    <CafeContext.Provider
      value={{
        menu,
        orders,
        stockMovements,
        lowStockItems,
        cart,
        cartDestination,
        selectedTableId,
        cartCustomerName,
        cartCustomerPhone,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        setCartDestination,
        setSelectedTableId,
        setCartCustomerName,
        setCartCustomerPhone,
        submitCartOrder,
        getAvailableStockForMenuItem,
        adjustItemStock,
        reconcileItemsStockDelta,
        toggleItemAvailability,
        addMenuItem,
        updateMenuItem,
        deleteMenuItem,
        resetMenuToDefault,
        updateOrderStatus,
        markOrdersBilled,
        deleteOrder,
        softDeleteOrder,
        addItemToTableOrder,
        updateTableOrderItemQty,
        removeTableOrderItem,
        activeKitchenOrders,
        refreshCafe,
        isLoading,
        isSyncing,
      }}
    >
      {children}
    </CafeContext.Provider>
  );
};

export const useCafe = (): CafeContextType => {
  const context = useContext(CafeContext);
  if (!context) {
    throw new Error('useCafe must be used within a CafeProvider');
  }
  return context;
};
