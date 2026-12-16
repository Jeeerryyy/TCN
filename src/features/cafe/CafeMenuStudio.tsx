/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState } from 'react';
import { useCafe } from '../../context/CafeContext';
import { MenuItem, CafeCategory } from '../../types/cafe.types';
import { formatINR } from '../../utils/formatters';
import { SearchInput } from '../../components/ui/SearchInput';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import {
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  X,
  RotateCcw,
  AlertCircle,
  Tag,
} from 'lucide-react';

const CATEGORY_OPTIONS: { id: CafeCategory; label: string }[] = [
  { id: 'beverages', label: 'Beverages' },
  { id: 'coffee', label: 'Coffee' },
  { id: 'shakes', label: 'Shakes' },
  { id: 'snacks', label: 'Snacks' },
  { id: 'sandwiches', label: 'Sandwiches' },
  { id: 'quick_bites', label: 'Quick Bites' },
  { id: 'desserts', label: 'Desserts' },
];

export const CafeMenuStudio: React.FC = () => {
  const { menu, addMenuItem, updateMenuItem, deleteMenuItem, resetMenuToDefault } = useCafe();

  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);

  useEscapeKey(isModalOpen, () => setIsModalOpen(false));

  // Form state
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<CafeCategory>('beverages');
  const [itemPrice, setItemPrice] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [isVegetarian, setIsVegetarian] = useState(true);
  const [isAvailable, setIsAvailable] = useState(true);
  const [prepTime, setPrepTime] = useState('1');
  const [formError, setFormError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Quick Add State (Fastest 1-line item creation)
  const [quickName, setQuickName] = useState('');
  const [quickPrice, setQuickPrice] = useState('');
  const [quickCategory, setQuickCategory] = useState<CafeCategory>('beverages');

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim()) {
      showNotification('Please enter an item name');
      return;
    }
    const price = parseFloat(quickPrice);
    if (isNaN(price) || price < 0) {
      showNotification('Please enter a valid price in ₹');
      return;
    }

    addMenuItem({
      name: quickName.trim(),
      category: quickCategory,
      price,
      isVegetarian: true,
      isAvailable: true,
      prepTimeMinutes: 1,
    });

    showNotification(`Added "${quickName.trim()}" (₹${price}) to menu!`);
    setQuickName('');
    setQuickPrice('');
  };

  // Statistics
  const totalItems = menu.length;
  const beveragesCount = menu.filter((m) => m.category === 'beverages').length;
  const inStockCount = menu.filter((m) => m.isAvailable).length;
  const avgPrice = totalItems > 0 ? Math.round(menu.reduce((sum, m) => sum + m.price, 0) / totalItems) : 0;

  // Filtered menu
  const filteredItems = menu.filter((item) => {
    const matchesCat = selectedCat === 'all' || item.category === selectedCat;
    const matchesSearch =
      item.name.toLowerCase().includes(search.toLowerCase().trim()) ||
      (item.description && item.description.toLowerCase().includes(search.toLowerCase().trim()));
    return matchesCat && matchesSearch;
  });

  const showNotification = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const openAddModal = () => {
    setEditingItem(null);
    setItemName('');
    setItemCategory('beverages');
    setItemPrice('');
    setItemDesc('');
    setIsVegetarian(true);
    setIsAvailable(true);
    setPrepTime('1');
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
    setPrepTime(item.prepTimeMinutes.toString());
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
        prepTimeMinutes: parseInt(prepTime, 10) || 1,
      });
      showNotification(`Updated "${itemName.trim()}" successfully.`);
    } else {
      addMenuItem({
        name: itemName.trim(),
        category: itemCategory,
        price,
        description: itemDesc.trim() || undefined,
        isVegetarian,
        isAvailable,
        prepTimeMinutes: parseInt(prepTime, 10) || 1,
      });
      showNotification(`Added "${itemName.trim()}" to menu.`);
    }

    setIsModalOpen(false);
  };

  const handleDeleteItem = (item: MenuItem) => {
    if (window.confirm(`Are you sure you want to remove "${item.name}" from the café menu?`)) {
      deleteMenuItem(item.id);
      showNotification(`Removed "${item.name}" from menu.`);
    }
  };

  const handleResetDefaults = () => {
    if (
      window.confirm(
        'Reset menu to standard 6 Beverages catalog (Fanta, Redbull, Amul Cool, Hell, Cola, Mineral Water)? This will remove custom additions.'
      )
    ) {
      resetMenuToDefault();
      showNotification('Menu reset to 6 standard beverages.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {successToast && (
        <div className="fixed top-4 right-4 z-50 bg-[#15191E] text-white px-4 py-2.5 rounded-[8px] shadow-lg flex items-center gap-2 text-xs font-medium border border-[#3C4049]">
          <CheckCircle2 className="w-4 h-4 text-[#0D9926]" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-medium text-[#000000]">
            Café Menu Studio & Pricing
          </h2>
          <p className="text-[13px] text-[#60646C] mt-0.5">
            Configure beverages catalog, pricing, and live stock availability.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="min-h-[44px] px-3.5 bg-[#FFFFFF] border border-[#B9BBC6] hover:bg-[#F3F3F7] rounded-[8px] text-[12px] font-normal text-[#60646C] hover:text-[#15191E] flex items-center gap-1.5 transition-colors"
            title="Reset to the 6 default beverages"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[44px] px-4 bg-[#FF5900] hover:bg-[#E64E00] text-white rounded-[8px] text-[13px] font-normal flex items-center gap-2 transition-colors active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>Add Menu Item</span>
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 shadow-sm">
          <div className="text-[11px] font-semibold text-[#60646C] uppercase tracking-wider">
            Total Menu Items
          </div>
          <div className="text-2xl font-mono font-bold text-[#15191E] mt-1">{totalItems}</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 shadow-sm">
          <div className="text-[11px] font-semibold text-[#60646C] uppercase tracking-wider">
            Beverages & Drinks
          </div>
          <div className="text-2xl font-mono font-bold text-[#006EF5] mt-1">{beveragesCount}</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 shadow-sm">
          <div className="text-[11px] font-semibold text-[#60646C] uppercase tracking-wider">
            In Stock
          </div>
          <div className="text-2xl font-mono font-bold text-[#0D9926] mt-1">{inStockCount}</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 shadow-sm">
          <div className="text-[11px] font-semibold text-[#60646C] uppercase tracking-wider">
            Average Item Price
          </div>
          <div className="text-2xl font-mono font-bold text-[#FF5900] mt-1">{formatINR(avgPrice)}</div>
        </div>
      </div>

      {/* Quick Add Bar */}
      <form
        onSubmit={handleQuickAdd}
        className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[10px] p-3 sm:p-4 shadow-sm flex flex-wrap lg:flex-nowrap items-stretch sm:items-center gap-2.5"
      >
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#FF5900] whitespace-nowrap shrink-0">
          <Plus className="w-4 h-4 text-[#FF5900]" />
          <span>Quick Add:</span>
        </div>

        <input
          id="cms-quick-name"
          type="text"
          value={quickName}
          onChange={(e) => setQuickName(e.target.value)}
          placeholder="Item Name (e.g. Sprite, Thums Up, Lays)..."
          aria-label="Quick add item name"
          className="flex-1 min-w-[160px] min-h-[44px] px-3.5 bg-[#F8F9FA] border border-[#B9BBC6] rounded-[8px] text-xs text-[#15191E] placeholder-[#60646C] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#FF5900] transition-colors"
        />

        <div className="relative w-full sm:w-28 shrink-0">
          <span className="absolute left-3 top-3.5 text-xs font-mono text-[#60646C]" aria-hidden="true">₹</span>
          <input
            id="cms-quick-price"
            type="number"
            min="0"
            step="1"
            value={quickPrice}
            onChange={(e) => setQuickPrice(e.target.value)}
            placeholder="Price"
            aria-label="Quick add item price"
            className="w-full min-h-[44px] pl-7 pr-3 bg-[#F8F9FA] border border-[#B9BBC6] rounded-[8px] text-xs font-mono tabular-nums text-[#15191E] placeholder-[#60646C] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#FF5900] transition-colors"
          />
        </div>

        <select
          id="cms-quick-category"
          value={quickCategory}
          onChange={(e) => setQuickCategory(e.target.value as CafeCategory)}
          aria-label="Quick add item category"
          className="min-h-[44px] px-3 bg-[#F8F9FA] border border-[#B9BBC6] rounded-[8px] text-xs text-[#15191E] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#FF5900] transition-colors shrink-0"
        >
          <option value="beverages">Beverages (Cold Drinks)</option>
          <option value="snacks">Snacks & Munchies</option>
          <option value="quick_bites">Quick Bites</option>
          <option value="coffee">Tea & Coffee</option>
        </select>

        <button
          type="submit"
          className="min-h-[44px] px-5 rounded-[6px] bg-[#FF5900] hover:bg-[#E64E00] active:bg-[#CC4400] text-white text-xs font-normal flex items-center justify-center gap-1.5 transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Item
        </button>
      </form>

      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5 max-w-full">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-[6px] text-xs font-normal whitespace-nowrap transition-colors ${
              selectedCat === 'all'
                ? 'bg-[#FF5900] text-white font-medium'
                : 'bg-[#FFFFFF] hover:bg-[#15191E]/[0.04] text-[#15191E] border border-[#B9BBC6]'
            }`}
          >
            All Items ({menu.length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedCat('beverages')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-[6px] text-xs font-normal whitespace-nowrap transition-colors ${
              selectedCat === 'beverages'
                ? 'bg-[#FF5900] text-white font-medium'
                : 'bg-[#FFFFFF] hover:bg-[#15191E]/[0.04] text-[#15191E] border border-[#B9BBC6]'
            }`}
          >
            Beverages ({beveragesCount})
          </button>
        </div>

        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search items by name..."
          className="w-full sm:w-72"
        />
      </div>

      {/* Menu Items List (Mobile Cards + Desktop Table) */}
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] overflow-hidden shadow-sm">
        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-[#B9BBC6]">
          {filteredItems.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#8B8D98]">
              No menu items found. Click "Add Menu Item" above to create one.
            </div>
          ) : (
            filteredItems.map((item) => (
              <div key={item.id} className="p-4 space-y-3 text-[13px]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#15191E]">{item.name}</span>
                      {item.isVegetarian && (
                        <span className="w-3.5 h-3.5 border border-[#0D9926] flex items-center justify-center rounded-[3px]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0D9926]" />
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <div className="text-[12px] text-[#60646C] mt-0.5">{item.description}</div>
                    )}
                    <div className="text-[11px] text-[#60646C] capitalize mt-1">{item.category}</div>
                  </div>
                  <div className="font-mono text-[15px] font-medium text-[#15191E]">
                    {formatINR(item.price)}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => updateMenuItem(item.id, { isAvailable: !item.isAvailable })}
                    className={`flex-1 min-h-[44px] px-3 rounded-[6px] text-[12px] font-medium transition-colors ${
                      item.isAvailable
                        ? 'bg-[#D1F4D2] text-[#0D9926] hover:bg-[#B7EBB9]'
                        : 'bg-[#F3F3F7] text-[#8B8D98] hover:bg-[#E5E5EB]'
                    }`}
                  >
                    {item.isAvailable ? 'In Stock' : 'Sold Out'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="min-w-[44px] min-h-[44px] px-3 rounded-[6px] bg-[#F3F3F7] border border-[#B9BBC6] text-[#15191E] text-[12px] inline-flex items-center justify-center gap-1"
                  >
                    <Edit2 className="w-4 h-4" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(item)}
                    className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#FFF1F0] border border-[#FFCCC7] text-[#CF1322] inline-flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-[13px]">
            <thead className="bg-[#F3F3F7] text-[#60646C] font-medium border-b border-[#B9BBC6] text-[12px]">
              <tr>
                <th className="p-4">Item Name & Details</th>
                <th className="p-4">Category</th>
                <th className="p-4">Price</th>
                <th className="p-4 text-center">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#B9BBC6] text-[#15191E]">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-[#8B8D98]">
                    No menu items found. Click "Add Menu Item" above to create one.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-[#15191E]/[0.02] transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <div className="font-medium text-[#15191E]">{item.name}</div>
                        {item.isVegetarian && (
                          <span className="w-3.5 h-3.5 border border-[#0D9926] flex items-center justify-center rounded-[3px]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#0D9926]" />
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <div className="text-[12px] text-[#60646C] mt-0.5">{item.description}</div>
                      )}
                    </td>
                    <td className="p-4">
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#F3F3F7] border border-[#B9BBC6] text-[11px] font-normal capitalize text-[#15191E]">
                        {item.category}
                      </span>
                    </td>
                    <td className="p-4 font-mono font-medium text-[#15191E]">
                      {formatINR(item.price)}
                    </td>
                    <td className="p-4 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          updateMenuItem(item.id, { isAvailable: !item.isAvailable })
                        }
                        className={`min-h-[44px] px-3 py-1 rounded-[6px] text-[12px] font-medium transition-colors ${
                          item.isAvailable
                            ? 'bg-[#D1F4D2] text-[#0D9926] hover:bg-[#B7EBB9]'
                            : 'bg-[#F3F3F7] text-[#8B8D98] hover:bg-[#E5E5EB]'
                        }`}
                        title="Click to toggle availability"
                      >
                        {item.isAvailable ? 'In Stock' : 'Sold Out'}
                      </button>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#F3F3F7] border border-[#B9BBC6] hover:bg-[#FFFFFF] inline-flex items-center justify-center text-[#60646C] hover:text-[#15191E] transition-colors"
                          title="Edit item"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item)}
                          className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#FFF1F0] border border-[#FFCCC7] hover:bg-[#FF4D4F] hover:text-[#FFFFFF] inline-flex items-center justify-center text-[#CF1322] transition-colors"
                          title="Delete this item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-[1300] bg-[#15191E]/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setIsModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cms-modal-heading"
            className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[12px] w-full max-w-md shadow-[0px_14px_36px_rgba(21,25,30,0.22)] overflow-hidden flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh] tcn-reveal"
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-[#B9BBC6] flex items-center justify-between bg-[#F3F3F7] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Tag className="w-4 h-4 text-[#FF5900] shrink-0" aria-hidden="true" />
                <h3 id="cms-modal-heading" className="text-[15px] font-medium text-[#15191E] truncate">
                  {editingItem ? `Edit Menu Item: ${editingItem.name}` : 'Add New Menu Item'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close menu item modal"
                className="min-w-[44px] min-h-[44px] rounded-[8px] [@media(hover:hover)]:hover:bg-[#E5E5EB] flex items-center justify-center text-[#60646C] hover:text-[#15191E] shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveItem} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="p-3 rounded-[6px] bg-[#FFF1F0] border border-[#FFCCC7] text-[#CF1322] text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label htmlFor="cms-modal-name" className="block text-xs font-semibold text-[#15191E] mb-1">
                  Item Name *
                </label>
                <input
                  id="cms-modal-name"
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g. Fanta, Redbull, Cola..."
                  className="w-full min-h-[44px] px-3 rounded-[8px] border border-[#B9BBC6] text-xs text-[#15191E] focus:outline-none focus:border-[#FF5900] focus:ring-1 focus:ring-[#FF5900]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cms-modal-category" className="block text-xs font-medium text-[#15191E] mb-1">
                    Category *
                  </label>
                  <select
                    id="cms-modal-category"
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value as CafeCategory)}
                    className="w-full min-h-[44px] px-3 rounded-[8px] border border-[#B9BBC6] text-xs text-[#15191E] focus:outline-none focus:border-[#FF5900]"
                  >
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cms-modal-price" className="block text-xs font-medium text-[#15191E] mb-1">
                    Price (₹) *
                  </label>
                  <input
                    id="cms-modal-price"
                    type="number"
                    min="0"
                    step="1"
                    value={itemPrice}
                    onChange={(e) => setItemPrice(e.target.value)}
                    placeholder="e.g. 40"
                    className="w-full min-h-[44px] px-3 rounded-[8px] border border-[#B9BBC6] text-xs text-[#15191E] font-mono tabular-nums focus:outline-none focus:border-[#FF5900]"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cms-modal-desc" className="block text-xs font-medium text-[#15191E] mb-1">
                  Description (Optional)
                </label>
                <input
                  id="cms-modal-desc"
                  type="text"
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  placeholder="e.g. Chilled sparkling orange soda (250ml)"
                  className="w-full min-h-[44px] px-3 rounded-[8px] border border-[#B9BBC6] text-xs text-[#15191E] focus:outline-none focus:border-[#FF5900]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <label htmlFor="cms-modal-available" className="flex items-center gap-2 cursor-pointer text-xs text-[#15191E] font-medium min-h-[44px]">
                  <input
                    id="cms-modal-available"
                    type="checkbox"
                    checked={isAvailable}
                    onChange={(e) => setIsAvailable(e.target.checked)}
                    className="w-4 h-4 text-[#FF5900] rounded focus:ring-0"
                  />
                  <span>In Stock &amp; Available</span>
                </label>

                <label htmlFor="cms-modal-veg" className="flex items-center gap-2 cursor-pointer text-xs text-[#15191E] font-medium min-h-[44px]">
                  <input
                    id="cms-modal-veg"
                    type="checkbox"
                    checked={isVegetarian}
                    onChange={(e) => setIsVegetarian(e.target.checked)}
                    className="w-4 h-4 text-[#0D9926] rounded focus:ring-0"
                  />
                  <span>Vegetarian</span>
                </label>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-4 border-t border-[#B9BBC6]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-[6px] border border-[#B9BBC6] hover:bg-[#F3F3F7] text-xs font-normal text-[#60646C]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-[6px] bg-[#FF5900] hover:bg-[#E64E00] text-white text-xs font-normal transition-colors"
                >
                  {editingItem ? 'Save Changes' : 'Create Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
