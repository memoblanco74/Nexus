import { PaletteKey, DEFAULT_PALETTE, isPalette, applyPalette } from '../lib/palettes';
import { isPushSupported, subscribeToPush } from '../lib/webPush';
import { cleanPaymentLink } from '../lib/paymentLink';
import { SYSTEM_VOCAB, DEFAULT_SYSTEM_KEY } from '../lib/systemVocab';
import { flushSync } from 'react-dom';
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ScreenId,
  Language,
  ThemeMode,
  Tenant,
  Subscription,
  ChatMessage,
  InventoryItem,
  AutoDeductLog,
  Invoice,
  Patient,
  Booking,
  Project,
  SystemTemplate,
  SystemTemplateFeature,
  AssistantAccount,
} from '../types';
import {
  INITIAL_AUTO_DEDUCTIONS,
  FINANCIAL_METRICS,
} from '../data/mockData';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from './AuthContext';
import {
  mapTenantRow,
  tenantToSubscription,
  mapPatientRow,
  mapBookingRow,
  mapInventoryRow,
  mapInvoiceRow,
  mapProjectRow,
  mapSystemTemplateRow,
} from '../lib/dataMappers';

export interface ReferralInfo {
  code: string | null;
  redeemed: boolean;
  redeemedCode: string | null;
  ownPercent: number;
  earnedPercent: number;
  referralsCount: number;
  totalPercent: number;
  promptDone: boolean;
  defaultPercent: number;
}

export interface TenantAccess {
  writable: boolean;
  expiresOn: string;
  daysLeft: number;
  reason: 'ok' | 'expired' | 'suspended' | 'paused';
  inFreePeriod: boolean;
}

export interface PaymentInfo {
  phone: string;
  link: string;
  qr: string;
  note: string;
}

interface AppContextType {
  tenantAccess: (tenant: Tenant | null | undefined) => TenantAccess;
  activeAccess: TenantAccess;
  isReadOnly: boolean;
  refreshBookings: () => Promise<void>;
  refreshTenants: () => Promise<void>;
  refreshPatients: () => Promise<void>;
  refreshInventory: () => Promise<void>;
  systemKey: string;
  renewSubscription: (tenantId: string, months: number, amountPaid?: number | null, amountDue?: number | null, extra?: { method?: string; reference?: string; paidAt?: string; sender?: string; note?: string }) => Promise<string | null>;
  paymentInfo: PaymentInfo;
  updatePaymentInfo: (info: PaymentInfo) => Promise<boolean>;
  referral: ReferralInfo | null;
  referralLoaded: boolean;
  refreshReferral: () => Promise<void>;
  redeemReferral: (code: string) => Promise<boolean>;
  skipReferralPrompt: () => Promise<void>;
  screen: ScreenId;
  setScreen: (screen: ScreenId) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  palette: PaletteKey;
  setPalette: (p: PaletteKey) => void;
  toggleTheme: (e?: React.MouseEvent) => void;
  dataLoading: boolean;
  isRTL: boolean;

  activeTenant: Tenant | null;
  setActiveTenant: (tenant: Tenant) => void;
  tenants: Tenant[];
  tenantsLoaded: boolean;
  addTenant: (tenant: Omit<Tenant, 'id'>) => void;
  updateTenant: (id: string, updates: Partial<Tenant>) => void;
  deleteTenant: (id: string) => Promise<void>;

  subscriptions: Subscription[];
  updateSubscriptionStatus: (id: string, status: 'Active' | 'Expiring Soon' | 'Suspended') => void;
  applyDiscountCode: (id: string, code: string) => void;

  chats: ChatMessage[];
  selectedChatId: string;
  setSelectedChatId: (id: string) => void;
  sendChatMessage: (chatId: string, text: string) => void;

  founderChatMessages: { id: string; text: string; sender: 'user' | 'admin'; timestamp: string }[];
  founderUnreadCount: number;
  unrepliedChatCount: number;
  sendFounderMessage: (text: string) => void;

  announcement: { title: string; titleAr: string; message: string; messageAr: string };
  updateAnnouncement: (a: { title: string; titleAr: string; message: string; messageAr: string }) => Promise<boolean>;
  announcementActive: boolean;
  announcementTarget: { systems: string[]; tenants: string[] };
  updateAnnouncementTarget: (target: { systems: string[]; tenants: string[] }) => Promise<boolean>;
  setAnnouncementActive: (active: boolean) => Promise<void>;
  defaultDiscount: string;
  setDefaultDiscount: (discount: string) => void;
  freePeriodDays: number;
  setFreePeriodDays: (days: number) => Promise<boolean>;
  freeInfoFromStart: (startDate: string) => { active: boolean; endsOn: string; daysLeft: number };

  inventory: InventoryItem[];
  autoDeductLogs: AutoDeductLog[];
  toggleAutoDeduct: (id: string) => void;
  adjustStock: (id: string, newStock: number, reason?: string) => void;
  addInventoryItem: (item: Omit<InventoryItem, 'id'>) => void;

  invoices: Invoice[];
  financials: typeof FINANCIAL_METRICS;
  addExpense: (expense: { category: string; description: string; amount: number; date: string }) => void;
  addInvoice: (invoice: Omit<Invoice, 'id'>) => void;
  updateInvoiceStatus: (id: string, status: 'paid' | 'pending' | 'overdue') => void;

  patients: Patient[];
  addPatient: (patient: Omit<Patient, 'id'>) => void;
  bookings: Booking[];
  addBooking: (booking: Omit<Booking, 'id'>) => void;
  updateBookingStatus: (id: string, status: 'confirmed' | 'pending' | 'cancelled') => void;

  projects: Project[];

  systemTemplates: SystemTemplate[];
  subscribeToSystem: (templateId: string, projectName?: string) => Promise<boolean>;
  renameTenant: (tenantId: string, name: string) => Promise<boolean>;
  wipeTenantData: (tenantId: string) => Promise<boolean>;
  addSystemTemplate: (t: Omit<SystemTemplate, 'id' | 'features'>) => Promise<void>;
  updateSystemTemplate: (id: string, updates: Partial<SystemTemplate>) => Promise<void>;
  deleteSystemTemplate: (id: string) => Promise<void>;
  addSystemFeature: (templateId: string, feature: Omit<SystemTemplateFeature, 'id'>) => Promise<void>;
  deleteSystemFeature: (id: string) => Promise<void>;

  assistants: AssistantAccount[];
  refreshAssistants: () => Promise<void>;
  createAssistant: (params: { username: string; password: string; fullName: string }) => Promise<{ error: string | null }>;
  removeAssistant: (userId: string) => Promise<void>;

  isCreateInvoiceOpen: boolean;
  setIsCreateInvoiceOpen: (open: boolean) => void;
  isAddPatientOpen: boolean;
  setIsAddPatientOpen: (open: boolean) => void;
  isNewBookingOpen: boolean;
  setIsNewBookingOpen: (open: boolean) => void;
  isAdjustStockOpen: boolean;
  setIsAdjustStockOpen: (open: boolean) => void;
  selectedStockItem: InventoryItem | null;
  setSelectedStockItem: (item: InventoryItem | null) => void;
  isQrScannerOpen: boolean;
  setIsQrScannerOpen: (open: boolean) => void;
  isTenantModalOpen: boolean;
  setIsTenantModalOpen: (open: boolean) => void;
  isPdfExportOpen: boolean;
  setIsPdfExportOpen: (open: boolean) => void;
  pdfExportTitle: string;
  setPdfExportTitle: (title: string) => void;
  openPdfExport: (title: string) => void;

  toastMessage: string | null;
  showToast: (msg: string) => void;

  dbHealthy: boolean | null;
  dbLatencyMs: number | null;

