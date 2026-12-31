import { type FormEvent, useState } from 'react';
import {
  Check,
  Crown,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  Tag,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { OWNER_CONFIG } from '../config/owner';
import { formatVnd } from '../lib/money';
import type { SavedCustomer, SavedProduct } from '../types/invoice';

export interface CatalogTabProps {
  products: SavedProduct[];
  customers: SavedCustomer[];
  isPro: boolean;
  initialSection?: 'products' | 'customers';
  onSaveProducts: (next: SavedProduct[]) => void;
  onSaveCustomers: (next: SavedCustomer[]) => void;
  onAddProductToInvoice?: (product: SavedProduct) => void;
  onOpenUpgrade: (reason?: string) => void;
}

type CatalogSection = 'products' | 'customers';

export function CatalogTab({
  products,
  customers,
  isPro,
  initialSection = 'products',
  onSaveProducts,
  onSaveCustomers,
  onAddProductToInvoice,
  onOpenUpgrade,
}: CatalogTabProps) {
  const [activeSection, setActiveSection] = useState<CatalogSection>(initialSection);
  const [searchQuery, setSearchQuery] = useState('');

  // Product form state
  const [prodName, setProdName] = useState('');
  const [prodUnit, setProdUnit] = useState('Cái');
  const [prodPrice, setProdPrice] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodError, setProdError] = useState('');

  // Product inline edit state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editProdName, setEditProdName] = useState('');
  const [editProdUnit, setEditProdUnit] = useState('');
  const [editProdPrice, setEditProdPrice] = useState('');
  const [editProdSku, setEditProdSku] = useState('');
  const [editProdError, setEditProdError] = useState('');

  // Customer form state
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custTaxCode, setCustTaxCode] = useState('');
  const [custError, setCustError] = useState('');

  // Customer inline edit state
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [editCustName, setEditCustName] = useState('');
  const [editCustPhone, setEditCustPhone] = useState('');
  const [editCustAddress, setEditCustAddress] = useState('');
  const [editCustTaxCode, setEditCustTaxCode] = useState('');
  const [editCustError, setEditCustError] = useState('');

  const maxProducts = OWNER_CONFIG.freeLimits.maxSavedProducts;
  const maxCustomers = OWNER_CONFIG.freeLimits.maxSavedCustomers;
  const productLimitReached = !isPro && products.length >= maxProducts;
  const customerLimitReached = !isPro && customers.length >= maxCustomers;

  const handleAddProduct = (e: FormEvent) => {
    e.preventDefault();
    setProdError('');

    if (productLimitReached) {
      onOpenUpgrade(
        `Bản miễn phí cho phép lưu tối đa ${maxProducts} sản phẩm/dịch vụ. Nâng cấp Pro để lưu không giới hạn!`,
      );
      return;
    }

    const trimmedName = prodName.trim();
    if (!trimmedName) {
      setProdError('Vui lòng nhập tên sản phẩm hoặc dịch vụ.');
      return;
    }

    const parsedPrice = Number(prodPrice.replace(/[^\d]/g, '')) || 0;
    const newProduct: SavedProduct = {
      id: `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      unit: prodUnit.trim() || 'Cái',
      unitPrice: Math.max(0, Math.round(parsedPrice)),
      sku: prodSku.trim() || undefined,
    };

    onSaveProducts([newProduct, ...products]);
    setProdName('');
    setProdUnit('Cái');
    setProdPrice('');
    setProdSku('');
  };

  const handleDeleteProduct = (id: string) => {
    if (editingProductId === id) {
      setEditingProductId(null);
      setEditProdError('');
    }
    onSaveProducts(products.filter((p) => p.id !== id));
  };

  const handleStartEditProduct = (item: SavedProduct) => {
    setEditingProductId(item.id);
    setEditProdName(item.name);
    setEditProdUnit(item.unit);
    setEditProdPrice(String(item.unitPrice));
    setEditProdSku(item.sku ?? '');
    setEditProdError('');
  };

  const handleCancelEditProduct = () => {
    setEditingProductId(null);
    setEditProdError('');
  };

  const handleSaveEditProduct = (e: FormEvent, id: string) => {
    e.preventDefault();
    const trimmedName = editProdName.trim();
    if (!trimmedName) {
      setEditProdError('Vui lòng nhập tên sản phẩm hoặc dịch vụ.');
      return;
    }
    const parsedPrice = Number(editProdPrice.replace(/[^\d]/g, '')) || 0;
    onSaveProducts(
      products.map((p) =>
        p.id === id
          ? {
              ...p,
              name: trimmedName,
              unit: editProdUnit.trim() || 'Cái',
              unitPrice: Math.max(0, Math.round(parsedPrice)),
              sku: editProdSku.trim() || undefined,
            }
          : p,
      ),
    );
    setEditingProductId(null);
    setEditProdError('');
  };

  const handleAddCustomer = (e: FormEvent) => {
    e.preventDefault();
    setCustError('');

    if (customerLimitReached) {
      onOpenUpgrade(
        `Bản miễn phí cho phép lưu tối đa ${maxCustomers} khách hàng. Nâng cấp Pro để lưu không giới hạn!`,
      );
      return;
    }

    const trimmedName = custName.trim();
    if (!trimmedName) {
      setCustError('Vui lòng nhập tên khách hàng hoặc công ty.');
      return;
    }

    const newCustomer: SavedCustomer = {
      id: `cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      phone: custPhone.trim(),
      address: custAddress.trim(),
      taxCode: custTaxCode.trim() || undefined,
    };

    onSaveCustomers([newCustomer, ...customers]);
    setCustName('');
    setCustPhone('');
    setCustAddress('');
    setCustTaxCode('');
  };

  const handleDeleteCustomer = (id: string) => {
    if (editingCustomerId === id) {
      setEditingCustomerId(null);
      setEditCustError('');
    }
    onSaveCustomers(customers.filter((c) => c.id !== id));
  };

  const handleStartEditCustomer = (cust: SavedCustomer) => {
    setEditingCustomerId(cust.id);
    setEditCustName(cust.name);
    setEditCustPhone(cust.phone);
    setEditCustAddress(cust.address);
    setEditCustTaxCode(cust.taxCode ?? '');
    setEditCustError('');
  };

  const handleCancelEditCustomer = () => {
    setEditingCustomerId(null);
    setEditCustError('');
  };

  const handleSaveEditCustomer = (e: FormEvent, id: string) => {
    e.preventDefault();
    const trimmedName = editCustName.trim();
    if (!trimmedName) {
      setEditCustError('Vui lòng nhập tên khách hàng hoặc công ty.');
      return;
    }
    onSaveCustomers(
      customers.map((c) =>
        c.id === id
          ? {
              ...c,
              name: trimmedName,
              phone: editCustPhone.trim(),
              address: editCustAddress.trim(),
              taxCode: editCustTaxCode.trim() || undefined,
            }
          : c,
      ),
    );
    setEditingCustomerId(null);
    setEditCustError('');
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredProducts = products.filter(
    (p) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.sku?.toLowerCase().includes(q) ?? false) ||
      p.unit.toLowerCase().includes(q),
  );
  const filteredCustomers = customers.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.address.toLowerCase().includes(q) ||
      (c.taxCode?.toLowerCase().includes(q) ?? false),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Sub-tabs header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setActiveSection('products');
              setSearchQuery('');
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeSection === 'products'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="h-4 w-4 text-emerald-600" />
            <span>Sản phẩm / Dịch vụ</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                productLimitReached
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {isPro ? products.length : `${products.length}/${maxProducts} miễn phí`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSection('customers');
              setSearchQuery('');
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeSection === 'customers'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-4 w-4 text-emerald-600" />
            <span>Khách hàng</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                customerLimitReached
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {isPro ? customers.length : `${customers.length}/${maxCustomers} miễn phí`}
            </span>
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeSection === 'products' ? 'Tìm tên sản phẩm, mã hàng...' : 'Tìm tên, SĐT, địa chỉ...'
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
          />
        </div>
      </div>

      {/* Products Section */}
      {activeSection === 'products' && (
        <div className="space-y-5">
          {/* Add Product Form */}
          <form
            onSubmit={handleAddProduct}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Thêm sản phẩm / dịch vụ mới</h2>
                <p className="text-xs text-slate-500">
                  Lưu sẵn để chọn nhanh 1 chạm khi lập hóa đơn hoặc báo giá.
                </p>
              </div>
              {!isPro && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                  {products.length}/{maxProducts} miễn phí
                </span>
              )}
            </div>

            {productLimitReached && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <span>
                  Bạn đã dùng hết <strong>{maxProducts}</strong> sản phẩm miễn phí. Nâng cấp Pro để
                  lưu không giới hạn!
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onOpenUpgrade(
                      `Bản miễn phí chỉ lưu tối đa ${maxProducts} sản phẩm/dịch vụ. Nâng cấp Pro để mở khóa không giới hạn.`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Crown className="h-3.5 w-3.5 text-amber-300" />
                  <span>Nâng cấp Pro</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tên sản phẩm / dịch vụ <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Nhập tên sản phẩm hoặc dịch vụ"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">Đơn vị</label>
                <input
                  type="text"
                  value={prodUnit}
                  onChange={(e) => setProdUnit(e.target.value)}
                  placeholder="Cái / Gói"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Đơn giá (VNĐ)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  placeholder="Nhập đơn giá"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">Mã hàng</label>
                <input
                  type="text"
                  value={prodSku}
                  onChange={(e) => setProdSku(e.target.value)}
                  placeholder="Mã SP (tùy chọn)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                />
              </div>
            </div>

            {prodError && <p className="mt-2 text-xs font-medium text-rose-600">{prodError}</p>}

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
              >
                {productLimitReached ? (
                  <>
                    <Crown className="h-4 w-4 text-amber-300" />
                    <span>Mở khóa để thêm tiếp</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Thêm sản phẩm</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Products List */}
          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <Package className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                {products.length === 0 ? 'Danh mục sản phẩm đang trống' : 'Không tìm thấy sản phẩm'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredProducts.map((item) => {
                const isEditing = editingProductId === item.id;
                if (isEditing) {
                  return (
                    <form
                      key={item.id}
                      onSubmit={(e) => handleSaveEditProduct(e, item.id)}
                      className="rounded-2xl border border-emerald-300 bg-emerald-50/40 p-4 shadow-xs"
                    >
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                        <div className="sm:col-span-12">
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                            Tên sản phẩm / dịch vụ <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={editProdName}
                            onChange={(e) => setEditProdName(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                            Đơn vị
                          </label>
                          <input
                            type="text"
                            value={editProdUnit}
                            onChange={(e) => setEditProdUnit(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                            Đơn giá (VNĐ)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={editProdPrice}
                            onChange={(e) => setEditProdPrice(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                            Mã hàng
                          </label>
                          <input
                            type="text"
                            value={editProdSku}
                            onChange={(e) => setEditProdSku(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                          />
                        </div>
                      </div>

                      {editProdError && (
                        <p className="mt-2 text-xs font-medium text-rose-600">{editProdError}</p>
                      )}

                      <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleCancelEditProduct}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Hủy</span>
                        </button>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Lưu</span>
                        </button>
                      </div>
                    </form>
                  );
                }

                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-bold text-slate-900">{item.name}</h3>
                        {item.sku && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                            <Tag className="h-3 w-3" />
                            {item.sku}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm font-semibold text-emerald-600">
                        {formatVnd(item.unitPrice)}{' '}
                        <span className="text-xs font-normal text-slate-500">/ {item.unit}</span>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {onAddProductToInvoice && (
                        <button
                          type="button"
                          onClick={() => onAddProductToInvoice(item)}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20 transition hover:bg-emerald-100"
                        >
                          <span>+ Đưa vào phiếu</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleStartEditProduct(item)}
                        className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700"
                        title="Sửa sản phẩm"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(item.id)}
                        className="rounded-xl border border-slate-200 p-2 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        title="Xóa sản phẩm"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Customers Section */}
      {activeSection === 'customers' && (
        <div className="space-y-5">
          {/* Add Customer Form */}
          <form
            onSubmit={handleAddCustomer}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Thêm khách hàng mới</h2>
                <p className="text-xs text-slate-500">
                  Lưu thông tin khách quen để tự động điền khi tạo hóa đơn mới.
                </p>
              </div>
              {!isPro && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                  {customers.length}/{maxCustomers} miễn phí
                </span>
              )}
            </div>

            {customerLimitReached && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <span>
                  Bạn đã dùng hết <strong>{maxCustomers}</strong> khách hàng miễn phí. Nâng cấp Pro
                  để lưu danh bạ không giới hạn!
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onOpenUpgrade(
                      `Bản miễn phí chỉ lưu tối đa ${maxCustomers} khách hàng. Nâng cấp Pro để mở khóa không giới hạn.`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Crown className="h-3.5 w-3.5 text-amber-300" />
                  <span>Nâng cấp Pro</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tên khách hàng / Công ty <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="Nhập tên khách hàng hoặc công ty"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Số điện thoại
                </label>
                <input
                  type="text"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  placeholder="Nhập số điện thoại"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-700">Địa chỉ</label>
                <input
                  type="text"
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                  placeholder="Nhập địa chỉ"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mã số thuế
                </label>
                <input
                  type="text"
                  value={custTaxCode}
                  onChange={(e) => setCustTaxCode(e.target.value)}
                  placeholder="Nhập mã số thuế"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                />
              </div>
            </div>

            {custError && <p className="mt-2 text-xs font-medium text-rose-600">{custError}</p>}

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
              >
                {customerLimitReached ? (
                  <>
                    <Crown className="h-4 w-4 text-amber-300" />
                    <span>Mở khóa để thêm tiếp</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    <span>Thêm khách hàng</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Customers List */}
          {filteredCustomers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <Users className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                {customers.length === 0 ? 'Chưa có khách hàng nào được lưu' : 'Không tìm thấy khách hàng'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredCustomers.map((cust) => {
                const isEditing = editingCustomerId === cust.id;
                if (isEditing) {
                  return (
                    <form
                      key={cust.id}
                      onSubmit={(e) => handleSaveEditCustomer(e, cust.id)}
                      className="rounded-2xl border border-emerald-300 bg-emerald-50/40 p-4 shadow-xs"
                    >
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                        <div className="sm:col-span-12">
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                            Tên khách hàng / Công ty <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={editCustName}
                            onChange={(e) => setEditCustName(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-6">
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                            Số điện thoại
                          </label>
                          <input
                            type="text"
                            value={editCustPhone}
                            onChange={(e) => setEditCustPhone(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-6">
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                            Mã số thuế
                          </label>
                          <input
                            type="text"
                            value={editCustTaxCode}
                            onChange={(e) => setEditCustTaxCode(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-12">
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                            Địa chỉ
                          </label>
                          <input
                            type="text"
                            value={editCustAddress}
                            onChange={(e) => setEditCustAddress(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                          />
                        </div>
                      </div>

                      {editCustError && (
                        <p className="mt-2 text-xs font-medium text-rose-600">{editCustError}</p>
                      )}

                      <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleCancelEditCustomer}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Hủy</span>
                        </button>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Lưu</span>
                        </button>
                      </div>
                    </form>
                  );
                }

                return (
                  <div
                    key={cust.id}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-bold text-slate-900">{cust.name}</h3>
                        {cust.taxCode && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                            MST: {cust.taxCode}
                          </span>
                        )}
                      </div>

                      {cust.phone && (
                        <p className="flex items-center gap-1.5 text-xs text-slate-600">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          <span>{cust.phone}</span>
                        </p>
                      )}

                      {cust.address && (
                        <p className="flex items-center gap-1.5 text-xs text-slate-500">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">{cust.address}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleStartEditCustomer(cust)}
                        className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700"
                        title="Sửa khách hàng"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomer(cust.id)}
                        className="rounded-xl border border-slate-200 p-2 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        title="Xóa khách hàng"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
