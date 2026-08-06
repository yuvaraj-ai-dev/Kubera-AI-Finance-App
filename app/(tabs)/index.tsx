import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Dimensions,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { useNavigation } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FinanceStorage, UserProfile, Transaction, StockHolding, MutualFundSIP, FinancialGoal, Budget, CreditCard, RecurringBill } from '@/lib/storage';
import { parseSMS } from '@/lib/smsParser';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

const { width } = Dimensions.get('window');

export default function DashboardScreen() {
  const colorScheme = useColorScheme();
  const themeColors = Colors[colorScheme];

  // State
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [stocks, setStocks] = useState<StockHolding[]>([]);
  const [funds, setFunds] = useState<MutualFundSIP[]>([]);
  const [goals, setGoals] = useState<FinancialGoal[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [cards, setCards] = useState<CreditCard[]>([]);
  const [alertsCount, setAlertsCount] = useState(0);
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}`;
  }); // Default to current calendar month
  const [recurringBills, setRecurringBills] = useState<RecurringBill[]>([]);
  const [dismissedRecurring, setDismissedRecurring] = useState<string[]>([]);

  const generateMonths = () => {
    const list = [];
    const baseDate = new Date(); // Dynamic base date using current system calendar time
    for (let i = 0; i < 6; i++) {
      const d = new Date(baseDate.getFullYear(), baseDate.getMonth() - i, 1);
      const val = d.toISOString().substring(0, 7); // "YYYY-MM"
      const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      list.push({ val, label });
    }
    return list.reverse(); // Order chronologically so today is on the far right
  };

  const monthsList = generateMonths();

  // Market Tickers (Mock Live Ticks)
  const [nifty, setNifty] = useState(23520.45);
  const [niftyChange, setNiftyChange] = useState(128.5);
  const [sensex, setSensex] = useState(77345.90);
  const [sensexChange, setSensexChange] = useState(412.3);

  const navigation = useNavigation();

  const checkClipboard = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text || text.trim().length < 10) return;

      const processed = await AsyncStorage.getItem('cfo_processed_clipboard');
      const processedList: string[] = processed ? JSON.parse(processed) : [];
      if (processedList.includes(text.trim())) return;

      const parsed = parseSMS(text);
      if (!parsed) return;

      Alert.alert(
        'Transaction SMS Detected',
        `We detected a transaction/statement on your clipboard:\n\n• Amount: ₹${parsed.amount.toLocaleString('en-IN')}\n• Merchant: ${parsed.merchant}\n• Source: ${parsed.account}\n\nWould you like to record this in your ledger?`,
        [
          {
            text: 'Ignore',
            onPress: async () => {
              processedList.push(text.trim());
              await AsyncStorage.setItem('cfo_processed_clipboard', JSON.stringify(processedList));
            },
            style: 'cancel',
          },
          {
            text: 'Add to Ledger',
            onPress: async () => {
              processedList.push(text.trim());
              await AsyncStorage.setItem('cfo_processed_clipboard', JSON.stringify(processedList));

              await FinanceStorage.addTransaction({
                amount: parsed.amount,
                merchant: parsed.merchant,
                type: parsed.type,
                category: parsed.category,
                account: parsed.account,
                date: parsed.date,
                isSubscription: parsed.isSubscription,
                smsContent: parsed.rawText,
              });

              if (parsed.isStatementAlert && parsed.cardLastFour) {
                const cards = await FinanceStorage.getCards();
                const updatedCards = cards.map((c) => {
                  if (c.lastFour === parsed.cardLastFour) {
                    return {
                      ...c,
                      statementDue: parsed.amount,
                      minDue: parsed.minDue || Math.round(parsed.amount * 0.05),
                      dueDate: parsed.dueDate || new Date().toISOString().split('T')[0],
                      status: 'due' as const,
                    };
                  }
                  return c;
                });
                await FinanceStorage.saveCards(updatedCards);
              }

              Alert.alert('Success', 'Transaction recorded!');
              loadData();
            },
          },
        ]
      );
    } catch (e) {
      console.error('Clipboard check error:', e);
    }
  };

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      checkClipboard();
      loadData(false); // Silent reload on focus
    });
    return unsubscribe;
  }, [navigation]);

  // Load Data
  const loadData = async (showSpinner = false) => {
    try {
      if (showSpinner) setLoading(true);
      const prof = await FinanceStorage.getProfile();
      const txs = await FinanceStorage.getTransactions();
      const stks = await FinanceStorage.getStocks();
      const fnds = await FinanceStorage.getFunds();
      const gls = await FinanceStorage.getGoals();
      const bdg = await FinanceStorage.getBudgets();
      const crds = await FinanceStorage.getCards();

      setProfile(prof);
      setTransactions(txs);
      setStocks(stks);
      setFunds(fnds);
      setGoals(gls);
      setBudgets(bdg);
      setCards(crds);

      const storedAlerts = await AsyncStorage.getItem('kubera_metals_alerts');
      const count = storedAlerts ? JSON.parse(storedAlerts).length : 0;
      setAlertsCount(count);

      const recs = await FinanceStorage.getRecurringBills();
      const dis = await FinanceStorage.getDismissedRecurring();
      setRecurringBills(recs);
      setDismissedRecurring(dis);
    } catch (e) {
      console.error(e);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true); // Show spinner only on initial mount
    
    // Simulate live index ticks
    const interval = setInterval(() => {
      setNifty((prev) => {
        const change = (Math.random() - 0.48) * 12; // slight upward bias
        setNiftyChange((c) => c + change);
        return prev + change;
      });
      setSensex((prev) => {
        const change = (Math.random() - 0.48) * 38;
        setSensexChange((c) => c + change);
        return prev + change;
      });
    }, 4000);

    return () => clearInterval(interval);
  }, []);

  // Calculate Net Worth & Metrics (Rolling Net Worth up to selectedMonth, but savings rates & budgets for selectedMonth)
  const calculateMetrics = () => {
    if (loading || !profile) return { netWorth: 0, totalAssets: 0, liabilities: 0, healthScore: 0, monthlySavingsRate: 0 };

    // 1. Cumulative Rolling Net Worth calculations up to selectedMonth-31
    const upToSelectedMonthTxs = transactions.filter((t) => {
      return t.date <= `${selectedMonth}-31`;
    });

    const totalCredits = upToSelectedMonthTxs
      .filter((t) => t.type === 'credit')
      .reduce((acc, t) => acc + t.amount, 0);

    const totalDebits = upToSelectedMonthTxs
      .filter((t) => t.type === 'debit')
      .reduce((acc, t) => acc + t.amount, 0);

    const stocksVal = stocks.reduce((acc, s) => acc + s.quantity * s.ltp, 0);
    const fundsVal = funds.reduce((acc, f) => acc + f.currentValue, 0);
    // Base savings ledger balance starting at 3x monthly income
    const bankBalance = Math.max(0, (profile.monthlyIncome * 3) + totalCredits - totalDebits);
    const totalAssets = stocksVal + fundsVal + bankBalance;

    // Liabilities (from active credit card statement due balances)
    const liabilities = cards.reduce((acc, c) => acc + c.statementDue, 0);
    const netWorth = totalAssets - liabilities;

    // 2. Monthly Savings Rate (Strictly for the selectedMonth)
    const currentMonthTxs = transactions.filter((t) => t.date.startsWith(selectedMonth));
    const totalIncome = currentMonthTxs
      .filter((t) => t.type === 'credit')
      .reduce((acc, t) => acc + t.amount, 0) || profile.monthlyIncome;
    
    const totalSpent = currentMonthTxs
      .filter((t) => t.type === 'debit' && t.category !== 'Investment')
      .reduce((acc, t) => acc + t.amount, 0);

    const monthlySavingsRate = totalIncome > 0 ? ((totalIncome - totalSpent) / totalIncome) * 100 : 35;

    // Calculate Health Score (0 - 100)
    let score = 30; // base score

    // 1. Savings rate weight (Max 25 pts)
    if (monthlySavingsRate >= 40) score += 25;
    else if (monthlySavingsRate >= 25) score += 18;
    else if (monthlySavingsRate >= 10) score += 10;

    // 2. Emergency fund weight (Max 20 pts)
    const emergencyGoal = goals.find((g) => g.name === 'Emergency Fund');
    if (emergencyGoal) {
      const coverageRatio = emergencyGoal.savedAmount / emergencyGoal.targetAmount;
      score += Math.min(Math.round(coverageRatio * 20), 20);
    }

    // 3. Investment diversification & Bullion alert setups (Max 15 pts)
    if (goals.length > 0 && alertsCount > 0) score += 15;
    else if (goals.length > 0 || alertsCount > 0) score += 8;

    // 4. Budget compliance in the selected month (Max 10 pts)
    const complianceCount = budgets.length > 0 ? budgets.filter((b) => {
      const categorySpent = transactions
        .filter((t) => t.type === 'debit' && t.category === b.category && t.date.startsWith(selectedMonth))
        .reduce((acc, t) => acc + t.amount, 0);
      return categorySpent <= b.limit;
    }).length : 0;
    score += budgets.length > 0 ? Math.round((complianceCount / budgets.length) * 10) : 10;

    return {
      netWorth,
      totalAssets,
      liabilities,
      healthScore: Math.min(Math.max(score, 0), 100),
      monthlySavingsRate,
    };
  };

  const metrics = calculateMetrics();

  // Circular progress ring helper values
  const radius = 50;
  const strokeWidth = 10;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (metrics.healthScore / 100) * circumference;

  const handleRefreshDashboard = async () => {
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}`;
    setSelectedMonth(currentMonthStr);
    await loadData(true);
    Alert.alert('Refreshed', 'Dashboard reloaded & reset to current month.');
  };

  // Approve a recurring template bill and record it in ledger transactions
  const handleApproveBill = async (bill: RecurringBill) => {
    try {
      const dueDayStr = bill.dayOfMonth.toString().padStart(2, '0');
      const date = `${selectedMonth}-${dueDayStr}`;
      
      await FinanceStorage.addTransaction({
        amount: bill.amount,
        merchant: bill.name,
        type: 'debit',
        category: bill.category,
        account: bill.account,
        date: date,
        isSubscription: false,
      });

      Alert.alert('Approved', `"${bill.name}" has been recorded for ${selectedMonth}.`);
      await loadData();
    } catch (e) {
      console.error(e);
    }
  };

  // Skip / Dismiss a recurring bill template for this specific month
  const handleDismissBill = async (billId: string) => {
    try {
      await FinanceStorage.dismissRecurring(selectedMonth, billId);
      Alert.alert('Dismissed', 'Bill pending indicator skipped for this month.');
      await loadData();
    } catch (e) {
      console.error(e);
    }
  };

  // Pay Credit Card Bill Action
  const handlePayCardBill = (cardId: string, name: string) => {
    Alert.alert(
      'Pay Bill',
      `Record ₹${cards.find(c => c.id === cardId)?.statementDue.toLocaleString('en-IN')} payment for ${name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Pay',
          onPress: async () => {
            await FinanceStorage.payCardBill(cardId);
            loadData();
            Alert.alert('Payment Recorded', `${name} bill marked as paid. Bank balance adjusted.`);
          }
        }
      ]
    );
  };

  const getHealthScoreColor = (score: number) => {
    if (score >= 80) return themeColors.primary; // Green
    if (score >= 60) return themeColors.secondary; // Gold
    return themeColors.danger; // Red
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: themeColors.background }]}>
        <ActivityIndicator size="large" color={themeColors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.background }]}>
      <StatusBar barStyle={colorScheme === 'dark' ? 'light-content' : 'dark-content'} />
      
      {/* Mini Tickers */}
      <View style={[styles.tickerRow, { backgroundColor: themeColors.surface, borderBottomColor: themeColors.border }]}>
        <View style={styles.tickerItem}>
          <Text style={[styles.tickerLabel, { color: themeColors.textSecondary }]}>NIFTY 50</Text>
          <Text style={[styles.tickerVal, { color: themeColors.text }]}>{nifty.toFixed(2)}</Text>
          <Text style={[styles.tickerChange, { color: niftyChange >= 0 ? themeColors.primary : themeColors.danger }]}>
            {niftyChange >= 0 ? '+' : ''}{niftyChange.toFixed(2)} ({((niftyChange / nifty) * 100).toFixed(2)}%)
          </Text>
        </View>
        <View style={[styles.tickerSeparator, { backgroundColor: themeColors.border }]} />
        <View style={styles.tickerItem}>
          <Text style={[styles.tickerLabel, { color: themeColors.textSecondary }]}>SENSEX</Text>
          <Text style={[styles.tickerVal, { color: themeColors.text }]}>{sensex.toFixed(2)}</Text>
          <Text style={[styles.tickerChange, { color: sensexChange >= 0 ? themeColors.primary : themeColors.danger }]}>
            {sensexChange >= 0 ? '+' : ''}{sensexChange.toFixed(2)} ({((sensexChange / sensex) * 100).toFixed(2)}%)
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        
        {/* Welcome Section */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.welcomeSubText, { color: themeColors.textSecondary }]}>Namaste,</Text>
            <Text style={[styles.welcomeText, { color: themeColors.text }]}>{profile?.name}</Text>
          </View>
          <TouchableOpacity onPress={handleRefreshDashboard} style={[styles.iconBtn, { backgroundColor: themeColors.surfaceLight }]}>
            <Ionicons name="refresh-outline" size={20} color={themeColors.text} />
          </TouchableOpacity>
        </View>

        {/* Month Selector Tabs */}
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          style={styles.monthScroll}
          contentContainerStyle={styles.monthScrollContent}
        >
          {monthsList.map((m) => {
            const isActive = selectedMonth === m.val;
            return (
              <TouchableOpacity
                key={m.val}
                onPress={() => setSelectedMonth(m.val)}
                style={[
                  styles.monthTab,
                  { backgroundColor: isActive ? themeColors.primary : themeColors.surface, borderColor: themeColors.border }
                ]}
              >
                <Text style={[styles.monthTabText, { color: isActive ? '#fff' : themeColors.textSecondary }]}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Monthly Budget vs Spends Hero Glass Card */}
        {(() => {
          const monthlySpent = transactions
            .filter((t) => t.type === 'debit' && t.date.startsWith(selectedMonth))
            .reduce((acc, t) => acc + t.amount, 0);

          const monthlyBudgetLimit = budgets.reduce((acc, b) => acc + b.limit, 0) || (profile ? profile.monthlyIncome * 0.8 : 80000);
          
          return (
            <View style={[styles.glassCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={[styles.cardLabel, { color: themeColors.textSecondary }]}>Total Spent ({selectedMonth})</Text>
                  <Text style={[styles.netWorthText, { color: themeColors.text }]}>
                    ₹{monthlySpent.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </Text>
                  <Text style={[styles.cardSubLabelText, { color: themeColors.textSecondary, marginTop: 4 }]}>
                    Monthly Budget: ₹{monthlyBudgetLimit.toLocaleString('en-IN')}
                  </Text>
                  
                  {/* Over/Under budget pill */}
                  <View style={[
                    styles.budgetStatusPill, 
                    { backgroundColor: monthlySpent > monthlyBudgetLimit ? '#ef444420' : '#10b98120', marginTop: 10 }
                  ]}>
                    <Ionicons 
                      name={monthlySpent > monthlyBudgetLimit ? "alert-circle-outline" : "checkmark-circle-outline"} 
                      size={14} 
                      color={monthlySpent > monthlyBudgetLimit ? themeColors.danger : themeColors.primary} 
                      style={{ marginRight: 4 }}
                    />
                    <Text style={[
                      styles.budgetStatusText, 
                      { color: monthlySpent > monthlyBudgetLimit ? themeColors.danger : themeColors.primary }
                    ]}>
                      {monthlySpent > monthlyBudgetLimit 
                        ? `Exceeded by ₹${(monthlySpent - monthlyBudgetLimit).toLocaleString('en-IN')}` 
                        : `₹${(monthlyBudgetLimit - monthlySpent).toLocaleString('en-IN')} Remaining`
                      }
                    </Text>
                  </View>
                </View>
                
                {/* Health Score Ring */}
                <View style={styles.healthRingContainer}>
                  <Svg width="100" height="100" viewBox="0 0 120 120">
                    <Circle
                      cx="60"
                      cy="60"
                      r={radius}
                      fill="transparent"
                      stroke={colorScheme === 'dark' ? '#1a2233' : '#e2e8f0'}
                      strokeWidth={strokeWidth}
                    />
                    <Circle
                      cx="60"
                      cy="60"
                      r={radius}
                      fill="transparent"
                      stroke={getHealthScoreColor(metrics.healthScore)}
                      strokeWidth={strokeWidth}
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                      transform="rotate(-90 60 60)"
                    />
                  </Svg>
                  <View style={styles.healthScoreTextOverlay}>
                    <Text style={[styles.healthScoreVal, { color: themeColors.text }]}>{metrics.healthScore}</Text>
                    <Text style={[styles.healthScoreLabel, { color: themeColors.textSecondary }]}>Health</Text>
                  </View>
                </View>
              </View>
            </View>
          );
        })()}

        {/* CFO Proactive Recommendations */}
        <View style={[styles.cfoIntelCard, { backgroundColor: '#10b98115', borderColor: '#10b98130' }]}>
          <View style={styles.cfoHeader}>
            <Ionicons name="sparkles" size={18} color={themeColors.primary} />
            <Text style={[styles.cfoTitle, { color: themeColors.primary }]}>PERSONAL CFO INSIGHTS</Text>
          </View>
          <Text style={[styles.cfoDescription, { color: themeColors.text }]}>
            {metrics.liabilities > 0 
              ? `Alert: SBI Card due date is 5th July. Pay full ₹${metrics.liabilities.toLocaleString('en-IN')} due balance to avoid high interest costs!` 
              : "Your financial health is excellent! Consider transferring ₹45,000 from low-interest savings into your Parag Parikh SIP to align with your goals."}
          </Text>
        </View>

        {/* Recurring Fixed Bills Pending Approval */}
        {(() => {
          const pendingBills = recurringBills.filter((bill) => {
            const isAlreadyAdded = transactions.some(
              (t) => t.merchant === bill.name && t.date.startsWith(selectedMonth)
            );
            const isDismissed = dismissedRecurring.includes(`${selectedMonth}_${bill.id}`);
            return !isAlreadyAdded && !isDismissed;
          });

          if (pendingBills.length === 0) return null;

          return (
            <View style={{ marginBottom: 16 }}>
              <Text style={[styles.sectionTitle, { color: themeColors.text }]}>
                Pending Approvals ({pendingBills.length})
              </Text>
              <View style={[styles.card, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
                <Text style={{ fontSize: 11, color: themeColors.textSecondary, marginBottom: 8, fontStyle: 'italic' }}>
                  Verify and record your fixed monthly expenses:
                </Text>
                {pendingBills.map((bill, idx) => (
                  <View 
                    key={bill.id} 
                    style={[
                      styles.pendingBillRow, 
                      idx < pendingBills.length - 1 && { borderBottomColor: themeColors.border, borderBottomWidth: 0.5 }
                    ]}
                  >
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={[styles.pendingBillName, { color: themeColors.text }]} numberOfLines={1}>
                        {bill.name}
                      </Text>
                      <Text style={[styles.pendingBillMeta, { color: themeColors.textSecondary }]}>
                        Due on {bill.dayOfMonth}th • {bill.category} • {bill.account}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={[styles.pendingBillAmount, { color: themeColors.text, marginRight: 10 }]}>
                        ₹{bill.amount.toLocaleString('en-IN')}
                      </Text>
                      <TouchableOpacity 
                        onPress={() => handleDismissBill(bill.id)} 
                        style={[styles.actionIconBtn, { backgroundColor: '#ef444415', marginRight: 6 }]}
                      >
                        <Ionicons name="close" size={16} color="#ef4444" />
                      </TouchableOpacity>
                      <TouchableOpacity 
                        onPress={() => handleApproveBill(bill)} 
                        style={[styles.actionIconBtn, { backgroundColor: '#10b98115' }]}
                      >
                        <Ionicons name="checkmark" size={16} color="#10b981" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          );
        })()}

        {/* Credit Card Bills Section */}
        <Text style={[styles.sectionTitle, { color: themeColors.text }]}>Credit Card Bills & Limits</Text>
        <View style={styles.cardsRow}>
          {cards.map((c) => {
            const limitPct = Math.min((c.availableLimit / c.totalLimit) * 100, 100);
            return (
              <View key={c.id} style={[styles.ccCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
                <View style={styles.ccHeader}>
                  <View>
                    <Text style={[styles.ccName, { color: themeColors.text }]}>{c.name}</Text>
                    <Text style={[styles.ccLastFour, { color: themeColors.textSecondary }]}>Ending in *{c.lastFour}</Text>
                  </View>
                  <Ionicons name="card" size={24} color={c.status === 'due' ? themeColors.secondary : themeColors.textSecondary} />
                </View>

                {c.statementDue > 0 ? (
                  <View style={styles.dueDetails}>
                    <View style={styles.dueAmountCol}>
                      <Text style={[styles.dueLabel, { color: themeColors.textSecondary }]}>Due Amount</Text>
                      <Text style={[styles.dueAmountVal, { color: themeColors.danger }]}>₹{c.statementDue.toLocaleString('en-IN')}</Text>
                      <Text style={[styles.dueDateVal, { color: themeColors.textSecondary }]}>Due by: {c.dueDate}</Text>
                    </View>
                    <TouchableOpacity 
                      onPress={() => handlePayCardBill(c.id, c.name)} 
                      style={[styles.payBtn, { backgroundColor: themeColors.primary }]}
                    >
                      <Text style={styles.payBtnText}>Pay Bill</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.dueDetails}>
                    <View style={styles.dueAmountCol}>
                      <Text style={[styles.dueLabel, { color: themeColors.primary, fontWeight: '700' }]}>✓ Bill Fully Paid</Text>
                      <Text style={[styles.dueAmountVal, { color: themeColors.text, fontSize: 13, marginTop: 4 }]}>No Outstanding Dues</Text>
                    </View>
                  </View>
                )}

                <View style={styles.limitContainer}>
                  <View style={styles.limitLabelRow}>
                    <Text style={[styles.limitLabel, { color: themeColors.textSecondary }]}>Available Limit</Text>
                    <Text style={[styles.limitValue, { color: themeColors.text }]}>
                      ₹{c.availableLimit.toLocaleString('en-IN')} / ₹{c.totalLimit.toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <View style={[styles.ccLimitBarBg, { backgroundColor: colorScheme === 'dark' ? '#1f293d' : '#e2e8f0' }]}>
                    <View style={[styles.ccLimitBarFill, { width: `${limitPct}%`, backgroundColor: themeColors.primary }]} />
                  </View>
                </View>
              </View>
            );
          })}
        </View>

        {/* Quick Budget Overview */}
        <Text style={[styles.sectionTitle, { color: themeColors.text }]}>Monthly Budgets</Text>
        <View style={[styles.card, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
          {budgets.length === 0 ? (
            <Text style={[styles.emptyText, { color: themeColors.textSecondary, textAlign: 'center', paddingVertical: 20 }]}>
              No budgets configured.
            </Text>
          ) : (
            budgets.map((b, idx) => {
              const categorySpent = transactions
                .filter((t) => t.type === 'debit' && t.category === b.category && t.date.startsWith(selectedMonth))
                .reduce((acc, t) => acc + t.amount, 0);

              const pct = Math.min((categorySpent / b.limit) * 100, 100);
              return (
                <View key={b.category} style={[styles.budgetRowItem, idx < budgets.length - 1 && { borderBottomColor: themeColors.border, borderBottomWidth: 1 }]}>
                  <View style={styles.budgetRowMeta}>
                    <Text style={[styles.budgetCategoryName, { color: themeColors.text }]}>{b.category}</Text>
                    <Text style={[styles.budgetSpentText, { color: themeColors.textSecondary }]}>
                      ₹{categorySpent.toLocaleString('en-IN')} / ₹{b.limit.toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <View style={[styles.progressBarBg, { backgroundColor: colorScheme === 'dark' ? '#1f293d' : '#e2e8f0' }]}>
                    <View 
                      style={[
                        styles.progressBarFill, 
                        { 
                          width: `${pct}%`, 
                          backgroundColor: pct >= 90 ? themeColors.danger : pct >= 70 ? themeColors.secondary : themeColors.primary 
                        }
                      ]} 
                    />
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* Recent Transactions Feed */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: themeColors.text }]}>Recent Transactions ({selectedMonth})</Text>
        </View>
        <View style={[styles.card, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
          {transactions.filter((t) => t.date.startsWith(selectedMonth)).length === 0 ? (
            <Text style={[styles.emptyText, { color: themeColors.textSecondary, textAlign: 'center', paddingVertical: 20 }]}>
              No transactions recorded in this month.
            </Text>
          ) : (
            transactions.filter((t) => t.date.startsWith(selectedMonth)).slice(0, 4).map((t, idx, filteredList) => (
              <View key={t.id} style={[styles.txItem, idx < filteredList.length - 1 && { borderBottomColor: themeColors.border, borderBottomWidth: 1 }]}>
                <View style={styles.txIconContainer}>
                  <Ionicons 
                    name={t.type === 'credit' ? 'arrow-down-outline' : 'arrow-up-outline'} 
                    size={18} 
                    color={t.type === 'credit' ? themeColors.primary : themeColors.textSecondary} 
                  />
                </View>
                <View style={styles.txDetails}>
                  <Text style={[styles.txMerchant, { color: themeColors.text }]} numberOfLines={1}>{t.merchant}</Text>
                  <Text style={[styles.txMeta, { color: themeColors.textSecondary }]}>{t.account} • {t.date}</Text>
                </View>
                <Text 
                  style={[
                    styles.txAmount, 
                    { color: t.type === 'credit' ? themeColors.primary : themeColors.text }
                  ]}
                >
                  {t.type === 'credit' ? '+' : '-'} ₹{t.amount.toLocaleString('en-IN')}
                </Text>
              </View>
            ))
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  tickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tickerItem: {
    flex: 1,
    paddingLeft: 16,
  },
  tickerLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  tickerVal: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  tickerChange: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  tickerSeparator: {
    width: 1,
    height: '70%',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    marginTop: 10,
  },
  monthScroll: {
    marginBottom: 16,
    flexDirection: 'row',
  },
  monthScrollContent: {
    paddingHorizontal: 2,
  },
  monthTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
    borderWidth: 0.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTabText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyText: {
    fontSize: 12,
    fontStyle: 'italic',
    paddingVertical: 20,
  },
  budgetStatusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  budgetStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardSubLabelText: {
    fontSize: 12,
    fontWeight: '500',
  },
  pendingBillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  pendingBillName: {
    fontSize: 13,
    fontWeight: '700',
  },
  pendingBillMeta: {
    fontSize: 10,
    marginTop: 2,
  },
  pendingBillAmount: {
    fontSize: 13,
    fontWeight: '700',
  },
  actionIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeSubText: {
    fontSize: 14,
    fontWeight: '500',
  },
  welcomeText: {
    fontSize: 22,
    fontWeight: '700',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  glassCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  netWorthText: {
    fontSize: 28,
    fontWeight: '800',
    marginTop: 6,
    letterSpacing: -0.5,
  },
  assetsDues: {
    marginTop: 12,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 3,
  },
  bulletText: {
    fontSize: 12,
    fontWeight: '500',
    marginLeft: 6,
  },
  healthRingContainer: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  healthScoreTextOverlay: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  healthScoreVal: {
    fontSize: 22,
    fontWeight: '800',
  },
  healthScoreLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  cfoIntelCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    marginBottom: 24,
  },
  cfoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  cfoTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginLeft: 6,
  },
  cfoDescription: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
    marginTop: 4,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    marginTop: 12,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  cardsRow: {
    marginBottom: 20,
  },
  ccCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  ccHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  ccName: {
    fontSize: 14,
    fontWeight: '700',
  },
  ccLastFour: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  dueDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    backgroundColor: 'rgba(148, 163, 184, 0.05)',
    padding: 10,
    borderRadius: 8,
  },
  dueAmountCol: {
    flex: 1,
  },
  dueLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  dueAmountVal: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  dueDateVal: {
    fontSize: 9,
    fontWeight: '500',
    marginTop: 2,
  },
  payBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  payBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12,
  },
  limitContainer: {
    marginTop: 4,
  },
  limitLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  limitLabel: {
    fontSize: 10,
    fontWeight: '500',
  },
  limitValue: {
    fontSize: 11,
    fontWeight: '600',
  },
  ccLimitBarBg: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  ccLimitBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  budgetRowItem: {
    paddingVertical: 12,
  },
  budgetRowMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  budgetCategoryName: {
    fontSize: 14,
    fontWeight: '600',
  },
  budgetSpentText: {
    fontSize: 12,
    fontWeight: '500',
  },
  progressBarBg: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  txItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  txIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(148, 163, 184, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  txDetails: {
    flex: 1,
  },
  txMerchant: {
    fontSize: 14,
    fontWeight: '600',
  },
  txMeta: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '700',
  },
});
