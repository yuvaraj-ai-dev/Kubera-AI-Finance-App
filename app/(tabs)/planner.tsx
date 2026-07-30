import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { FinanceStorage, FinancialGoal, UserProfile } from '@/lib/storage';
import { compareRegimes, ComparisonResult, TaxInputs } from '@/lib/taxRules';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

export default function PlannerScreen() {
  const colorScheme = useColorScheme();
  const themeColors = Colors[colorScheme];
  const navigation = useNavigation();

  // State
  const [loading, setLoading] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<'goals' | 'tax'>('goals');
  const [goals, setGoals] = useState<FinancialGoal[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Tax Inputs (state)
  const [grossSalary, setGrossSalary] = useState('1440000'); // Default ₹14.4 LPA
  const [sec80C, setSec80C] = useState('150000'); // Capped at 1.5L
  const [sec80D, setSec80D] = useState('25000'); // Capped at 75k
  const [nps, setNps] = useState('50000'); // Capped at 50k
  const [homeLoan, setHomeLoan] = useState('0'); // Capped at 2L
  const [hra, setHra] = useState('80000');

  // Load Data
  const loadData = async (showSpinner = false) => {
    try {
      if (showSpinner) setLoading(true);
      const gls = await FinanceStorage.getGoals();
      const prof = await FinanceStorage.getProfile();
      setGoals(gls);
      setProfile(prof);
      
      if (prof) {
        setGrossSalary(prof.monthlyIncome ? (prof.monthlyIncome * 12).toString() : '1440000');
        if (prof.taxRegime) {
          // prefill
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadData(false); // Silent reload on focus
    });
    return unsubscribe;
  }, [navigation]);

  // Compute Tax Comparison
  const getTaxComparison = (): ComparisonResult => {
    const inputs: TaxInputs = {
      grossSalary: parseFloat(grossSalary) || 0,
      section80C: parseFloat(sec80C) || 0,
      section80D: parseFloat(sec80D) || 0,
      nps80CCD: parseFloat(nps) || 0,
      homeLoanInterest: parseFloat(homeLoan) || 0,
      hraExemption: parseFloat(hra) || 0,
      otherDeductions: 0,
    };
    return compareRegimes(inputs);
  };

  const taxComparison = getTaxComparison();

  // Save tax regime setting
  const handleSaveTaxRegime = async (regime: 'old' | 'new') => {
    if (!profile) return;
    const updatedProfile = { ...profile, taxRegime: regime };
    setProfile(updatedProfile);
    await FinanceStorage.saveProfile(updatedProfile);
    Alert.alert('Tax Regime Updated', `Your default tax profile is updated to the ${regime.toUpperCase()} Tax Regime.`);
  };

  // Add/simulate goal contribution
  const handleGoalInvest = async (goalId: string, amount: number) => {
    await FinanceStorage.updateGoalSaving(goalId, amount);
    const updatedGoals = await FinanceStorage.getGoals();
    setGoals(updatedGoals);
    Alert.alert('Investment Mocked', `Added ₹${amount.toLocaleString('en-IN')} contribution to this goal.`);
  };

  // Calculate monthly SIP required to meet goal
  // A simple future value/compounding calculation
  // Monthly rate = r/12, Compounding months = n
  const calculateRequiredSip = (g: FinancialGoal) => {
    const target = g.targetAmount;
    const current = g.savedAmount;
    const remaining = target - current;
    if (remaining <= 0) return 0;

    const targetDate = new Date(g.targetDate);
    const today = new Date();
    const monthsLeft = Math.max(
      (targetDate.getFullYear() - today.getFullYear()) * 12 + (targetDate.getMonth() - today.getMonth()),
      1
    );

    // Assume 12% average annual compounding return (1% monthly)
    const monthlyRate = 0.12 / 12;
    // SIP required formula: Remaining = PMT * [((1+r)^n - 1) / r] * (1+r)
    const factor = ((Math.pow(1 + monthlyRate, monthsLeft) - 1) / monthlyRate) * (1 + monthlyRate);
    const requiredSip = remaining / factor;
    return Math.round(requiredSip);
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
      
      {/* Tab Switcher */}
      <View style={[styles.tabBar, { borderBottomColor: themeColors.border }]}>
        <TouchableOpacity
          style={[styles.tabItem, activeSubTab === 'goals' && { borderBottomColor: themeColors.primary, borderBottomWidth: 2 }]}
          onPress={() => setActiveSubTab('goals')}
        >
          <Text style={[styles.tabLabel, { color: activeSubTab === 'goals' ? themeColors.primary : themeColors.textSecondary }]}>
            Goal Planner
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabItem, activeSubTab === 'tax' && { borderBottomColor: themeColors.primary, borderBottomWidth: 2 }]}
          onPress={() => setActiveSubTab('tax')}
        >
          <Text style={[styles.tabLabel, { color: activeSubTab === 'tax' ? themeColors.primary : themeColors.textSecondary }]}>
            Tax Optimizer (India)
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {activeSubTab === 'goals' ? (
          <View>
            <Text style={[styles.sectionHeading, { color: themeColors.text }]}>Goal Progress & Projections</Text>
            
            {goals.map((g) => {
              const pct = Math.min((g.savedAmount / g.targetAmount) * 100, 100);
              const requiredSip = calculateRequiredSip(g);
              return (
                <View key={g.id} style={[styles.goalCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
                  <View style={styles.goalHeader}>
                    <Text style={[styles.goalName, { color: themeColors.text }]}>{g.name}</Text>
                    <Text style={[styles.goalTargetDate, { color: themeColors.textSecondary }]}>Target: {g.targetDate}</Text>
                  </View>
                  
                  <View style={styles.goalProgressInfo}>
                    <Text style={[styles.goalAmountText, { color: themeColors.text }]}>
                      ₹{g.savedAmount.toLocaleString('en-IN')} saved of ₹{g.targetAmount.toLocaleString('en-IN')}
                    </Text>
                    <Text style={[styles.goalPctText, { color: themeColors.primary }]}>{pct.toFixed(0)}%</Text>
                  </View>

                  <View style={[styles.progressBg, { backgroundColor: colorScheme === 'dark' ? '#1f293d' : '#e2e8f0' }]}>
                    <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: themeColors.primary }]} />
                  </View>

                  {requiredSip > 0 ? (
                    <View style={[styles.projectionBox, { backgroundColor: themeColors.surfaceLight }]}>
                      <Ionicons name="trending-up" size={14} color={themeColors.primary} />
                      <Text style={[styles.projectionText, { color: themeColors.textSecondary }]}>
                        Req. SIP: <Text style={{ color: themeColors.text, fontWeight: '700' }}>₹{requiredSip.toLocaleString('en-IN')}/mo</Text> at 12% CAGR to hit target on time.
                      </Text>
                    </View>
                  ) : (
                    <View style={[styles.projectionBox, { backgroundColor: '#10b98115' }]}>
                      <Ionicons name="checkmark-circle" size={14} color={themeColors.primary} />
                      <Text style={[styles.projectionText, { color: themeColors.primary, fontWeight: '700' }]}>
                        Goal Achieved! Outstanding job.
                      </Text>
                    </View>
                  )}

                  <View style={styles.goalActionRow}>
                    <TouchableOpacity
                      onPress={() => handleGoalInvest(g.id, 5000)}
                      style={[styles.goalActionBtn, { backgroundColor: themeColors.surfaceLight }]}
                    >
                      <Text style={[styles.goalActionBtnText, { color: themeColors.text }]}>Link +₹5k Mutual Fund</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleGoalInvest(g.id, 10000)}
                      style={[styles.goalActionBtn, { backgroundColor: themeColors.surfaceLight }]}
                    >
                      <Text style={[styles.goalActionBtnText, { color: themeColors.text }]}>Link +₹10k Stocks</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <View>
            {/* Recommendation Card */}
            <View 
              style={[
                styles.recCard, 
                { 
                  backgroundColor: taxComparison.recommendedRegime === 'new' ? '#10b98110' : '#f59e0b10',
                  borderColor: taxComparison.recommendedRegime === 'new' ? '#10b98130' : '#f59e0b30'
                }
              ]}
            >
              <View style={styles.recHeader}>
                <Ionicons 
                  name="shield-checkmark" 
                  size={20} 
                  color={taxComparison.recommendedRegime === 'new' ? themeColors.primary : themeColors.secondary} 
                />
                <Text 
                  style={[
                    styles.recTitle, 
                    { color: taxComparison.recommendedRegime === 'new' ? themeColors.primary : themeColors.secondary }
                  ]}
                >
                  RECOMMENDED REGIME: {taxComparison.recommendedRegime.toUpperCase()}
                </Text>
              </View>
              <Text style={[styles.recDesc, { color: themeColors.text }]}>
                Choosing the <Text style={{fontWeight:'700'}}>{taxComparison.recommendedRegime.toUpperCase()}</Text> regime saves you <Text style={{fontWeight:'700', color: themeColors.primary}}>₹{taxComparison.savings.toLocaleString('en-IN')}</Text> annually in income tax.
              </Text>
              
              <TouchableOpacity
                onPress={() => handleSaveTaxRegime(taxComparison.recommendedRegime)}
                style={[
                  styles.saveRegimeBtn, 
                  { backgroundColor: taxComparison.recommendedRegime === 'new' ? themeColors.primary : themeColors.secondary }
                ]}
              >
                <Text style={styles.saveRegimeBtnText}>Set as My Default Regime</Text>
              </TouchableOpacity>
            </View>

            {/* Inputs Panel */}
            <Text style={[styles.sectionHeading, { color: themeColors.text }]}>Deductions & Salary Details</Text>
            <View style={[styles.inputsCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
              <View style={styles.inputRow}>
                <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>Gross Annual Salary (₹)</Text>
                <TextInput
                  style={[styles.textInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                  keyboardType="numeric"
                  value={grossSalary}
                  onChangeText={setGrossSalary}
                />
              </View>
              <View style={styles.inputRow}>
                <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>HRA Exemption (₹)</Text>
                <TextInput
                  style={[styles.textInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                  keyboardType="numeric"
                  value={hra}
                  onChangeText={setHra}
                />
              </View>
              <View style={styles.inputRow}>
                <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>Sec 80C (ELSS, PPF) (₹)</Text>
                <TextInput
                  style={[styles.textInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                  keyboardType="numeric"
                  value={sec80C}
                  onChangeText={setSec80C}
                />
              </View>
              <View style={styles.inputRow}>
                <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>Sec 80D (Health Insurance) (₹)</Text>
                <TextInput
                  style={[styles.textInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                  keyboardType="numeric"
                  value={sec80D}
                  onChangeText={setSec80D}
                />
              </View>
              <View style={styles.inputRow}>
                <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>Sec 80CCD (Extra NPS) (₹)</Text>
                <TextInput
                  style={[styles.textInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                  keyboardType="numeric"
                  value={nps}
                  onChangeText={setNps}
                />
              </View>
              <View style={styles.inputRow}>
                <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>Home Loan Interest (Sec 24b) (₹)</Text>
                <TextInput
                  style={[styles.textInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                  keyboardType="numeric"
                  value={homeLoan}
                  onChangeText={setHomeLoan}
                />
              </View>
            </View>

            {/* Slabs Side-by-Side Comparison Table */}
            <Text style={[styles.sectionHeading, { color: themeColors.text }]}>Tax Calculation Breakdown</Text>
            <View style={[styles.tableCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
              {/* Header */}
              <View style={[styles.tableRow, { borderBottomColor: themeColors.border }]}>
                <Text style={[styles.th, { color: themeColors.textSecondary, flex: 1.5 }]}>Parameters</Text>
                <Text style={[styles.th, { color: themeColors.textSecondary, textAlign: 'right' }]}>Old Regime</Text>
                <Text style={[styles.th, { color: themeColors.textSecondary, textAlign: 'right' }]}>New Regime</Text>
              </View>
              {/* Gross */}
              <View style={[styles.tableRow, { borderBottomColor: themeColors.border }]}>
                <Text style={[styles.td, { color: themeColors.text, flex: 1.5 }]}>Gross Income</Text>
                <Text style={[styles.td, { color: themeColors.text, textAlign: 'right' }]}>₹{taxComparison.oldRegime.taxableIncome + taxComparison.oldRegime.totalDeductions + taxComparison.oldRegime.standardDeduction === 0 ? '0' : (parseFloat(grossSalary) || 0).toLocaleString('en-IN')}</Text>
                <Text style={[styles.td, { color: themeColors.text, textAlign: 'right' }]}>₹{taxComparison.newRegime.taxableIncome + taxComparison.newRegime.standardDeduction === 0 ? '0' : (parseFloat(grossSalary) || 0).toLocaleString('en-IN')}</Text>
              </View>
              {/* Deductions */}
              <View style={[styles.tableRow, { borderBottomColor: themeColors.border }]}>
                <Text style={[styles.td, { color: themeColors.text, flex: 1.5 }]}>Standard Deduction</Text>
                <Text style={[styles.td, { color: themeColors.text, textAlign: 'right' }]}>₹{taxComparison.oldRegime.standardDeduction.toLocaleString('en-IN')}</Text>
                <Text style={[styles.td, { color: themeColors.text, textAlign: 'right' }]}>₹{taxComparison.newRegime.standardDeduction.toLocaleString('en-IN')}</Text>
              </View>
              <View style={[styles.tableRow, { borderBottomColor: themeColors.border }]}>
                <Text style={[styles.td, { color: themeColors.text, flex: 1.5 }]}>Investment Deductions</Text>
                <Text style={[styles.td, { color: themeColors.text, textAlign: 'right' }]}>₹{taxComparison.oldRegime.totalDeductions.toLocaleString('en-IN')}</Text>
                <Text style={[styles.td, { color: themeColors.text, textAlign: 'right' }]}>₹0</Text>
              </View>
              {/* Taxable Income */}
              <View style={[styles.tableRow, { borderBottomColor: themeColors.border }]}>
                <Text style={[styles.td, { color: themeColors.text, fontWeight: '700', flex: 1.5 }]}>Taxable Income</Text>
                <Text style={[styles.td, { color: themeColors.text, fontWeight: '700', textAlign: 'right' }]}>₹{Math.round(taxComparison.oldRegime.taxableIncome).toLocaleString('en-IN')}</Text>
                <Text style={[styles.td, { color: themeColors.text, fontWeight: '700', textAlign: 'right' }]}>₹{Math.round(taxComparison.newRegime.taxableIncome).toLocaleString('en-IN')}</Text>
              </View>
              {/* Net Tax */}
              <View style={[styles.tableRow, { borderBottomColor: themeColors.border }]}>
                <Text style={[styles.td, { color: themeColors.text, flex: 1.5 }]}>Basic Slab Tax</Text>
                <Text style={[styles.td, { color: themeColors.text, textAlign: 'right' }]}>₹{Math.round(taxComparison.oldRegime.slabTax).toLocaleString('en-IN')}</Text>
                <Text style={[styles.td, { color: themeColors.text, textAlign: 'right' }]}>₹{Math.round(taxComparison.newRegime.slabTax).toLocaleString('en-IN')}</Text>
              </View>
              {/* Cess */}
              <View style={[styles.tableRow, { borderBottomColor: themeColors.border }]}>
                <Text style={[styles.td, { color: themeColors.text, flex: 1.5 }]}>Health & Edu Cess (4%)</Text>
                <Text style={[styles.td, { color: themeColors.text, textAlign: 'right' }]}>₹{Math.round(taxComparison.oldRegime.cess).toLocaleString('en-IN')}</Text>
                <Text style={[styles.td, { color: themeColors.text, textAlign: 'right' }]}>₹{Math.round(taxComparison.newRegime.cess).toLocaleString('en-IN')}</Text>
              </View>
              {/* Total Tax */}
              <View style={styles.tableRow}>
                <Text style={[styles.td, { color: themeColors.text, fontWeight: '800', fontSize: 14, flex: 1.5 }]}>Total Annual Tax</Text>
                <Text style={[styles.td, { color: themeColors.text, fontWeight: '800', fontSize: 14, textAlign: 'right' }]}>
                  ₹{Math.round(taxComparison.oldRegime.totalTax).toLocaleString('en-IN')}
                </Text>
                <Text style={[styles.td, { color: themeColors.text, fontWeight: '800', fontSize: 14, textAlign: 'right' }]}>
                  ₹{Math.round(taxComparison.newRegime.totalTax).toLocaleString('en-IN')}
                </Text>
              </View>
            </View>

            {/* Optimization tips panel */}
            <Text style={[styles.sectionHeading, { color: themeColors.text }]}>CFO Tax Optimization Advice</Text>
            <View style={[styles.tipsCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
              {taxComparison.taxSavingsTips.map((tip, idx) => (
                <View key={idx} style={styles.tipRow}>
                  <Ionicons name="bulb" size={16} color={themeColors.secondary} style={styles.tipIcon} />
                  <Text style={[styles.tipText, { color: themeColors.text }]}>{tip}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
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
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 12,
    marginTop: 10,
  },
  goalCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  goalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  goalName: {
    fontSize: 15,
    fontWeight: '700',
  },
  goalTargetDate: {
    fontSize: 11,
    fontWeight: '500',
  },
  goalProgressInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 6,
  },
  goalAmountText: {
    fontSize: 12,
    fontWeight: '500',
  },
  goalPctText: {
    fontSize: 13,
    fontWeight: '700',
  },
  progressBg: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  projectionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
  },
  projectionText: {
    fontSize: 11,
    fontWeight: '500',
    marginLeft: 6,
    flex: 1,
  },
  goalActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  goalActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    marginRight: 8,
  },
  goalActionBtnText: {
    fontSize: 10,
    fontWeight: '600',
  },
  recCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  recHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  recTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginLeft: 6,
  },
  recDesc: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    marginBottom: 12,
  },
  saveRegimeBtn: {
    height: 38,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveRegimeBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  inputsCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  inputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 6,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1.2,
  },
  textInput: {
    flex: 0.8,
    borderWidth: 1,
    borderRadius: 6,
    height: 36,
    paddingHorizontal: 10,
    fontSize: 13,
    textAlign: 'right',
  },
  tableCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 20,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  th: {
    fontWeight: '700',
    fontSize: 11,
    flex: 1,
  },
  td: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  tipsCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginVertical: 8,
  },
  tipIcon: {
    marginRight: 8,
    marginTop: 2,
  },
  tipText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    flex: 1,
  },
});
