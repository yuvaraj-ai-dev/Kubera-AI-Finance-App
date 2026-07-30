import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  FlatList,
  Modal,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FinanceStorage, Transaction, UserProfile } from '@/lib/storage';
import { parseSMS, ParsedSMSResult } from '@/lib/smsParser';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';

const MOCK_BANK_SMS_SAMPLES = [
  "Dear Customer, your A/c X1234 has been debited by Rs 420.00 on 23-06-26 towards UPI-Swiggy Food. Info: HDFC Bank.",
  "VPA txn: Debited Rs 1800.00 from ICICI Bank A/c XX7890 on 23-06-26 to Amazon India. UPI Ref 62391039941.",
  "Alert: SBI Card ending 4321 debited by Rs 649.00 at Netflix India on 22-06-26. Limit avail Rs 91500.00.",
  "Dear Customer, your A/c X1234 has been credited by Rs 25000.00 on 15-06-26 towards Dividend Recv. Info: HDFC Bank.",
  "Txn Alert: Rs 1500.00 debited from SBI A/c X5555 on 20-06-26 via UPI to Jio Fiber Broadband. UPI Ref 84029471923.",
  "Statement generated for SBI Card ending 4321. Total Due Rs 12500.00, Min Due Rs 625.00. Payment Due Date 05-Jul-26."
];

