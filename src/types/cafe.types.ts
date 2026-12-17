/**
 * Cafe & POS Domain Types
 * Covers menu catalog, item classifications, and kitchen order tickets (KOT).
 */

export type CafeCategory = 
  | 'coffee' 
  | 'beverages' 
  | 'shakes' 
  | 'snacks' 
  | 'sandwiches' 
  | 'quick_bites' 
  | 'desserts';

export type StockUnit =
  | 'piece'
  | 'bottle'
  | 'can'
  | 'packet'
  | 'plate'
  | 'kg'
  | 'g'
  | 'litre'
  | 'ml';

export const STOCK_UNIT_OPTIONS: { value: StockUnit; label: string; plural: string; defaultDecimal: boolean }[] = [
  { value: 'bottle', label: 'Bottle', plural: 'bottles', defaultDecimal: false },
  { value: 'can', label: 'Can', plural: 'cans', defaultDecimal: false },
  { value: 'packet', label: 'Packet', plural: 'packets', defaultDecimal: false },
  { value: 'plate', label: 'Plate', plural: 'plates', defaultDecimal: false },
  { value: 'piece', label: 'Piece', plural: 'pieces', defaultDecimal: false },
  { value: 'kg', label: 'Kg', plural: 'kg', defaultDecimal: true },
  { value: 'g', label: 'Gram (g)', plural: 'g', defaultDecimal: true },
  { value: 'litre', label: 'Litre', plural: 'litres', defaultDecimal: true },
  { value: 'ml', label: 'ml', plural: 'ml', defaultDecimal: true },
];

export type StockMovementType =
  | 'opening'
  | 'restock'
  | 'sale_deduct'
  | 'order_restore'
  | 'bill_void_restore'
  | 'adjustment_damage'
  | 'adjustment_wastage'
  | 'adjustment_correction';

export interface StockMovement {
  id: string;
  menuItemId: string;
  itemName: string;
  movementType: StockMovementType;
  qtyDelta: number;
  stockBefore: number;
  stockAfter: number;
  unit: StockUnit | string;
  unitCost?: number;
  totalCost?: number;
  supplierName?: string;
  referenceId?: string;
  reason?: string;
  performedBy: string;
  performedRole: 'admin' | 'staff';
  movementDate: string; // YYYY-MM-DD
  createdAt: string; // ISO
}

export interface MenuItem {
  id: string;
  name: string;
  category: CafeCategory;
  price: number;
  description?: string;
  isVegetarian: boolean;
  isAvailable: boolean;
  prepTimeMinutes: number;
  imageUrl?: string;
  // Per-item stock management fields
  trackStock?: boolean;
  unit?: StockUnit;
  allowDecimal?: boolean;
  openingStock?: number;
  currentStock?: number;
  lowStockThreshold?: number;
  costPrice?: number;
  supplierName?: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  notes?: string; // Special instructions like "no sugar", "extra spicy"
}

export type OrderDestination = 'table' | 'counter' | 'takeaway';

export type KitchenStatus = 'pending' | 'cooking' | 'ready' | 'served' | 'cancelled';

export interface CafeOrder {
  id: string;
  orderNumber: string; // e.g. "ORD-1042"
  destination: OrderDestination;
  tableId?: string; // Present if charged to an active billiard/snooker table
  tableName?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  items: OrderItem[];
  subtotal: number;
  status: KitchenStatus;
  isBilled: boolean; // True once absorbed into a settled folio
  billId?: string;
  createdAt: string; // ISO string
  servedAt?: string;

  // Soft delete support
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deleteReason?: string;
}
