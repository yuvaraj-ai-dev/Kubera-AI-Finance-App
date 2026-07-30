import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { FinanceStorage, UserProfile, Transaction, StockHolding, MutualFundSIP, FinancialGoal, Budget } from '@/lib/storage';
import { queryGeminiCFO, ChatMessage } from '@/lib/gemini';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

const QUICK_CHIPS = [
  { text: "Analyze spending leaks", label: "Leaks" },
  { text: "Old vs New Tax Regime?", label: "Tax Regime" },
  { text: "Check my emergency fund", label: "Emergency" },
  { text: "Gold (22K) vs Silver trend", label: "Bullion Trend" }
];

export default function CFOChatScreen() {
  const colorScheme = useColorScheme();
  const themeColors = Colors[colorScheme];
  const navigation = useNavigation();

  // State
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [stocks, setStocks] = useState<StockHolding[]>([]);
  const [funds, setFunds] = useState<MutualFundSIP[]>([]);
  const [goals, setGoals] = useState<FinancialGoal[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [aiResponding, setAiResponding] = useState(false);

  // API Key management
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [apiKeyField, setApiKeyField] = useState('');

  const scrollViewRef = useRef<ScrollView>(null);

  // Load context data
  const loadContext = async (showSpinner = false) => {
    try {
      if (showSpinner) setLoading(true);
      const prof = await FinanceStorage.getProfile();
      const txs = await FinanceStorage.getTransactions();
      const stks = await FinanceStorage.getStocks();
      const fnds = await FinanceStorage.getFunds();
      const gls = await FinanceStorage.getGoals();
      const bdg = await FinanceStorage.getBudgets();

      setProfile(prof);
      setTransactions(txs);
      setStocks(stks);
      setFunds(fnds);
      setGoals(gls);
      setBudgets(bdg);

      if (prof && prof.geminiApiKey) {
        setApiKeyField(prof.geminiApiKey);
      }
      
      // Initialize with CFO greeting
      if (messages.length === 0) {
        const nameToUse = prof ? prof.name : 'Rajesh';
        setMessages([
          {
            sender: 'cfo',
            text: `Namaste ${nameToUse}! I am your Kubera AI Copilot. 

I've scanned your financial profile:
• Net Worth: ₹${(stks.reduce((acc, s) => acc + s.quantity * s.ltp, 0) + fnds.reduce((acc, f) => acc + f.currentValue, 0) + 145000).toLocaleString('en-IN')}
• Emergency Fund: 50% target met
• Budget Alert: Leisure spending near its limit

Ask me anything about tax saving slabs, investment SIPs, duplicates/leaks detection, or goal tracking.`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadContext(true);
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadContext(false); // Silent reload on focus
    });
    return unsubscribe;
  }, [navigation]);

  // Save API Key
  const handleSaveApiKey = async () => {
    if (!profile) return;
    try {
      const updatedProfile = { ...profile, geminiApiKey: apiKeyField.trim() };
      setProfile(updatedProfile);
      await FinanceStorage.saveProfile(updatedProfile);
      setShowKeyInput(false);
      Alert.alert('Key Saved', 'Gemini API key updated successfully. CFO will now answer using real-time generative intelligence.');
    } catch (e) {
      console.error(e);
    }
  };

  // Send Message
  const handleSendMessage = async (textToSend: string) => {
    if (!textToSend.trim() || !profile) return;

    const userMsg: ChatMessage = {
      sender: 'user',
      text: textToSend.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInputText('');
    setAiResponding(true);

    // Scroll to bottom
    setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);

    try {
      const cfoText = await queryGeminiCFO(
        profile.geminiApiKey,
        textToSend.trim(),
        messages,
        {
          profile,
          transactions,
          stocks,
          funds,
          goals,
          budgets,
        }
      );

      const cfoMsg: ChatMessage = {
        sender: 'cfo',
        text: cfoText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, cfoMsg]);
    } catch (e) {
      console.error(e);
    } finally {
      setAiResponding(false);
      setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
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
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        
        {/* Gemini API Settings Banner */}
        <View style={[styles.keyBanner, { backgroundColor: themeColors.surface, borderBottomColor: themeColors.border }]}>
          <View style={styles.keyBannerHeader}>
            <View style={styles.keyStatusRow}>
              <Ionicons 
                name="logo-google" 
                size={16} 
                color={profile?.geminiApiKey ? themeColors.primary : themeColors.secondary} 
              />
              <Text style={[styles.keyStatusText, { color: themeColors.text }]}>
                {profile?.geminiApiKey ? 'Gemini AI CFO Live' : 'AI Offline Fallback (Using CFO Mock)'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setShowKeyInput(!showKeyInput)} style={styles.keyToggleBtn}>
              <Text style={[styles.keyToggleText, { color: themeColors.primary }]}>
                {showKeyInput ? 'Close' : 'Setup Key'}
              </Text>
            </TouchableOpacity>
          </View>

          {showKeyInput && (
            <View style={styles.keyForm}>
              <TextInput
                style={[styles.keyInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                placeholder="Paste Gemini API Key here..."
                placeholderTextColor={themeColors.textSecondary}
                secureTextEntry
                value={apiKeyField}
                onChangeText={setApiKeyField}
              />
              <TouchableOpacity onPress={handleSaveApiKey} style={[styles.keySaveBtn, { backgroundColor: themeColors.primary }]}>
                <Text style={styles.keySaveBtnText}>Save Key</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Chat Thread */}
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.chatScrollContent}
          onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
        >
          {messages.map((msg, index) => (
            <View
              key={index}
              style={[
                styles.messageRow,
                msg.sender === 'user' ? styles.userRow : styles.cfoRow
              ]}
            >
              {msg.sender === 'cfo' && (
                <View style={[styles.avatarContainer, { backgroundColor: themeColors.surfaceLight }]}>
                  <Ionicons name="sparkles" size={14} color={themeColors.primary} />
                </View>
              )}
              <View
                style={[
                  styles.bubble,
                  msg.sender === 'user'
                    ? [styles.userBubble, { backgroundColor: themeColors.primary }]
                    : [styles.cfoBubble, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]
                ]}
              >
                <Text
                  style={[
                    styles.messageText,
                    msg.sender === 'user' ? styles.userMessageText : { color: themeColors.text }
                  ]}
                >
                  {msg.text}
                </Text>
                <Text
                  style={[
                    styles.timestamp,
                    msg.sender === 'user' ? styles.userTimestampText : { color: themeColors.textSecondary }
                  ]}
                >
                  {msg.timestamp}
                </Text>
              </View>
            </View>
          ))}

          {aiResponding && (
            <View style={[styles.messageRow, styles.cfoRow]}>
              <View style={[styles.avatarContainer, { backgroundColor: themeColors.surfaceLight }]}>
                <Ionicons name="sparkles" size={14} color={themeColors.primary} />
              </View>
              <View style={[styles.bubble, styles.cfoBubble, { backgroundColor: themeColors.surface, borderColor: themeColors.border, paddingVertical: 14 }]}>
                <ActivityIndicator size="small" color={themeColors.primary} />
              </View>
            </View>
          )}
        </ScrollView>

        {/* Suggestion Chips */}
        <View style={styles.chipsContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll}>
            {QUICK_CHIPS.map((chip, index) => (
              <TouchableOpacity
                key={index}
                disabled={aiResponding}
                onPress={() => handleSendMessage(chip.text)}
                style={[styles.chipTag, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}
              >
                <Text style={[styles.chipText, { color: themeColors.text }]}>{chip.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Input Bar */}
        <View style={[styles.inputBar, { backgroundColor: themeColors.surface, borderTopColor: themeColors.border }]}>
          <TextInput
            style={[styles.chatInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
            placeholder="Ask your Personal CFO..."
            placeholderTextColor={themeColors.textSecondary}
            value={inputText}
            onChangeText={setInputText}
            editable={!aiResponding}
          />
          <TouchableOpacity
            onPress={() => handleSendMessage(inputText)}
            disabled={aiResponding || !inputText.trim()}
            style={[
              styles.sendBtn,
              { backgroundColor: inputText.trim() ? themeColors.primary : themeColors.surfaceLight }
            ]}
          >
            <Ionicons name="send" size={16} color={inputText.trim() ? '#fff' : themeColors.textSecondary} />
          </TouchableOpacity>
        </View>

      </KeyboardAvoidingView>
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
  keyBanner: {
    borderBottomWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  keyBannerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  keyStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  keyStatusText: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 6,
  },
  keyToggleBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  keyToggleText: {
    fontSize: 11,
    fontWeight: '700',
  },
  keyForm: {
    flexDirection: 'row',
    marginTop: 10,
  },
  keyInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 6,
    height: 36,
    paddingHorizontal: 10,
    fontSize: 12,
    marginRight: 8,
  },
  keySaveBtn: {
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  keySaveBtnText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  chatScrollContent: {
    padding: 16,
    paddingBottom: 20,
  },
  messageRow: {
    flexDirection: 'row',
    marginVertical: 8,
    alignItems: 'flex-end',
  },
  userRow: {
    justifyContent: 'flex-end',
  },
  cfoRow: {
    justifyContent: 'flex-start',
  },
  avatarContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    marginBottom: 4,
  },
  bubble: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: '80%',
  },
  userBubble: {
    borderBottomRightRadius: 4,
  },
  cfoBubble: {
    borderBottomLeftRadius: 4,
    borderWidth: 1,
  },
  messageText: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '500',
  },
  userMessageText: {
    color: '#fff',
  },
  timestamp: {
    fontSize: 8,
    alignSelf: 'flex-end',
    marginTop: 6,
  },
  userTimestampText: {
    color: 'rgba(255, 255, 255, 0.7)',
  },
  chipsContainer: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.08)',
  },
  chipsScroll: {
    paddingLeft: 16,
  },
  chipTag: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    marginRight: 8,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  inputBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    alignItems: 'center',
  },
  chatInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    height: 40,
    paddingHorizontal: 16,
    fontSize: 13.5,
    marginRight: 10,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