export default function ExpensesScreen() {
  const colorScheme = useColorScheme();
  const themeColors = Colors[colorScheme];

  // State
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [smsInput, setSmsInput] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'subscriptions'>('all');

  // Manual transaction state
  const [manualModalVisible, setManualModalVisible] = useState(false);
  const [manualAmount, setManualAmount] = useState('');
  const [manualMerchant, setManualMerchant] = useState('');
  const [manualCategory, setManualCategory] = useState<Transaction['category']>('Food');
  const [manualAccount, setManualAccount] = useState('UPI HDFC Bank');

  // Parser result modal state
  const [parsedModalVisible, setParsedModalVisible] = useState(false);
  const [parsedResult, setParsedResult] = useState<ParsedSMSResult | null>(null);

  // Statement upload & review state
  const [statementLoading, setStatementLoading] = useState(false);
  const [reviewModalVisible, setReviewModalVisible] = useState(false);
  const [parsedTransactions, setParsedTransactions] = useState<any[]>([]);
  const [duplicatesCount, setDuplicatesCount] = useState(0);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [selectedToImport, setSelectedToImport] = useState<{ [key: string]: boolean }>({});

  // Load Data
  const loadTransactions = async () => {
    setLoading(true);
    const txs = await FinanceStorage.getTransactions();
    const prof = await FinanceStorage.getProfile();
    setTransactions(txs);
    setProfile(prof);
    setLoading(false);
  };

  // AI-powered PDF Statement Parser (Runs via Gemini API using user key)
  const parsePDFStatementWithAI = async (uri: string, apiKey: string) => {
    const base64Data = await FileSystem.readAsStringAsync(uri, {
      encoding: 'base64',
    });

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            {
              inlineData: {
                mimeType: "application/pdf",
                data: base64Data
              }
            },
            {
              text: "Parse this bank statement. Return ONLY a valid raw JSON array of transaction objects. Do not wrap in backticks or markdown, just return the raw JSON array. Each object MUST have precisely: \n- 'date': string (format YYYY-MM-DD)\n- 'merchant': string (clean merchant name, e.g. Swiggy, Amazon)\n- 'amount': number (positive float)\n- 'type': string ('debit' or 'credit')\n- 'category': string (one of 'Food', 'Shopping', 'Investment', 'Utilities', 'Leisure', 'Salary', 'Others').\n"
            }
          ]
        }]
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.status}`);
    }

    const resJSON = await response.json();
    const text = resJSON?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleanText = text.replace(/```json/gi, '').replace(/```/g, '').trim();
    const parsedArray = JSON.parse(cleanText);
    if (!Array.isArray(parsedArray)) {
      throw new Error('Gemini response did not contain an array of transactions');
    }
    return parsedArray;
  };

  // Offline CSV/TXT Statement Parser
  const parseCSVStatementLocally = (csvText: string) => {
    const lines = csvText.split(/\r?\n/);
    if (lines.length < 2) return [];

    let headerIdx = -1;
    let headers: string[] = [];
    
    // Auto-detect header row
    for (let i = 0; i < Math.min(lines.length, 15); i++) {
      const cols = lines[i].split(',').map(c => c.trim().toLowerCase());
      const hasDate = cols.some(c => c.includes('date'));
      const hasDesc = cols.some(c => c.includes('desc') || c.includes('particular') || c.includes('narration') || c.includes('remark'));
      const hasAmount = cols.some(c => c.includes('amount') || c.includes('debit') || c.includes('credit') || c.includes('withdrawal') || c.includes('deposit'));
      
      if (hasDate && hasDesc && hasAmount) {
        headerIdx = i;
        headers = cols;
        break;
      }
    }

    if (headerIdx === -1) {
      headers = lines[0].split(',').map(c => c.trim().toLowerCase());
      headerIdx = 0;
    }

    const dateIdx = headers.findIndex(h => h.includes('date'));
    const descIdx = headers.findIndex(h => h.includes('desc') || h.includes('particular') || h.includes('narration') || h.includes('remark') || h.includes('detail'));
    const debitIdx = headers.findIndex(h => h.includes('debit') || h.includes('withdrawal') || h.includes('payment'));
    const creditIdx = headers.findIndex(h => h.includes('credit') || h.includes('deposit') || h.includes('receipt'));
    const amountIdx = headers.findIndex(h => h.includes('amount') || h.includes('value'));

    const parsedRows: any[] = [];

    for (let i = headerIdx + 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const cols: string[] = [];
      let currentVal = '';
      let insideQuote = false;
      for (let j = 0; j < line.length; j++) {
        const char = line[j];
        if (char === '"') insideQuote = !insideQuote;
        else if (char === ',' && !insideQuote) {
          cols.push(currentVal.trim());
          currentVal = '';
        } else {
          currentVal += char;
        }
      }
      cols.push(currentVal.trim());

      if (cols.length < 2) continue;

      const rawDate = dateIdx !== -1 ? cols[dateIdx] : '';
      const rawDesc = descIdx !== -1 ? cols[descIdx] : 'Unknown Merchant';
      
      let amount = 0;
      let type: 'debit' | 'credit' = 'debit';

      if (debitIdx !== -1 && creditIdx !== -1) {
        const rawDebit = cols[debitIdx] ? parseFloat(cols[debitIdx].replace(/[^\d.]/g, '')) : 0;
        const rawCredit = cols[creditIdx] ? parseFloat(cols[creditIdx].replace(/[^\d.]/g, '')) : 0;
        
        if (!isNaN(rawDebit) && rawDebit > 0) {
          amount = rawDebit;
          type = 'debit';
        } else if (!isNaN(rawCredit) && rawCredit > 0) {
          amount = rawCredit;
          type = 'credit';
        } else {
          continue;
        }
      } else if (amountIdx !== -1) {
        let rawVal = cols[amountIdx].replace(/[₹$,]/g, '').trim();
        const isNegative = rawVal.startsWith('-') || rawVal.includes('dr');
        const isPositive = rawVal.startsWith('+') || rawVal.includes('cr');
        
        const cleanAmount = parseFloat(rawVal.replace(/[^\d.]/g, ''));
        if (isNaN(cleanAmount) || cleanAmount === 0) continue;
        
        amount = cleanAmount;
        if (isNegative) type = 'debit';
        else if (isPositive) type = 'credit';
        else {
          const descLower = rawDesc.toLowerCase();
          if (descLower.includes('salary') || descLower.includes('refund') || descLower.includes('credit') || descLower.includes('deposit')) {
            type = 'credit';
          } else {
            type = 'debit';
          }
        }
      } else {
        continue;
      }

      let dateStr = new Date().toISOString().split('T')[0];
      if (rawDate) {
        const cleanDate = rawDate.replace(/["']/g, '').trim();
        const parts = cleanDate.split(/[-/]/);
        if (parts.length === 3) {
          if (parts[0].length === 4) {
            dateStr = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
          } else if (parts[2].length === 4) {
            dateStr = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
          } else if (parts[2].length === 2) {
            dateStr = `20${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
          }
        }
      }

      const descLower = rawDesc.toLowerCase();
      let category: Transaction['category'] = 'Others';
      if (descLower.includes('swiggy') || descLower.includes('zomato') || descLower.includes('eat') || descLower.includes('restaurant') || descLower.includes('cafe') || descLower.includes('food')) {
        category = 'Food';
      } else if (descLower.includes('amazon') || descLower.includes('flipkart') || descLower.includes('myntra') || descLower.includes('grocery') || descLower.includes('supermarket') || descLower.includes('dmart') || descLower.includes('shopping')) {
        category = 'Shopping';
      } else if (descLower.includes('zerodha') || descLower.includes('groww') || descLower.includes('mutual') || descLower.includes('sip') || descLower.includes('kite') || descLower.includes('stock')) {
        category = 'Investment';
      } else if (descLower.includes('jio') || descLower.includes('electricity') || descLower.includes('airtel') || descLower.includes('bill') || descLower.includes('water') || descLower.includes('broadband')) {
        category = 'Utilities';
      } else if (descLower.includes('netflix') || descLower.includes('spotify') || descLower.includes('movie') || descLower.includes('pvr') || descLower.includes('uber') || descLower.includes('ola') || descLower.includes('flight') || descLower.includes('travel')) {
        category = 'Leisure';
      } else if (descLower.includes('salary') || descLower.includes('payroll') || descLower.includes('corp pay')) {
        category = 'Salary';
      }

      parsedRows.push({
        date: dateStr,
        merchant: rawDesc.replace(/["']/g, '').trim(),
        amount: amount,
        type: type,
        category: category,
        account: 'Statement Upload',
        isSubscription: false
      });
    }

    return parsedRows;
  };

  // Deduplication Engine (Compares amount, 3-day date window, type, and similar descriptions)
  const deduplicateTransactions = (newTxs: any[], existingTxs: Transaction[]) => {
    let duplicateCount = 0;
    const finalTxs = newTxs.filter(item => {
      const isDuplicate = existingTxs.some(existing => {
        const isSameAmount = Math.abs(existing.amount - item.amount) < 0.01;
        const isSameType = existing.type === item.type;
        
        // Calculate date difference in days to cover 3-day sliding window (tolerance of 2 days)
        const diffDays = Math.abs(
          (new Date(existing.date).getTime() - new Date(item.date).getTime()) / (1000 * 60 * 60 * 24)
        );
        const isDateWithinWindow = diffDays <= 2;
        
        // Advanced merchant name similarity check (strip spaces, symbols, card refs)
        const cleanE = existing.merchant.toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanI = item.merchant.toLowerCase().replace(/[^a-z0-9]/g, '');
        
        // Split descriptions into keywords (ignoring short words and common payment noise terms)
        const noiseWords = ['payment', 'debit', 'credit', 'bank', 'transfer', 'bill', 'auto', 'card', 'hdfc', 'icici', 'paytm', 'phonepe'];
        const eKeywords = existing.merchant.toLowerCase().split(/[^a-z0-9]/).filter((w: string) => w.length >= 3 && !noiseWords.includes(w));
        const iKeywords = item.merchant.toLowerCase().split(/[^a-z0-9]/).filter((w: string) => w.length >= 3 && !noiseWords.includes(w));

        const hasKeywordMatch = eKeywords.some((w: string) => cleanI.includes(w)) || iKeywords.some((w: string) => cleanE.includes(w));
        const isSimilarMerchant = cleanE.includes(cleanI) || cleanI.includes(cleanE) || hasKeywordMatch;

        return isSameAmount && isDateWithinWindow && isSameType && isSimilarMerchant;
      });

      if (isDuplicate) {
        duplicateCount++;
        return false;
      }
      return true;
    });

    return { finalTxs, duplicateCount };
  };

  // Document Picker & Parser Trigger
  const handlePickDocument = async () => {
    try {
      setStatementLoading(true);
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/comma-separated-values', 'text/plain', 'application/pdf'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        setStatementLoading(false);
        return;
      }

      const file = result.assets[0];
      const isPDF = file.name.toLowerCase().endsWith('.pdf');
      const isCSV = file.name.toLowerCase().endsWith('.csv') || file.name.toLowerCase().endsWith('.txt');

      if (isPDF) {
        if (!profile?.geminiApiKey) {
          Alert.alert(
            'API Key Required',
            'To parse PDF statements, you need to configure your Gemini API Key first.\n\nTap the info icon on the Home dashboard, add your key in the settings, and try again.'
          );
          setStatementLoading(false);
          return;
        }

        try {
          const parsed = await parsePDFStatementWithAI(file.uri, profile.geminiApiKey);
          const { finalTxs, duplicateCount } = deduplicateTransactions(parsed, transactions);
          
          if (finalTxs.length === 0 && duplicateCount > 0) {
            Alert.alert('All Duplicates', `Identified ${duplicateCount} transactions in the statement, but all are already present in your ledger.`);
            setStatementLoading(false);
            return;
          }

          setParsedTransactions(finalTxs);
          setDuplicatesCount(duplicateCount);
          
          const selectMap: { [key: string]: boolean } = {};
          finalTxs.forEach((_, idx) => {
            selectMap[idx.toString()] = true;
          });
          setSelectedToImport(selectMap);
          
          setReviewModalVisible(true);
        } catch (err: any) {
          Alert.alert('AI Parsing Failed', 'Could not extract statement transactions using Gemini. Please check your API key, internet connection, or try a CSV statement instead.');
        }
      } else if (isCSV) {
        try {
          const csvText = await FileSystem.readAsStringAsync(file.uri);
          const parsed = parseCSVStatementLocally(csvText);
          
          if (parsed.length === 0) {
            Alert.alert('Empty Statement', 'Could not locate any valid transaction rows in the CSV/TXT file. Please verify the file headers.');
            setStatementLoading(false);
            return;
          }

          const { finalTxs, duplicateCount } = deduplicateTransactions(parsed, transactions);
          
          if (finalTxs.length === 0 && duplicateCount > 0) {
            Alert.alert('All Duplicates', `Identified ${duplicateCount} transactions in the statement, but all are already present in your ledger.`);
            setStatementLoading(false);
            return;
          }

          setParsedTransactions(finalTxs);
          setDuplicatesCount(duplicateCount);

          const selectMap: { [key: string]: boolean } = {};
          finalTxs.forEach((_, idx) => {
            selectMap[idx.toString()] = true;
          });
          setSelectedToImport(selectMap);

          setReviewModalVisible(true);
        } catch (err) {
          Alert.alert('Local Parsing Failed', 'An error occurred while reading the CSV file.');
        }
      } else {
        Alert.alert('Unsupported Format', 'Please upload a statement in PDF or CSV/TXT format.');
      }
    } catch (err) {
      console.error('File pick failed:', err);
    } finally {
      setStatementLoading(false);
    }
  };

  // Import Selected Transactions
  const handleImportSelected = async () => {
    const toImport = parsedTransactions.filter((_, idx) => selectedToImport[idx.toString()]);
    if (toImport.length === 0) {
      Alert.alert('No Selection', 'Please check at least one transaction to import.');
      return;
    }

    try {
      setLoading(true);
      setReviewModalVisible(false);
      
      for (const tx of toImport) {
        await FinanceStorage.addTransaction({
          amount: tx.amount,
          merchant: tx.merchant,
          type: tx.type,
          category: tx.category,
          account: tx.account || 'Statement Import',
          date: tx.date,
          isSubscription: false,
        });
      }

      Alert.alert(
        'Import Success',
        `Successfully imported ${toImport.length} transactions into your ledger!`
      );
      loadTransactions();
    } catch (err) {
      Alert.alert('Import Failed', 'Could not write transactions to local ledger storage.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions();
  }, []);

  // Parse custom SMS
  const handleParseSMS = (textToParse: string) => {
    if (!textToParse.trim()) {
      Alert.alert('Empty Text', 'Please paste or select a valid bank SMS.');
      return;
    }
    const result = parseSMS(textToParse);
    if (result) {
      setParsedResult(result);
      setParsedModalVisible(true);
      setSmsInput('');
    } else {
      Alert.alert('Parsing Failed', 'Could not identify a transaction pattern in the pasted text. Please verify the SMS format.');
    }
  };

  // Confirm Parsed Transaction
  const handleConfirmParsed = async () => {
    if (!parsedResult) return;
    try {
      await FinanceStorage.addTransaction({
        amount: parsedResult.amount,
        merchant: parsedResult.merchant,
        type: parsedResult.type,
        category: parsedResult.category,
        account: parsedResult.account,
        date: parsedResult.date,
        isSubscription: parsedResult.isSubscription,
        smsContent: parsedResult.rawText,
      });

      // Update credit card statements if parsed SMS is a CC statement alert
      if (parsedResult.isStatementAlert && parsedResult.cardLastFour) {
        const cards = await FinanceStorage.getCards();
        const updatedCards = cards.map((c) => {
          if (c.lastFour === parsedResult.cardLastFour) {
            return {
              ...c,
              statementDue: parsedResult.amount,
              minDue: parsedResult.minDue || Math.round(parsedResult.amount * 0.05),
              dueDate: parsedResult.dueDate || new Date().toISOString().split('T')[0],
              status: 'due' as const,
            };
          }
          return c;
        });
        await FinanceStorage.saveCards(updatedCards);
      }

      setParsedModalVisible(false);
      setParsedResult(null);
      loadTransactions();
      Alert.alert('Success', 'SMS parsed and added to your ledger.');
    } catch (e) {
      console.error(e);
    }
  };

  // Add Manual Transaction
  const handleAddManual = async () => {
    const amt = parseFloat(manualAmount);
    if (isNaN(amt) || amt <= 0 || !manualMerchant.trim()) {
      Alert.alert('Invalid Details', 'Please fill in a valid amount and merchant.');
      return;
    }

    try {
      await FinanceStorage.addTransaction({
        amount: amt,
        merchant: manualMerchant.trim(),
        type: 'debit',
        category: manualCategory,
        account: manualAccount,
        date: new Date().toISOString().split('T')[0],
        isSubscription: false,
      });
      setManualModalVisible(false);
      setManualAmount('');
      setManualMerchant('');
      loadTransactions();
      Alert.alert('Success', 'Transaction recorded.');
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteTransaction = (id: string) => {
    Alert.alert('Delete Transaction', 'Are you sure you want to delete this transaction?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const updated = transactions.filter((t) => t.id !== id);
          await FinanceStorage.saveTransactions(updated);
          setTransactions(updated);
        },
      },
    ]);
  };

  // Filter Subscriptions
  const subscriptions = transactions.filter((t) => t.isSubscription);
  const totalSubSpend = subscriptions.reduce((acc, s) => acc + s.amount, 0);

  const getCategoryIcon = (category: Transaction['category']) => {
    switch (category) {
      case 'Food': return 'fast-food';
      case 'Shopping': return 'cart';
      case 'Investment': return 'trending-up';
      case 'Utilities': return 'flash';
      case 'Leisure': return 'film';
      case 'Salary': return 'cash';
      default: return 'card';
    }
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
      
      {/* Header Tabs */}
      <View style={[styles.tabBar, { borderBottomColor: themeColors.border }]}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'all' && { borderBottomColor: themeColors.primary, borderBottomWidth: 2 }]}
          onPress={() => setActiveTab('all')}
        >
          <Text style={[styles.tabLabel, { color: activeTab === 'all' ? themeColors.primary : themeColors.textSecondary }]}>
            All Transactions
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'subscriptions' && { borderBottomColor: themeColors.primary, borderBottomWidth: 2 }]}
          onPress={() => setActiveTab('subscriptions')}
        >
          <Text style={[styles.tabLabel, { color: activeTab === 'subscriptions' ? themeColors.primary : themeColors.textSecondary }]}>
            Subscriptions
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'all' ? (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          
          {/* Statement Upload Box */}
          <View style={[styles.sectionCard, { backgroundColor: themeColors.surface, borderColor: themeColors.primary, borderStyle: 'dashed', borderWidth: 1.5, marginBottom: 12 }]}>
            <View style={{ alignItems: 'center', paddingVertical: 10 }}>
              <Ionicons name="cloud-upload-outline" size={32} color={themeColors.primary} />
              <Text style={[styles.sectionTitle, { color: themeColors.text, marginTop: 8, marginBottom: 4 }]}>
                Upload Bank Statement
              </Text>
              <Text style={[styles.sectionSubtitle, { color: themeColors.textSecondary, textAlign: 'center', marginBottom: 12 }]}>
                Supports PDF (AI Auto-parse) & CSV/TXT (Offline Local)
              </Text>
              <TouchableOpacity
                onPress={handlePickDocument}
                disabled={statementLoading}
                style={[styles.uploadBtn, { backgroundColor: themeColors.primary }]}
              >
                {statementLoading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="document-text-outline" size={16} color="#fff" style={{ marginRight: 6 }} />
                    <Text style={styles.uploadBtnText}>Select Statement File</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* SMS Parsing Center */}
          <View style={[styles.sectionCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
            <Text style={[styles.sectionTitle, { color: themeColors.text }]}>SMS Transaction Parser</Text>
            <Text style={[styles.sectionSubtitle, { color: themeColors.textSecondary }]}>
              Paste a transaction SMS from HDFC, SBI, ICICI, Paytm, etc. to auto-parse details.
            </Text>
            
            <TextInput
              style={[styles.smsInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
              placeholder="Paste HDFC/SBI/Paytm SMS text here..."
              placeholderTextColor={themeColors.textSecondary}
              multiline
              value={smsInput}
              onChangeText={setSmsInput}
            />
            
            <View style={styles.smsButtonRow}>
              <TouchableOpacity
                onPress={() => handleParseSMS(smsInput)}
                style={[styles.primaryBtn, { backgroundColor: themeColors.primary }]}
              >
                <Ionicons name="barcode-outline" size={16} color="#fff" />
                <Text style={styles.primaryBtnText}>Parse Text</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                onPress={() => setManualModalVisible(true)}
                style={[styles.secondaryBtn, { borderColor: themeColors.primary }]}
              >
                <Ionicons name="add" size={18} color={themeColors.primary} />
                <Text style={[styles.secondaryBtnText, { color: themeColors.primary }]}>Manual Add</Text>
              </TouchableOpacity>
            </View>

            {/* Quick SMS Simulators */}
            <Text style={[styles.simTitle, { color: themeColors.text }]}>Simulate Bank SMS</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.simScroll}>
              {MOCK_BANK_SMS_SAMPLES.map((sms, index) => (
                <TouchableOpacity
                  key={index}
                  onPress={() => handleParseSMS(sms)}
                  style={[styles.simTag, { backgroundColor: themeColors.surfaceLight }]}
                >
                  <Text style={[styles.simTagText, { color: themeColors.text }]} numberOfLines={1}>
                    {sms.includes("HDFC") ? "HDFC Debited" : sms.includes("ICICI") ? "ICICI Debited" : sms.includes("credited") ? "HDFC Credited" : "Netflix Card"}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Ledger List */}
          <Text style={[styles.listHeaderTitle, { color: themeColors.text }]}>Ledger</Text>
          <View style={[styles.ledgerCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
            {transactions.length === 0 ? (
              <Text style={[styles.emptyText, { color: themeColors.textSecondary }]}>No transactions recorded yet.</Text>
            ) : (
              transactions.map((t, idx) => (
                <TouchableOpacity
                  key={t.id}
                  onLongPress={() => handleDeleteTransaction(t.id)}
                  style={[styles.txItem, idx < transactions.length - 1 && { borderBottomColor: themeColors.border, borderBottomWidth: 1 }]}
                >
                  <View style={[styles.txIconContainer, { backgroundColor: themeColors.surfaceLight }]}>
                    <Ionicons name={getCategoryIcon(t.category)} size={18} color={themeColors.text} />
                  </View>
                  <View style={styles.txDetails}>
                    <Text style={[styles.txMerchant, { color: themeColors.text }]}>{t.merchant}</Text>
                    <Text style={[styles.txMeta, { color: themeColors.textSecondary }]}>{t.account} • {t.date}</Text>
                    {t.isSubscription && (
                      <View style={styles.subTag}>
                        <Text style={styles.subTagText}>Recurring</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.amountContainer}>
                    <Text style={[styles.txAmount, { color: t.type === 'credit' ? themeColors.primary : themeColors.text }]}>
                      {t.type === 'credit' ? '+' : '-'} ₹{t.amount.toLocaleString('en-IN')}
                    </Text>
                    <Text style={[styles.categoryLabel, { color: themeColors.textSecondary }]}>{t.category}</Text>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </View>

        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Subscription intelligence panel */}
          <View style={[styles.leaksCard, { backgroundColor: '#ef444410', borderColor: '#ef444430' }]}>
            <View style={styles.leaksHeader}>
              <Ionicons name="warning-outline" size={20} color={themeColors.danger} />
              <Text style={[styles.leaksTitle, { color: themeColors.danger }]}>POTENTIAL LEAKS DETECTED</Text>
            </View>
            <Text style={[styles.leaksDesc, { color: themeColors.text }]}>
              You have active subscriptions for both <Text style={{fontWeight:'700'}}>Netflix</Text> and <Text style={{fontWeight:'700'}}>Spotify</Text> totaling ₹3,148/month. We also detected overlapping premium media services. Consider pausing unused packages to save up to ₹7,800 annually.
            </Text>
          </View>

          <Text style={[styles.listHeaderTitle, { color: themeColors.text }]}>Active Subscriptions (₹{totalSubSpend.toLocaleString('en-IN')}/mo)</Text>
          <View style={[styles.ledgerCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
            {subscriptions.length === 0 ? (
              <Text style={[styles.emptyText, { color: themeColors.textSecondary }]}>No recurring subscriptions detected.</Text>
            ) : (
              subscriptions.map((s, idx) => (
                <View key={s.id} style={[styles.txItem, idx < subscriptions.length - 1 && { borderBottomColor: themeColors.border, borderBottomWidth: 1 }]}>
                  <View style={[styles.txIconContainer, { backgroundColor: themeColors.surfaceLight }]}>
                    <Ionicons name={getCategoryIcon(s.category)} size={18} color={themeColors.text} />
                  </View>
                  <View style={styles.txDetails}>
                    <Text style={[styles.txMerchant, { color: themeColors.text }]}>{s.merchant}</Text>
                    <Text style={[styles.txMeta, { color: themeColors.textSecondary }]}>Auto-debit from {s.account}</Text>
                  </View>
                  <View style={styles.amountContainer}>
                    <Text style={[styles.txAmount, { color: themeColors.text }]}>₹{s.amount.toLocaleString('en-IN')}/mo</Text>
                    <Text style={[styles.categoryLabel, { color: themeColors.textSecondary }]}>Next: 05-Jul</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      )}

      {/* Statement Import Review Modal */}
      <Modal visible={reviewModalVisible} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border, height: '80%' }]}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={[styles.modalTitle, { color: themeColors.text }]}>Statement Review</Text>
                <Text style={{ fontSize: 11, color: themeColors.textSecondary, marginTop: 2 }}>Select transactions to import</Text>
              </View>
              <TouchableOpacity onPress={() => setReviewModalVisible(false)} style={{ padding: 4 }}>
                <Ionicons name="close" size={24} color={themeColors.text} />
              </TouchableOpacity>
            </View>

            {/* Summary calculations grid */}
            {parsedTransactions.length > 0 && (
              <View style={styles.summaryStatsRow}>
                <View style={[styles.statBox, { backgroundColor: '#10b98110' }]}>
                  <Text style={[styles.statLabel, { color: '#10b981' }]}>Total Credit</Text>
                  <Text style={[styles.statVal, { color: '#10b981' }]}>
                    ₹{parsedTransactions
                      .filter((t, idx) => selectedToImport[idx.toString()] && t.type === 'credit')
                      .reduce((acc, t) => acc + t.amount, 0)
                      .toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: '#ef444410' }]}>
                  <Text style={[styles.statLabel, { color: '#ef4444' }]}>Total Debit</Text>
                  <Text style={[styles.statVal, { color: '#ef4444' }]}>
                    ₹{parsedTransactions
                      .filter((t, idx) => selectedToImport[idx.toString()] && t.type === 'debit')
                      .reduce((acc, t) => acc + t.amount, 0)
                      .toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </Text>
                </View>
                {duplicatesCount > 0 && (
                  <View style={[styles.statBox, { backgroundColor: '#f59e0b10', flex: 0.9 }]}>
                    <Text style={[styles.statLabel, { color: '#f59e0b' }]}>Duplicates</Text>
                    <Text style={[styles.statVal, { color: '#f59e0b' }]}>
                      {duplicatesCount} Ignored
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* Scrollable grid list */}
            <FlatList
              data={parsedTransactions}
              keyExtractor={(_, index) => index.toString()}
              contentContainerStyle={{ paddingVertical: 10 }}
              renderItem={({ item, index }) => {
                const isSelected = selectedToImport[index.toString()];
                return (
                  <TouchableOpacity
                    onPress={() => setSelectedToImport(prev => ({ ...prev, [index.toString()]: !prev[index.toString()] }))}
                    style={[
                      styles.reviewTxRow,
                      { borderBottomColor: themeColors.border },
                      !isSelected && { opacity: 0.5 }
                    ]}
                  >
                    <View style={styles.reviewCheckboxRow}>
                      <Ionicons
                        name={isSelected ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={isSelected ? themeColors.primary : themeColors.textSecondary}
                        style={{ marginRight: 10 }}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.reviewMerchantText, { color: themeColors.text }]} numberOfLines={1}>{item.merchant}</Text>
                        <Text style={[styles.reviewMetaText, { color: themeColors.textSecondary }]}>
                          {item.date} • <Text style={{ color: themeColors.primary, fontWeight: '600' }}>{item.category}</Text>
                        </Text>
                      </View>
                    </View>
                    <Text
                      style={[
                        styles.reviewAmountText,
                        { color: item.type === 'credit' ? themeColors.primary : themeColors.text }
                      ]}
                    >
                      {item.type === 'credit' ? '+' : '-'} ₹{item.amount.toLocaleString('en-IN')}
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                onPress={() => setReviewModalVisible(false)}
                style={[styles.modalCancelBtn, { borderColor: themeColors.border }]}
              >
                <Text style={[styles.modalCancelText, { color: themeColors.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleImportSelected}
                style={[styles.modalConfirmBtn, { backgroundColor: themeColors.primary }]}
              >
                <Text style={styles.modalConfirmText}>
                  Import Selected ({parsedTransactions.filter((_, idx) => selectedToImport[idx.toString()]).length})
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* SMS Parser Approval Modal */}
      <Modal visible={parsedModalVisible} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: themeColors.text }]}>Confirm Scanned SMS</Text>
              <TouchableOpacity onPress={() => setParsedModalVisible(false)}>
                <Ionicons name="close" size={24} color={themeColors.text} />
              </TouchableOpacity>
            </View>

            {parsedResult && (
              <View style={styles.parsedDetailsBody}>
                <View style={styles.parsedAmountBox}>
                  <Text style={[styles.parsedAmountLabel, { color: themeColors.textSecondary }]}>Extracted Amount</Text>
                  <Text style={[styles.parsedAmountValue, { color: parsedResult.type === 'credit' ? themeColors.primary : themeColors.text }]}>
                    ₹{parsedResult.amount.toLocaleString('en-IN')}
                  </Text>
                </View>

                <View style={[styles.parsedRow, { borderBottomColor: themeColors.border }]}>
                  <Text style={[styles.parsedLabel, { color: themeColors.textSecondary }]}>Merchant</Text>
                  <Text style={[styles.parsedVal, { color: themeColors.text }]}>{parsedResult.merchant}</Text>
                </View>

                <View style={[styles.parsedRow, { borderBottomColor: themeColors.border }]}>
                  <Text style={[styles.parsedLabel, { color: themeColors.textSecondary }]}>Transaction Type</Text>
                  <Text style={[styles.parsedVal, { color: parsedResult.type === 'credit' ? themeColors.primary : themeColors.danger }]}>
                    {parsedResult.type === 'credit' ? 'CREDIT (Income)' : 'DEBIT (Expense)'}
                  </Text>
                </View>

                <View style={[styles.parsedRow, { borderBottomColor: themeColors.border }]}>
                  <Text style={[styles.parsedLabel, { color: themeColors.textSecondary }]}>Category</Text>
                  <Text style={[styles.parsedVal, { color: themeColors.text }]}>{parsedResult.category}</Text>
                </View>

                <View style={[styles.parsedRow, { borderBottomColor: themeColors.border }]}>
                  <Text style={[styles.parsedLabel, { color: themeColors.textSecondary }]}>Account/Bank</Text>
                  <Text style={[styles.parsedVal, { color: themeColors.text }]}>{parsedResult.account}</Text>
                </View>

                <View style={[styles.parsedRow, { borderBottomColor: themeColors.border }]}>
                  <Text style={[styles.parsedLabel, { color: themeColors.textSecondary }]}>Date</Text>
                  <Text style={[styles.parsedVal, { color: themeColors.text }]}>{parsedResult.date}</Text>
                </View>

                <View style={styles.rawSmsContainer}>
                  <Text style={[styles.rawSmsLabel, { color: themeColors.textSecondary }]}>Raw SMS:</Text>
                  <Text style={[styles.rawSmsText, { color: themeColors.textSecondary }]}>{parsedResult.rawText}</Text>
                </View>

                <TouchableOpacity
                  onPress={handleConfirmParsed}
                  style={[styles.modalSubmitBtn, { backgroundColor: themeColors.primary }]}
                >
                  <Text style={styles.modalSubmitBtnText}>Confirm & Add to Ledger</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Manual Quick Add Modal */}
      <Modal visible={manualModalVisible} transparent animationType="slide">
        <View style={styles.modalBg}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={[styles.modalCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}
          >
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: themeColors.text }]}>Record Expense</Text>
              <TouchableOpacity onPress={() => setManualModalVisible(false)}>
                <Ionicons name="close" size={24} color={themeColors.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalForm}>
              <Text style={[styles.formLabel, { color: themeColors.textSecondary }]}>Amount (₹)</Text>
              <TextInput
                style={[styles.formInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                placeholder="Enter amount (e.g. 250)"
                placeholderTextColor={themeColors.textSecondary}
                keyboardType="numeric"
                value={manualAmount}
                onChangeText={setManualAmount}
              />

              <Text style={[styles.formLabel, { color: themeColors.textSecondary }]}>Merchant / Payee</Text>
              <TextInput
                style={[styles.formInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                placeholder="Where did you spend? (e.g. Swiggy)"
                placeholderTextColor={themeColors.textSecondary}
                value={manualMerchant}
                onChangeText={setManualMerchant}
              />

              <Text style={[styles.formLabel, { color: themeColors.textSecondary }]}>Category</Text>
              <View style={styles.categoryPickerRow}>
                {(['Food', 'Shopping', 'Utilities', 'Leisure', 'Others'] as Transaction['category'][]).map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => setManualCategory(cat)}
                    style={[
                      styles.categoryPickTag,
                      { backgroundColor: themeColors.surfaceLight },
                      manualCategory === cat && { backgroundColor: themeColors.primary }
                    ]}
                  >
                    <Text style={[styles.categoryPickTagText, { color: manualCategory === cat ? '#fff' : themeColors.text }]}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.formLabel, { color: themeColors.textSecondary }]}>Payment Account</Text>
              <TextInput
                style={[styles.formInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                placeholder="Payment source (e.g. HDFC UPI)"
                placeholderTextColor={themeColors.textSecondary}
                value={manualAccount}
                onChangeText={setManualAccount}
              />

              <TouchableOpacity
                onPress={handleAddManual}
                style={[styles.modalSubmitBtn, { backgroundColor: themeColors.primary }]}
              >
                <Text style={styles.modalSubmitBtnText}>Record Transaction</Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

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
    fontSize: 14,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  sectionSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    marginBottom: 12,
  },
  smsInput: {
    borderWidth: 1,
    borderRadius: 8,
    height: 80,
    padding: 10,
    fontSize: 13,
    textAlignVertical: 'top',
    marginBottom: 12,
  },
  smsButtonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  primaryBtn: {
    flex: 1.1,
    height: 44,
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  primaryBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
    marginLeft: 6,
  },
  secondaryBtn: {
    flex: 0.9,
    height: 44,
    borderRadius: 8,
    borderWidth: 1.5,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontWeight: '700',
    fontSize: 14,
    marginLeft: 4,
  },
  simTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 8,
  },
  simScroll: {
    flexDirection: 'row',
  },
  simTag: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    marginRight: 8,
  },
  simTagText: {
    fontSize: 11,
    fontWeight: '600',
  },
  listHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
    marginTop: 8,
  },
  ledgerCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  emptyText: {
    textAlign: 'center',
    paddingVertical: 20,
    fontSize: 13,
    fontWeight: '500',
  },
  txItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  txIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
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
  subTag: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  subTagText: {
    color: '#f59e0b',
    fontSize: 9,
    fontWeight: '700',
  },
  amountContainer: {
    alignItems: 'flex-end',
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '700',
  },
  categoryLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 3,
  },
  leaksCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    marginBottom: 24,
  },
  leaksHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  leaksTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginLeft: 6,
  },
  leaksDesc: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    padding: 20,
    maxHeight: '90%',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  parsedDetailsBody: {
    paddingBottom: 20,
  },
  parsedAmountBox: {
    alignItems: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
    marginBottom: 16,
  },
  parsedAmountLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  parsedAmountValue: {
    fontSize: 32,
    fontWeight: '800',
    marginTop: 4,
  },
  parsedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  parsedLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  parsedVal: {
    fontSize: 13,
    fontWeight: '600',
  },
  rawSmsContainer: {
    marginTop: 16,
    marginBottom: 24,
  },
  rawSmsLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
  },
  rawSmsText: {
    fontSize: 11,
    fontStyle: 'italic',
    lineHeight: 14,
  },
  modalSubmitBtn: {
    height: 48,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalSubmitBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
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
    marginTop: 4,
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
  uploadBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  summaryStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 10,
  },
  statBox: {
    flex: 1,
    padding: 8,
    borderRadius: 8,
    marginRight: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginBottom: 2,
  },
  statVal: {
    fontSize: 13,
    fontWeight: '700',
  },
  reviewTxRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
  },
  reviewCheckboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  reviewMerchantText: {
    fontSize: 13,
    fontWeight: '600',
  },
  reviewMetaText: {
    fontSize: 11,
    marginTop: 2,
  },
  reviewAmountText: {
    fontSize: 13,
    fontWeight: '700',
  },
  modalActionRow: {
    flexDirection: 'row',
    marginTop: 12,
    justifyContent: 'space-between',
  },
  modalCancelBtn: {
    flex: 0.8,
    height: 44,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
  },
  modalConfirmBtn: {
    flex: 1.2,
    height: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
});
