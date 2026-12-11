import React, { useEffect, useState } from 'react';
import {
  CloudUpload,
  Eye,
  EyeOff,
  Hash,
  IdCard,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPinned,
  Menu,
  Plus,
  RefreshCw,
  Settings,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { CardNumberingView } from './components/CardNumberingView';
import { CoordinatorsView } from './components/CoordinatorsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GoogleSheetsModal } from './components/GoogleSheetsModal';
import { OverviewView } from './components/OverviewView';
import { RecordModal } from './components/RecordModal';
import { WilayasTableView } from './components/WilayasTableView';
import {
  batchImportWilayas,
  batchUpdateSerialRanges,
  createWilayaRecord,
  deleteWilayaRecord,
  fetchAuthAccounts,
  fetchRecordsAndSettings,
  loginWithCredentials,
  syncWithSheetNow,
  updateAppSettings,
  updateWilayaRecord,
} from './services/wilayaService';
import {
  ActiveTab,
  AppSettings,
  AuthUser,
  DEFAULT_CARD_PRICE,
  WilayaRecord,
  WilayaRecordDraft,
} from './types';
import { parseSpreadsheetFile } from './utils/cardUtils';

const TAB_TITLES: Record<ActiveTab, string> = {
  overview: 'لوحة المتابعة العامة',
  wilayas: 'سجل الولايات والبطاقات',
  numbering: 'ترقيم البطاقات والبحث التسلسلي',
  coordinators: 'متابعة المنسقين الجهويين',
};

function DashboardApp() {
  const [accounts, setAccounts] = useState<AuthUser[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [records, setRecords] = useState<WilayaRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [settings, setSettings] = useState<AppSettings>({
    cardUnitPrice: DEFAULT_CARD_PRICE,
    seasonYear: '2026',
    serialPrefix: '',
    lastSyncedAt: '',
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<WilayaRecord | null>(null);
  const [sheetSaveModalOpen, setSheetSaveModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [tempPrice, setTempPrice] = useState<number>(DEFAULT_CARD_PRICE);
  const [tempPrefix, setTempPrefix] = useState<string>('');
  const [tempYear, setTempYear] = useState<string>('2026');

  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  useEffect(() => {
    fetchAuthAccounts()
      .then((list) => {
        setAccounts(list);
        if (list.length > 0) {
          setLoginUsername((prev) => prev || list[list.length - 1].username);
        }
      })
      .catch((err) => {
        console.error(err);
      });
  }, []);

  const loadWorkspaceData = async (authToken: string) => {
    setLoadingData(true);
    try {
      const data = await fetchRecordsAndSettings(authToken);
      setRecords(data.records);
      setSettings(data.settings);
      setTempPrice(data.settings.cardUnitPrice);
      setTempPrefix(data.settings.serialPrefix);
      setTempYear(data.settings.seasonYear);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر تحميل البيانات.');
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (!token) {
      setRecords([]);
      return;
    }
    loadWorkspaceData(token);
  }, [token]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!loginUsername.trim() || !loginPassword) {
      setAuthError('يرجى اختيار أو إدخال اسم المستخدم والرقم السري.');
      return;
    }

    setSigningIn(true);
    try {
      const res = await loginWithCredentials(loginUsername.trim(), loginPassword);
      setToken(res.token);
      setUser(res.user);
      setLoginPassword('');
      setActiveTab('overview');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = () => {
    setToken(null);
    setUser(null);
    setRecords([]);
    setActiveTab('overview');
  };

  const handleSyncSheet = async () => {
    if (!token || isSyncing || user?.role !== 'national') return;
    setIsSyncing(true);
    try {
      const result = await syncWithSheetNow(token, false);
      setRecords(result.records);
      setSettings(result.settings);
      showToast(
        'success',
        result.added > 0
          ? `تمت مزامنة الشيت بنجاح وإضافة ${result.added} سجل جديد.`
          : 'تم التحقق من الشيت المرفق: جميع البيانات محدثة ومتزامنة.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر مزامنة الشيت.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleImportSpreadsheetFile = async (file: File) => {
    if (!token || isSyncing) return;
    setIsSyncing(true);
    try {
      const parsed = await parseSpreadsheetFile(file, settings.cardUnitPrice);
      if (parsed.length === 0) {
        showToast('error', 'لم يتم العثور على صفوف صالحة داخل الملف.');
        return;
      }
      const res = await batchImportWilayas(token, parsed);
      await loadWorkspaceData(token);
      showToast(
        'success',
        `تم استرداد البيانات بنجاح: تحديث ${res.updated} سجل وإضافة ${res.added} سجل.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر قراءة ملف الإكسل أو CSV.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveRecord = async (draft: WilayaRecordDraft, recordId?: string) => {
    if (!token) return;
    if (recordId) {
      await updateWilayaRecord(token, recordId, draft);
      showToast('success', `تم تحديث بيانات ولاية ${draft.wilaya} بنجاح.`);
    } else {
      await createWilayaRecord(token, draft);
      showToast('success', `تمت إضافة ولاية ${draft.wilaya} إلى السجل.`);
    }
    await loadWorkspaceData(token);
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (!token) return;
    await deleteWilayaRecord(token, recordId);
    await loadWorkspaceData(token);
    showToast('success', 'تم حذف السجل بنجاح.');
  };

  const handleBatchAllocate = async (
    updates: Array<{
      id: string;
      serialStart: number;
      serialEnd: number;
      cardsCount: number;
      cardsAmount: number;
      serialPrefix: string;
    }>
  ) => {
    if (!token) return;
    await batchUpdateSerialRanges(token, updates);
    await loadWorkspaceData(token);
    showToast('success', `تم ترقيم ${updates.length} ولاية بنجاح بدون تداخل.`);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      const next = await updateAppSettings(token, {
        cardUnitPrice: Math.max(1, tempPrice || DEFAULT_CARD_PRICE),
        seasonYear: tempYear.trim() || '2026',
        serialPrefix: tempPrefix.trim(),
      });
      setSettings(next);
      setSettingsModalOpen(false);
      showToast('success', 'تم حفظ إعدادات النظام وسعر البطاقة.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.');
    }
  };

  if (!user || !token) {
    const selectedAccount = accounts.find((a) => a.username === loginUsername);

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-3xl w-full bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Login Form Side */}
          <div className="md:col-span-7 p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-lg bg-emerald-900 text-white flex items-center justify-center shrink-0">
                <IdCard className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">نظام متابعة بطاقات الانخراط</h1>
                <p className="text-xs text-slate-500 mt-0.5">بوابة المنسقين الجهويين والأمانة الوطنية</p>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  اسم المستخدم / الصفة
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  {accounts.length > 0 ? (
                    <select
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      className="w-full pr-9 pl-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                    >
                      {accounts.map((acc) => (
                        <option key={acc.username} value={acc.username}>
                          {acc.username} — {acc.regionLabel}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      placeholder="أدخل اسم المستخدم"
                      className="w-full pr-9 pl-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-emerald-700"
                    />
                  )}
                </div>
                {selectedAccount && (
                  <p className="text-[11px] text-emerald-800 mt-1.5 font-medium">
                    النطاق: {selectedAccount.regionLabel}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  الرقم السري
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pr-9 pl-10 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono text-left focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'إخفاء الرقم السري' : 'إظهار الرقم السري'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={signingIn}
                className="w-full py-2.5 px-4 bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold rounded-lg disabled:opacity-60 transition-colors"
              >
                {signingIn ? 'جاري التحقق والدخول...' : 'دخول إلى لوحة المتابعة'}
              </button>
            </form>
          </div>

          {/* Quick Account Picker / Directory Side */}
          <div className="md:col-span-5 bg-slate-50 border-t md:border-t-0 md:border-r border-slate-200 p-6">
            <h2 className="text-xs font-bold text-slate-500 mb-3">الحسابات المعتمدة في النظام</h2>
            <div className="space-y-1.5">
              {accounts.map((acc) => {
                const isSelected = loginUsername === acc.username;
                return (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => {
                      setLoginUsername(acc.username);
                      setAuthError('');
                    }}
                    className={`w-full text-right px-3 py-2 rounded-lg border text-xs transition-colors ${
                      isSelected
                        ? 'bg-white border-emerald-700 text-slate-900 shadow-xs'
                        : 'bg-transparent border-transparent hover:bg-white/70 text-slate-600'
                    }`}
                  >
                    <div className="font-bold text-slate-900">{acc.username}</div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">{acc.regionLabel}</div>
                  </button>
                );
              })}
            </div>
            <div className="mt-5 pt-4 border-t border-slate-200 text-[11px] text-slate-500 leading-relaxed">
              بيانات أوراق الملف مدمجة ومتزامنة تلقائياً داخل التطبيق بسعر 100 دج للبطاقة، مع عزل وحماية بيانات الدخول على الخادم.
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isNational = user.role === 'national';
  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'لوحة المتابعة', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'wilayas', label: 'سجل الولايات', icon: <MapPinned className="w-4 h-4" /> },
    { id: 'numbering', label: 'ترقيم البطاقات', icon: <Hash className="w-4 h-4" /> },
    ...(isNational
      ? [{ id: 'coordinators' as ActiveTab, label: 'المنسقون', icon: <Users className="w-4 h-4" /> }]
      : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden no-print"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 right-0 z-40 h-screen w-64 bg-white border-l border-slate-200 flex flex-col justify-between transition-transform duration-200 no-print ${
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-900 text-white flex items-center justify-center shrink-0">
                <IdCard className="w-4 h-4" />
              </div>
              <span className="font-display font-bold text-slate-900 text-sm truncate">
                بطاقات الانخراط
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1 text-slate-500 hover:text-slate-900"
              aria-label="إغلاق القائمة"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-emerald-50 text-emerald-900'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span>التسعيرة المعتمدة</span>
              {isNational && (
                <button
                  type="button"
                  onClick={() => setSettingsModalOpen(true)}
                  className="text-emerald-800 hover:underline inline-flex items-center gap-1"
                >
                  <Settings className="w-3 h-3" />
                  ضبط
                </button>
              )}
            </div>
            <div className="font-mono font-bold text-slate-900 tabular-nums">
              {settings.cardUnitPrice} دج / بطاقة
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              موسم {settings.seasonYear} · بادئة {settings.serialPrefix || 'بدون'}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">{user.username}</div>
              <div className="text-[11px] text-slate-500 truncate">{user.regionLabel}</div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="تسجيل الخروج"
              className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col print-full-width">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -mr-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="فتح القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSheetSaveModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              حفظ في الشيت
            </button>
            {isNational && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={handleSyncSheet}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                مزامنة الشيت
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingRecord(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              إضافة ولاية
            </button>
          </div>
        </header>

        <div className="hidden print:block p-6 border-b border-slate-300 mb-4">
          <h1 className="text-xl font-bold text-slate-900">
            التقرير الرسمي لمتابعة بطاقات الانخراط — {TAB_TITLES[activeTab]}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            الحساب: {user.username} ({user.regionLabel}) · الموسم: {settings.seasonYear} · التسعيرة:{' '}
            {settings.cardUnitPrice} دج للبطاقة
          </p>
        </div>

        {toast && (
          <div className="fixed bottom-5 left-5 z-50 no-print">
            <div
              className={`px-4 py-3 rounded-lg border shadow-lg text-xs font-semibold ${
                toast.type === 'success'
                  ? 'bg-emerald-900 text-white border-emerald-800'
                  : 'bg-red-800 text-white border-red-700'
              }`}
            >
              {toast.text}
            </div>
          </div>
        )}

        <main className="p-4 sm:p-6 max-w-[1400px] w-full mx-auto flex-1">
          {activeTab === 'overview' && (
            <OverviewView
              records={records}
              cardUnitPrice={settings.cardUnitPrice}
              currentUser={user}
              isImporting={isSyncing}
              onSyncSheet={isNational ? handleSyncSheet : undefined}
              onEditRecord={(rec) => {
                setEditingRecord(rec);
                setModalOpen(true);
              }}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'wilayas' && (
            <WilayasTableView
              records={records}
              authToken={token}
              cardUnitPrice={settings.cardUnitPrice}
              isLoading={loadingData}
              onAddNew={() => {
                setEditingRecord(null);
                setModalOpen(true);
              }}
              onEditRecord={(rec) => {
                setEditingRecord(rec);
                setModalOpen(true);
              }}
              onImportSpreadsheetFile={handleImportSpreadsheetFile}
              onSyncSheet={isNational ? handleSyncSheet : undefined}
              onOpenSaveToSheet={() => setSheetSaveModalOpen(true)}
              isImporting={isSyncing}
            />
          )}

          {activeTab === 'numbering' && (
            <CardNumberingView
              records={records}
              cardUnitPrice={settings.cardUnitPrice}
              defaultSerialPrefix={settings.serialPrefix}
              onEditRecord={(rec) => {
                setEditingRecord(rec);
                setModalOpen(true);
              }}
              onBatchAllocate={handleBatchAllocate}
            />
          )}

          {activeTab === 'coordinators' && isNational && (
            <CoordinatorsView
              records={records}
              onEditRecord={(rec) => {
                setEditingRecord(rec);
                setModalOpen(true);
              }}
            />
          )}
        </main>
      </div>

      <RecordModal
        isOpen={modalOpen}
        authToken={token}
        editingRecord={editingRecord}
        allRecords={records}
        defaultCardPrice={settings.cardUnitPrice}
        defaultSerialPrefix={settings.serialPrefix}
        lockedCoordinator={!isNational ? user.username : undefined}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveRecord}
        onDelete={handleDeleteRecord}
      />

      <GoogleSheetsModal
        isOpen={sheetSaveModalOpen}
        isNational={isNational}
        authToken={token}
        records={records}
        cardUnitPrice={settings.cardUnitPrice}
        onClose={() => setSheetSaveModalOpen(false)}
        onImportFromSheet={async (rows) => {
          await batchImportWilayas(token, rows);
          await loadWorkspaceData(token);
        }}
        onNotify={showToast}
      />

      {settingsModalOpen && isNational && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">إعدادات الترقيم والتسعيرة</h3>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSettings} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ثمن البطاقة الواحدة (دج)
                </label>
                <input
                  type="number"
                  min={1}
                  value={tempPrice}
                  onChange={(e) => setTempPrice(Math.max(1, parseInt(e.target.value, 10) || DEFAULT_CARD_PRICE))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">سنة الحملة</label>
                <input
                  type="text"
                  maxLength={20}
                  value={tempYear}
                  onChange={(e) => setTempYear(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">بادئة الترقيم الافتراضية</label>
                <input
                  type="text"
                  maxLength={30}
                  dir="ltr"
                  value={tempPrefix}
                  onChange={(e) => setTempPrefix(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono text-left focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSettingsModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-200"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-800 text-white text-xs font-medium rounded-lg hover:bg-emerald-900"
                >
                  حفظ الإعدادات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardApp />
    </ErrorBoundary>
  );
}