  notifications: { id: string; title: string; body: string; type: string; isRead: boolean; createdAt: string; code?: string | null; params?: Record<string, any> }[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => void;

  t: (key: string) => string;
  money: (amount: number, decimals?: number) => string;
  describeTenant: (tenant: Tenant) => { system: string; status: string; tone: 'ok' | 'warn' | 'bad' };
}

const DICTIONARY: Record<string, { en: string; ar: string }> = {
  'nav.super_admin': { en: 'Super Admin', ar: 'المشرف العام' },
  'nav.founder': { en: 'Home', ar: 'الرئيسية' },
  'nav.assistant': { en: 'Home', ar: 'الرئيسية' },
  'nav.projects': { en: 'Projects', ar: 'المشاريع' },
  'nav.patients': { en: 'Patients', ar: 'المرضى' },
  'nav.bookings': { en: 'Bookings', ar: 'الحجوزات' },
  'nav.inventory': { en: 'Inventory & ERP', ar: 'المخزون ونظام ERP' },
  'nav.accounting': { en: 'Accounting', ar: 'المحاسبة والمالية' },
  'nav.reports': { en: 'Reports', ar: 'التقارير والإحصاءات' },
  'nav.settings': { en: 'My Settings', ar: 'إعداداتي' },
  'nav.support': { en: 'Support', ar: 'الدعم الفني' },
  'nav.catalog': { en: 'System Catalog', ar: 'كتالوج الأنظمة' },
  'nav.assistants': { en: 'Assistants', ar: 'المساعدين' },
  'nav.subscriptions': { en: 'Subscriptions', ar: 'الاشتراكات' },
  'nav.platform': { en: 'Platform Settings', ar: 'إعدادات المنصة' },
  'nav.project_settings': { en: 'Project Settings', ar: 'إعدادات المشروع' },
  'nav.collapse': { en: 'Collapse', ar: 'طي القائمة' },
  'super_admin.title': { en: 'Super Admin Control Center', ar: 'مركز تحكم المشرف العام' },
  'super_admin.badge': { en: 'Nexus Cloud v2.4 (Enterprise)', ar: 'سحابة نيكسوس الإصدار ٢.٤ (المؤسسات)' },
  'super_admin.system_status': { en: 'System Operational: All 12 Data Centers Normal', ar: 'النظام يعمل بكفاءة: جميع مراكز البيانات الـ١٢ طبيعية' },
  'super_admin.total_mrr': { en: 'Total Monthly Revenue (MRR)', ar: 'إجمالي الإيرادات الشهرية المتكررة' },
  'super_admin.active_tenants': { en: 'Active Tenants', ar: 'المستأجرون النشطون' },
  'super_admin.active_subscriptions': { en: 'Active Subscriptions', ar: 'الاشتراكات النشطة' },
  'super_admin.critical_support': { en: 'Critical Support Cases', ar: 'حالات الدعم الحرجة' },
  'super_admin.system_announcements': { en: 'System Announcements', ar: 'الإعلانات العامة للنظام' },
  'super_admin.default_discount': { en: 'Default Discount %', ar: 'نسبة الخصم الافتراضية' },
  'super_admin.live_support': { en: 'Live Support & Projects Chat', ar: 'الدعم المباشر ومحادثات المشاريع' },
  'super_admin.subscriptions_mgmt': { en: 'Project Subscriptions & Tenants Management', ar: 'إدارة اشتراكات المشاريع والمستأجرين' },
  'super_admin.add_tenant': { en: 'Add Tenant', ar: 'إضافة مستأجر جديد' },
  'super_admin.export_csv': { en: 'Export CSV', ar: 'تصدير CSV' },
  'super_admin.search_placeholder': { en: 'Search tenant, project ID or code...', ar: 'ابحث عن مستأجر، معرف المشروع أو الرمز...' },
  'founder.title': { en: 'Overview', ar: 'نظرة عامة' },
  'founder.welcome': { en: 'Welcome back', ar: 'مرحباً بعودتك' },
  'founder.subtitle': { en: 'Here is what is happening across your clinics today.', ar: 'إليك ملخص ما يحدث في عياداتك ومراكزك اليوم.' },
  'founder.add_patient': { en: 'Add Patient', ar: 'إضافة مريض' },
  'founder.new_booking': { en: 'New Booking', ar: 'حجز جديد' },
  'founder.gen_invoice': { en: 'Gen Invoice', ar: 'إنشاء فاتورة' },
  'founder.rev_mtd': { en: 'Revenue (MTD)', ar: 'الإيرادات (الشهر حتى تاريخه)' },
  'founder.today_bookings': { en: "Today's Bookings", ar: 'حجوزات اليوم' },
  'founder.monthly_patients': { en: 'Monthly Patients', ar: 'المرضى شهرياً' },
  'founder.inventory_alerts': { en: 'Inventory Alerts', ar: 'تنبيهات المخزون الحرجة' },
  'founder.financial_overview': { en: 'Financial Overview', ar: 'الملخص المالي' },
  'founder.export_pdf': { en: 'Export PDF', ar: 'تصدير PDF' },
  'inventory.title': { en: 'ERP & Medical Inventory', ar: 'إدارة المخزون الطبي ونظام ERP' },
  'inventory.subtitle': { en: 'Automated booking deductions, smart purchase history, & live stock level controls.', ar: 'الاستقطاع التلقائي للحجوزات، سجل المشتريات الذكي، ومراقبة المخزون المباشرة.' },
  'inventory.total_items': { en: 'Total Tracked Items', ar: 'إجمالي المواد المتابعة' },
  'inventory.low_stock': { en: 'Low & Critical Stock Items', ar: 'المواد منخفضة وحرجة المخزون' },
  'inventory.auto_deducted_today': { en: 'Auto-Deducted Today', ar: 'المستقطع تلقائياً اليوم' },
  'inventory.avg_cost': { en: 'Avg Unit Cost', ar: 'متوسط تكلفة الوحدة' },
  'inventory.purchase_history': { en: 'Purchase History & Price Tracking', ar: 'سجل المشتريات ومتابعة الأسعار' },
  'inventory.auto_deduct_log': { en: 'Live Auto-Deduction Activity Log', ar: 'سجل نشاط الاستقطاع التلقائي المباشر' },
  'inventory.inventory_master': { en: 'Inventory Master List', ar: 'قائمة المخزون الرئيسية' },
  'inventory.scan_qr': { en: 'Scan QR / Barcode', ar: 'مسح الباركود / QR' },
  'inventory.adjust_stock': { en: 'Adjust Stock', ar: 'تعديل المخزون' },
  'inventory.add_item': { en: 'Add Item', ar: 'إضافة مادة' },
  'accounting.title': { en: 'Financial & Accounting Overview', ar: 'الملخص المالي والمحاسبي' },
  'accounting.subtitle': { en: 'Real-time cash flow, automated tax estimation, profit & loss, and client invoices.', ar: 'التدفقات النقدية اللحظية، تقدير الضرائب الآلي، الأرباح والخسائر وفواتير العملاء.' },
  'accounting.total_income': { en: 'Total Income', ar: 'إجمالي الإيرادات' },
  'accounting.total_expenses': { en: 'Total Expenses', ar: 'إجمالي المصروفات' },
  'accounting.net_profit': { en: 'Net Profit', ar: 'صافي الأرباح' },
  'accounting.estimated_taxes': { en: 'Estimated Taxes (15% VAT)', ar: 'الضرائب التقديرية (١٥٪ ضريبة القيمة المضافة)' },
  'accounting.pnl': { en: 'Profit & Loss (P&L) Trends', ar: 'اتجاهات الأرباح والخسائر' },
  'accounting.recent_invoices': { en: 'Recent Client & Corporate Invoices', ar: 'أحدث فواتير العملاء والشركات' },
  'accounting.create_invoice': { en: 'Create Invoice', ar: 'إنشاء فاتورة جديدة' },
  'accounting.export_excel': { en: 'Export Excel', ar: 'تصدير إكسيل' },
  'common.tenant': { en: 'Tenant / Organization', ar: 'المستأجر / المؤسسة' },
  'common.project_id': { en: 'Project ID', ar: 'معرف المشروع' },
  'common.plan_type': { en: 'Plan Type', ar: 'نوع الباقة' },
  'common.discount': { en: 'Discount Code', ar: 'رمز الخصم' },
  'common.expiry_date': { en: 'Expiry Date', ar: 'تاريخ الانتهاء' },
  'common.status': { en: 'Status', ar: 'الحالة' },
  'common.actions': { en: 'Actions', ar: 'الإجراءات' },
  'common.save': { en: 'Save Changes', ar: 'حفظ التغييرات' },
  'common.cancel': { en: 'Cancel', ar: 'إلغاء' },
  'common.close': { en: 'Close', ar: 'إغلاق' },
  'common.item': { en: 'Item', ar: 'المادة / الصنف' },
  'common.sku': { en: 'SKU', ar: 'رمز الصنف (SKU)' },
  'common.category': { en: 'Category', ar: 'التصنيف' },
  'common.stock_level': { en: 'Stock Level', ar: 'مستوى المخزون' },
  'common.min_required': { en: 'Min Required', ar: 'الحد الأدنى المطلوب' },
  'common.unit_cost': { en: 'Unit Cost', ar: 'تكلفة الوحدة' },
  'common.auto_deduct': { en: 'Auto-Deduct', ar: 'استقطاع تلقائي' },
  'common.location': { en: 'Location', ar: 'الموقع' },
  'common.invoice_no': { en: 'Invoice #', ar: 'رقم الفاتورة' },
  'common.client': { en: 'Client / Company', ar: 'العميل / الشركة' },
  'common.amount': { en: 'Amount', ar: 'المبلغ' },
  'common.date': { en: 'Date', ar: 'التاريخ' },
  'common.due_date': { en: 'Due Date', ar: 'تاريخ الاستحقاق' },
  'common.patient_name': { en: 'Patient Name', ar: 'اسم المريض' },
  'common.doctor': { en: 'Attending Doctor', ar: 'الطبيب المعالج' },
  'common.department': { en: 'Department', ar: 'القسم' },
  'common.time': { en: 'Time', ar: 'الوقت' },
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, activeTenantId, setActiveTenantId, tenantMemberships, reloadMemberships, updatePreferredTheme, updatePreferredLanguage, viewAs } = useAuth();

