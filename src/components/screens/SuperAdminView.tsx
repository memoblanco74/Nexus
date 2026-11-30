import { askConfirm, askPrompt } from '../../lib/dialog';
import { SendPlane } from '../fx/SendPlane';
import { ChatSubscriberProfile, profileSearchText } from './ChatSubscriberProfile';
import { supabase } from '../../lib/supabaseClient';
import { RenewSubscriptionModal } from '../modals/RenewSubscriptionModal';
import { AdminReports } from './AdminReports';
import { fetchPayments } from '../../lib/paymentsExport';
import { SubscriptionHistoryModal } from '../modals/SubscriptionHistory';
import { SaveButton } from '../ui/SaveButton';
import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { dataScope } from '../../lib/systemText';
import {
  TrendingUp,
  Building,
  CreditCard,
  AlertCircle,
  Megaphone,
  Percent,
  MessageSquare,
  Search,
  CalendarPlus,
  Filter,
  Download,
  Plus,
  Send,
  MoreVertical,
  CheckCircle2,
  Clock,
  Ban,
  Radio,
  ExternalLink,
  ChevronRight,
  Sparkles,
  DollarSign,
  Trash2,
} from 'lucide-react';

export const SuperAdminView: React.FC = () => {
  const {
    language,
    isRTL,
    subscriptions,
    tenants,
    tenantAccess,
    updateSubscriptionStatus,
    applyDiscountCode,
    updateTenant,
    deleteTenant,
    chats,
    selectedChatId,
    setSelectedChatId,
    sendChatMessage,
    announcement,
    updateAnnouncement,
    announcementActive,
    setAnnouncementActive,
    announcementTarget,
    updateAnnouncementTarget,
    systemTemplates,
    freeInfoFromStart,
    openPdfExport,
    showToast,
    t,
    dbHealthy,
    dbLatencyMs,
  } = useApp();

  const [chatInput, setChatInput] = useState('');
  const [chatSearch, setChatSearch] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [subSearch, setSubSearch] = useState('');
  const [subFilter, setSubFilter] = useState<'all' | 'Active' | 'Expiring Soon' | 'Suspended'>('all');
  const [isEditingAnnouncement, setIsEditingAnnouncement] = useState(false);
  const [tgMode, setTgMode] = useState<'all' | 'systems' | 'tenants'>(announcementTarget.systems.length ? 'systems' : announcementTarget.tenants.length ? 'tenants' : 'all');
  const [tgSystems, setTgSystems] = useState<string[]>(announcementTarget.systems);
  const [tgTenants, setTgTenants] = useState<string[]>(announcementTarget.tenants);
  const tgPayload = { systems: tgMode === 'systems' ? tgSystems : [], tenants: tgMode === 'tenants' ? tgTenants : [] };
  const tgSig = JSON.stringify(tgPayload);
  const tgBase = JSON.stringify({ systems: announcementTarget.systems, tenants: announcementTarget.tenants });
  const toggleIn = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const [kpiDetail, setKpiDetail] = useState<{ title: string; note?: string; rows: { name: string; sub?: string; value: string }[] } | null>(null);

  const payingSubscriptions = subscriptions.filter((s) => s.status === 'Active' && !freeInfoFromStart(s.startDate).active);
  const totalMrr = payingSubscriptions.reduce((sum, s) => sum + s.mrr, 0);
  const inFreePeriodCount = subscriptions.filter((s) => freeInfoFromStart(s.startDate).active).length;
  const activeCount = subscriptions.filter((s) => s.status === 'Active').length;
  const pendingReplyChats = chats.filter((c) => {
    const last = c.messages[c.messages.length - 1];
    return last && last.sender === 'user';
  });

  const openKpiDetail = (kind: 'mrr' | 'tenants' | 'active_subs' | 'pending_replies' | 'collected' | 'paying') => {
    if (kind === 'collected' || kind === 'paying') {
      setKpiDetail({ title: isRTL ? 'جاري التحميل...' : 'Loading...', rows: [] });
      fetchPayments(null).then((pays) => {
        if (kind === 'collected') {
          const total = pays.reduce((a, r) => a + Number(r.amount_paid || 0), 0);
          setKpiDetail({
            title: isRTL ? 'تفاصيل المبلغ المحصّل' : 'Collected amount breakdown',
            note: isRTL ? `الإجمالي ${total.toLocaleString()} EGP = مجموع "المبلغ المحصّل" في سجل مدفوعات المشتركين (كل دفعة سجّلتها عند التجديد).` : `Total ${total.toLocaleString()} EGP = sum of "amount paid" in the subscriber payments log (every payment recorded at renewal).`,
            rows: pays.map((r) => ({ name: r.tenant_name, sub: `${new Date(r.paid_at).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' })} • ${r.months} ${isRTL ? 'شهر' : 'mo'}${r.payment_method ? ` • ${r.payment_method}` : ''}`, value: `${Number(r.amount_paid || 0).toLocaleString()} EGP` })),
          });
        } else {
          const map = new Map<string, { n: number; sum: number }>();
          pays.filter((r) => Number(r.amount_paid || 0) > 0).forEach((r) => { const c = map.get(r.tenant_name) || { n: 0, sum: 0 }; c.n += 1; c.sum += Number(r.amount_paid || 0); map.set(r.tenant_name, c); });
          setKpiDetail({
            title: isRTL ? 'المشتركون الذين دفعوا' : 'Subscribers who paid',
            note: isRTL ? 'المشتركون الذين لديهم دفعة واحدة على الأقل بمبلغ أكبر من صفر في سجل المدفوعات.' : 'Subscribers with at least one payment above zero in the payments log.',
            rows: Array.from(map.entries()).sort((a, b) => b[1].sum - a[1].sum).map(([name, c]) => ({ name, sub: isRTL ? `${c.n} دفعة` : `${c.n} payment(s)`, value: `${c.sum.toLocaleString()} EGP` })),
          });
        }
      }).catch((e) => setKpiDetail({ title: isRTL ? 'تعذر التحميل' : 'Failed to load', note: e?.message, rows: [] }));
      return;
    }
    if (kind === 'mrr') {
      setKpiDetail({
        title: isRTL ? 'تفاصيل الإيرادات الشهرية' : 'Monthly Revenue Breakdown',
        note: isRTL ? 'مجموع قيمة الاشتراك الشهري (بعد الخصم) للمشاريع النشطة التي انتهت فترتها المجانية. المشاريع في الفترة المجانية غير محسوبة.' : 'Sum of the monthly subscription price (after discount) of active projects past their free period. Projects still in the free period are excluded.',
        rows: subscriptions
          .filter((s) => s.status === 'Active')
          .sort((a, b) => b.mrr - a.mrr)
          .map((s) => ({
            name: language === 'ar' ? s.tenantNameAr : s.tenantName,
            sub: s.planType,
            value: `${s.mrr.toLocaleString()} EGP`,
          })),
      });
    } else if (kind === 'tenants') {
      setKpiDetail({
        title: isRTL ? 'كل المشاريع المسجلة' : 'All Provisioned Projects',
        note: isRTL ? 'عدد كل المشاريع (tenants) المسجلة على المنصة بأي حالة اشتراك.' : 'Every project (tenant) registered on the platform, whatever its subscription status.',
        rows: subscriptions.map((s) => ({
          name: language === 'ar' ? s.tenantNameAr : s.tenantName,
          sub: s.planType,
          value: s.status,
        })),
      });
    } else if (kind === 'active_subs') {
      setKpiDetail({
        title: isRTL ? 'الاشتراكات النشطة' : 'Active Subscriptions',
        note: isRTL ? 'المشاريع التي حالة اشتراكها نشطة. النسبة = النشطة ÷ إجمالي المشاريع.' : 'Projects whose subscription status is Active. Percentage = active ÷ all projects.',
        rows: subscriptions
          .filter((s) => s.status === 'Active')
          .map((s) => ({
            name: language === 'ar' ? s.tenantNameAr : s.tenantName,
            sub: s.expiryDate ? `${isRTL ? 'ينتهي' : 'Expires'} ${s.expiryDate}` : undefined,
            value: `${s.mrr.toLocaleString()} EGP`,
          })),
      });
    } else {
      setKpiDetail({
        title: isRTL ? 'محادثات تنتظر ردك' : 'Conversations Awaiting Reply',
        note: isRTL ? 'المحادثات التي آخر رسالة فيها من المشترك ولم يتم الرد عليها بعد.' : 'Chats whose last message is from the subscriber and has not been answered yet.',
        rows: pendingReplyChats.map((c) => ({
          name: c.senderName,
          sub: c.tenant,
          value: c.lastMessage.slice(0, 30),
        })),
      });
    }
  };

  const [announcementText, setAnnouncementText] = useState(
    language === 'ar' ? announcement.messageAr : announcement.message
  );
  const [announcementTitle, setAnnouncementTitle] = useState(
    language === 'ar' ? announcement.titleAr : announcement.title
  );

  const chatNeedle = chatSearch.trim().toLowerCase();
  const filteredChats = chatNeedle
    ? chats.filter(
        (c) =>
          c.tenant.toLowerCase().includes(chatNeedle) ||
          c.senderName.toLowerCase().includes(chatNeedle) ||
          (c.projectId || '').toLowerCase().includes(chatNeedle) ||
          profileSearchText(c.profile).includes(chatNeedle) ||
          c.messages.some((m) => m.text.toLowerCase().includes(chatNeedle))
      )
    : chats;
  const selectedChat = chats.find((c) => c.id === selectedChatId);

  useEffect(() => {
    const el = document.getElementById('admin-chat-end')?.parentElement; if (el) el.scrollTop = el.scrollHeight;
  }, [selectedChat?.id, selectedChat?.messages.length]);

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !selectedChat) return;
    sendChatMessage(selectedChat.id, chatInput);
    setChatInput('');
  };

  const handleSaveAnnouncement = () => {
    return updateAnnouncement({
      title: language === 'ar' ? announcement.title : announcementTitle,
      titleAr: language === 'ar' ? announcementTitle : announcement.titleAr,
      message: language === 'ar' ? announcement.message : announcementText,
      messageAr: language === 'ar' ? announcementText : announcement.messageAr,
    });
  };

  const [founders, setFounders] = useState<Record<string, { name: string; username: string; email: string; phone: string }>>({});

  useEffect(() => {
    supabase.rpc('fn_tenant_founders').then(({ data }) => {
      const map: Record<string, { name: string; username: string; email: string; phone: string }> = {};
      ((data as any[]) || []).forEach((r) => {
        map[r.tenant_id] = { name: r.founder_name || '', username: r.founder_username || '', email: r.founder_email || '', phone: r.founder_phone || '' };
      });
      setFounders(map);
    });
  }, [subscriptions.length]);

  const [refInfo, setRefInfo] = useState<Record<string, { used: string; percent: number; invites: number }>>({});

  useEffect(() => {
    supabase.rpc('fn_referral_overview').then(({ data }) => {
      const map: Record<string, { used: string; percent: number; invites: number }> = {};
      ((data as any[]) || []).forEach((r) => {
        if (r.email) map[String(r.email).toLowerCase()] = { used: r.used_code || '', percent: Number(r.total_percent) || 0, invites: Number(r.referrals_count) || 0 };
      });
      setRefInfo(map);
    });
  }, [subscriptions.length]);

  const { startViewAs } = useAuth();
  const openView = async (id: string, name: string) => {
    if (!(await askConfirm({ title: isRTL ? 'معاينة المشروع' : 'View project', message: isRTL ? `ستدخل لمعاينة بيانات «${name}» للقراءة فقط، وسيتم تسجيل الدخول في سجل التدقيق وسيصل صاحب المشروع إشعار. متابعة؟` : `You will view “${name}” read-only. This is logged and the founder is notified. Continue?` }))) return;
    const err = await startViewAs(id, name);
    if (err) showToast(err);
  };
  const [renewTarget, setRenewTarget] = useState<{ id: string; name: string } | null>(null);
  const [historyTarget, setHistoryTarget] = useState<{ id: string; name: string } | null>(null);
  const [rev, setRev] = useState<{ total_paid: number; month_paid: number; month_renewals: number; paying_tenants: number; paying_tenants_month: number } | null>(null);
  useEffect(() => {
    supabase.rpc('fn_revenue_summary').then(({ data }) => { if (data) setRev(data as any); });
  }, [subscriptions.length, renewTarget]);


  const effectiveStatus = (id: string): 'Active' | 'Expiring Soon' | 'Suspended' => {
    const a = tenantAccess(tenants.find((t) => t.id === id));
    if (!a.writable) return 'Suspended';
    if (!a.inFreePeriod && a.expiresOn && a.daysLeft <= 7) return 'Expiring Soon';
    return 'Active';
  };

  const filteredSubscriptions = subscriptions.filter((sub) => {
    const matchesSearch =
      sub.tenantName.toLowerCase().includes(subSearch.toLowerCase()) ||
      sub.tenantNameAr.toLowerCase().includes(subSearch.toLowerCase()) ||
      sub.projectId.toLowerCase().includes(subSearch.toLowerCase()) ||
      sub.planType.toLowerCase().includes(subSearch.toLowerCase()) ||
      Object.values(founders[sub.id] || {}).some((v) => String(v || '').toLowerCase().includes(subSearch.toLowerCase()));
    const matchesFilter = subFilter === 'all' || effectiveStatus(sub.id) === subFilter;
    return matchesSearch && matchesFilter;
  });

  const exportCsv = () => {
    const headers = ['Tenant Name', 'Project ID', 'Plan Type', 'Discount Code', 'Expiry Date', 'Status'];
    const rows = filteredSubscriptions.map((s) => [
      s.tenantName,
      s.projectId,
      s.planType,
      s.discount,
      s.expiryDate,
      s.status,
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `nexus_subscriptions_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(isRTL ? 'تم تصدير ملف الاشتراكات بنجاح' : 'Subscriptions exported to CSV');
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Banner */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white dark:text-white light:text-[#0f172a]">
              {t('super_admin.title')}
            </h1>
          </div>
          <div className="flex items-center gap-2 mt-1.5 text-xs text-slate-400">
            <Radio className={`h-3.5 w-3.5 animate-pulse ${dbHealthy === false ? 'text-red-400' : 'text-emerald-400'}`} />
            <span className={`font-medium ${dbHealthy === false ? 'text-red-400' : 'text-emerald-400'}`}>
              {dbHealthy === null
                ? (isRTL ? 'جاري الفحص...' : 'Checking...')
                : dbHealthy
                ? (isRTL ? `النظام يعمل بكفاءة — الاتصال بقاعدة البيانات سليم (${dbLatencyMs}ms)` : `System Operational — Database Connected (${dbLatencyMs}ms)`)
                : (isRTL ? 'تعذر الاتصال بقاعدة البيانات' : 'Database Connection Issue Detected')}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={exportCsv}
            className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition dark:border-slate-800 dark:bg-slate-900/80 light:border-[#cbd5e1] light:bg-[#f1f5f9] light:text-[#1e293b]"
          >
            <Download className="h-4 w-4" />
            <span>{t('super_admin.export_csv')}</span>
          </button>
        </div>
      </div>

      {/* Revenue summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <button onClick={() => openKpiDetail('collected')} className="glass-card text-start transition-all hover:border-blue-500/40 active:scale-[0.98] col-span-2 rounded-2xl p-4 sm:col-span-1">
          <span className="text-xs font-medium text-slate-400">{isRTL ? 'المحصّل فعلياً (الإجمالي)' : 'Actually collected (all time)'}</span>
          <h3 className="mt-2 text-xl font-bold sm:text-2xl text-emerald-400">{(rev?.total_paid ?? 0).toLocaleString()} EGP</h3>
          <p className="mt-1 text-[11px] text-slate-500">{isRTL ? `هذا الشهر: ${(rev?.month_paid ?? 0).toLocaleString()} EGP (${rev?.month_renewals ?? 0} تجديد)` : `This month: ${(rev?.month_paid ?? 0).toLocaleString()} EGP (${rev?.month_renewals ?? 0} renewals)`}</p>
        </button>
        <button onClick={() => openKpiDetail('mrr')} className="glass-card text-start transition-all hover:border-blue-500/40 active:scale-[0.98] rounded-2xl p-4">
          <span className="text-xs font-medium text-slate-400">{isRTL ? 'المتوقع شهرياً' : 'Expected monthly'}</span>
          <h3 className="mt-2 text-xl font-bold sm:text-2xl text-blue-400">{totalMrr.toLocaleString()} EGP</h3>
          <p className="mt-1 text-[11px] text-slate-500">{isRTL ? 'من الاشتراكات النشطة المدفوعة' : 'From active paid subscriptions'}</p>
        </button>
        <button onClick={() => openKpiDetail('paying')} className="glass-card text-start transition-all hover:border-blue-500/40 active:scale-[0.98] rounded-2xl p-4">
          <span className="text-xs font-medium text-slate-400">{isRTL ? 'مشتركون دفعوا' : 'Subscribers who paid'}</span>
          <h3 className="mt-2 text-xl font-bold sm:text-2xl text-white dark:text-white light:text-[#0f172a]">{rev?.paying_tenants ?? 0}</h3>
          <p className="mt-1 text-[11px] text-slate-500">{isRTL ? `هذا الشهر: ${rev?.paying_tenants_month ?? 0}` : `This month: ${rev?.paying_tenants_month ?? 0}`}</p>
        </button>
      </div>

      <AdminReports onRenew={(id, name) => setRenewTarget({ id, name })} onDetail={(d) => setKpiDetail(d)} />

      {/* KPI Cards Grid (4 Top Cards) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {/* Total MRR */}
        <button
          onClick={() => openKpiDetail('mrr')}
          className="glass-card rounded-2xl p-3 text-left sm:p-4 transition-all hover:border-blue-500/40 active:scale-[0.98]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">
              {t('super_admin.total_mrr')}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <h3 className="text-xl font-bold tracking-tight sm:text-2xl text-white dark:text-white light:text-[#0f172a]">
              {totalMrr.toLocaleString()} EGP
            </h3>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {inFreePeriodCount > 0
              ? isRTL ? `${inFreePeriodCount} مشترك في الفترة المجانية غير محسوبين` : `${inFreePeriodCount} subscriber(s) in free period not counted`
              : isRTL ? 'من الاشتراكات النشطة فقط' : 'From active subscriptions only'}
          </p>
        </button>

        {/* Active Tenants */}
        <button
          onClick={() => openKpiDetail('tenants')}
          className="glass-card rounded-2xl p-3 text-left sm:p-4 transition-all hover:border-blue-500/40 active:scale-[0.98]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">
              {t('super_admin.active_tenants')}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-400">
              <Building className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <h3 className="text-xl font-bold tracking-tight sm:text-2xl text-white dark:text-white light:text-[#0f172a]">
              {subscriptions.length}
            </h3>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {isRTL ? 'إجمالي المشاريع المسجلة' : 'Total provisioned projects'}
          </p>
        </button>

        {/* Active Subscriptions */}
        <button
          onClick={() => openKpiDetail('active_subs')}
          className="glass-card rounded-2xl p-3 text-left sm:p-4 transition-all hover:border-blue-500/40 active:scale-[0.98]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">
              {t('super_admin.active_subscriptions')}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
              <CreditCard className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <h3 className="text-xl font-bold tracking-tight sm:text-2xl text-white dark:text-white light:text-[#0f172a]">
              {activeCount}
            </h3>
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-400">
              {subscriptions.length > 0 ? Math.round((activeCount / subscriptions.length) * 100) : 0}%
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {isRTL ? 'نشطة من إجمالي المشاريع' : 'Active out of total projects'}
          </p>
        </button>

        {/* Pending Replies */}
        <button
          onClick={() => openKpiDetail('pending_replies')}
          className="glass-card rounded-2xl p-3 text-left sm:p-4 transition-all hover:border-amber-500/40 active:scale-[0.98]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">
              {isRTL ? 'ردود في الانتظار' : 'Pending Replies'}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <h3 className="text-xl font-bold tracking-tight sm:text-2xl text-amber-400">
              {pendingReplyChats.length}
            </h3>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {isRTL ? 'محادثات في انتظار ردك' : 'Conversations awaiting your reply'}
          </p>
        </button>
      </div>

      {kpiDetail && (
        <div onMouseDown={(e) => { if (e.target === e.currentTarget) setKpiDetail(null); }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="w-full max-w-lg max-h-[80vh] overflow-y-auto rounded-2xl border border-slate-800 bg-slate-950 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white">{kpiDetail.title}</h3>
              <button onClick={() => setKpiDetail(null)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>
            {kpiDetail.note && <p className="mb-3 rounded-xl border border-blue-500/20 bg-blue-500/5 px-3 py-2 text-[11px] leading-relaxed text-slate-300">{kpiDetail.note}</p>}
            <div className="space-y-2">
              {kpiDetail.rows.map((row, i) => (
                <div key={i} className="flex items-center justify-between rounded-xl bg-slate-900/60 px-3 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-white">{row.name}</p>
                    {row.sub && <p className="text-[10px] text-slate-500">{row.sub}</p>}
                  </div>
                  <span className="text-xs font-bold text-emerald-400">{row.value}</span>
                </div>
              ))}
              {kpiDetail.rows.length === 0 && (
                <p className="text-center text-xs text-slate-500 py-6">
                  {isRTL ? 'لا توجد بيانات' : 'No data'}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Middle Section: System Announcement & Default Discount */}
      <div className="grid grid-cols-1 gap-4">
        {/* Announcement Box */}
        <div className="glass-panel rounded-2xl p-5 border border-slate-800">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
                <Megaphone className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-white dark:text-white light:text-[#0f172a]">
                {t('super_admin.system_announcements')}
              </h3>
            </div>
            <div className="flex items-center gap-3">
            <button
              onClick={() => setAnnouncementActive(!announcementActive)}
              className={`flex items-center gap-2 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                announcementActive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-800 text-slate-400'
              }`}
            >
              <span className={`relative h-4 w-7 rounded-full transition ${announcementActive ? 'bg-emerald-500' : 'bg-slate-600'}`}>
                <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${announcementActive ? 'left-3.5' : 'left-0.5'}`} />
              </span>
              {announcementActive ? (isRTL ? 'ظاهر للفاوندرز' : 'Visible') : isRTL ? 'مخفي' : 'Hidden'}
            </button>
            <button
              onClick={() => setIsEditingAnnouncement(!isEditingAnnouncement)}
              className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition"
            >
              {isEditingAnnouncement
                ? isRTL ? 'إلغاء' : 'Cancel'
                : isRTL ? 'تعديل الإعلان' : 'Edit Broadcast'}
            </button>
            </div>
          </div>

          <div className="mt-3 space-y-2 rounded-xl border border-slate-800/60 p-3">
            <p className="text-[11px] font-bold text-slate-300">{isRTL ? 'لمن يظهر الإعلان؟' : 'Who sees this announcement?'}</p>
            <div className="flex flex-wrap gap-1.5">
              {([['all', isRTL ? 'الكل' : 'Everyone'], ['systems', isRTL ? 'حسب نوع النظام' : 'By system'], ['tenants', isRTL ? 'مشتركين محددين' : 'Specific subscribers']] as const).map(([k, label]) => (
                <button key={k} onClick={() => setTgMode(k)} className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${tgMode === k ? 'border-blue-500/50 bg-blue-500/15 text-blue-300' : 'border-slate-700 text-slate-400 hover:bg-slate-800'}`}>{label}</button>
              ))}
            </div>
            {tgMode === 'systems' && (
              <div className="flex flex-wrap gap-1.5">
                {systemTemplates.map((tpl) => (
                  <button key={tpl.id} onClick={() => setTgSystems(toggleIn(tgSystems, tpl.key))} className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${tgSystems.includes(tpl.key) ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300' : 'border-slate-700 text-slate-400 hover:bg-slate-800'}`}>{isRTL ? tpl.nameAr || tpl.name : tpl.name}</button>
                ))}
              </div>
            )}
            {tgMode === 'tenants' && (
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {subscriptions.map((sub) => (
                  <label key={sub.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800/60">
                    <input type="checkbox" checked={tgTenants.includes(sub.id)} onChange={() => setTgTenants(toggleIn(tgTenants, sub.id))} />
                    {isRTL ? sub.tenantNameAr || sub.tenantName : sub.tenantName}
                  </label>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <SaveButton signature={tgSig} baseline={tgBase} onSave={() => updateAnnouncementTarget(tgPayload)} label={isRTL ? 'حفظ الاستهداف' : 'Save targeting'} className="px-3 py-1.5" />
            </div>
          </div>

          {isEditingAnnouncement ? (
            <div className="mt-3 space-y-3">
              <input
                type="text"
                value={announcementTitle}
                onChange={(e) => setAnnouncementTitle(e.target.value)}
                placeholder="Announcement Title"
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
              />
              <textarea
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 p-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
              />
              <div className="flex justify-end">
                <SaveButton
                  signature={`${announcementTitle}|${announcementText}`}
                  baseline={`${language === 'ar' ? announcement.titleAr : announcement.title}|${language === 'ar' ? announcement.messageAr : announcement.message}`}
                  onSave={handleSaveAnnouncement}
                  label={isRTL ? 'حفظ ونشر الإعلان' : 'Broadcast Announcement'}
                  className="px-3 py-1.5"
                />
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-start gap-3 rounded-xl bg-slate-900/50 p-3 border border-slate-800/60 dark:bg-slate-900/50 light:bg-[#f8fafc]">
              <span className="mt-0.5 flex h-2 w-2 rounded-full bg-blue-500 animate-ping" />
              <div>
                <p className="text-xs font-bold text-white dark:text-white light:text-[#0f172a]">
                  {language === 'ar' ? announcement.titleAr : announcement.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-300 dark:text-slate-300 light:text-[#475569] leading-relaxed">
                  {language === 'ar' ? announcement.messageAr : announcement.message}
                </p>
              </div>
            </div>
          )}
        </div>

      </div>

      {/* Main Bottom Section: Live Chat & Subscriptions Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Live Support & Projects Chat (5 Cols) */}
        <div className="lg:col-span-5 glass-panel rounded-2xl border border-slate-800 flex flex-col overflow-hidden h-[440px] sm:h-[540px]">
          {/* Chat Header */}
          <div className="flex items-center justify-between border-b border-slate-800/80 p-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
                <MessageSquare className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-white dark:text-white light:text-[#0f172a]">
                  {t('super_admin.live_support')}
                </h3>
                <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {chats.length} {isRTL ? 'محادثة نشطة' : 'active conversations'}
                </span>
              </div>
            </div>
          </div>

          <div className="relative border-b border-slate-800/60 bg-slate-950/40 p-2">
            <Search className={`absolute top-4 h-3.5 w-3.5 text-slate-500 ${isRTL ? 'right-4' : 'left-4'}`} />
            <input
              value={chatSearch}
              onChange={(e) => setChatSearch(e.target.value)}
              placeholder={isRTL ? 'ابحث في المحادثات: الاسم أو البريد أو الهاتف أو المشروع أو نص الرسالة...' : 'Search chats: project, founder or message text...'}
              className={`w-full rounded-lg border border-slate-800 bg-slate-900/60 py-1.5 text-xs text-white outline-none focus:border-blue-500 ${isRTL ? 'pr-8 pl-3' : 'pl-8 pr-3'}`}
            />
          </div>

          {/* Chat Thread Selector Bar */}
          <div className="flex gap-2 overflow-x-auto border-b border-slate-800/60 bg-slate-950/40 p-2 text-xs">
            {chatNeedle && filteredChats.length === 0 && (
              <span className="px-2 py-1.5 text-slate-500">{isRTL ? 'لا توجد نتائج' : 'No results'}</span>
            )}
            {filteredChats.map((c) => {
              const isSelected = selectedChat ? c.id === selectedChat.id : false;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedChatId(isSelected ? '' : c.id)}
                  className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 whitespace-nowrap transition ${
                    isSelected
                      ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                  }`}
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-700 text-[9px] font-bold text-white">
                    {c.tenant.charAt(0).toUpperCase()}
                  </span>
                  <span className="font-medium text-xs">{c.tenant}</span>
                  {c.awaitingReply ? (
                    <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                      {(c.unreadCount || 0) > 0 ? (isRTL ? 'جديد' : 'New') : isRTL ? 'بانتظار ردك' : 'Needs reply'}
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400">
                      {isRTL ? 'تم الرد' : 'Replied'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Chat Conversation Feed */}
          {!selectedChat ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center">
              <p className="text-xs text-slate-500">
                {chats.length === 0
                  ? isRTL ? 'لا توجد محادثات دعم حتى الآن' : 'No support conversations yet'
                  : isRTL ? 'اختر محادثة من الأعلى لعرضها' : 'Select a conversation above to view it'}
              </p>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {/* Sender Info Banner */}
                <button type="button" onClick={() => selectedChat.profile && setProfileOpen(true)} className="flex w-full items-center gap-3 rounded-xl border border-slate-800/50 bg-slate-900/60 p-2.5 text-start transition hover:border-blue-500/50">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                    {selectedChat.senderName.charAt(0).toUpperCase()}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-white truncate">{selectedChat.senderName}</p>
                      <span className="text-[10px] text-slate-400">{selectedChat.projectId}</span>
                    </div>
                    <p className="text-[10px] text-blue-400 truncate">
                      {language === 'ar' ? selectedChat.senderRoleAr : selectedChat.senderRole} • {selectedChat.tenant}
                    </p>
                  </div>
                </button>
                {profileOpen && selectedChat.profile && <ChatSubscriberProfile profile={selectedChat.profile} tenant={selectedChat.tenant} onClose={() => setProfileOpen(false)} />}

                {/* Message Bubbles */}
                {selectedChat.messages.map((msg) => {
                  const isAdmin = msg.sender === 'admin';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isAdmin ? (isRTL ? 'items-start' : 'items-end') : isRTL ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                          isAdmin
                            ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-tr-none'
                            : 'bg-slate-800/90 text-slate-200 rounded-tl-none border border-slate-700/60'
                        }`}
                      >
                        {msg.text}
                      </div>
                      <span className="mt-1 text-[10px] text-slate-500 px-1">
                        {msg.timestamp}
                      </span>
                    </div>
                  );
                })}
                <div id="admin-chat-end" />
              </div>

              {/* Chat Input Form */}
              <form onSubmit={handleSendMessage} className="border-t border-slate-800/80 p-3 bg-slate-950/60">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={
                      isRTL
                        ? `رد على ${selectedChat.senderName}...`
                        : `Reply to ${selectedChat.senderName}...`
                    }
                    className="flex-1 rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2 text-xs text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-500 transition active:scale-95 shrink-0"
                  >
                    <SendPlane />
                  </button>
                </div>
              </form>
            </>
          )}
        </div>

        {/* Subscriptions Table (7 Cols) */}
        <div className="lg:col-span-7 glass-panel rounded-2xl border border-slate-800 flex flex-col overflow-hidden h-[440px] sm:h-[540px]">
          {/* Table Header & Search Filter */}
          <div className="p-4 border-b border-slate-800/80 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-xs font-bold text-white dark:text-white light:text-[#0f172a]">
              {t('super_admin.subscriptions_mgmt')}
            </h3>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className={`absolute top-2 ${isRTL ? 'right-2.5' : 'left-2.5'} h-3.5 w-3.5 text-slate-400`} />
                <input
                  type="text"
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder={isRTL ? 'بحث بالاسم أو البريد الإلكتروني أو الهاتف المحمول أو المعرف...' : 'Search name, email, phone or ID...'}
                  className={`rounded-lg border border-slate-800 bg-slate-900/90 py-1.5 ${
                    isRTL ? 'pr-8 pl-3' : 'pl-8 pr-3'
                  } text-xs text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none`}
                />
              </div>

              {/* Status Filter Buttons */}
              <select
                value={subFilter}
                onChange={(e) => setSubFilter(e.target.value as any)}
                className="rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1.5 text-xs text-slate-300 focus:border-blue-500 focus:outline-none"
              >
                <option value="all">{isRTL ? 'جميع الحالات' : 'All Status'}</option>
                <option value="Active">{isRTL ? 'نشط' : 'Active'}</option>
                <option value="Expiring Soon">{isRTL ? 'ينتهي قريباً' : 'Expiring Soon'}</option>
                <option value="Suspended">{isRTL ? 'موقوف' : 'Suspended'}</option>
              </select>
            </div>
          </div>

          {/* Table Body */}
          <div className="flex-1 overflow-x-auto overflow-y-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="sticky top-0 bg-slate-900/90 text-[11px] font-semibold text-slate-400 border-b border-slate-800/80 uppercase tracking-wider backdrop-blur-md">
                <tr>
                  <th className="py-2.5 px-4">{t('common.tenant')}</th>
                  <th className="py-2.5 px-3">{t('common.plan_type')}</th>
                  <th className="py-2.5 px-3">{isRTL ? 'المبلغ' : 'Amount'}</th>
                  <th className="py-2.5 px-3">{t('common.discount')}</th>
                  <th className="py-2.5 px-3">{isRTL ? 'بداية الاشتراك' : 'Started'}</th>
                  <th className="py-2.5 px-3">{t('common.expiry_date')}</th>
                  <th className="py-2.5 px-3">{t('common.status')}</th>
                  <th className="py-2.5 px-4 text-center">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {filteredSubscriptions.map((sub) => {
                  const access = tenantAccess(tenants.find((t) => t.id === sub.id));
                  const effStatus = effectiveStatus(sub.id);
                  return (
                    <tr key={sub.id} className="hover:bg-slate-900/40 transition">
                      <td className="py-3 px-4 font-medium text-white">
                        <div>
                          <span>{language === 'ar' ? sub.tenantNameAr : sub.tenantName}</span>
                          <span className="block text-[10px] text-slate-500">{sub.projectId}</span>
                          {founders[sub.id] && (
                            <span className="block text-[10px] text-slate-400">
                              {[founders[sub.id].name, founders[sub.id].username, founders[sub.id].email].filter(Boolean).join(' • ')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-200">{sub.planType}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-semibold text-emerald-400">{sub.mrr.toLocaleString()} EGP</span>
                        {freeInfoFromStart(sub.startDate).active && (
                          <span className="block text-[10px] text-amber-400">
                            {isRTL ? `مجاني حتى ${freeInfoFromStart(sub.startDate).endsOn}` : `Free until ${freeInfoFromStart(sub.startDate).endsOn}`}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {(() => {
                          const ref = refInfo[(founders[sub.id]?.email || '').toLowerCase()];
                          return (
                            <div className="space-y-1">
                              {ref && ref.percent > 0 && (
                                <span className="block w-fit font-mono text-[11px] font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                                  {ref.percent}%
                                </span>
                              )}
                              {ref?.used && <span className="block text-[10px] text-slate-400">{isRTL ? 'استخدم' : 'Used'}: {ref.used}</span>}
                              {ref && ref.invites > 0 && <span className="block text-[10px] text-slate-400">{isRTL ? `دعا ${ref.invites}` : `Invited ${ref.invites}`}</span>}
                              {sub.discount !== '-' && (
                                <span className="block w-fit font-mono text-[11px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">{sub.discount}</span>
                              )}
                              {!(ref && (ref.percent > 0 || ref.used || ref.invites > 0)) && sub.discount === '-' && <span className="text-slate-500">-</span>}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-3 text-slate-400">{sub.startDate}</td>
                      <td className="py-3 px-3 text-slate-400">
                        {access.expiresOn || '-'}
                        {access.expiresOn && (
                          <span className={`block text-[10px] ${access.daysLeft < 0 ? 'text-red-400' : access.daysLeft <= 7 ? 'text-amber-400' : 'text-slate-500'}`}>
                            {access.daysLeft < 0
                              ? isRTL ? `منتهي منذ ${-access.daysLeft} يوم` : `Ended ${-access.daysLeft}d ago`
                              : isRTL ? `متبقي ${access.daysLeft} يوم` : `${access.daysLeft}d left`}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {effStatus === 'Active' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 border border-emerald-500/20">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            {isRTL ? 'نشط' : 'Active'}
                          </span>
                        )}
                        {effStatus === 'Expiring Soon' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-400 border border-amber-500/20">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                            {isRTL ? 'ينتهي قريباً' : 'Expiring'}
                          </span>
                        )}
                        {effStatus === 'Suspended' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-400 border border-red-500/20">
                            <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                            {isRTL ? 'موقوف' : 'Suspended'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => openView(sub.id, language === 'ar' ? sub.tenantNameAr || sub.tenantName : sub.tenantName)}
                            className="flex items-center gap-1 rounded-lg bg-slate-700/40 px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-700/70"
                            title={isRTL ? 'معاينة المشروع (قراءة فقط)' : 'View project (read-only)'}
                          >
                            {isRTL ? 'معاينة' : 'View'}
                          </button>
                          <button
                            onClick={() => setHistoryTarget({ id: sub.id, name: language === 'ar' ? sub.tenantNameAr : sub.tenantName })}
                            className="flex items-center gap-1 rounded-lg bg-blue-600/20 px-2 py-1 text-[11px] font-bold text-blue-300 hover:bg-blue-600/30"
                            title={isRTL ? 'سجل المدفوعات' : 'Payment history'}
                          >
                            {isRTL ? 'السجل' : 'History'}
                          </button>
                          <button
                            onClick={() => setRenewTarget({ id: sub.id, name: language === 'ar' ? sub.tenantNameAr : sub.tenantName })}
                            className="flex items-center gap-1 rounded-lg bg-emerald-600/20 px-2 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-600/30"
                            title={isRTL ? 'تجديد الاشتراك' : 'Renew'}
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            {isRTL ? 'تجديد' : 'Renew'}
                          </button>
                          <button
                            onClick={() =>
                              updateSubscriptionStatus(
                                sub.id,
                                sub.status === 'Suspended' ? 'Active' : 'Suspended'
                              )
                            }
                            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                            title={sub.status === 'Suspended' ? 'Activate' : 'Suspend'}
                          >
                            {sub.status !== 'Suspended' ? (
                              <Ban className="h-3.5 w-3.5 text-red-400" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                            )}
                          </button>
                          <button
                            onClick={async () => {
                              const newCode = await askPrompt({
                                title: isRTL ? 'كود الخصم' : 'Discount code',
                                message: isRTL ? 'أدخل كود الخصم الجديد:' : 'Enter new discount code:',
                                defaultValue: sub.discount === '-' ? 'SPECIAL-20' : sub.discount,
                              });
                              if (newCode) applyDiscountCode(sub.id, newCode);
                            }}
                            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-blue-400"
                            title="Edit Discount Code"
                          >
                            <Percent className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={async () => {
                              const newAmount = await askPrompt({
                                title: isRTL ? 'تعديل المبلغ' : 'Edit amount',
                                message: isRTL ? 'أدخل المبلغ الجديد (جنيه):' : 'Enter new amount (EGP):',
                                defaultValue: String(sub.mrr),
                                inputMode: 'decimal',
                              });
                              if (newAmount && !isNaN(Number(newAmount))) {
                                updateTenant(sub.id, { mrr: Number(newAmount) });
                              }
                            }}
                            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-emerald-400"
                            title={isRTL ? 'تعديل المبلغ' : 'Edit Amount'}
                          >
                            <DollarSign className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={async () => {
                              const name = language === 'ar' ? sub.tenantNameAr : sub.tenantName;
                              const subKey = systemTemplates.find((tpl) => tpl.id === tenants.find((tn) => tn.id === sub.id)?.systemId)?.key;
                              const confirmed = await askConfirm({
                                danger: true,
                                title: isRTL ? 'حذف المشترك نهائياً' : 'Delete subscriber permanently',
                                message: isRTL
                                  ? `هل أنت متأكد أنك تريد حذف "${name}" نهائيًا؟ سيتم حذف جميع بياناته (${dataScope(subKey, true)}) ولا يمكن استرجاعها.`
                                  : `Permanently delete "${name}"? All their data (${dataScope(subKey, false)}) will be erased and cannot be recovered.`,
                              });
                              if (confirmed) deleteTenant(sub.id);
                            }}
                            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-red-400"
                            title={isRTL ? 'حذف نهائي' : 'Delete Permanently'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      {historyTarget && <SubscriptionHistoryModal tenantId={historyTarget.id} tenantName={historyTarget.name} onClose={() => setHistoryTarget(null)} />}
      {renewTarget && <RenewSubscriptionModal tenantId={renewTarget.id} tenantName={renewTarget.name} discountPercent={refInfo[(founders[renewTarget.id]?.email || '').toLowerCase()]?.percent || 0} founderPhone={founders[renewTarget.id]?.phone || ''} onClose={() => setRenewTarget(null)} />}
    </div>
  );
};
