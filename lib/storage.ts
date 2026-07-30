import AsyncStorage from '@react-native-async-storage/async-storage';

export interface UserProfile {
  name: string;
  monthlyIncome: number;
  city: string;
  taxRegime: 'old' | 'new';
  geminiApiKey: string;
}

export interface Transaction {
  id: string;
  amount: number;
  merchant: string;
  type: 'debit' | 'credit';
  category: 'Food' | 'Shopping' | 'Investment' | 'Utilities' | 'Leisure' | 'Salary' | 'Others';
  account: string; // e.g. "HDFC A/c 1234", "SBI Card 4321"
  date: string; // YYYY-MM-DD
  isSubscription: boolean;
  smsContent?: string;
}

export interface RecurringBill {
  id: string;
  name: string;
  amount: number;
  dayOfMonth: number;
  category: Transaction['category'];
  account: string;
}

export interface Budget {
  category: string;
  limit: number;
  spent: number;
}

export interface StockHolding {
  symbol: string;
  name: string;
  quantity: number;
  avgBuyPrice: number;
  ltp: number; // Last Traded Price
}

export interface MutualFundSIP {
  id: string;
  name: string;
  sipAmount: number;
  frequency: 'Monthly' | 'Weekly';
  nextSipDate: string;
  investedAmount: number;
  currentValue: number;
}

export interface FinancialGoal {
  id: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string;
  linkedAssets: string[]; // List of stock symbols or mutual fund IDs
}

export interface CreditCard {
  id: string;
  name: string;
  lastFour: string;
  totalLimit: number;
  availableLimit: number;
  statementDue: number;
  minDue: number;
  dueDate: string; // YYYY-MM-DD
  status: 'paid' | 'due' | 'overdue';
}

const STORAGE_KEYS = {
  PROFILE: 'cfo_profile',
  TRANSACTIONS: 'cfo_transactions',
  BUDGETS: 'cfo_budgets',
  STOCKS: 'cfo_stocks',
  FUNDS: 'cfo_funds',
  GOALS: 'cfo_goals',
  CARDS: 'cfo_cards',
  RECURRING: 'cfo_recurring',
  DISMISSED_RECURRING: 'cfo_dismissed_recurring',
};

// Initial Mock Data
const defaultProfile: UserProfile = {
  name: 'Rajesh Kumar',
  monthlyIncome: 120000,
  city: 'Bangalore',
  taxRegime: 'new',
  geminiApiKey: '',
};

const defaultTransactions: Transaction[] = [
  {
    id: 't1',
    amount: 120000,
    merchant: 'Techcorp Solutions Salary',
    type: 'credit',
    category: 'Salary',
    account: 'HDFC A/c 1234',
    date: '2026-06-01',
    isSubscription: false,
  },
  {
    id: 't2',
    amount: 350,
    merchant: 'Starbucks Indigo',
    type: 'debit',
    category: 'Food',
    account: 'HDFC A/c 1234 (UPI)',
    date: '2026-06-22',
    isSubscription: false,
    smsContent: 'Dear Customer, your A/c X1234 has been debited by Rs 350.00 on 22-06-26 towards UPI-Starbucks Indigo. Info: HDFC Bank.',
  },
  {
    id: 't3',
    amount: 1200,
    merchant: 'Zomato Food Delivery',
    type: 'debit',
    category: 'Food',
    account: 'ICICI A/c 7890 (UPI)',
    date: '2026-06-21',
    isSubscription: false,
    smsContent: 'VPA txn: Debited Rs 1200.00 from ICICI Bank A/c XX7890 on 21-06-26 to Zomato@paytm. UPI Ref 62391029302.',
  },
  {
    id: 't4',
    amount: 8500,
    merchant: 'Cult Fit Gym',
    type: 'debit',
    category: 'Leisure',
    account: 'SBI Card 4321',
    date: '2026-06-20',
    isSubscription: true,
    smsContent: 'Alert: SBI Card ending 4321 debited by Rs 8500.00 at CULT FIT BLR on 20-06-26. Limit avail Rs 91500.00.',
  },
  {
    id: 't5',
    amount: 150,
    merchant: 'A2B Restaurants',
    type: 'debit',
    category: 'Food',
    account: 'HDFC A/c 1234 (UPI)',
    date: '2026-06-20',
    isSubscription: false,
    smsContent: 'Transaction Alert: Rs 150.00 debited from HDFC Bank A/c X1234 on 20-06-26 via UPI to A2B RESTAURANTS. UPI Ref 62391048102.',
  },
  {
    id: 't6',
    amount: 2499,
    merchant: 'Netflix India',
    type: 'debit',
    category: 'Leisure',
    account: 'HDFC A/c 1234',
    date: '2026-06-05',
    isSubscription: true,
  },
  {
    id: 't7',
    amount: 649,
    merchant: 'Spotify Premium',
    type: 'debit',
    category: 'Leisure',
    account: 'SBI Card 4321',
    date: '2026-06-06',
    isSubscription: true,
  },
  {
    id: 't8',
    amount: 5000,
    merchant: 'Groww SIP PPFAS Mutual Fund',
    type: 'debit',
    category: 'Investment',
    account: 'HDFC A/c 1234',
    date: '2026-06-10',
    isSubscription: true,
  },
  {
    id: 't9',
    amount: 5000,
    merchant: 'Groww SIP SBI Mutual Fund',
    type: 'debit',
    category: 'Investment',
    account: 'HDFC A/c 1234',
    date: '2026-06-10',
    isSubscription: true,
  },
  {
    id: 't10',
    amount: 5000,
    merchant: 'Groww SIP Quant Mutual Fund',
    type: 'debit',
    category: 'Investment',
    account: 'HDFC A/c 1234',
    date: '2026-06-12',
    isSubscription: true,
  },
];

