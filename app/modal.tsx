import React, { useState, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, Text, View, TextInput, TouchableOpacity, Alert, ActivityIndicator, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { FinanceStorage, UserProfile } from '@/lib/storage';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

export default function ModalScreen() {
  const colorScheme = useColorScheme();
  const themeColors = Colors[colorScheme];

  // State
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [name, setName] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [city, setCity] = useState('');
  const [regime, setRegime] = useState<'old' | 'new'>('new');
  const [apiKey, setApiKey] = useState('');

  useEffect(() => {
    const loadProfileData = async () => {
      const prof = await FinanceStorage.getProfile();
      if (prof) {
        setProfile(prof);
        setName(prof.name);
        setMonthlyIncome(prof.monthlyIncome.toString());
        setCity(prof.city);
        setRegime(prof.taxRegime);
        setApiKey(prof.geminiApiKey || '');
      }
      setLoading(false);
    };
    loadProfileData();
  }, []);

  const handleSave = async () => {
    if (!profile) return;
    const income = parseFloat(monthlyIncome);
    if (!name.trim() || isNaN(income) || income < 0 || !city.trim()) {
      Alert.alert('Error', 'Please fill out all fields with valid information.');
      return;
    }

    try {
      const updatedProfile: UserProfile = {
        ...profile,
        name: name.trim(),
        monthlyIncome: income,
        city: city.trim(),
        taxRegime: regime,
        geminiApiKey: apiKey.trim(),
      };
      await FinanceStorage.saveProfile(updatedProfile);
      Alert.alert('Profile Saved', 'Your configuration settings have been updated.', [
        { text: 'OK', onPress: () => router.back() }
      ]);
    } catch (e) {
      console.error(e);
    }
  };

  // Start with a clean ledger
  const handleClearFresh = () => {
    Alert.alert(
      'Clear All Ledger Data',
      'This will delete all stocks, mutual funds, budgets, and transactions, giving you a fresh blank application to enter your details. Proceed?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start Fresh',
          style: 'destructive',
          onPress: async () => {
            await FinanceStorage.clearToFreshSlate();
            Alert.alert('Fresh Slate Ready', 'All mock values cleared. Please configure your profile details now.', [
              {
                text: 'OK',
                onPress: () => {
                  setName('User');
                  setMonthlyIncome('120000');
                  setCity('Bangalore');
                  setRegime('new');
                  setApiKey('');
                }
              }
            ]);
          },
        },
      ]
    );
  };

  const handleReset = () => {
    Alert.alert(
      'Reset to Demo Mock Data',
      'This will erase your current ledger, replacing it with the rich pre-configured mock transactions and budgets. Proceed?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Load Demo Data',
          style: 'destructive',
          onPress: async () => {
            await FinanceStorage.resetData();
            Alert.alert('Demo Data Loaded', 'Ledger has been populated with mock entries.', [
              { text: 'OK', onPress: () => router.back() }
            ]);
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: themeColors.background }]}>
        <ActivityIndicator size="large" color={themeColors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      <Text style={[styles.headerTitle, { color: themeColors.text }]}>Settings & Profile</Text>
      
      <ScrollView showsVerticalScrollIndicator={false} style={styles.form}>
        <Text style={[styles.formLabel, { color: themeColors.textSecondary }]}>Full Name</Text>
        <TextInput
          style={[styles.formInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surface }]}
          placeholder="Enter full name"
          placeholderTextColor={themeColors.textSecondary}
          value={name}
          onChangeText={setName}
        />

        <Text style={[styles.formLabel, { color: themeColors.textSecondary }]}>Monthly Net Income (₹)</Text>
        <TextInput
          style={[styles.formInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surface }]}
          placeholder="Enter income"
          placeholderTextColor={themeColors.textSecondary}
          keyboardType="numeric"
          value={monthlyIncome}
          onChangeText={setMonthlyIncome}
        />

        <Text style={[styles.formLabel, { color: themeColors.textSecondary }]}>Location City</Text>
        <TextInput
          style={[styles.formInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surface }]}
          placeholder="Enter city (e.g. Bangalore)"
          placeholderTextColor={themeColors.textSecondary}
          value={city}
          onChangeText={setCity}
        />

        <Text style={[styles.formLabel, { color: themeColors.textSecondary }]}>Google Gemini API Key</Text>
        <TextInput
          style={[styles.formInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surface }]}
          placeholder="Enter AI API Key (optional)"
          placeholderTextColor={themeColors.textSecondary}
          secureTextEntry
          value={apiKey}
          onChangeText={setApiKey}
        />

        <Text style={[styles.formLabel, { color: themeColors.textSecondary }]}>Preferred Income Tax Regime</Text>
        <View style={styles.regimeRow}>
          <TouchableOpacity
            style={[
              styles.regimeBtn,
              { backgroundColor: themeColors.surface, borderColor: themeColors.border },
              regime === 'new' && { backgroundColor: themeColors.primary, borderColor: themeColors.primary }
            ]}
            onPress={() => setRegime('new')}
          >
            <Text style={[styles.regimeBtnText, { color: regime === 'new' ? '#fff' : themeColors.text }]}>New Tax Regime</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[
              styles.regimeBtn,
              { backgroundColor: themeColors.surface, borderColor: themeColors.border },
              regime === 'old' && { backgroundColor: themeColors.primary, borderColor: themeColors.primary }
            ]}
            onPress={() => setRegime('old')}
          >
            <Text style={[styles.regimeBtnText, { color: regime === 'old' ? '#fff' : themeColors.text }]}>Old Tax Regime</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={handleSave} style={[styles.saveBtn, { backgroundColor: themeColors.primary }]}>
          <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
          <Text style={styles.saveBtnText}>Save Profile Configurations</Text>
        </TouchableOpacity>

        <View style={styles.spacer} />

        <TouchableOpacity onPress={handleClearFresh} style={[styles.actionBtn, { borderColor: themeColors.danger }]}>
          <Ionicons name="trash-outline" size={16} color={themeColors.danger} />
          <Text style={[styles.actionBtnText, { color: themeColors.danger }]}>Clear All Ledger & Start Fresh</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={handleReset} style={[styles.actionBtn, { borderColor: themeColors.secondary, marginTop: 12 }]}>
          <Ionicons name="refresh-outline" size={16} color={themeColors.secondary} />
          <Text style={[styles.actionBtnText, { color: themeColors.secondary }]}>Restore Demo Mock Data</Text>
        </TouchableOpacity>
        
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Light status bar on iOS to account for dark modal backdrop */}
      <StatusBar style={Platform.OS === 'ios' ? 'light' : 'auto'} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    paddingBottom: 0,
  },
  center: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 10,
    marginBottom: 20,
  },
  form: {
    flex: 1,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 16,
  },
  formInput: {
    borderWidth: 1,
    borderRadius: 8,
    height: 46,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  regimeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 10,
  },
  regimeBtn: {
    flex: 0.48,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  regimeBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  saveBtn: {
    height: 48,
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 32,
  },
  saveBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 6,
  },
  spacer: {
    height: 30,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.1)',
    marginBottom: 24,
  },
  actionBtn: {
    height: 46,
    borderRadius: 8,
    borderWidth: 1.5,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 6,
  },
});