  const [screen, setScreen] = useState<ScreenId>('founder');
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      return localStorage.getItem('nexus_lang') === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  });
  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('nexus_lang', lang);
    } catch {}
    updatePreferredLanguage(lang);
  };
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem('nexus_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [dataLoading, setDataLoading] = useState(true);

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantsLoaded, setTenantsLoaded] = useState(false);
  const [referral, setReferral] = useState<ReferralInfo | null>(null);
  const [referralLoaded, setReferralLoaded] = useState(false);
  const [activeTenant, setActiveTenantState] = useState<Tenant | null>(null);

  const [chats, setChats] = useState<ChatMessage[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string>('');
  const [founderChatMessages, setFounderChatMessages] = useState<
    { id: string; text: string; sender: 'user' | 'admin'; timestamp: string }[]
  >([]);
  const [founderConversationId, setFounderConversationId] = useState<string | null>(null);
  const [founderUnreadCount, setFounderUnreadCount] = useState(0);
  const chatsRef = useRef<ChatMessage[]>([]);
  const subscribeLockRef = useRef(false);
  const subscribeReqRef = useRef<{ key: string; id: string } | null>(null);
  const showDeviceNotificationRef = useRef<((title: string, body: string, tag: string) => void) | null>(null);
  const selectedChatIdRef = useRef('');
  const screenRef = useRef<ScreenId>('founder');
  const profileRef = useRef(profile);
  const founderConvRef = useRef<string | null>(null);

  const [announcement, setAnnouncement] = useState({
    title: 'Scheduled Maintenance',
    titleAr: 'صيانة دورية مجدولة',
    message: 'System upgrade on Oct 15, 02:00 UTC. Zero downtime expected.',
    messageAr: 'ترقية البنية السحابية في ١٥ أكتوبر، الساعة ٠٢:٠٠ ص بتوقيت UTC. دون أي انقطاع للخدمة.',
  });
  const [announcementActive, setAnnouncementActiveState] = useState(false);
  const [announcementTarget, setAnnouncementTargetState] = useState<{ systems: string[]; tenants: string[] }>({ systems: [], tenants: [] });
  const [paymentInfo, setPaymentInfo] = useState<PaymentInfo>({ phone: '', link: '', qr: '', note: '' });
  const [defaultDiscount, setDefaultDiscountState] = useState<string>('15%');
  const [freePeriodDays, setFreePeriodDaysState] = useState<number>(0);

  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [autoDeductLogs, setAutoDeductLogs] = useState<AutoDeductLog[]>(INITIAL_AUTO_DEDUCTIONS);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [systemTemplates, setSystemTemplates] = useState<SystemTemplate[]>([]);
  const [assistants, setAssistants] = useState<AssistantAccount[]>([]);
  const [expenses, setExpenses] = useState<
    { id: string; category: string; description: string; amount: number; date: string }[]
  >([]);

  const [isCreateInvoiceOpen, setIsCreateInvoiceOpen] = useState(false);
  const [isAddPatientOpen, setIsAddPatientOpen] = useState(false);
  const [isNewBookingOpen, setIsNewBookingOpen] = useState(false);
  const [isAdjustStockOpen, setIsAdjustStockOpen] = useState(false);
  const [selectedStockItem, setSelectedStockItem] = useState<InventoryItem | null>(null);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [isTenantModalOpen, setIsTenantModalOpen] = useState(false);
  const [isPdfExportOpen, setIsPdfExportOpen] = useState(false);
  const [pdfExportTitle, setPdfExportTitle] = useState('Nexus Executive Summary');

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [dbHealthy, setDbHealthy] = useState<boolean | null>(null);
  const [dbLatencyMs, setDbLatencyMs] = useState<number | null>(null);

  useEffect(() => {
    const checkHealth = async () => {
      const start = performance.now();
      const { error } = await supabase.from('roles').select('id').limit(1);
      setDbLatencyMs(Math.round(performance.now() - start));
      setDbHealthy(!error);
    };
    checkHealth();
    const interval = setInterval(checkHealth, 30000);
    return () => clearInterval(interval);
  }, []);

  const isRTL = language === 'ar';

  useEffect(() => {
    const htmlEl = document.documentElement;
    htmlEl.lang = language;
    htmlEl.dir = isRTL ? 'rtl' : 'ltr';
    if (theme === 'dark') {
      htmlEl.classList.add('dark');
      htmlEl.classList.remove('light');
    } else {
      htmlEl.classList.add('light');
      htmlEl.classList.remove('dark');
    }
  }, [language, isRTL, theme]);

  const [palette, setPaletteState] = useState<PaletteKey>(() => {
    try {
      const v = localStorage.getItem('nexus_palette');
      return isPalette(v) ? v : DEFAULT_PALETTE;
    } catch {
      return DEFAULT_PALETTE;
    }
  });
  useEffect(() => {
    applyPalette(palette);
    try {
      localStorage.setItem('nexus_palette', palette);
    } catch {}
  }, [palette]);
  const setPalette = (p: PaletteKey) => {
    setPaletteState(p);
    if (profile && !viewAs) {
      supabase.from('users').update({ preferred_palette: p }).eq('id', profile.id).then(() => {}, () => {});
    }
  };
  useEffect(() => {
    if (!profile) return;
    setPaletteState(isPalette(profile.preferredPalette) ? profile.preferredPalette : DEFAULT_PALETTE);
  }, [profile?.id]);

  useEffect(() => {
    try {
      localStorage.setItem('nexus_theme', theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    if (!profile) return;
    if (profile.roleCode === 'super_admin') setScreen('super_admin');
    else if (profile.roleCode === 'assistant') setScreen('assistant');
    else setScreen('founder');
  }, [profile?.id, profile?.roleCode]);

  useEffect(() => {
    if (!profile) return;
    let pending: string | null = null;
    try {
      pending = localStorage.getItem('nexus_theme_pending');
      localStorage.removeItem('nexus_theme_pending');
    } catch {}
    if (pending === 'light' || pending === 'dark') {
      setTheme(pending);
      if (pending !== profile.preferredTheme) updatePreferredTheme(pending);
    } else {
      setTheme(profile.preferredTheme);
    }
    setLanguageState(profile.preferredLanguage);
    try {
      localStorage.setItem('nexus_lang', profile.preferredLanguage);
    } catch {}
  }, [profile?.id]);

  const showToast = (rawMsg: string) => {
    const msg = /row-level security|violates row-level/i.test(rawMsg)
      ? language === 'ar'
        ? 'الاشتراك منتهي، الحساب في وضع القراءة فقط. تواصل مع الدعم لتجديد الاشتراك.'
        : 'Subscription expired: the account is read-only. Contact support to renew.'
      : rawMsg;
    setToastMessage(msg);
    setTimeout(() => setToastMessage((prev) => (prev === msg ? null : prev)), 3500);
  };

  const toggleLanguage = () => setLanguage(language === 'en' ? 'ar' : 'en');
  const toggleTheme = (e?: React.MouseEvent) => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    const apply = () => {
      const root = document.documentElement;
      root.classList.toggle('dark', next === 'dark');
      root.classList.toggle('light', next === 'light');
      flushSync(() => setTheme(next));
      updatePreferredTheme(next);
    };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!doc.startViewTransition || reduce) {
      apply();
      return;
    }
    const x = e?.clientX ?? window.innerWidth / 2;
    const y = e?.clientY ?? window.innerHeight / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const transition = doc.startViewTransition(apply);
    transition.ready
      .then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 600, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }
        );
      })
      .catch(() => {});
  };

  const systemKey =
    systemTemplates.find((tpl) => tpl.id === activeTenant?.systemId)?.key || DEFAULT_SYSTEM_KEY;

  const t = (key: string): string => {
    const entry = SYSTEM_VOCAB[systemKey]?.[key] || SYSTEM_VOCAB[DEFAULT_SYSTEM_KEY]?.[key] || DICTIONARY[key];
    if (!entry) return key;
    return entry[language] || entry.en;
  };

  const money = (amount: number, decimals = 0): string => {
    const value = Number(amount || 0).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    return language === 'ar' ? `${value} ج.م` : `${value} EGP`;
  };

  const describeTenant = (tenant: Tenant) => {
    const tpl = systemTemplates.find((s) => s.id === tenant.systemId);
    const system = tpl ? (language === 'ar' ? tpl.nameAr : tpl.name) : language === 'ar' ? 'غير محدد' : 'Unassigned';
    if (tenant.subscriptionPaused) {
      return { system, status: language === 'ar' ? 'متوقف مؤقتاً' : 'Paused', tone: 'warn' as const };
    }
    if (tenant.status === 'Suspended') {
      return { system, status: language === 'ar' ? 'معلّق' : 'Suspended', tone: 'bad' as const };
    }
    const acc = tenantAccess(tenant);
    if (acc.reason === 'expired') {
      return { system, status: language === 'ar' ? 'منتهي (عرض فقط)' : 'Expired (view only)', tone: 'bad' as const };
    }
    if (acc.inFreePeriod) {
      return { system, status: language === 'ar' ? `مجاني حتى ${acc.expiresOn}` : `Free until ${acc.expiresOn}`, tone: 'ok' as const };
    }
    if (tenant.status === 'Expiring Soon') {
      return { system, status: language === 'ar' ? 'ينتهي قريباً' : 'Expiring soon', tone: 'warn' as const };
    }
    return { system, status: language === 'ar' ? 'نشط' : 'Active', tone: 'ok' as const };
  };

  const refreshTenants = useCallback(async () => {
    if (!profile) return;
    let query = supabase.from('tenants').select('*');
    if (profile.roleCode !== 'super_admin') {
      const ids = tenantMemberships.map((m) => m.tenantId);
      if (ids.length === 0) {
        setTenants([]);
        setTenantsLoaded(true);
        return;
      }
      query = query.in('id', ids);
    }
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error || !data) {
      setTenantsLoaded(true);
      return;
    }
    const mapped = data.map(mapTenantRow);
    setTenants(mapped);
    setTenantsLoaded(true);
    if (!activeTenantId && mapped.length > 0) {
      setActiveTenantId(mapped[0].id);
    }
  }, [profile, tenantMemberships, activeTenantId, setActiveTenantId]);

  useEffect(() => {
    refreshTenants();
  }, [refreshTenants]);

  useEffect(() => {
    const found = tenants.find((tn) => tn.id === activeTenantId);
    if (found) setActiveTenantState(found);
  }, [tenants, activeTenantId]);

  const subscriptions: Subscription[] = tenants.map(tenantToSubscription);

  const systemTemplatesWithCounts = useMemo(() => {
    return systemTemplates.map((t) => ({
      ...t,
      subscriberCount: tenants.filter((tn) => tn.systemId === t.id).length,
    }));
  }, [systemTemplates, tenants]);

  const refreshPatients = useCallback(async () => {
    if (!activeTenantId) return;
    const { data } = await supabase.from('patients').select('*').eq('tenant_id', activeTenantId).order('created_at', { ascending: false });
    if (data) setPatients(data.map(mapPatientRow));
  }, [activeTenantId]);

  const refreshBookings = useCallback(async () => {
    if (!activeTenantId) return;
    const { data } = await supabase
      .from('bookings')
      .select('*, patients(full_name, phone)')
      .eq('tenant_id', activeTenantId)
      .order('scheduled_at', { ascending: false });
    if (data) setBookings(data.map(mapBookingRow));
  }, [activeTenantId]);

  const refreshInventory = useCallback(async () => {
    if (!activeTenantId) return;
    const { data } = await supabase
      .from('inventory_items')
      .select('*, inventory_stock(quantity_on_hand), inventory_price_history(purchase_price, effective_date)')
      .eq('tenant_id', activeTenantId);
    if (data) setInventory(data.map(mapInventoryRow));
  }, [activeTenantId]);

  const refreshInvoices = useCallback(async () => {
    if (!activeTenantId) return;
    const { data } = await supabase
      .from('invoices')
      .select('*, invoice_items(*), patients(full_name)')
      .eq('tenant_id', activeTenantId)
      .order('issued_at', { ascending: false });
    if (data) setInvoices(data.map(mapInvoiceRow));
  }, [activeTenantId]);

  const refreshExpenses = useCallback(async () => {
    if (!activeTenantId) return;
    const { data } = await supabase
      .from('expenses')
      .select('*')
      .eq('tenant_id', activeTenantId)
      .order('expense_date', { ascending: false });
    if (data) {
      setExpenses(
        data.map((e: any) => ({
          id: e.id,
          category: e.category || '',
          description: e.description,
          amount: Number(e.amount),
          date: e.expense_date,
        }))
      );
    }
  }, [activeTenantId]);

  const [notifications, setNotifications] = useState<
    { id: string; title: string; body: string; type: string; isRead: boolean; createdAt: string; code?: string | null; params?: Record<string, any> }[]
  >([]);

  const isSuperAdminRole = profile?.roleCode === 'super_admin';
  const refreshNotifications = useCallback(async () => {
    if (!isSuperAdminRole && !activeTenantId) {
      setNotifications([]);
      return;
    }
    const base = supabase.from('notifications').select('*');
    const { data } = await (isSuperAdminRole ? base.eq('audience', 'super_admin') : base.eq('tenant_id', activeTenantId!))
      .order('created_at', { ascending: false })
      .limit(30);
    if (data) {
      setNotifications(
        data.map((n: any) => ({
          id: n.id,
          title: n.title,
          body: n.body,
          type: n.type,
          isRead: n.is_read,
          createdAt: n.created_at,
          code: n.code,
          params: n.params || {},
        }))
      );
    }
  }, [activeTenantId, isSuperAdminRole]);

  useEffect(() => {
    refreshNotifications();
    if (!isSuperAdminRole && !activeTenantId) return;

    const channel = supabase
      .channel(`notifications-${isSuperAdminRole ? 'super-admin' : activeTenantId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: isSuperAdminRole ? 'audience=eq.super_admin' : `tenant_id=eq.${activeTenantId}` },
        (payload: any) => {
          refreshNotifications();
          const me = profileRef.current;
          if (me && me.notificationPrefs.systemDevice && document.visibilityState !== 'visible') {
            showDeviceNotificationRef.current?.(payload.new?.title || 'Nexus', payload.new?.body || '', `sys-${payload.new?.id}`);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeTenantId, isSuperAdminRole, refreshNotifications]);

  const NURSERY_ONLY = ['nursery_child_added', 'nursery_payment', 'vaccine_due'];
  const CLINIC_ONLY = ['online_booking'];
  const scopedNotifications = isSuperAdminRole
    ? notifications
    : notifications.filter((n) => {
        const c = n.code || '';
        if (NURSERY_ONLY.includes(c)) return systemKey === 'nursery';
        if (CLINIC_ONLY.includes(c)) return systemKey !== 'nursery';
        if (c === 'daily_summary') return (n.params?.kind === 'nursery') === (systemKey === 'nursery');
        return true;
      });
  const unreadNotificationCount = scopedNotifications.filter((n) => !n.isRead).length;

  const markNotificationRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);
  };

  const refreshSystemTemplates = useCallback(async () => {
    const { data, error } = await supabase
      .from('system_templates')
      .select('*, system_template_features(*)')
      .order('display_order', { ascending: true });
    if (!error && data) setSystemTemplates(data.map(mapSystemTemplateRow));
  }, []);

  useEffect(() => {
    refreshSystemTemplates();
  }, [refreshSystemTemplates]);

  const refreshAssistants = useCallback(async () => {
    if (!activeTenantId || !profile || profile.roleCode !== 'founder') {
      setAssistants([]);
      return;
    }
    let linksRes: any = await supabase
      .from('tenant_users')
      .select('user_id, allowed_screens, allowed_class_ids, allowed_actions')
      .eq('tenant_id', activeTenantId)
      .eq('is_founder', false);
    if (linksRes.error) {
      linksRes = await supabase.from('tenant_users').select('user_id, allowed_screens, allowed_class_ids').eq('tenant_id', activeTenantId).eq('is_founder', false);
    }
    if (linksRes.error) {
      linksRes = await supabase.from('tenant_users').select('user_id, allowed_screens').eq('tenant_id', activeTenantId).eq('is_founder', false);
    }
    if (linksRes.error) {
      linksRes = await supabase.from('tenant_users').select('user_id').eq('tenant_id', activeTenantId).eq('is_founder', false);
    }
    const links = linksRes.data as any[] | null;
    const screensById = new Map<string, string[] | null>((links || []).map((l: any) => [l.user_id, Array.isArray(l.allowed_screens) ? l.allowed_screens : null]));
    const classesById = new Map<string, string[] | null>((links || []).map((l: any) => [l.user_id, Array.isArray(l.allowed_class_ids) ? l.allowed_class_ids : null]));
    const actionsById = new Map<string, string[] | null>((links || []).map((l: any) => [l.user_id, Array.isArray(l.allowed_actions) ? l.allowed_actions : null]));
    const ids = new Set((links || []).map((l: any) => l.user_id));
    if (ids.size === 0) {
      setAssistants([]);
      return;
    }

    const { data } = await supabase.rpc('fn_search_manageable_users', { p_query: '' });
    setAssistants(
      ((data as any[]) || [])
        .filter((r) => ids.has(r.user_id))
        .map((r) => ({
          id: r.user_id,
          username: r.user_name || '',
          fullName: r.display_name || '',
          createdAt: '',
          allowedScreens: screensById.get(r.user_id) ?? null,
          allowedClassIds: classesById.get(r.user_id) ?? null,
          allowedActions: actionsById.get(r.user_id) ?? null,
        }))
    );
  }, [activeTenantId, profile]);

  useEffect(() => {
    refreshAssistants();
  }, [refreshAssistants]);

  const refreshFounderChat = useCallback(async () => {
    if (!profile || profile.roleCode !== 'founder' || !activeTenantId || viewAs) {
      setFounderChatMessages([]);
      setFounderConversationId(null);
      founderConvRef.current = null;
      return;
    }

    let { data: conv } = await supabase
      .from('support_conversations')
      .select('*')
      .eq('tenant_id', activeTenantId)
      .maybeSingle();

    if (!conv) {
      const { data: created } = await supabase
        .from('support_conversations')
        .insert({ tenant_id: activeTenantId })
        .select('*')
        .single();
      conv = created;
    }

    if (!conv) return;
    setFounderConversationId(conv.id);
    founderConvRef.current = conv.id;

    const { data: msgs } = await supabase
      .from('support_messages')
      .select('id, body, sender_user_id, created_at')
      .eq('conversation_id', conv.id)
      .order('created_at', { ascending: true });

    const seenAt = (conv as any).founder_last_seen_at ? new Date((conv as any).founder_last_seen_at).getTime() : 0;
    setFounderUnreadCount(
      (msgs || []).filter((m: any) => m.sender_user_id !== profile.id && new Date(m.created_at).getTime() > seenAt).length
    );

    setFounderChatMessages(
      (msgs || []).map((m: any) => ({
        id: m.id,
        text: m.body,
        sender: m.sender_user_id === profile.id ? ('user' as const) : ('admin' as const),
        timestamp: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }))
    );
  }, [profile, activeTenantId]);

  useEffect(() => {
    refreshFounderChat();
  }, [refreshFounderChat]);

  const sendFounderMessage = async (text: string) => {
    if (!text.trim() || !profile || !founderConversationId) return;
    const { error } = await supabase.from('support_messages').insert({
      conversation_id: founderConversationId,
      sender_user_id: profile.id,
      body: text,
    });
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshFounderChat();
  };

  const refreshProjects = useCallback(async () => {
    if (!profile) return;
    let query = supabase.from('projects').select('*, tenants(name)');
    if (profile.roleCode !== 'super_admin') {
      if (!activeTenantId) {
        setProjects([]);
        return;
      }
      query = query.eq('tenant_id', activeTenantId);
    }
    const { data } = await query.order('created_at', { ascending: false });
    if (data) setProjects(data.map(mapProjectRow));
  }, [profile, activeTenantId]);

  const refreshChats = useCallback(async (): Promise<ChatMessage[]> => {
    if (!profile || profile.roleCode !== 'super_admin') return [];

    const { data: conversations } = await supabase
      .from('support_conversations')
      .select('*, tenants(name, name_ar, code, plan, status, mrr, location, system_id, subscription_started_at, subscription_ends_at, subscription_paused, created_at)');

    if (!conversations || conversations.length === 0) {
      setChats([]);
      return [];
    }

    const founderNames: Record<string, string> = {};
    const founderUsers: Record<string, any> = {};
    const { data: founderRows } = await supabase
      .from('tenant_users')
      .select('tenant_id, user_id, users(id, username, full_name, email, phone, created_at, referral_code, is_active)')
      .eq('is_founder', true)
      .in('tenant_id', (conversations as any[]).map((c) => c.tenant_id));
    ((founderRows as any[]) || []).forEach((r) => {
      const u = Array.isArray(r.users) ? r.users[0] : r.users;
      if (u) {
        founderNames[r.tenant_id] = u.username || u.full_name || '';
        founderUsers[r.tenant_id] = u;
      }
    });

    const founderIds = Array.from(new Set(Object.values(founderUsers).map((u: any) => u.id)));
    const projectsByUser: Record<string, any[]> = {};
    if (founderIds.length > 0) {
      const { data: owned } = await supabase
        .from('tenant_users')
        .select('user_id, tenants(id, name_ar, name, status, plan, subscription_ends_at)')
        .eq('is_founder', true)
        .in('user_id', founderIds);
      ((owned as any[]) || []).forEach((r) => {
        const t = Array.isArray(r.tenants) ? r.tenants[0] : r.tenants;
        if (t) (projectsByUser[r.user_id] ||= []).push(t);
      });
    }
    const systemNames: Record<string, string> = {};
    const { data: sysRows } = await supabase.from('system_templates').select('id, name_ar, name_en');
    ((sysRows as any[]) || []).forEach((s) => { systemNames[s.id] = s.name_ar || s.name_en || ''; });
    const dateOf = (v: unknown) => (v ? new Date(v as string).toLocaleDateString('en-GB') : '');

    const mapped: ChatMessage[] = [];
    for (const conv of conversations as any[]) {
      const { data: msgs } = await supabase
        .from('support_messages')
        .select('id, body, sender_user_id, created_at')
        .eq('conversation_id', conv.id)
        .order('created_at', { ascending: true });

      const tenantName = conv.tenants ? conv.tenants.name : 'Unknown';
      const raw = msgs || [];
      const seenAt = conv.admin_last_seen_at ? new Date(conv.admin_last_seen_at).getTime() : 0;
      const messages = raw.map((m: any) => ({
        id: m.id,
        text: m.body,
        sender: m.sender_user_id === profile.id ? ('admin' as const) : ('user' as const),
        timestamp: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }));
      const last = messages[messages.length - 1];
      const lastRaw = raw[raw.length - 1] as any;
      const unread = raw.filter((m: any) => m.sender_user_id !== profile.id && new Date(m.created_at).getTime() > seenAt).length;

      const fu = founderUsers[conv.tenant_id];
      const tn = conv.tenants || {};
      const profileInfo = fu
        ? {
            userId: fu.id as string,
            username: fu.username || '',
            fullName: fu.full_name || '',
            email: fu.email || '',
            phone: fu.phone || '',
            joinedAt: dateOf(fu.created_at),
            referralCode: fu.referral_code || '',
            active: fu.is_active !== false,
            tenantCode: tn.code || '',
            tenantNameAr: tn.name_ar || '',
            plan: tn.plan || '',
            status: tn.status || '',
            mrr: Number(tn.mrr || 0),
            location: tn.location || '',
            systemName: systemNames[tn.system_id] || '',
            startedAt: dateOf(tn.subscription_started_at),
            endsAt: dateOf(tn.subscription_ends_at),
            paused: !!tn.subscription_paused,
            createdAt: dateOf(tn.created_at),
            projects: (projectsByUser[fu.id] || []).map((t: any) => ({ id: t.id, name: t.name_ar || t.name, status: t.status || '', plan: t.plan || '', expiresOn: dateOf(t.subscription_ends_at) })),
          }
        : undefined;

      mapped.push({
        profile: profileInfo,
        id: conv.id,
        tenant: tenantName,
        senderName: founderNames[conv.tenant_id] || tenantName,
        senderRole: 'Project Founder',
        senderRoleAr: 'مؤسس المشروع',
        projectId: (conv.tenant_id as string).slice(0, 8).toUpperCase(),
        lastMessage: last ? last.text : '',
        timeAgo: lastRaw ? new Date(lastRaw.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '',
        avatar: '',
        isOnline: true,
        statusColor: 'green',
        messages,
        unreadCount: unread,
        awaitingReply: !!last && last.sender === 'user',
        lastAtMs: lastRaw ? new Date(lastRaw.created_at).getTime() : 0,
      });
    }

    mapped.sort((x, y) => {
      if (!!x.awaitingReply !== !!y.awaitingReply) return x.awaitingReply ? -1 : 1;
      if (x.awaitingReply) return (x.lastAtMs || 0) - (y.lastAtMs || 0);
      return (y.lastAtMs || 0) - (x.lastAtMs || 0);
    });

    setChats(mapped);
    chatsRef.current = mapped;
    return mapped;
  }, [profile]);

  const unrepliedChatCount = chats.filter((c) => c.awaitingReply).length;

  const markChatSeen = useCallback(async (convId: string) => {
    setChats((prev) => prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)));
    await supabase.from('support_conversations').update({ admin_last_seen_at: new Date().toISOString() }).eq('id', convId);
  }, []);

  const markFounderChatSeen = useCallback(async () => {
    if (!founderConversationId) return;
    setFounderUnreadCount(0);
    await supabase.from('support_conversations').update({ founder_last_seen_at: new Date().toISOString() }).eq('id', founderConversationId);
  }, [founderConversationId]);

  const playNotificationSound = useCallback(() => {
    try {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
      osc.onended = () => ctx.close();
    } catch {}
  }, []);

  const showDeviceNotification = useCallback((title: string, body: string, tag: string) => {
    try {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const options: NotificationOptions = { body, tag, icon: '/Nexus/icon-192.png', badge: '/Nexus/icon-192.png' };
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(title, options))
          .catch(() => new Notification(title, options));
      } else {
        new Notification(title, options);
      }
    } catch {}
  }, []);

  useEffect(() => {
    showDeviceNotificationRef.current = showDeviceNotification;
  }, [showDeviceNotification]);
  useEffect(() => {
    selectedChatIdRef.current = selectedChatId;
  }, [selectedChatId]);
  useEffect(() => {
    screenRef.current = screen;
    if (screen !== 'super_admin') setSelectedChatId('');
  }, [screen]);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    if (!profile || profile.roleCode !== 'super_admin') return;
    const viewing = chats.find((c) => c.id === selectedChatId);
    if (viewing && (viewing.unreadCount || 0) > 0 && screen === 'super_admin' && document.visibilityState === 'visible') {
      markChatSeen(viewing.id);
    }
  }, [chats, selectedChatId, screen, profile, markChatSeen]);

  useEffect(() => {
    if (!profile || profile.roleCode !== 'founder') return;
    if (founderUnreadCount > 0 && screen === 'support' && document.visibilityState === 'visible') {
      markFounderChatSeen();
    }
  }, [founderUnreadCount, screen, profile, markFounderChatSeen]);

  useEffect(() => {
    if (!profile || viewAs || (profile.roleCode !== 'super_admin' && profile.roleCode !== 'founder')) return;

    const handleIncoming = async (row: any) => {
      const me = profileRef.current;
      if (!me) return;
      const fromOther = row.sender_user_id !== me.id;

      if (me.roleCode === 'super_admin') {
        const list = await refreshChats();
        if (!fromOther) return;
        const chat = list.find((c) => c.id === row.conversation_id);
        const watching =
          document.visibilityState === 'visible' &&
          screenRef.current === 'super_admin' &&
          (selectedChatIdRef.current === row.conversation_id);
        if (!watching) {
          const who = [chat?.tenant, chat?.senderName].filter(Boolean).join(' • ') || 'Founder';
          if (me.notificationPrefs.chatToast) showToast(`${who}: ${row.body}`);
          if (me.notificationPrefs.chatDevice) showDeviceNotification(who, row.body, `chat-${row.conversation_id}`);
          if (me.notificationPrefs.chatSound) playNotificationSound();
        }
      } else {
        const mine = !founderConvRef.current || row.conversation_id === founderConvRef.current;
        await refreshFounderChat();
        if (!fromOther || !mine) return;
        const watching = document.visibilityState === 'visible' && screenRef.current === 'support';
        if (!watching) {
          const who = language === 'ar' ? 'الدعم الفني' : 'Support';
          if (me.notificationPrefs.chatToast) showToast(`${who}: ${row.body}`);
          if (me.notificationPrefs.chatDevice) showDeviceNotification(who, row.body, `chat-${row.conversation_id}`);
          if (me.notificationPrefs.chatSound) playNotificationSound();
        }
      }
    };

    const channel = supabase
      .channel(`support-live-${profile.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages' }, (payload) =>
        handleIncoming(payload.new)
      )
      .subscribe();

    const poll = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (profileRef.current?.roleCode === 'super_admin') refreshChats();
      else refreshFounderChat();
    }, 10000);

    return () => {
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [profile?.id, profile?.roleCode, !!viewAs, refreshChats, refreshFounderChat, language]);

  useEffect(() => {
    if (!profile || viewAs || !isPushSupported() || Notification.permission !== 'granted') return;
    subscribeToPush();
  }, [profile?.id, !!viewAs]);

  useEffect(() => {
    if (!profile || typeof Notification === 'undefined' || Notification.permission !== 'default') return;
    const ask = () => {
      Notification.requestPermission().catch(() => {});
    };
    window.addEventListener('pointerdown', ask, { once: true });
    return () => window.removeEventListener('pointerdown', ask);
  }, [profile?.id]);

  useEffect(() => {
    setDataLoading(true);
    Promise.all([refreshPatients(), refreshBookings(), refreshInventory(), refreshInvoices(), refreshProjects(), refreshExpenses()])
      .catch(() => {})
      .finally(() => setDataLoading(false));
  }, [refreshPatients, refreshBookings, refreshInventory, refreshInvoices, refreshProjects, refreshExpenses]);

  useEffect(() => {
    refreshChats();
  }, [refreshChats]);

  const addTenant = async (tenant: Omit<Tenant, 'id'>) => {
    const { error } = await supabase.from('tenants').insert({
      name: tenant.name,
      name_ar: tenant.nameAr,
      code: tenant.code,
      logo_url: tenant.logo,
      plan: tenant.plan,
      status: tenant.status,
      discount_code: tenant.discountCode || null,
      subscription_renews_at: tenant.expiryDate || null,
      mrr: tenant.mrr,
      location: tenant.location,
    });
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshTenants();
    showToast(isRTL ? 'تمت إضافة المستأجر الجديد بنجاح' : 'New tenant added successfully');
  };

  const updateTenant = async (id: string, updates: Partial<Tenant>) => {
    const payload: Record<string, any> = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.nameAr !== undefined) payload.name_ar = updates.nameAr;
    if (updates.code !== undefined) payload.code = updates.code;
    if (updates.logo !== undefined) payload.logo_url = updates.logo;
    if (updates.plan !== undefined) payload.plan = updates.plan;
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.discountCode !== undefined) payload.discount_code = updates.discountCode;
    if (updates.expiryDate !== undefined) payload.subscription_renews_at = updates.expiryDate;
    if (updates.mrr !== undefined) payload.mrr = updates.mrr;
    if (updates.location !== undefined) payload.location = updates.location;

    const { error } = await supabase.from('tenants').update(payload).eq('id', id);
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshTenants();
  };

  const deleteTenant = async (id: string) => {
    const { error } = await supabase.from('tenants').delete().eq('id', id);
    if (error) {
      showToast(error.message);
      return;
    }
    if (activeTenantId === id) setActiveTenantId('');
    await refreshTenants();
    showToast(isRTL ? 'تم حذف المشروع وكل بياناته نهائيًا' : 'Project and all its data permanently deleted');
  };

  const setActiveTenant = (tenant: Tenant) => setActiveTenantId(tenant.id);

  const updateSubscriptionStatus = (id: string, status: 'Active' | 'Expiring Soon' | 'Suspended') => {
    updateTenant(id, { status });
    showToast(isRTL ? `تم تحديث حالة الاشتراك إلى "${status}"` : `Subscription status updated to "${status}"`);
  };

  const applyDiscountCode = (id: string, code: string) => {
    updateTenant(id, { discountCode: code });
    showToast(isRTL ? `تم تطبيق كود الخصم "${code}"` : `Discount code "${code}" applied`);
  };

  const sendChatMessage = async (chatId: string, text: string) => {
    if (!text.trim() || !profile) return;
    const { error } = await supabase.from('support_messages').insert({
      conversation_id: chatId,
      sender_user_id: profile.id,
      body: text,
    });
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshChats();
  };

  const refreshPlatformSettings = useCallback(async () => {
    const { data, error } = await supabase.from('platform_settings').select('key, value');
    if (error || !data) return;
    const map: Record<string, string> = {};
    data.forEach((row: any) => { map[row.key] = row.value; });

    if (map.default_discount_percent) setDefaultDiscountState(map.default_discount_percent);
    setFreePeriodDaysState(Math.max(0, parseInt(map.free_period_days || '0', 10) || 0));
    setAnnouncementActiveState(map.announcement_active === 'true');
    try {
      const tg = JSON.parse(map.announcement_target || '{}');
      setAnnouncementTargetState({ systems: Array.isArray(tg.systems) ? tg.systems : [], tenants: Array.isArray(tg.tenants) ? tg.tenants : [] });
    } catch {
      setAnnouncementTargetState({ systems: [], tenants: [] });
    }
    setPaymentInfo({
      phone: map.payment_instapay_phone || '',
      link: cleanPaymentLink(map.payment_instapay_link || ''),
      qr: map.payment_instapay_qr || '',
      note: map.payment_note || '',
    });
    setAnnouncement({
      title: map.announcement_title || 'Scheduled Maintenance',
      titleAr: map.announcement_title_ar || 'صيانة دورية مجدولة',
      message: map.announcement_message || '',
      messageAr: map.announcement_message_ar || '',
    });
  }, []);

  useEffect(() => {
    refreshPlatformSettings();
  }, [refreshPlatformSettings]);

  useEffect(() => {
    if (!profile || (profile.roleCode !== 'founder' && profile.roleCode !== 'super_admin')) return;
    const channel = supabase
      .channel(`platform-settings-${profile.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'platform_settings' }, () => {
        refreshPlatformSettings();
      })
      .subscribe();
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') refreshPlatformSettings();
    }, 15000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshPlatformSettings();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(channel);
    };
  }, [profile?.id, profile?.roleCode, refreshPlatformSettings]);

  const updatePaymentInfo = async (info: PaymentInfo) => {
    const now = new Date().toISOString();
    const { error } = await supabase.from('platform_settings').upsert(
      [
        { key: 'payment_instapay_phone', value: info.phone.trim(), updated_at: now },
        { key: 'payment_instapay_link', value: cleanPaymentLink(info.link), updated_at: now },
        { key: 'payment_instapay_qr', value: info.qr, updated_at: now },
        { key: 'payment_note', value: info.note.trim(), updated_at: now },
      ],
      { onConflict: 'key' }
    );
    if (error) {
      showToast(error.message);
      return false;
    }
    setPaymentInfo({ ...info, phone: info.phone.trim(), link: info.link.trim(), note: info.note.trim() });
    showToast(isRTL ? 'تم حفظ بيانات الدفع' : 'Payment details saved');
    return true;
  };

  const updateAnnouncement = async (ann: { title: string; titleAr: string; message: string; messageAr: string }) => {
    const now = new Date().toISOString();
    const { error } = await supabase.from('platform_settings').upsert(
      [
        { key: 'announcement_title', value: ann.title, updated_at: now },
        { key: 'announcement_title_ar', value: ann.titleAr, updated_at: now },
        { key: 'announcement_message', value: ann.message, updated_at: now },
        { key: 'announcement_message_ar', value: ann.messageAr, updated_at: now },
      ],
      { onConflict: 'key' }
    );
    if (error) {
      showToast(error.message);
      return false;
    }
    setAnnouncement(ann);
    showToast(isRTL ? 'تم تحديث الإعلان العام للنظام' : 'System announcement updated');
    return true;
  };

  const refreshReferral = useCallback(async () => {
    if (!profile || profile.roleCode !== 'founder' || viewAs) {
      setReferral(null);
      setReferralLoaded(true);
      return;
    }
    const { data, error } = await supabase.rpc('fn_my_referral');
    if (error || !data) {
      setReferralLoaded(true);
      return;
    }
    const d: any = data;
    setReferral({
      code: d.code ?? null,
      redeemed: !!d.redeemed,
      redeemedCode: d.redeemed_code ?? null,
      ownPercent: Number(d.own_percent) || 0,
      earnedPercent: Number(d.earned_percent) || 0,
      referralsCount: Number(d.referrals_count) || 0,
      totalPercent: Number(d.total_percent) || 0,
      promptDone: !!d.prompt_done,
      defaultPercent: Number(d.default_percent) || 0,
    });
    setReferralLoaded(true);
  }, [profile?.id, profile?.roleCode, !!viewAs]);

  useEffect(() => {
    setReferralLoaded(false);
    refreshReferral();
  }, [refreshReferral]);

  const redeemReferral = async (code: string) => {
    const { error } = await supabase.rpc('fn_redeem_referral', { p_code: code });
    if (error) {
      const m = error.message || '';
      const msg = m.includes('INVALID_CODE')
        ? isRTL ? 'الكود غير صحيح' : 'Invalid code'
        : m.includes('OWN_CODE')
        ? isRTL ? 'لا يمكنك استخدام كودك الخاص' : 'You cannot use your own code'
        : m.includes('ALREADY_REDEEMED')
        ? isRTL ? 'لقد استخدمت كود خصم من قبل ولا يمكن استخدام كود آخر' : 'You have already used a discount code'
        : m;
      showToast(msg);
      return false;
    }
    await refreshReferral();
    showToast(isRTL ? 'تم تفعيل كود الخصم' : 'Discount code applied');
    return true;
  };

  const skipReferralPrompt = async () => {
    setReferral((r) => (r ? { ...r, promptDone: true } : r));
    await supabase.rpc('fn_skip_referral_prompt');
  };

  const updateAnnouncementTarget = async (target: { systems: string[]; tenants: string[] }) => {
    const { error } = await supabase
      .from('platform_settings')
      .upsert({ key: 'announcement_target', value: JSON.stringify(target), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) {
      showToast(error.message);
      return false;
    }
    setAnnouncementTargetState(target);
    showToast(isRTL ? 'تم حفظ استهداف الإعلان' : 'Announcement targeting saved');
    return true;
  };

  const setAnnouncementActive = async (active: boolean) => {
    setAnnouncementActiveState(active);
    const { error } = await supabase
      .from('platform_settings')
      .upsert({ key: 'announcement_active', value: active ? 'true' : 'false', updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) {
      setAnnouncementActiveState(!active);
      showToast(error.message);
      return;
    }
    showToast(
      active
        ? isRTL ? 'الإعلان ظاهر للمؤسسين الآن' : 'Announcement is now visible to founders'
        : isRTL ? 'تم إخفاء الإعلان عن المؤسسين' : 'Announcement hidden from founders'
    );
  };

  const cairoToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });

  const tenantAccess = (tenant: Tenant | null | undefined): TenantAccess => {
    if (!tenant) return { writable: true, expiresOn: '', daysLeft: 0, reason: 'ok', inFreePeriod: false };
    const candidates: string[] = [];
    if (tenant.expiryDate) candidates.push(tenant.expiryDate.slice(0, 10));
    let freeEnd = '';
    if (freePeriodDays > 0 && tenant.startDate) {
      const d = new Date(tenant.startDate.slice(0, 10) + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() + freePeriodDays);
      freeEnd = d.toISOString().slice(0, 10);
      candidates.push(freeEnd);
    }
    const expiresOn = candidates.sort().pop() || '';
    const today = cairoToday();
    const daysLeft = expiresOn
      ? Math.round((new Date(expiresOn + 'T00:00:00Z').getTime() - new Date(today + 'T00:00:00Z').getTime()) / 86400000)
      : -1;
    const inFreePeriod = !!freeEnd && freeEnd >= today && expiresOn === freeEnd;
    if (tenant.subscriptionPaused) return { writable: false, expiresOn, daysLeft, reason: 'paused', inFreePeriod };
    if (tenant.status === 'Suspended') return { writable: false, expiresOn, daysLeft, reason: 'suspended', inFreePeriod };
    if (daysLeft < 0) return { writable: false, expiresOn, daysLeft, reason: 'expired', inFreePeriod };
    return { writable: true, expiresOn, daysLeft, reason: 'ok', inFreePeriod };
  };

  const activeAccess = tenantAccess(activeTenant);
  const isReadOnly =
    !!viewAs || (!!profile && (profile.roleCode === 'founder' || profile.roleCode === 'assistant') && !!activeTenant && !activeAccess.writable);

  const guardOpen = (setter: (open: boolean) => void) => (open: boolean) => {
    if (open && isReadOnly) {
      showToast(
        isRTL
          ? 'الاشتراك منتهي، الحساب في وضع القراءة فقط. تواصل مع الدعم لتجديد الاشتراك.'
          : 'Subscription expired: the account is read-only. Contact support to renew.'
      );
      return;
    }
    setter(open);
  };

  useEffect(() => {
    document.documentElement.classList.toggle('read-only', isReadOnly);
    return () => document.documentElement.classList.remove('read-only');
  }, [isReadOnly]);

  const renewSubscription = async (tenantId: string, months: number, amountPaid: number | null = null, amountDue: number | null = null, extra: { method?: string; reference?: string; paidAt?: string; sender?: string; note?: string } = {}) => {
    const { data, error } = await supabase.rpc('fn_renew_subscription', { p_tenant_id: tenantId, p_months: months, p_amount_paid: amountPaid, p_amount_due: amountDue, p_method: extra.method || null, p_reference: extra.reference || null, p_paid_at: extra.paidAt ? new Date(extra.paidAt + '+03:00').toISOString() : null, p_sender: extra.sender || null, p_note: extra.note || null });
    if (error) {
      showToast(error.message);
      return null;
    }
    await refreshTenants();
    showToast(isRTL ? `تم تجديد الاشتراك حتى ${data}` : `Subscription renewed until ${data}`);
    return String(data);
  };

  const freeInfoFromStart = (startDate: string) => {
    if (!freePeriodDays || !startDate) return { active: false, endsOn: '', daysLeft: 0 };
    const start = new Date(startDate);
    if (isNaN(start.getTime())) return { active: false, endsOn: '', daysLeft: 0 };
    const end = new Date(start);
    end.setDate(end.getDate() + freePeriodDays);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daysLeft = Math.ceil((end.getTime() - today.getTime()) / 86400000);
    return { active: daysLeft > 0, endsOn: end.toISOString().slice(0, 10), daysLeft: Math.max(daysLeft, 0) };
  };

  const setFreePeriodDays = async (days: number) => {
    const value = Math.max(0, Math.floor(days || 0));
    const { error } = await supabase
      .from('platform_settings')
      .upsert({ key: 'free_period_days', value: String(value), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) {
      showToast(error.message);
      return false;
    }
    setFreePeriodDaysState(value);
    showToast(
      value
        ? isRTL ? `فترة مجانية ${value} يوم لكل مشترك من تاريخ اشتراكه` : `${value}-day free period for every subscriber from their subscription date`
        : isRTL ? 'تم إلغاء الفترة المجانية' : 'Free period removed'
    );
    return true;
  };

  const setDefaultDiscount = async (discount: string) => {
    setDefaultDiscountState(discount);
    await supabase
      .from('platform_settings')
      .update({ value: discount, updated_at: new Date().toISOString() })
      .eq('key', 'default_discount_percent');
  };

  const toggleAutoDeduct = async (id: string) => {
    const item = inventory.find((i) => i.id === id);
    if (!item) return;
    const { error } = await supabase.from('inventory_items').update({ auto_deduct: !item.autoDeduct }).eq('id', id);
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshInventory();
  };

  const adjustStock = async (id: string, newStock: number, reason?: string) => {
    const item = inventory.find((i) => i.id === id);
    if (!item) return;
    const diff = newStock - item.stockLevel;

    const { error } = await supabase
      .from('inventory_stock')
      .update({ quantity_on_hand: newStock, updated_at: new Date().toISOString() })
      .eq('item_id', id);
    if (error) {
      showToast(error.message);
      return;
    }

    await refreshInventory();

    if (diff !== 0) {
      const newLog: AutoDeductLog = {
        id: `log-${Date.now()}`,
        itemName: item.nameEn,
        itemNameAr: item.nameAr,
        units: Math.abs(diff),
        bookingId: reason || (diff < 0 ? 'Manual Deduction' : 'Restock Order'),
        timeAgo: 'Just now',
        status: 'success',
      };
      setAutoDeductLogs((prev) => [newLog, ...prev]);
    }

    showToast(
      isRTL ? `تم تحديث رصيد ${item.nameAr} إلى ${newStock} ${item.unit}` : `Updated ${item.nameEn} stock to ${newStock} ${item.unit}`
    );
  };

  const addInventoryItem = async (item: Omit<InventoryItem, 'id'>) => {
    if (!activeTenantId) return;
    const { data, error } = await supabase
      .from('inventory_items')
      .insert({
        tenant_id: activeTenantId,
        name_en: item.nameEn,
        name_ar: item.nameAr,
        sku: item.sku,
        category: item.category,
        category_ar: item.categoryAr,
        unit: item.unit,
        max_stock: item.maxStock,
        reorder_level: item.minReq,
        unit_cost: item.unitCost,
        auto_deduct: item.autoDeduct,
        location: item.location,
        supplier: item.supplier,
      })
      .select()
      .single();

    if (error || !data) {
      showToast(error?.message || 'Error');
      return;
    }

    await supabase.from('inventory_stock').insert({ item_id: data.id, quantity_on_hand: item.stockLevel });
    if (item.unitCost) {
      await supabase.from('inventory_price_history').insert({ item_id: data.id, purchase_price: item.unitCost, supplier: item.supplier });
    }

    await refreshInventory();
    showToast(isRTL ? 'تمت إضافة الصنف إلى المخزون' : 'Item added to inventory');
  };

  const addInvoice = async (invoice: Omit<Invoice, 'id'>) => {
    if (!activeTenantId) return;
    const { data, error } = await supabase
      .from('invoices')
      .insert({
        tenant_id: activeTenantId,
        invoice_number: invoice.invoiceNumber,
        client_name: invoice.clientName,
        client_name_ar: invoice.clientNameAr || null,
        total_amount: invoice.amount,
        status: invoice.status,
        due_date: invoice.dueDate || null,
        ...(invoice.doctorName ? { doctor_name: invoice.doctorName } : {}),
      })
      .select()
      .single();

    if (error || !data) {
      showToast(error?.message || 'Error');
      return;
    }

    if (invoice.items.length > 0) {
      await supabase.from('invoice_items').insert(
        invoice.items.map((it) => ({
          invoice_id: data.id,
          description: it.description,
          quantity: it.quantity,
          unit_price: it.unitPrice,
        }))
      );
    }

    await refreshInvoices();
    showToast(isRTL ? `تم إنشاء الفاتورة ${invoice.invoiceNumber} بنجاح` : `Invoice ${invoice.invoiceNumber} created successfully`);
  };

  const addExpense = async (expense: { category: string; description: string; amount: number; date: string }) => {
    if (!activeTenantId) return;
    const { error } = await supabase.from('expenses').insert({
      tenant_id: activeTenantId,
      category: expense.category,
      description: expense.description,
      amount: expense.amount,
      expense_date: expense.date,
      created_by: profile?.id || null,
    });
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshExpenses();
    showToast(isRTL ? 'تم تسجيل المصروف بنجاح' : 'Expense recorded successfully');
  };

  const monthKey = (dateStr: string) => {
    const d = new Date(dateStr);
    return `${d.getFullYear()}-${d.getMonth()}`;
  };
  const monthLabel = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString(undefined, { month: 'short' });

  const financials = useMemo(() => {
    const now = new Date();
    const months: { key: string; label: string }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString(undefined, { month: 'short' }) });
    }

    const paidInvoices = invoices.filter((inv) => inv.status === 'paid');
    const totalIncome = paidInvoices.reduce((sum, inv) => sum + inv.amount, 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const netProfit = totalIncome - totalExpenses;
    const estimatedTaxes = Math.max(netProfit, 0) * 0.15;

    const monthlyTrends = months.map((m) => {
      const income = paidInvoices
        .filter((inv) => inv.date && monthKey(inv.date) === m.key)
        .reduce((sum, inv) => sum + inv.amount, 0);
      const exp = expenses
        .filter((e) => e.date && monthKey(e.date) === m.key)
        .reduce((sum, e) => sum + e.amount, 0);
      return { month: m.label, income, expenses: exp, profit: income - exp };
    });

    const maxIncome = Math.max(1, ...monthlyTrends.map((m) => m.income));
    const maxLoss = Math.max(1, ...monthlyTrends.map((m) => Math.max(m.expenses, m.profit)));
    const trendsWithPct = monthlyTrends.map((m) => ({
      ...m,
      barPct: Math.round((m.income / maxIncome) * 100),
      lossPct: Math.round((Math.max(m.expenses, m.profit) / maxLoss) * 100),
    }));

    const thisMonth = monthlyTrends[monthlyTrends.length - 1];
    const lastMonth = monthlyTrends[monthlyTrends.length - 2];
    const pctChange = (curr: number, prev: number) => {
      if (!prev) return curr > 0 ? '+100%' : '0.0%';
      const pct = ((curr - prev) / prev) * 100;
      return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% vs last month`;
    };

    return {
      totalIncome,
      incomeChange: lastMonth ? pctChange(thisMonth.income, lastMonth.income) : '0.0%',
      totalExpenses,
      expensesChange: lastMonth ? pctChange(thisMonth.expenses, lastMonth.expenses) : '0.0%',
      netProfit,
      profitChange: lastMonth ? pctChange(thisMonth.profit, lastMonth.profit) : '0.0%',
      estimatedTaxes,
      taxesChange: '0.0%',
      totalRevenueMrr: activeTenant?.mrr || 0,
      mrrChange: '0.0%',
      monthlyTrends: trendsWithPct,
    };
  }, [invoices, expenses, activeTenant]);

  const updateInvoiceStatus = async (id: string, status: 'paid' | 'pending' | 'overdue') => {
    const { error } = await supabase.from('invoices').update({ status }).eq('id', id);
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshInvoices();
    showToast(isRTL ? `تم تحديث حالة الفاتورة إلى "${status}"` : `Invoice status updated to "${status}"`);
  };

  const addPatient = async (patient: Omit<Patient, 'id'>) => {
    if (!activeTenantId) return;
    const { error } = await supabase.from('patients').insert({
      tenant_id: activeTenantId,
      full_name: patient.nameEn,
      name_en: patient.nameEn,
      name_ar: patient.nameAr,
      age: patient.age,
      gender: patient.gender,
      phone: patient.phone,
      blood_type: patient.bloodType,
      national_id: patient.nationalId,
      doctor: patient.doctor,
      condition: patient.condition,
      status: patient.status,
    });
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshPatients();
    showToast(isRTL ? 'تم تسجيل المريض الجديد بنجاح' : 'Patient registered successfully');
  };

  const addBooking = async (booking: Omit<Booking, 'id'>) => {
    if (!activeTenantId) return;
    const { error } = await supabase.from('bookings').insert({
      tenant_id: activeTenantId,
      patient_id: patients.find((p) => p.nameEn === booking.patientName || p.nameAr === booking.patientNameAr)?.id || null,
      booking_number: booking.bookingNumber,
      patient_name_ar: booking.patientNameAr,
      doctor_name: booking.doctorName,
      doctor_name_ar: booking.doctorNameAr,
      department: booking.department,
      department_ar: booking.departmentAr,
      time_label: booking.time,
      date_label: booking.date,
      status: booking.status,
      booking_type: booking.type,
      service_name: booking.department,
    });
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshBookings();

    const consumableItem = inventory.find((i) => i.autoDeduct && i.stockLevel > 0);
    if (consumableItem) {
      await supabase.from('inventory_consumption_log').insert({
        item_id: consumableItem.id,
        quantity_used: 1,
        created_by: profile?.id || null,
      });
      await refreshInventory();
    }

    showToast(isRTL ? `تم تأكيد حجز الموعد ${booking.bookingNumber}` : `Booking ${booking.bookingNumber} confirmed`);
  };

  const updateBookingStatus = async (id: string, status: 'confirmed' | 'pending' | 'cancelled') => {
    const { error } = await supabase.from('bookings').update({ status }).eq('id', id);
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshBookings();
  };

  const subscribeToSystem = async (templateId: string, projectName?: string): Promise<boolean> => {
    if (!profile || subscribeLockRef.current) return false;
    subscribeLockRef.current = true;
    try {
      const name = projectName?.trim() || null;
      const key = `${templateId}|${name || ''}`;
      if (subscribeReqRef.current?.key !== key) subscribeReqRef.current = { key, id: crypto.randomUUID() };
      let res: any = await supabase.rpc('fn_subscribe_to_system', { p_template_id: templateId, p_name: name, p_request_id: subscribeReqRef.current.id });
      if (res.error && /could not find the function|PGRST202/i.test(`${res.error.code || ''} ${res.error.message || ''}`)) {
        res = await supabase.rpc('fn_subscribe_to_system', { p_template_id: templateId, p_name: name });
      }
      return await finishSubscribe(res.data, res.error);
    } finally {
      subscribeLockRef.current = false;
    }
  };

  const finishSubscribe = async (newTenantId: unknown, error: { message?: string } | null): Promise<boolean> => {
    if (error || !newTenantId) {
      showToast(
        error?.message?.includes('INVALID_NAME')
          ? isRTL ? 'يجب أن يتراوح اسم المشروع بين 2 و60 حرفًا' : 'Project name must be 2 to 60 characters'
          : error?.message || 'Error creating project'
      );
      return false;
    }

    try {
      await reloadMemberships();
    } catch {
      showToast(isRTL ? 'تم الاشتراك لكن فشل التحميل، حاول مرة أخرى' : 'Subscribed, but loading failed. Please try again');
      return false;
    }
    subscribeReqRef.current = null;
    setActiveTenantId(newTenantId as string);
    showToast(isRTL ? 'تم الاشتراك بنجاح' : 'Subscribed successfully');
    return true;
  };

  const renameTenant = async (tenantId: string, name: string): Promise<boolean> => {
    const { error } = await supabase.rpc('fn_rename_tenant', { p_tenant_id: tenantId, p_name: name });
    if (error) {
      showToast(
        error.message.includes('INVALID_NAME')
          ? isRTL ? 'يجب أن يتراوح اسم المشروع بين 2 و60 حرفًا' : 'Project name must be 2 to 60 characters'
          : error.message
      );
      return false;
    }
    await refreshTenants();
    showToast(isRTL ? 'تم تعديل اسم المشروع' : 'Project name updated');
    return true;
  };

  const wipeTenantData = async (tenantId: string): Promise<boolean> => {
    const { error } = await supabase.rpc('fn_wipe_tenant_data', { p_tenant_id: tenantId });
    if (error) {
      showToast(
        error.message.includes('READ_ONLY')
          ? isRTL ? 'الاشتراك منتهي، لا يمكن حذف البيانات' : 'Subscription expired, data cannot be erased'
          : error.message
      );
      return false;
    }
    await Promise.all([refreshPatients(), refreshBookings(), refreshInventory(), refreshInvoices(), refreshProjects(), refreshExpenses()]);
    showToast(isRTL ? 'تم حذف كل بيانات المشروع' : 'All project data erased');
    return true;
  };

  const addSystemTemplate = async (t: Omit<SystemTemplate, 'id' | 'features'>) => {
    const { error } = await supabase.from('system_templates').insert({
      key: t.key,
      name_en: t.name,
      name_ar: t.nameAr,
      icon: t.icon,
      brief_en: t.brief,
      brief_ar: t.briefAr,
      subscription_price: t.subscriptionPrice,
      subscription_period: t.subscriptionPeriod,
      is_active: t.isActive,
    });
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshSystemTemplates();
    showToast(isRTL ? 'تمت إضافة النظام' : 'System added');
  };

  const updateSystemTemplate = async (id: string, updates: Partial<SystemTemplate>) => {
    const payload: Record<string, any> = {};
    if (updates.name !== undefined) payload.name_en = updates.name;
    if (updates.nameAr !== undefined) payload.name_ar = updates.nameAr;
    if (updates.icon !== undefined) payload.icon = updates.icon;
    if (updates.brief !== undefined) payload.brief_en = updates.brief;
    if (updates.briefAr !== undefined) payload.brief_ar = updates.briefAr;
    if (updates.subscriptionPrice !== undefined) payload.subscription_price = updates.subscriptionPrice;
    if (updates.subscriptionPeriod !== undefined) payload.subscription_period = updates.subscriptionPeriod;
    if (updates.isActive !== undefined) payload.is_active = updates.isActive;

    const { error } = await supabase.from('system_templates').update(payload).eq('id', id);
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshSystemTemplates();
  };

  const deleteSystemTemplate = async (id: string) => {
    const { error } = await supabase.from('system_templates').delete().eq('id', id);
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshSystemTemplates();
    showToast(isRTL ? 'تم حذف النظام' : 'System deleted');
  };

  const addSystemFeature = async (templateId: string, feature: Omit<SystemTemplateFeature, 'id'>) => {
    const { error } = await supabase.from('system_template_features').insert({
      template_id: templateId,
      title_en: feature.title,
      title_ar: feature.titleAr,
      description_en: feature.description,
      description_ar: feature.descriptionAr,
      icon: feature.icon,
    });
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshSystemTemplates();
  };

  const deleteSystemFeature = async (id: string) => {
    const { error } = await supabase.from('system_template_features').delete().eq('id', id);
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshSystemTemplates();
  };

  const createAssistant = async (params: { username: string; password: string; fullName: string }) => {
    if (!activeTenantId) return { error: 'No active project' };
    const { data, error } = await supabase.functions.invoke('create-assistant', {
      body: {
        username: params.username,
        password: params.password,
        fullName: params.fullName,
        tenantId: activeTenantId,
      },
    });
    if (error) return { error: error.message };
    if (data?.error) return { error: data.error };
    await refreshAssistants();
    showToast(isRTL ? 'تم إنشاء حساب المساعد' : 'Assistant account created');
    return { error: null };
  };

  const removeAssistant = async (userId: string) => {
    if (!activeTenantId) return;
    const { error } = await supabase
      .from('tenant_users')
      .delete()
      .eq('tenant_id', activeTenantId)
      .eq('user_id', userId);
    if (error) {
      showToast(error.message);
      return;
    }
    await refreshAssistants();
    showToast(isRTL ? 'تم إلغاء وصول المساعد' : 'Assistant access removed');
  };

  const openPdfExport = (title: string) => {
    setPdfExportTitle(title);
    setIsPdfExportOpen(true);
  };

  return (
    <AppContext.Provider
      value={{
        screen,
        setScreen,
        systemKey,
        language,
        setLanguage,
        toggleLanguage,
        theme,
        setTheme,
        palette,
        setPalette,
        toggleTheme,
        dataLoading,
        isRTL,
        activeTenant: activeTenant as Tenant,
        setActiveTenant,
        tenants,
        tenantsLoaded,
        paymentInfo,
        updatePaymentInfo,
        referral,
        referralLoaded,
        refreshReferral,
        redeemReferral,
        skipReferralPrompt,
        addTenant,
        updateTenant,
        deleteTenant,
        subscriptions,
        updateSubscriptionStatus,
        applyDiscountCode,
        chats,
        selectedChatId,
        setSelectedChatId,
        founderUnreadCount,
        unrepliedChatCount,
        sendChatMessage,
        founderChatMessages,
        sendFounderMessage,
        announcement,
        updateAnnouncement,
        defaultDiscount,
        freePeriodDays,
        setFreePeriodDays,
        freeInfoFromStart,
        tenantAccess,
        activeAccess,
        isReadOnly,
        refreshBookings,
        refreshTenants,
        refreshPatients,
        refreshInventory,
        renewSubscription,
        setDefaultDiscount,
        inventory,
        autoDeductLogs,
        toggleAutoDeduct,
        adjustStock,
        addInventoryItem,
        invoices,
        financials,
        addExpense,
        addInvoice,
        updateInvoiceStatus,
        patients,
        addPatient,
        bookings,
        addBooking,
        updateBookingStatus,
        projects,
        systemTemplates: systemTemplatesWithCounts,
        subscribeToSystem,
        renameTenant,
        wipeTenantData,
        addSystemTemplate,
        updateSystemTemplate,
        announcementActive,
        announcementTarget,
        updateAnnouncementTarget,
        setAnnouncementActive,
        deleteSystemTemplate,
        addSystemFeature,
        deleteSystemFeature,
        assistants,
        refreshAssistants,
        createAssistant,
        removeAssistant,
        isCreateInvoiceOpen,
        setIsCreateInvoiceOpen: guardOpen(setIsCreateInvoiceOpen),
        isAddPatientOpen,
        setIsAddPatientOpen: guardOpen(setIsAddPatientOpen),
        isNewBookingOpen,
        setIsNewBookingOpen: guardOpen(setIsNewBookingOpen),
        isAdjustStockOpen,
        setIsAdjustStockOpen: guardOpen(setIsAdjustStockOpen),
        selectedStockItem,
        setSelectedStockItem,
        isQrScannerOpen,
        setIsQrScannerOpen,
        isTenantModalOpen,
        setIsTenantModalOpen,
        isPdfExportOpen,
        setIsPdfExportOpen,
        pdfExportTitle,
        setPdfExportTitle,
        openPdfExport,
        toastMessage,
        showToast,
        dbHealthy,
        dbLatencyMs,
        notifications: scopedNotifications,
        unreadNotificationCount,
        markNotificationRead,
        t,
        money,
        describeTenant,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