const defaultBudgets: Budget[] = [
  { category: 'Food', limit: 15000, spent: 1700 },
  { category: 'Leisure', limit: 15000, spent: 11648 },
  { category: 'Utilities', limit: 8000, spent: 0 },
  { category: 'Shopping', limit: 12000, spent: 0 },
  { category: 'Investment', limit: 30000, spent: 15000 },
];

const defaultRecurring: RecurringBill[] = [
  { id: 'rec1', name: 'House Rent Payment', amount: 22000, dayOfMonth: 5, category: 'Others', account: 'HDFC Bank (UPI)' },
  { id: 'rec2', name: 'BESCOM Electricity Bill', amount: 1800, dayOfMonth: 10, category: 'Utilities', account: 'HDFC Card' },
  { id: 'rec3', name: 'Act Broadband Internet', amount: 1150, dayOfMonth: 12, category: 'Utilities', account: 'HDFC Bank (UPI)' },
  { id: 'rec4', name: 'SIP Mutual Fund Auto-debit', amount: 15000, dayOfMonth: 15, category: 'Investment', account: 'HDFC Bank' },
  { id: 'rec5', name: 'Maid & Cook Salary', amount: 6500, dayOfMonth: 2, category: 'Food', account: 'Cash' },
];

const defaultStocks: StockHolding[] = [
  { symbol: 'RELIANCE', name: 'Reliance Industries Ltd.', quantity: 12, avgBuyPrice: 2450, ltp: 2940.5 },
  { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd.', quantity: 30, avgBuyPrice: 1560, ltp: 1612.4 },
  { symbol: 'TATAMOTORS', name: 'Tata Motors Ltd.', quantity: 45, avgBuyPrice: 620, ltp: 984.8 },
  { symbol: 'INFY', name: 'Infosys Ltd.', quantity: 20, avgBuyPrice: 1420, ltp: 1535.2 },
];

const defaultFunds: MutualFundSIP[] = [
  {
    id: 'mf1',
    name: 'Parag Parikh Flexi Cap Fund Direct Growth',
    sipAmount: 5000,
    frequency: 'Monthly',
    nextSipDate: '2026-07-10',
    investedAmount: 120000,
    currentValue: 164500,
  },
  {
    id: 'mf2',
    name: 'SBI Bluechip Fund Direct Growth',
    sipAmount: 5000,
    frequency: 'Monthly',
    nextSipDate: '2026-07-10',
    investedAmount: 90000,
    currentValue: 112300,
  },
  {
    id: 'mf3',
    name: 'Quant Small Cap Fund Direct Growth',
    sipAmount: 5000,
    frequency: 'Monthly',
    nextSipDate: '2026-07-12',
    investedAmount: 50000,
    currentValue: 78200,
  },
];

const defaultGoals: FinancialGoal[] = [
  {
    id: 'g1',
    name: 'Emergency Fund',
    targetAmount: 300000,
    savedAmount: 150000,
    targetDate: '2026-12-31',
    linkedAssets: ['mf1'],
  },
  {
    id: 'g2',
    name: 'Down Payment for Flat',
    targetAmount: 1500000,
    savedAmount: 350000,
    targetDate: '2028-06-30',
    linkedAssets: ['mf2', 'RELIANCE', 'HDFCBANK'],
  },
  {
    id: 'g3',
    name: 'New Car',
    targetAmount: 800000,
    savedAmount: 78200,
    targetDate: '2027-12-31',
    linkedAssets: ['mf3'],
  },
];

const defaultCards: CreditCard[] = [
  {
    id: 'cc1',
    name: 'SBI SimplyCLICK Card',
    lastFour: '4321',
    totalLimit: 100000,
    availableLimit: 91500,
    statementDue: 8500,
    minDue: 425,
    dueDate: '2026-07-05',
    status: 'due',
  },
  {
    id: 'cc2',
    name: 'HDFC Millennia Card',
    lastFour: '1234',
    totalLimit: 200000,
    availableLimit: 200000,
    statementDue: 0,
    minDue: 0,
    dueDate: '',
    status: 'paid',
  },
];

export const getStorageData = async <T>(key: string, defaultValue: T): Promise<T> => {
  try {
    const jsonValue = await AsyncStorage.getItem(key);
    return jsonValue != null ? JSON.parse(jsonValue) : defaultValue;
  } catch (e) {
    console.error(`Error reading ${key} from storage:`, e);
    return defaultValue;
  }
};

export const setStorageData = async <T>(key: string, value: T): Promise<void> => {
  try {
    const jsonValue = JSON.stringify(value);
    await AsyncStorage.setItem(key, jsonValue);
  } catch (e) {
    console.error(`Error writing ${key} to storage:`, e);
  }
};

export const clearAllData = async (): Promise<void> => {
  try {
    await AsyncStorage.clear();
  } catch (e) {
    console.error('Error clearing storage:', e);
  }
};

export const FinanceStorage = {
  // Profile
  getProfile: () => getStorageData<UserProfile>(STORAGE_KEYS.PROFILE, defaultProfile),
  saveProfile: (profile: UserProfile) => setStorageData(STORAGE_KEYS.PROFILE, profile),

  // Recurring Bills
  getRecurringBills: () => getStorageData<RecurringBill[]>(STORAGE_KEYS.RECURRING, defaultRecurring),
  saveRecurringBills: (bills: RecurringBill[]) => setStorageData(STORAGE_KEYS.RECURRING, bills),
  addRecurringBill: async (bill: Omit<RecurringBill, 'id'>) => {
    const bills = await FinanceStorage.getRecurringBills();
    const newBill = { ...bill, id: Date.now().toString() };
    bills.push(newBill);
    await FinanceStorage.saveRecurringBills(bills);
    return newBill;
  },
  updateRecurringBill: async (bill: RecurringBill) => {
    const bills = await FinanceStorage.getRecurringBills();
    const updated = bills.map((b) => (b.id === bill.id ? bill : b));
    await FinanceStorage.saveRecurringBills(updated);
  },
  deleteRecurringBill: async (id: string) => {
    const bills = await FinanceStorage.getRecurringBills();
    const filtered = bills.filter((b) => b.id !== id);
    await FinanceStorage.saveRecurringBills(filtered);
  },

  // Dismissed Recurring Lists (list of strings in format 'YYYY-MM_id')
  getDismissedRecurring: () => getStorageData<string[]>(STORAGE_KEYS.DISMISSED_RECURRING, []),
  saveDismissedRecurring: (list: string[]) => setStorageData(STORAGE_KEYS.DISMISSED_RECURRING, list),
  dismissRecurring: async (monthStr: string, templateId: string) => {
    const list = await FinanceStorage.getDismissedRecurring();
    const item = `${monthStr}_${templateId}`;
    if (!list.includes(item)) {
      list.push(item);
      await FinanceStorage.saveDismissedRecurring(list);
    }
  },

  // Transactions
  getTransactions: () => getStorageData<Transaction[]>(STORAGE_KEYS.TRANSACTIONS, defaultTransactions),
  saveTransactions: (txs: Transaction[]) => setStorageData<Transaction[]>(STORAGE_KEYS.TRANSACTIONS, txs),
  addTransaction: async (tx: Omit<Transaction, 'id'>) => {
    const txs = await FinanceStorage.getTransactions();
    const newTx: Transaction = {
      ...tx,
      id: Math.random().toString(36).substring(2, 9),
    };
    txs.unshift(newTx); // add to top
    await FinanceStorage.saveTransactions(txs);

    // Update matching budget
    if (tx.type === 'debit') {
      const budgets = await FinanceStorage.getBudgets();
      const updatedBudgets = budgets.map((b) => {
        if (b.category.toLowerCase() === tx.category.toLowerCase()) {
          return { ...b, spent: b.spent + tx.amount };
        }
        return b;
      });
      await FinanceStorage.saveBudgets(updatedBudgets);

      // Decrease CC limit if transaction account matches a card ending
      const cards = await FinanceStorage.getCards();
      const lastFourMatch = tx.account.match(/ending\s*(\d{4})/i) || tx.account.match(/card\s*(\d{4})/i) || tx.account.match(/\b(\d{4})\b/);
      if (lastFourMatch) {
        const lastFour = lastFourMatch[1];
        const updatedCards = cards.map((c) => {
          if (c.lastFour === lastFour) {
            return {
              ...c,
              availableLimit: Math.max(c.availableLimit - tx.amount, 0),
            };
          }
          return c;
        });
        await FinanceStorage.saveCards(updatedCards);
      }
    }
    return newTx;
  },

  // Budgets
  getBudgets: () => getStorageData<Budget[]>(STORAGE_KEYS.BUDGETS, defaultBudgets),
  saveBudgets: (budgets: Budget[]) => setStorageData<Budget[]>(STORAGE_KEYS.BUDGETS, budgets),

  // Stocks
  getStocks: () => getStorageData<StockHolding[]>(STORAGE_KEYS.STOCKS, defaultStocks),
  saveStocks: (stocks: StockHolding[]) => setStorageData<StockHolding[]>(STORAGE_KEYS.STOCKS, stocks),

  // Mutual Funds
  getFunds: () => getStorageData<MutualFundSIP[]>(STORAGE_KEYS.FUNDS, defaultFunds),
  saveFunds: (funds: MutualFundSIP[]) => setStorageData<MutualFundSIP[]>(STORAGE_KEYS.FUNDS, funds),

  // Goals
  getGoals: () => getStorageData<FinancialGoal[]>(STORAGE_KEYS.GOALS, defaultGoals),
  saveGoals: (goals: FinancialGoal[]) => setStorageData<FinancialGoal[]>(STORAGE_KEYS.GOALS, goals),
  updateGoalSaving: async (goalId: string, amount: number) => {
    const goals = await FinanceStorage.getGoals();
    const updatedGoals = goals.map((g) => {
      if (g.id === goalId) {
        return { ...g, savedAmount: g.savedAmount + amount };
      }
      return g;
    });
    await FinanceStorage.saveGoals(updatedGoals);
  },

  // Credit Cards
  getCards: () => getStorageData<CreditCard[]>(STORAGE_KEYS.CARDS, defaultCards),
  saveCards: (cards: CreditCard[]) => setStorageData<CreditCard[]>(STORAGE_KEYS.CARDS, cards),
  payCardBill: async (cardId: string) => {
    const cards = await FinanceStorage.getCards();
    let paidAmount = 0;
    let cardName = '';
    const updatedCards = cards.map((c) => {
      if (c.id === cardId) {
        paidAmount = c.statementDue;
        cardName = c.name;
        return {
          ...c,
          availableLimit: Math.min(c.availableLimit + c.statementDue, c.totalLimit),
          statementDue: 0,
          minDue: 0,
          status: 'paid' as const,
        };
      }
      return c;
    });
    await FinanceStorage.saveCards(updatedCards);

    // Record as transaction from bank account
    if (paidAmount > 0) {
      await FinanceStorage.addTransaction({
        amount: paidAmount,
        merchant: `Credit Card Bill Payment (${cardName})`,
        type: 'debit',
        category: 'Utilities',
        account: 'HDFC A/c 1234',
        date: new Date().toISOString().split('T')[0],
        isSubscription: false,
      });
    }
  },

  // Clear to fresh slate
  clearToFreshSlate: async () => {
    await AsyncStorage.clear();
    const freshProfile: UserProfile = {
      name: 'User',
      monthlyIncome: 120000, // default placeholder
      city: 'Bangalore',
      taxRegime: 'new',
      geminiApiKey: '',
    };
    const freshBudgets: Budget[] = [
      { category: 'Food', limit: 15000, spent: 0 },
      { category: 'Leisure', limit: 15000, spent: 0 },
      { category: 'Utilities', limit: 8000, spent: 0 },
      { category: 'Shopping', limit: 12000, spent: 0 },
      { category: 'Investment', limit: 30000, spent: 0 },
    ];
    await FinanceStorage.saveProfile(freshProfile);
    await FinanceStorage.saveTransactions([]);
    await FinanceStorage.saveBudgets(freshBudgets);
    await FinanceStorage.saveStocks([]);
    await FinanceStorage.saveFunds([]);
    await FinanceStorage.saveGoals([]);
    await FinanceStorage.saveCards([]);
    await FinanceStorage.saveRecurringBills([]);
    await FinanceStorage.saveDismissedRecurring([]);
  },

  // Reset to default
  resetData: async () => {
    await AsyncStorage.clear();
    await FinanceStorage.saveProfile(defaultProfile);
    await FinanceStorage.saveTransactions(defaultTransactions);
    await FinanceStorage.saveBudgets(defaultBudgets);
    await FinanceStorage.saveStocks(defaultStocks);
    await FinanceStorage.saveFunds(defaultFunds);
    await FinanceStorage.saveGoals(defaultGoals);
    await FinanceStorage.saveCards(defaultCards);
    await FinanceStorage.saveRecurringBills(defaultRecurring);
    await FinanceStorage.saveDismissedRecurring([]);
  },
};
