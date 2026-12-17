/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState } from 'react';
import { CafeCategory, MenuItem } from '../../types/cafe.types';
import { useCafe } from '../../context/CafeContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { SearchInput } from '../../components/ui/SearchInput';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatINR } from '../../utils/formatters';
import { formatStockQuantity, isItemLowStock, isItemOutOfStock } from '../../utils/tableType';
import { Plus, Trash2, Edit2, AlertCircle, Check } from 'lucide-react';

export const MenuCatalog: React.FC = () => {
  const { menu, cart, addToCart, addMenuItem, updateMenuItem, deleteMenuItem } = useCafe();
  const { isAdmin } = useAuth();
  const { warning } = useToast();

  const [selectedCategory, setSelectedCategory] = useState<CafeCategory | 'all'>('beverages');
  const [searchQuery, setSearchQuery] = useState('');

  // Admin Quick Item Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<MenuItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<CafeCategory>('beverages');
  const [itemPrice, setItemPrice] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [isVegetarian, setIsVegetarian] = useState(true);
  const [isAvailable, setIsAvailable] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Dynamic Categories: Prominently feature "Beverages" and "All Items", plus any other existing categories
  const standardCategories: { id: CafeCategory | 'all'; label: string }[] = [
    { id: 'beverages', label: 'Beverages' },
    { id: 'all', label: 'All Items' },
  ];

  // Check if any other categories exist in the current menu
  const otherCatIds = Array.from(
    new Set(menu.map((m) => m.category).filter((c) => c !== 'beverages'))
  );

  const categories = [
    ...standardCategories,
    ...otherCatIds.map((c) => ({
      id: c,
      label: c.charAt(0).toUpperCase() + c.slice(1).replace('_', ' '),
    })),
  ];

  // Filtering logic
  const filteredMenu = menu.filter((item) => {
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const openAddModal = () => {
    setEditingItem(null);
    setItemName('');
    setItemCategory('beverages');
    setItemPrice('');
    setItemDesc('');
    setIsVegetarian(true);
    setIsAvailable(true);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemCategory(item.category);
    setItemPrice(item.price.toString());
    setItemDesc(item.description || '');
    setIsVegetarian(item.isVegetarian);
    setIsAvailable(item.isAvailable);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      setFormError('Item name is required');
      return;
    }
    const price = parseFloat(itemPrice);
    if (isNaN(price) || price < 0) {
      setFormError('Please enter a valid price in ₹');
      return;
    }

    if (editingItem) {
      updateMenuItem(editingItem.id, {
        name: itemName.trim(),
        category: itemCategory,
        price,
        description: itemDesc.trim() || undefined,
        isVegetarian,
        isAvailable,
      });
    } else {
      addMenuItem({
        name: itemName.trim(),
        category: itemCategory,
        price,
        description: itemDesc.trim() || undefined,
        isVegetarian,
        isAvailable,
        prepTimeMinutes: 1,
      });
    }

    setIsModalOpen(false);
  };

  const handleDeleteItem = (item: MenuItem) => {
    setDeletingItem(item);
  };

  const confirmDeleteItem = () => {
    if (!deletingItem) return;
    deleteMenuItem(deletingItem.id);
    setDeletingItem(null);
  };

  return (
    <div className="space-y-4">
      {/* Category Pills & Search & Admin Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 max-w-full">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`min-h-[44px] px-3.5 py-1.5 rounded-[6px] text-xs whitespace-nowrap transition-colors duration-150 ${
                selectedCategory === cat.id
                  ? 'bg-[#C44200] text-white font-medium'
                  : 'bg-[#FFFFFF] hover:bg-[#15191E]/[0.04] text-[#15191E] font-normal border border-[#B9BBC6]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search drinks & items"
            className="w-full md:w-60"
          />

          {isAdmin && (
            <button
              type="button"
              onClick={openAddModal}
              className="min-h-[44px] px-3.5 rounded-[6px] bg-[#C44200] hover:bg-[#B84100] active:bg-[#9E3400] text-white text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors"
              title="Admin: Add new drink or menu item"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Item</span>
            </button>
          )}
        </div>
      </div>

      {/* Grid of Menu Items */}
      {filteredMenu.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-8 text-center text-[#60646C]">
          <p className="text-sm text-[#15191E] font-medium">No items found in this category.</p>
          {isAdmin && (
            <button
              type="button"
              onClick={openAddModal}
              className="mt-3 min-h-[44px] px-4 py-2 bg-[#C44200] hover:bg-[#B84100] text-white rounded-[6px] text-xs font-medium"
            >
              Add First Item
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-4">
          {filteredMenu.map((item) => {
            const outOfStock = isItemOutOfStock(item) || !item.isAvailable;
            const lowStock = isItemLowStock(item);
            const inCartQty = cart
              .filter((ci) => ci.menuItemId === item.id)
              .reduce((sum, ci) => sum + ci.quantity, 0);
            const remainingQty = item.trackStock ? Math.max(0, (item.currentStock ?? 0) - inCartQty) : null;
            const canAddMore = !outOfStock && (remainingQty === null || remainingQty > 0);

            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between p-4 rounded-[8px] border transition-colors duration-150 relative group min-w-0 overflow-hidden ${
                  !outOfStock
                    ? 'bg-[#FFFFFF] border-[#B9BBC6] shadow-[0px_2px_8px_rgba(0,0,0,0.06)]'
                    : 'bg-[#F3F3F7] border-[#B9BBC6] opacity-70'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-medium text-[#000000] leading-snug">{item.name}</h4>

                    <div className="flex items-center gap-1 shrink-0">
                      {item.isVegetarian ? (
                        <span className="w-3.5 h-3.5 border border-[#0D9926] flex items-center justify-center rounded-[3px]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0D9926]" />
                        </span>
                      ) : (
                        <span className="w-3.5 h-3.5 border border-[#FF3D00] flex items-center justify-center rounded-[3px]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#FF3D00]" />
                        </span>
                      )}
                    </div>
                  </div>

                  {item.description && (
                    <p className="text-xs text-[#60646C] mt-1 line-clamp-2">
                      {item.description}
                    </p>
                  )}

                  {item.trackStock && (
                    <div className="mt-2">
                      {isItemOutOfStock(item) ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FFF1F0] text-[#CF1322] border border-[#CF1322]/30">
                          Out of Stock (0 {item.unit || 'pcs'})
                        </span>
                      ) : lowStock ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FFF8E6] text-[#875200] border border-[#FFA500]/40 font-mono tabular-nums">
                          Low Stock: {formatStockQuantity(item.currentStock, item.unit, item.allowDecimal)} left
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#D1F4D2]/70 text-[#096B1A] border border-[#096B1A]/20 font-mono tabular-nums">
                          {formatStockQuantity(item.currentStock, item.unit, item.allowDecimal)} left
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-[#B9BBC6]">
                  <span className="text-sm font-mono tabular-nums font-semibold text-[#15191E] shrink-0">
                    {formatINR(item.price)}
                  </span>

                  <div className="flex items-center gap-1.5 ml-auto shrink-0">
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit ${item.name}`}
                          className="min-w-[44px] min-h-[44px] rounded-[6px] hover:bg-[#F3F3F7] flex items-center justify-center text-[#60646C] hover:text-[#15191E] transition-colors shrink-0"
                          title="Edit item"
                        >
                          <Edit2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item)}
                          aria-label={`Remove ${item.name} from menu`}
                          className="min-w-[44px] min-h-[44px] rounded-[6px] hover:bg-[#FFF1F0] flex items-center justify-center text-[#CF1322] transition-colors shrink-0"
                          title="Remove item from menu"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </>
                    )}

                    {canAddMore ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (!addToCart(item)) {
                            warning(`No more ${item.name} left in stock.`, 'Out of Stock');
                          }
                        }}
                        className="min-h-[44px] px-3.5 rounded-[6px] border border-[#15191E] bg-[#FFFFFF] hover:bg-[#C44200] hover:border-[#C44200] hover:text-white text-[#15191E] font-medium text-xs flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> Add
                      </button>
                    ) : (
                      <span className="text-xs text-[#CF1322] font-semibold whitespace-nowrap">
                        {item.trackStock && !isItemOutOfStock(item) ? 'Max in Cart' : 'Out of Stock'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Admin Quick Add/Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? `Edit Menu Item: ${editingItem.name}` : 'Add New Drink or Item'}
        maxWidth="md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 w-full">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => setIsModalOpen(false)}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="menu-catalog-item-form"
              variant="primary"
              size="md"
              className="w-full sm:w-auto"
            >
              {editingItem ? 'Save Changes' : 'Add Item'}
            </Button>
          </div>
        }
      >
        <form id="menu-catalog-item-form" onSubmit={handleSaveItem} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-[6px] bg-[#FFF1F0] border border-[#FFCCC7] text-[#CF1322] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label htmlFor="menu-catalog-name" className="block text-xs font-semibold text-[#15191E] mb-1">
              Item Name *
            </label>
            <input
              id="menu-catalog-name"
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g. Fanta, Redbull, Cola..."
              className="tcn-input"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="menu-catalog-category" className="block text-xs font-medium text-[#15191E] mb-1">
                Category *
              </label>
              <select
                id="menu-catalog-category"
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value as CafeCategory)}
                className="tcn-input"
              >
                <option value="beverages">Beverages</option>
                <option value="coffee">Coffee</option>
                <option value="shakes">Shakes</option>
                <option value="snacks">Snacks</option>
                <option value="sandwiches">Sandwiches</option>
                <option value="quick_bites">Quick Bites</option>
                <option value="desserts">Desserts</option>
              </select>
            </div>

            <div>
              <label htmlFor="menu-catalog-price" className="block text-xs font-medium text-[#15191E] mb-1">
                Price (₹) *
              </label>
              <input
                id="menu-catalog-price"
                type="number"
                min="0"
                step="1"
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
                placeholder="e.g. 40"
                className="tcn-input font-mono tabular-nums"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="menu-catalog-desc" className="block text-xs font-medium text-[#15191E] mb-1">
              Description (Optional)
            </label>
            <input
              id="menu-catalog-desc"
              type="text"
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              placeholder="e.g. Chilled sparkling orange soda"
              className="tcn-input"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <label
              htmlFor="menu-catalog-available"
              className={`relative min-h-[46px] px-3 rounded-[8px] border flex items-center gap-2.5 cursor-pointer text-xs font-medium select-none transition-colors focus-within:ring-2 focus-within:ring-[#FF5900]/40 ${
                isAvailable ? 'bg-[#FFF5F0] border-[#FF5900]/40 text-[#15191E]' : 'bg-[#F3F3F7] border-[#B9BBC6] text-[#60646C]'
              }`}
            >
              <input
                id="menu-catalog-available"
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
              />
              <span
                className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                  isAvailable ? 'bg-[#C44200] border-[#C44200] text-white' : 'bg-[#FFFFFF] border-[#B9BBC6]'
                }`}
                aria-hidden="true"
              >
                {isAvailable && <Check className="w-3.5 h-3.5" />}
              </span>
              <span>In Stock</span>
            </label>

            <label
              htmlFor="menu-catalog-veg"
              className={`relative min-h-[46px] px-3 rounded-[8px] border flex items-center gap-2.5 cursor-pointer text-xs font-medium select-none transition-colors focus-within:ring-2 focus-within:ring-[#FF5900]/40 ${
                isVegetarian ? 'bg-[#D1F4D2]/50 border-[#096B1A]/40 text-[#15191E]' : 'bg-[#F3F3F7] border-[#B9BBC6] text-[#60646C]'
              }`}
            >
              <input
                id="menu-catalog-veg"
                type="checkbox"
                checked={isVegetarian}
                onChange={(e) => setIsVegetarian(e.target.checked)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
              />
              <span
                className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                  isVegetarian ? 'bg-[#096B1A] border-[#096B1A] text-white' : 'bg-[#FFFFFF] border-[#B9BBC6]'
                }`}
                aria-hidden="true"
              >
                {isVegetarian && <Check className="w-3.5 h-3.5" />}
              </span>
              <span>Vegetarian</span>
            </label>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deletingItem}
        onClose={() => setDeletingItem(null)}
        onConfirm={confirmDeleteItem}
        title="Remove Café Item"
        message={
          deletingItem
            ? `Remove "${deletingItem.name}" from the café menu? Existing historical receipts remain unaffected.`
            : ''
        }
        confirmLabel="Remove Item"
        variant="danger"
      />
    </div>
  );
};
