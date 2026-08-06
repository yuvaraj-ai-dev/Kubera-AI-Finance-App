import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  Modal,
  TextInput,
  Alert,
  Dimensions,
  Keyboard,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { FinanceStorage, RecurringBill } from '@/lib/storage';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

const CATEGORIES = ['Food', 'Shopping', 'Investment', 'Utilities', 'Leisure', 'Salary', 'Others'] as const;

export default function ScheduledScreen() {
  const colorScheme = useColorScheme();
  const themeColors = Colors[colorScheme];
  const navigation = useNavigation();

  // State
  const [loading, setLoading] = useState(true);
  const [bills, setBills] = useState<RecurringBill[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingBill, setEditingBill] = useState<RecurringBill | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState('');
  const [category, setCategory] = useState<RecurringBill['category']>('Others');
  const [account, setAccount] = useState('HDFC Bank');

  const loadBills = async () => {
    setLoading(true);
    try {
      const stored = await FinanceStorage.getRecurringBills();
      setBills(stored);
    } catch (e) {
      console.error('Failed to load recurring bills:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadBills();
    });
    return unsubscribe;
  }, [navigation]);

  const handleOpenAdd = () => {
    setEditingBill(null);
    setName('');
    setAmount('');
    setDayOfMonth('5');
    setCategory('Others');
    setAccount('HDFC Bank');
    setModalVisible(true);
  };

  const handleOpenEdit = (bill: RecurringBill) => {
    setEditingBill(bill);
    setName(bill.name);
    setAmount(bill.amount.toString());
    setDayOfMonth(bill.dayOfMonth.toString());
    setCategory(bill.category);
    setAccount(bill.account);
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Validation Error', 'Please enter a name for the scheduled bill.');
      return;
    }
    const cleanAmount = parseFloat(amount);
    if (isNaN(cleanAmount) || cleanAmount <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid positive amount.');
      return;
    }
    const dueDay = parseInt(dayOfMonth);
    if (isNaN(dueDay) || dueDay < 1 || dueDay > 31) {
      Alert.alert('Validation Error', 'Please enter a valid day of the month (1 to 31).');
      return;
    }

    try {
      if (editingBill) {
        // Edit mode
        const updatedBill: RecurringBill = {
          ...editingBill,
          name: name.trim(),
          amount: cleanAmount,
          dayOfMonth: dueDay,
          category,
          account: account.trim(),
        };
        await FinanceStorage.updateRecurringBill(updatedBill);
        Alert.alert('Success', 'Scheduled bill updated successfully.');
      } else {
        // Add mode
        await FinanceStorage.addRecurringBill({
          name: name.trim(),
          amount: cleanAmount,
          dayOfMonth: dueDay,
          category,
          account: account.trim(),
        });
        Alert.alert('Success', 'New scheduled bill added.');
      }
      setModalVisible(false);
      loadBills();
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to save scheduled bill configuration.');
    }
  };

  const handleDelete = (billId: string, billName: string) => {
    Alert.alert(
      'Delete Schedule',
      `Are you sure you want to delete the schedule for "${billName}"? It will no longer generate pending approval alerts.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await FinanceStorage.deleteRecurringBill(billId);
              loadBills();
            } catch (e) {
              console.error(e);
            }
          },
        },
      ]
    );
  };

  const getCategoryIcon = (cat: RecurringBill['category']): string => {
    switch (cat) {
      case 'Food': return 'restaurant-outline';
      case 'Shopping': return 'cart-outline';
      case 'Investment': return 'trending-up-outline';
      case 'Utilities': return 'flash-outline';
      case 'Leisure': return 'film-outline';
      case 'Salary': return 'card-outline';
      default: return 'receipt-outline';
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        
        {/* Intro Info Banner */}
        <View style={[styles.infoBanner, { backgroundColor: '#10b98115', borderColor: '#10b98130' }]}>
          <View style={styles.infoTitleRow}>
            <Ionicons name="calendar-outline" size={18} color={themeColors.primary} />
            <Text style={[styles.infoTitle, { color: themeColors.primary }]}>Monthly Fixed Commitments</Text>
          </View>
          <Text style={[styles.infoDesc, { color: themeColors.text }]}>
            Set up recurring transactions (rent, broadband, EMIs, salary payouts) here. At the start of each month, these automatically generate approval prompts on your home dashboard. Once paid or settled, approve them to log them into your ledger!
          </Text>
        </View>

        {/* Header Actions Row */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: themeColors.text }]}>Active Schedules ({bills.length})</Text>
          <TouchableOpacity onPress={handleOpenAdd} style={[styles.addBtn, { backgroundColor: themeColors.primary }]}>
            <Ionicons name="add" size={16} color="#fff" style={{ marginRight: 4 }} />
            <Text style={styles.addBtnText}>Add Bill</Text>
          </TouchableOpacity>
        </View>

        {/* List of active schedules */}
        <View style={[styles.listCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
          {bills.length === 0 ? (
            <Text style={[styles.emptyText, { color: themeColors.textSecondary }]}>No recurring bills configured yet.</Text>
          ) : (
            bills.map((bill, idx) => (
              <View 
                key={bill.id} 
                style={[
                  styles.billRowItem, 
                  idx < bills.length - 1 && { borderBottomColor: themeColors.border, borderBottomWidth: 0.5 }
                ]}
              >
                <View style={[styles.iconBox, { backgroundColor: themeColors.surfaceLight }]}>
                  <Ionicons name={getCategoryIcon(bill.category) as any} size={20} color={themeColors.primary} />
                </View>
                <View style={styles.metaBox}>
                  <Text style={[styles.billName, { color: themeColors.text }]} numberOfLines={1}>{bill.name}</Text>
                  <Text style={[styles.billSubMeta, { color: themeColors.textSecondary }]}>
                    Due: {bill.dayOfMonth}th of month • {bill.account}
                  </Text>
                </View>
                <View style={styles.actionGroup}>
                  <Text style={[styles.billAmount, { color: themeColors.text }]}>₹{bill.amount.toLocaleString('en-IN')}</Text>
                  <View style={styles.actionButtonsRow}>
                    <TouchableOpacity onPress={() => handleOpenEdit(bill)} style={[styles.editIconBtn, { backgroundColor: themeColors.surfaceLight }]}>
                      <Ionicons name="pencil" size={14} color={themeColors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDelete(bill.id, bill.name)} style={[styles.deleteIconBtn, { backgroundColor: '#ef444415' }]}>
                      <Ionicons name="trash" size={14} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Add / Edit Form Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={styles.modalBg}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              style={[styles.modalCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}
            >
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: themeColors.text }]}>
                  {editingBill ? 'Edit Scheduled Bill' : 'New Scheduled Bill'}
                </Text>
                <TouchableOpacity onPress={() => setModalVisible(false)} style={{ padding: 4 }}>
                  <Ionicons name="close" size={24} color={themeColors.text} />
                </TouchableOpacity>
              </View>

              <ScrollView contentContainerStyle={styles.modalForm} keyboardShouldPersistTaps="handled">
                <Text style={[styles.formLabel, { color: themeColors.text }]}>Bill / Transaction Name</Text>
                <TextInput
                  style={[styles.formInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                  placeholder="e.g. House Rent, Home Loan EMI"
                  placeholderTextColor={themeColors.textSecondary}
                  value={name}
                  onChangeText={setName}
                />

                <Text style={[styles.formLabel, { color: themeColors.text }]}>Amount (₹)</Text>
                <TextInput
                  style={[styles.formInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                  placeholder="e.g. 22000"
                  placeholderTextColor={themeColors.textSecondary}
                  keyboardType="numeric"
                  value={amount}
                  onChangeText={setAmount}
                />

                <Text style={[styles.formLabel, { color: themeColors.text }]}>Due Day of Month (1 - 31)</Text>
                <TextInput
                  style={[styles.formInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                  placeholder="e.g. 5"
                  placeholderTextColor={themeColors.textSecondary}
                  keyboardType="numeric"
                  value={dayOfMonth}
                  onChangeText={setDayOfMonth}
                />

                <Text style={[styles.formLabel, { color: themeColors.text }]}>Pay Account (Source)</Text>
                <TextInput
                  style={[styles.formInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                  placeholder="e.g. HDFC Bank, SBI Card"
                  placeholderTextColor={themeColors.textSecondary}
                  value={account}
                  onChangeText={setAccount}
                />

                <Text style={[styles.formLabel, { color: themeColors.text }]}>Category</Text>
                <View style={styles.categoryPickerRow}>
                  {CATEGORIES.map((cat) => {
                    const isSelected = category === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        onPress={() => setCategory(cat)}
                        style={[
                          styles.categoryPickTag,
                          { backgroundColor: isSelected ? themeColors.primary : themeColors.surfaceLight }
                        ]}
                      >
                        <Text style={[styles.categoryPickTagText, { color: isSelected ? '#fff' : themeColors.textSecondary }]}>
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity onPress={handleSave} style={[styles.saveButton, { backgroundColor: themeColors.primary }]}>
                  <Text style={styles.saveButtonText}>Save Configuration</Text>
                </TouchableOpacity>
              </ScrollView>
            </KeyboardAvoidingView>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  infoBanner: {
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 20,
  },
  infoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 6,
  },
  infoDesc: {
    fontSize: 12,
    lineHeight: 18,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  addBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  addBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  listCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
  },
  emptyText: {
    fontSize: 13,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 30,
  },
  billRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  metaBox: {
    flex: 1,
    marginRight: 8,
  },
  billName: {
    fontSize: 14,
    fontWeight: '700',
  },
  billSubMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  actionGroup: {
    alignItems: 'flex-end',
  },
  billAmount: {
    fontSize: 14,
    fontWeight: '700',
  },
  actionButtonsRow: {
    flexDirection: 'row',
    marginTop: 6,
  },
  editIconBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  deleteIconBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
    paddingBottom: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalForm: {
    paddingBottom: 30,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 14,
  },
  formInput: {
    borderWidth: 1,
    borderRadius: 8,
    height: 44,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  categoryPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 6,
    marginBottom: 10,
  },
  categoryPickTag: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    marginRight: 8,
    marginBottom: 8,
  },
  categoryPickTagText: {
    fontSize: 12,
    fontWeight: '600',
  },
  saveButton: {
    height: 48,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
});
