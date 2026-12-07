export const BLUEPRINT_LIMITS = {
  ID_MAX: 64,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  USERNAME_PATTERN: /^[a-zA-Z0-9_.-]+$/,
  NAME_MAX: 100,
  ITEM_NAME_MAX: 120,
  SKU_MAX: 40,
  CATEGORY_MAX: 60,
  UNIT_MAX: 30,
  SUPPLIER_MAX: 120,
  PHONE_MAX: 40,
  NOTES_MAX: 300,
  REF_MAX: 60,
  MAX_LINE_ITEMS: 50,
  MAX_PAYMENTS: 50,
  MAX_ALLOWED_EMAILS: 20,
} as const;

export const VAT_RATE = 0.15;
export const DEFAULT_CURRENCY = 'ETB';
export const WORKSPACE_ID = 'cimen-main';
export const BOOTSTRAP_ADMIN_EMAIL = 'nexgriddigital@gmail.com';

export type StaffRole = 'master' | 'manager' | 'cashier' | 'inventory' | 'tech_advisor';

export type ExpenseCategory =
  | 'Rent Expense'
  | 'Utilities - Water'
  | 'Utilities - Power'
  | 'Accountant Payment'
  | 'Other Expense';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Rent Expense',
  'Utilities - Water',
  'Utilities - Power',
  'Accountant Payment',
  'Other Expense',
];

export const MATERIAL_CATEGORIES = [
  'Cement & Binders',
  'Steel & Rebar',
  'Aggregates & Sand',
  'Blocks & Masonry',
  'Plumbing & Pipes',
  'Timber & Formwork',
  'Finishing & Tiles',
  'Hardware & Tools',
] as const;

export const MATERIAL_UNITS = [
  'Bags',
  'Pcs',
  'Tons',
  'm3',
  'Lengths',
  'Boxes',
  'Sheets',
  'Rolls',
] as const;

export interface WorkspaceConfig {
  id: string;
  name: string;
  phone: string;
  vatRate: number;
  currency: string;
  ownerUid: string;
  ownerEmail: string;
  allowedEmails: string[];
  nextReceiptSeq?: number;
}

export interface AuthorizedEmailRecord {
  id: string;
  email: string;
  label?: string;
}

export interface StaffUser {
  id: string;
  name: string;
  username: string;
  passwordHash: string;
  passwordSalt: string;
  role: StaffRole;
  active: boolean;
  isMaster: boolean;
  isHidden?: boolean;
  sessionEpoch: number;
}

export interface DeviceSession {
  id: string;
  staffId: string;
  staffName: string;
  deviceLabel: string;
  sessionEpoch: number;
  revoked: boolean;
  updatedAtIso?: string;
}

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  reorderLevel: number;
  costPrice: number;
  sellingPrice: number;
  supplier: string;
  updatedAtIso?: string;
}

export interface SaleLineItem {
  itemId: string;
  sku: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  lineSubtotal: number;
  lineVat: number;
  lineTotal: number;
}

export interface CreditPaymentEntry {
  id: string;
  amount: number;
  method: string;
  date: string;
  note: string;
  recordedBy: string;
}

export type SaleType = 'cash' | 'credit';
export type CreditStatus = 'paid' | 'partial' | 'unpaid';

export interface SaleRecord {
  id: string;
  receiptNumber: string;
  saleType: SaleType;
  items: SaleLineItem[];
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  costTotal: number;
  amountPaid: number;
  balanceDue: number;
  creditStatus: CreditStatus;
  paymentMethod: string;
  customerName?: string;
  customerPhone?: string;
  customerSite?: string;
  dueDate?: string;
  payments: CreditPaymentEntry[];
  recordedByStaffId: string;
  recordedByName: string;
  saleDate: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export interface PurchaseLineItem {
  itemId: string;
  sku: string;
  name: string;
  unit: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseRecord {
  id: string;
  invoiceNumber: string;
  supplierName: string;
  isCogs: boolean;
  items: PurchaseLineItem[];
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  notes?: string;
  recordedByStaffId: string;
  recordedByName: string;
  purchaseDate: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export interface ExpenseRecord {
  id: string;
  category: ExpenseCategory;
  payee: string;
  referenceNumber?: string;
  description?: string;
  amount: number;
  expenseDate: string;
  recordedByStaffId: string;
  recordedByName: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export type ReportPeriodMode = 'monthly' | 'range' | 'yearly' | 'ytd';

export interface ReportFilter {
  mode: ReportPeriodMode;
  year: number;
  month: number; // 1-12
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  asOfDate: string; // YYYY-MM-DD for YTD
}

export type AppSection =
  | 'dashboard'
  | 'activities'
  | 'pos'
  | 'inventory'
  | 'purchases'
  | 'expenses'
  | 'credit'
  | 'reports'
  | 'staff';
