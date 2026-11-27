import { useCallback, useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { authRequest, fetchMe, fetchUsers, type AuthUser, type AdminUser } from './lib/api';
import { Header } from './components/Header';
import { SummaryBento } from './components/SummaryBento';
import { ExpenseDonutChart } from './components/ExpenseDonutChart';
import { CashflowChart } from './components/CashflowChart';
import { BudgetLimitsPanel } from './components/BudgetLimitsPanel';
import { TransactionList } from './components/TransactionList';
import { TransactionModal } from './components/TransactionModal';
import { ExportModal } from './components/ExportModal';
import {
  checkBackendConnection,
  createTransaction,
  deleteBudget,
  deleteTransaction,
  fetchBudgets,
  fetchCategories,
  fetchDashboard,
  fetchTransactions,
  updateTransaction,
  upsertBudget,
  type BackendMode,
} from './lib/api';
import { getCurrentMonth } from './lib/utils';
import type {
  BudgetItem,
  Category,
  DashboardData,
  Transaction,
  TransactionFilters,
  TransactionInput,
} from './types/budget';

const EMPTY_DASHBOARD: DashboardData = {
  month: getCurrentMonth(),
  summary: {
    totalBalance: 0,
    monthlyIncome: 0,
    monthlyExpense: 0,
    savingsRate: 0,
  },
  categoryBreakdown: [],
  cashflowTrend: [],
};

export default function App() {
 const [user, setUser] = useState<AuthUser | null>(null);
 const [checking, setChecking] = useState(!!sessionStorage.getItem('dompetku_token'));
 const [register, setRegister] = useState(false);
 const [error, setError] = useState('');
 const [busy, setBusy] = useState(false);
 useEffect(() => { if (!sessionStorage.getItem('dompetku_token')) return; fetchMe().then(r => setUser(r.user)).catch(() => sessionStorage.removeItem('dompetku_token')).finally(() => setChecking(false)); }, []);
 const submit = async (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); setBusy(true); setError(''); const data = new FormData(e.currentTarget); try { const r = await authRequest(register ? 'register' : 'login', {name: data.get('name'), email: data.get('email'), password: data.get('password')}); sessionStorage.setItem('dompetku_token', r.token); setUser(r.user); } catch (err) { setError(err instanceof Error ? err.message : 'Terjadi kesalahan.'); } finally { setBusy(false); } };
 if (checking) return <div className="p-10 text-center">Memeriksa sesi...</div>;
 if (!user) return <main className="min-h-screen flex items-center justify-center px-4 bg-gradient-to-br from-emerald-100 via-slate-50 to-teal-100"><div className="w-full max-w-md rounded-3xl border border-white/80 bg-white/70 backdrop-blur-xl shadow-2xl p-8"><div className="text-emerald-600 font-bold mb-3">DOMPETKU</div><h1 className="text-3xl font-extrabold text-slate-900">{register ? 'Buat akun' : 'Selamat datang'}</h1><p className="text-slate-500 mt-2 mb-6">Kelola anggaran pribadi Anda dengan lebih mudah.</p><form onSubmit={submit} className="space-y-4">{register && <label className="block text-sm font-semibold">Nama<input name="name" required maxLength={100} autoComplete="name" className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 p-3" /></label>}<label className="block text-sm font-semibold">Email<input name="email" type="email" required autoComplete="email" className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 p-3" /></label><label className="block text-sm font-semibold">Password<input name="password" type="password" minLength={8} required autoComplete={register ? 'new-password' : 'current-password'} className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 p-3" /></label>{error && <p role="alert" className="text-red-600 text-sm">{error}</p>}<button disabled={busy} className="w-full rounded-xl bg-emerald-600 text-white font-bold p-3 disabled:opacity-50">{busy ? 'Memproses...' : register ? 'Daftar' : 'Masuk'}</button></form><button className="mt-5 text-sm text-emerald-700 font-semibold" onClick={() => {setRegister(!register); setError('');}}>{register ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar'}</button></div></main>;
 return <DashboardApp key={user.id} user={user} onLogout={() => {sessionStorage.removeItem('dompetku_token'); setUser(null);}} />;
}
function DashboardApp({user, onLogout}: {user: AuthUser; onLogout: () => void}) {
 const [adminView, setAdminView] = useState(false);
 const [users, setUsers] = useState<AdminUser[]>([]);
 const [adminError, setAdminError] = useState('');
 useEffect(() => { if (adminView && user.role === 'admin') fetchUsers().then(r => setUsers(r.users)).catch(e => setAdminError(e.message)); }, [adminView, user.role]);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('dompetku_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [backendMode, setBackendMode] = useState<BackendMode>('postgres');
  const [backendMessage, setBackendMessage] = useState('Memeriksa koneksi...');
  const [categories, setCategories] = useState<Category[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData>(EMPTY_DASHBOARD);
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loadingTx, setLoadingTx] = useState(true);

  const [filters, setFilters] = useState<TransactionFilters>({
    month: getCurrentMonth(),
    type: 'all',
    categoryId: 'all',
    search: '',
  });

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('dompetku_theme', theme);
  }, [theme]);

  const loadSummaryAndBudgets = useCallback(async (month: string) => {
    const [dashData, budgetData] = await Promise.all([
      fetchDashboard(month),
      fetchBudgets(month),
    ]);
    setDashboard(dashData);
    setBudgets(budgetData);
  }, []);

  const loadTransactions = useCallback(async (activeFilters: TransactionFilters) => {
    setLoadingTx(true);
    try {
      const list = await fetchTransactions(activeFilters);
      setTransactions(list);
    } finally {
      setLoadingTx(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const status = await checkBackendConnection();
      if (!active) return;
      setBackendMode(status.mode);
      setBackendMessage(status.message);

      const cats = await fetchCategories();
      if (!active) return;
      setCategories(cats);

      await loadSummaryAndBudgets(selectedMonth);
    })();
    return () => {
      active = false;
    };
  }, [loadSummaryAndBudgets, selectedMonth]);

  useEffect(() => {
    loadTransactions(filters);
  }, [filters, loadTransactions]);

  const handleMonthChange = (nextMonth: string) => {
    setSelectedMonth(nextMonth);
    setFilters((prev) => ({ ...prev, month: nextMonth }));
  };

  const refreshAll = async () => {
    await Promise.all([
      loadSummaryAndBudgets(selectedMonth),
      loadTransactions(filters),
    ]);
  };

  const handleSaveTransaction = async (payload: TransactionInput, editingId?: string) => {
    if (editingId) {
      await updateTransaction(editingId, payload);
      showToast('Transaksi berhasil diperbarui.');
    } else {
      await createTransaction(payload);
      showToast('Transaksi baru berhasil ditambahkan.');
    }
    await refreshAll();
  };

  const handleDeleteTransaction = async (tx: Transaction) => {
    const ok = window.confirm(`Hapus transaksi "${tx.category_name}"?`);
    if (!ok) return;
    await deleteTransaction(tx.id);
    showToast('Transaksi dihapus.');
    await refreshAll();
  };

  const handleSaveBudget = async (categoryId: string, amountLimit: number) => {
    await upsertBudget(categoryId, selectedMonth, amountLimit);
    showToast('Batas anggaran berhasil disimpan.');
    await loadSummaryAndBudgets(selectedMonth);
  };

  const handleDeleteBudget = async (id: string) => {
    await deleteBudget(id);
    showToast('Batas anggaran dihapus.');
    await loadSummaryAndBudgets(selectedMonth);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <div className="bg-slate-900 text-white px-4 py-2 flex flex-wrap items-center justify-end gap-3 text-sm"><span>{user.name}</span><span className="rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-bold">{user.role}</span>{user.role === 'admin' && <button onClick={() => setAdminView(!adminView)} className="underline">{adminView ? 'Dashboard' : 'Admin Dashboard'}</button>}<button onClick={onLogout} className="underline">Logout</button></div>
      {!adminView && <Header
        selectedMonth={selectedMonth}
        onMonthChange={handleMonthChange}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        backendMode={backendMode}
        backendMessage={backendMessage}
        onAddTransaction={() => {
          setEditingTx(null);
          setTxModalOpen(true);
        }}
        onOpenExport={() => setExportModalOpen(true)}
      />}

      {adminView ? <main className="max-w-7xl w-full mx-auto p-6"><h1 className="text-2xl font-bold mb-5">Admin Dashboard</h1><p className="text-slate-500 mb-4">Daftar pengguna dan jumlah transaksi.</p>{adminError && <p role="alert">{adminError}</p>}<div className="overflow-x-auto rounded-2xl bg-white shadow"><table className="w-full text-left text-sm"><thead><tr><th className="p-4">Nama</th><th>Email</th><th>Role</th><th>Transaksi</th></tr></thead><tbody>{users.map(u => <tr key={u.id} className="border-t"><td className="p-4">{u.name}</td><td>{u.email}</td><td>{u.role}</td><td>{u.transaction_count}</td></tr>)}</tbody></table></div></main> : <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {backendMode === 'demo' && (
          <div className="flex items-start sm:items-center gap-3 px-4 py-3 rounded-2xl border border-indigo-500/25 bg-indigo-500/10 text-xs sm:text-sm text-indigo-900 dark:text-indigo-200">
            <Info className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0 text-indigo-500" />
            <p>
              <strong>Mode Demo Lokal aktif</strong> ({backendMessage}). Semua fitur CRUD &amp;
              anggaran berjalan dengan penyimpanan lokal browser. Atur{' '}
              <code className="px-1.5 py-0.5 rounded bg-indigo-500/15 font-mono text-xs">
                DATABASE_URL
              </code>{' '}
              di Netlify untuk menyimpan ke PostgreSQL.
            </p>
          </div>
        )}

        {/* Bento Grid Row 1: 4 KPI Cards */}
        <SummaryBento summary={dashboard.summary} selectedMonth={selectedMonth} />

        {/* Bento Grid Row 2: Charts */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5">
            <ExpenseDonutChart
              data={dashboard.categoryBreakdown}
              selectedMonth={selectedMonth}
              totalExpense={dashboard.summary.monthlyExpense}
            />
          </div>
          <div className="lg:col-span-7">
            <CashflowChart data={dashboard.cashflowTrend} />
          </div>
        </section>

        {/* Bento Grid Row 3: Budgeting Limits + Transaction List */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-4">
            <BudgetLimitsPanel
              budgets={budgets}
              selectedMonth={selectedMonth}
              onSaveBudget={handleSaveBudget}
              onDeleteBudget={handleDeleteBudget}
            />
          </div>
          <div className="lg:col-span-8">
            <TransactionList
              transactions={transactions}
              categories={categories}
              filters={filters}
              onFiltersChange={setFilters}
              onEdit={(tx) => {
                setEditingTx(tx);
                setTxModalOpen(true);
              }}
              onDelete={handleDeleteTransaction}
              loading={loadingTx}
            />
          </div>
        </section>
      </main>}

      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        categories={categories}
        editingTx={editingTx}
        onSubmit={handleSaveTransaction}
      />

      <ExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        month={filters.month}
        summary={dashboard.summary}
        transactions={transactions}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950 text-sm font-semibold shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
