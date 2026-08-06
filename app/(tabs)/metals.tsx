import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  TextInput,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path, Circle } from 'react-native-svg';
import { useNavigation, useFocusEffect } from 'expo-router';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const { width } = Dimensions.get('window');

interface MetalPrice {
  date: string;
  gold24k: number;
  gold22k: number;
  silver: number;
  platinum: number;
}

const STATIC_FALLBACK_DATA: MetalPrice[] = [
  { date: '2026-07-24', gold24k: 14433, gold22k: 13230, silver: 241.0, platinum: 5917 },
  { date: '2026-07-25', gold24k: 14493, gold22k: 13285, silver: 242.0, platinum: 5942 },
  { date: '2026-07-26', gold24k: 14493, gold22k: 13285, silver: 242.0, platinum: 5942 },
  { date: '2026-07-27', gold24k: 14589, gold22k: 13370, silver: 242.0, platinum: 5981 },
  { date: '2026-07-28', gold24k: 14417, gold22k: 13215, silver: 235.0, platinum: 5910 },
  { date: '2026-07-29', gold24k: 14351, gold22k: 13155, silver: 235.0, platinum: 5883 },
  { date: '2026-07-30', gold24k: 14433, gold22k: 13230, silver: 235.0, platinum: 5917 },
];

export default function MetalsScreen() {
  const colorScheme = useColorScheme();
  const themeColors = Colors[colorScheme];
  const navigation = useNavigation();

  // State
  const [loading, setLoading] = useState(true);
  const [isLiveSync, setIsLiveSync] = useState(false);
  const [activeChartMetal, setActiveChartMetal] = useState<'gold' | 'silver'>('gold');
  const [alertMetal, setAlertMetal] = useState<'Gold' | 'Silver'>('Gold');
  const [alertTargetPrice, setAlertTargetPrice] = useState('');
  const [alertTriggerType, setAlertTriggerType] = useState<'above' | 'below'>('below');
  const [activeAlerts, setActiveAlerts] = useState<{ id: string; metal: string; price: number; initialPrice: number; type?: 'above' | 'below'; createdAt: string }[]>([]);
  const [hasLoadedAlerts, setHasLoadedAlerts] = useState(false);
  
  // Dynamic metals data loaded from API
  const [historicalData, setHistoricalData] = useState<MetalPrice[]>(STATIC_FALLBACK_DATA);

  // Pre-schedule daily morning notifications at 9 AM containing actual bullion rates for the next 7 days
  const scheduleMorningBullionAlerts = async (goldPrice: number, silverPrice: number) => {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      if (status !== 'granted') return;

      // 1. Cancel all existing morning bullion notifications to avoid duplicate alerts
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      for (const n of scheduled) {
        if (n.content.title === "☀️ Kubera AI Morning Bullion Update") {
          await Notifications.cancelScheduledNotificationAsync(n.identifier);
        }
      }

      // 2. Pre-schedule notifications for the next 7 days
      const now = new Date();
      for (let i = 1; i <= 7; i++) {
        // Set target date at 9:00:00.000 AM
        const triggerDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 9, 0, 0, 0);
        
        await Notifications.scheduleNotificationAsync({
          content: {
            title: "☀️ Kubera AI Morning Bullion Update",
            body: `Gold (22K): ₹${goldPrice.toLocaleString('en-IN')}/g, Silver: ₹${silverPrice.toLocaleString('en-IN')}/g. Tap to view live charts!`,
            sound: true,
          },
          trigger: triggerDate as any,
        });
      }
      console.log("Successfully scheduled rolling 7-day morning price notifications at 9:00 AM.");
    } catch (err) {
      console.warn("Failed to schedule morning alerts:", err);
    }
  };

  // Fetch live prices from GoodReturns Bangalore Scraper
  const fetchLiveRates = async (showSpinner = false) => {
    try {
      if (showSpinner) setLoading(true);

      // 1. Fetch Gold page HTML
      const goldRes = await fetch('https://www.goodreturns.in/gold-rates/bangalore.html', {
        headers: { 
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' 
        }
      });
      const goldHtml = await goldRes.text();

      // Extract 24K Gold Rate
      const gold24kMatch = goldHtml.match(/stands\s+at\s+<strong>&#x20b9;([\d,]+)<\/strong>/i) || goldHtml.match(/24\s+karat\s+gold[^]*?&#x20b9;([\d,]+)/i);
      const gold24kBackup = goldHtml.match(/id="24K-price"[^>]*>&#x20b9;\s*([\d,]+)/i) || goldHtml.match(/id="24K-price"[^>]*>([\d,]+)/i);

      // Extract 22K Gold Rate
      const gold22kMatch = goldHtml.match(/&#x20b9;([\d,]+)<\/strong>\s+per\s+gram\s+for\s+22\s+karat/i) || goldHtml.match(/22\s+karat\s+gold[^]*?&#x20b9;([\d,]+)/i);
      const gold22kBackup = goldHtml.match(/id="22K-price"[^>]*>&#x20b9;\s*([\d,]+)/i) || goldHtml.match(/id="22K-price"[^>]*>([\d,]+)/i);

      let parsedGold24k = 14433;
      let parsedGold22k = 13230;

      if (gold24kMatch && gold24kMatch[1]) {
        parsedGold24k = parseInt(gold24kMatch[1].replace(/,/g, ''), 10);
      } else if (gold24kBackup && gold24kBackup[1]) {
        parsedGold24k = parseInt(gold24kBackup[1].replace(/,/g, ''), 10);
      }

      if (gold22kMatch && gold22kMatch[1]) {
        parsedGold22k = parseInt(gold22kMatch[1].replace(/,/g, ''), 10);
      } else if (gold22kBackup && gold22kBackup[1]) {
        parsedGold22k = parseInt(gold22kBackup[1].replace(/,/g, ''), 10);
      }

      // 2. Fetch Silver page HTML
      const silverRes = await fetch('https://www.goodreturns.in/silver-rates/bangalore.html', {
        headers: { 
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' 
        }
      });
      const silverHtml = await silverRes.text();

      const silverMatch = silverHtml.match(/today\s+is\s+<strong>&#x20b9;([\d,]+)<\/strong>/i) || silverHtml.match(/silver\s+in\s+Bangalore[^]*?&#x20b9;([\d,]+)/i);
      const silverBackup = silverHtml.match(/id="silver-1g-price"[^>]*>&#x20b9;\s*([\d,]+)/i) || silverHtml.match(/id="silver-1g-price"[^>]*>([\d,]+)/i);

      let parsedSilver = 235.0;
      if (silverMatch && silverMatch[1]) {
        parsedSilver = parseFloat(silverMatch[1].replace(/,/g, ''));
      } else if (silverBackup && silverBackup[1]) {
        parsedSilver = parseFloat(silverBackup[1].replace(/,/g, ''));
      }

      const parsedPlatinum = Math.round(parsedGold24k * 0.41);

      // Format today's date locally in YYYY-MM-DD
      const todayStr = new Date().toISOString().split('T')[0];
      const liveRate = {
        gold24k: parsedGold24k,
        gold22k: parsedGold22k,
        silver: parsedSilver,
        platinum: parsedPlatinum,
      };

      // Load history from state or static base, fill missing days up to today, and keep 7 days
      const currentHistoryList = historicalData.length > 0 ? historicalData : STATIC_FALLBACK_DATA;
      
      const updatedHistory = [...currentHistoryList];
      let lastDate = new Date(updatedHistory[updatedHistory.length - 1].date);
      const today = new Date(todayStr);

      while (lastDate < today) {
        lastDate.setDate(lastDate.getDate() + 1);
        const dateStr = lastDate.toISOString().split('T')[0];
        if (dateStr === todayStr) {
          updatedHistory.push({ date: todayStr, ...liveRate });
        } else {
          const lastItem = updatedHistory[updatedHistory.length - 1];
          updatedHistory.push({
            date: dateStr,
            gold24k: lastItem.gold24k,
            gold22k: lastItem.gold22k,
            silver: lastItem.silver,
            platinum: lastItem.platinum,
          });
        }
      }

      if (updatedHistory[updatedHistory.length - 1].date === todayStr) {
        updatedHistory[updatedHistory.length - 1] = { date: todayStr, ...liveRate };
      }

      const finalHistory = updatedHistory.slice(-7);
      setHistoricalData(finalHistory);
      await AsyncStorage.setItem('kubera_metals_history', JSON.stringify(finalHistory));
      setIsLiveSync(true);

      // Pre-schedule rolling morning notifications with these latest prices!
      scheduleMorningBullionAlerts(parsedGold22k, parsedSilver);
    } catch (e) {
      console.warn('GoodReturns live web scraper failed, using static fallback:', e);
      setIsLiveSync(false);
      // Fallback stays as STATIC_FALLBACK_DATA
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  // Fetch rates initially on mount
  useEffect(() => {
    fetchLiveRates(true);
  }, []);

  // Poll rates every 30 seconds while this screen is focused
  useFocusEffect(
    React.useCallback(() => {
      fetchLiveRates(false);
      
      const intervalId = setInterval(() => {
        fetchLiveRates(false);
      }, 30000);

      return () => {
        clearInterval(intervalId);
      };
    }, [historicalData])
  );

  // Request notifications permissions on mount
  useEffect(() => {
    const requestPermissions = async () => {
      try {
        const { status } = await Notifications.getPermissionsAsync();
        if (status !== 'granted') {
          await Notifications.requestPermissionsAsync();
        }
      } catch (err) {
        console.warn('Failed to request notifications permission:', err);
      }
    };
    requestPermissions();
  }, []);

  // Load persisted alerts & history on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        const storedAlerts = await AsyncStorage.getItem('kubera_metals_alerts');
        if (storedAlerts) {
          setActiveAlerts(JSON.parse(storedAlerts));
        }

        const storedHistory = await AsyncStorage.getItem('kubera_metals_history');
        if (storedHistory) {
          setHistoricalData(JSON.parse(storedHistory));
        } else {
          setHistoricalData(STATIC_FALLBACK_DATA);
        }
      } catch (err) {
        console.warn('Failed to load persisted metals data:', err);
      } finally {
        setHasLoadedAlerts(true);
      }
    };
    loadData();
  }, []);

  // Save active alerts on changes
  useEffect(() => {
    if (!hasLoadedAlerts) return;
    const saveAlerts = async () => {
      try {
        await AsyncStorage.setItem('kubera_metals_alerts', JSON.stringify(activeAlerts));
      } catch (err) {
        console.warn('Failed to save alerts:', err);
      }
    };
    saveAlerts();
  }, [activeAlerts, hasLoadedAlerts]);

  // Check active alerts whenever rates update
  useEffect(() => {
    if (activeAlerts.length === 0 || historicalData.length < 2) return;
    
    const latest = historicalData[historicalData.length - 1];
    const prev = historicalData[historicalData.length - 2];
    const triggered: string[] = [];
    
    const alertsToKeep = activeAlerts.filter(alert => {
      let currentPrice = 0;
      let prevPrice = 0;
      
      if (alert.metal === 'Gold') {
        currentPrice = latest.gold22k;
        prevPrice = prev.gold22k;
        prevPrice = prev ? prev.gold22k : currentPrice;
      } else if (alert.metal === 'Silver') {
        currentPrice = latest.silver;
        prevPrice = prev ? prev.silver : currentPrice;
      }

      // Read trigger type (above / below), default to original auto-calculated bounds for legacy items
      const alertType = alert.type || (alert.price >= alert.initialPrice ? 'above' : 'below');
      let triggeredNow = false;

      if (alertType === 'above') {
        triggeredNow = currentPrice >= alert.price;
      } else {
        triggeredNow = currentPrice <= alert.price;
      }

      if (triggeredNow) {
        triggered.push(`${alert.metal} (22K) has reached ₹${currentPrice.toLocaleString('en-IN')} (Target: ${alertType === 'above' ? '≥' : '≤'} ₹${alert.price.toLocaleString('en-IN')})`);
        return false; // Triggered! Filter out.
      }
      return true; // Keep alert active.
    });

    if (triggered.length > 0) {
      if (alertsToKeep.length !== activeAlerts.length) {
        setActiveAlerts(alertsToKeep);
        triggered.forEach(async (msg) => {
          try {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: "🔔 Kubera AI Price Alert",
                body: msg,
                sound: true,
              },
              trigger: null,
            });
          } catch (err) {
            console.warn('Failed to send notification:', err);
          }
          Alert.alert('🔔 Kubera AI Price Alert', msg);
        });
      }
    }
  }, [historicalData, activeAlerts, hasLoadedAlerts]);

  // Live Rates (Latest entries in history)
  const latestRate = historicalData[historicalData.length - 1] || STATIC_FALLBACK_DATA[STATIC_FALLBACK_DATA.length - 1];
  const prevRate = historicalData[historicalData.length - 2] || STATIC_FALLBACK_DATA[STATIC_FALLBACK_DATA.length - 2];

  const gold22kChange = latestRate.gold22k - prevRate.gold22k;
  const gold22kChangePct = prevRate.gold22k > 0 ? (gold22kChange / prevRate.gold22k) * 100 : 0;

  const silverChange = latestRate.silver - prevRate.silver;
  const silverChangePct = prevRate.silver > 0 ? (silverChange / prevRate.silver) * 100 : 0;

  // Render SVG Sparkline
  const renderSparkline = () => {
    const dataPoints = historicalData.map((d) => 
      activeChartMetal === 'gold' ? d.gold22k : d.silver
    );
    const min = Math.min(...dataPoints);
    const max = Math.max(...dataPoints);
    const range = max - min || 1;

    const chartWidth = width - 64;
    const chartHeight = 120;
    const padding = 15;

    const points = dataPoints.map((val, idx) => {
      const x = padding + (idx * (chartWidth - padding * 2)) / (dataPoints.length - 1);
      const y = chartHeight - padding - ((val - min) * (chartHeight - padding * 2)) / range;
      return { x, y };
    });

    let pathD = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      pathD += ` L ${points[i].x} ${points[i].y}`;
    }

    return (
      <View style={styles.chartWrapper}>
        <Svg width={chartWidth} height={chartHeight}>
          <Path
            d={pathD}
            fill="none"
            stroke={activeChartMetal === 'gold' ? '#f59e0b' : '#94a3b8'}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {points.map((p, idx) => (
            <Circle
              key={idx}
              cx={p.x}
              cy={p.y}
              r={idx === points.length - 1 ? 5 : 3}
              fill={activeChartMetal === 'gold' ? '#f59e0b' : '#94a3b8'}
            />
          ))}
        </Svg>
        <View style={styles.chartLabelRow}>
          <Text style={[styles.chartBoundText, { color: themeColors.textSecondary }]}>
            Low: ₹{(activeChartMetal === 'gold' ? min : min.toFixed(2)).toLocaleString('en-IN')}
          </Text>
          <Text style={[styles.chartBoundText, { color: themeColors.textSecondary }]}>
            High: ₹{(activeChartMetal === 'gold' ? max : max.toFixed(2)).toLocaleString('en-IN')}
          </Text>
        </View>
      </View>
    );
  };

  const handleCreateAlert = () => {
    const priceVal = parseFloat(alertTargetPrice);
    if (isNaN(priceVal) || priceVal <= 0) {
      Alert.alert('Invalid Price', 'Please enter a valid target alert price.');
      return;
    }

    const latest = historicalData[historicalData.length - 1] || STATIC_FALLBACK_DATA[STATIC_FALLBACK_DATA.length - 1];
    const initialPrice = alertMetal === 'Gold' ? latest.gold22k : latest.silver;

    const newAlert = {
      id: Math.random().toString(36).substring(2, 9),
      metal: alertMetal,
      price: priceVal,
      initialPrice: initialPrice,
      type: alertTriggerType,
      createdAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) + ', ' + new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    };

    setActiveAlerts([newAlert, ...activeAlerts]);
    setAlertTargetPrice('');
    Alert.alert(
      'Price Alert Set',
      `We'll notify you if local spot ${alertMetal === 'Gold' ? 'Gold (22K)' : 'Silver'} rate goes ${alertTriggerType === 'above' ? 'above' : 'below'} ₹${priceVal.toLocaleString('en-IN')}.`
    );
  };

  const handleDeleteAlert = (id: string) => {
    setActiveAlerts(activeAlerts.filter(a => a.id !== id));
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        
        {/* Live Spot Cards */}
        <View style={styles.titleRow}>
          <Text style={[styles.sectionTitle, { color: themeColors.text }]}>Live Bullion Spot Rates (India)</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity onPress={() => fetchLiveRates(true)} style={{ marginRight: 10, padding: 4 }}>
              <Ionicons name="refresh" size={18} color={themeColors.primary} />
            </TouchableOpacity>
            <View style={[styles.statusBadge, { backgroundColor: isLiveSync ? '#10b98112' : '#f59e0b12', borderColor: isLiveSync ? '#10b98135' : '#f59e0b35' }]}>
              <View style={[styles.statusDot, { backgroundColor: isLiveSync ? '#10b981' : '#f59e0b' }]} />
              <Text style={[styles.statusBadgeText, { color: isLiveSync ? '#10b981' : '#f59e0b' }]}>
                {isLiveSync ? 'Live Sync' : 'Offline Fallback'}
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.spotGrid}>
          
          {/* Gold Card (Primary 22K Jewelry Gold) */}
          <View style={[styles.spotCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
            <View style={styles.metalHeader}>
              <Ionicons name="sunny" size={20} color="#f59e0b" />
              <Text style={[styles.metalLabel, { color: themeColors.textSecondary }]}>GOLD (22K JEWELRY)</Text>
            </View>
            <Text style={[styles.spotPrice, { color: themeColors.text }]}>
              ₹{latestRate.gold22k.toLocaleString('en-IN')}<Text style={styles.gramText}>/g</Text>
            </Text>
            <View style={styles.changeRow}>
              <Ionicons
                name={gold22kChange >= 0 ? 'arrow-up' : 'arrow-down'}
                size={12}
                color={gold22kChange >= 0 ? themeColors.primary : themeColors.danger}
              />
              <Text style={[styles.changeText, { color: gold22kChange >= 0 ? themeColors.primary : themeColors.danger }]}>
                ₹{Math.abs(gold22kChange)} ({gold22kChange >= 0 ? '+' : ''}{gold22kChangePct.toFixed(2)}%)
              </Text>
            </View>
            <Text style={[styles.subPriceText, { color: themeColors.textSecondary }]}>
              Pure 24K Gold: ₹{latestRate.gold24k.toLocaleString('en-IN')}/g
            </Text>
          </View>

          {/* Silver Card */}
          <View style={[styles.spotCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
            <View style={styles.metalHeader}>
              <Ionicons name="sparkles" size={18} color="#94a3b8" />
              <Text style={[styles.metalLabel, { color: themeColors.textSecondary }]}>SILVER (99.9)</Text>
            </View>
            <Text style={[styles.spotPrice, { color: themeColors.text }]}>
              ₹{latestRate.silver.toLocaleString('en-IN')}<Text style={styles.gramText}>/g</Text>
            </Text>
            <View style={styles.changeRow}>
              <Ionicons
                name={silverChange >= 0 ? 'arrow-up' : 'arrow-down'}
                size={12}
                color={silverChange >= 0 ? themeColors.primary : themeColors.danger}
              />
              <Text style={[styles.changeText, { color: silverChange >= 0 ? themeColors.primary : themeColors.danger }]}>
                ₹{Math.abs(silverChange).toFixed(2)} ({silverChange >= 0 ? '+' : ''}{silverChangePct.toFixed(2)}%)
              </Text>
            </View>
            <Text style={[styles.subPriceText, { color: themeColors.textSecondary }]}>
              Per Kilogram: ₹{(latestRate.silver * 1000).toLocaleString('en-IN')}
            </Text>
          </View>
        </View>

        {/* 1-Week History Trend Chart */}
        <View style={[styles.card, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
          <View style={styles.chartHeaderRow}>
            <Text style={[styles.cardTitle, { color: themeColors.text }]}>7-Day Price History</Text>
            <View style={styles.toggleRow}>
              <TouchableOpacity
                onPress={() => setActiveChartMetal('gold')}
                style={[styles.toggleBtn, activeChartMetal === 'gold' && { backgroundColor: '#f59e0b20', borderColor: '#f59e0b' }]}
              >
                <Text style={[styles.toggleText, { color: activeChartMetal === 'gold' ? '#f59e0b' : themeColors.textSecondary }]}>Gold</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setActiveChartMetal('silver')}
                style={[styles.toggleBtn, activeChartMetal === 'silver' && { backgroundColor: '#94a3b820', borderColor: '#94a3b8' }]}
              >
                <Text style={[styles.toggleText, { color: activeChartMetal === 'silver' ? '#64748b' : themeColors.textSecondary }]}>Silver</Text>
              </TouchableOpacity>
            </View>
          </View>

          {renderSparkline()}

          {/* Historical Days List */}
          <View style={styles.historyList}>
            {historicalData.map((h, index) => {
              const val = activeChartMetal === 'gold' ? h.gold22k : h.silver;
              const prevVal = index > 0 ? (activeChartMetal === 'gold' ? historicalData[index - 1].gold22k : historicalData[index - 1].silver) : val;
              const chg = val - prevVal;
              const chgPct = prevVal > 0 ? (chg / prevVal) * 100 : 0;
              const formattedDate = new Date(h.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

              return (
                <View key={h.date} style={[styles.historyRow, index < historicalData.length - 1 && { borderBottomColor: themeColors.border }]}>
                  <Text style={[styles.historyDate, { color: themeColors.text }]}>{formattedDate}</Text>
                  <View style={styles.historyValues}>
                    <Text style={[styles.historyPrice, { color: themeColors.text }]}>
                      ₹{(activeChartMetal === 'gold' ? val : val.toFixed(2)).toLocaleString('en-IN')}
                    </Text>
                    {index > 0 && (
                      <Text style={[styles.historyChange, { color: chg >= 0 ? themeColors.primary : themeColors.danger }]}>
                        {chg >= 0 ? '+' : ''}{chgPct.toFixed(2)}%
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Investment Instruments */}
        <Text style={[styles.sectionTitle, { color: themeColors.text, marginTop: 12 }]}>Gold & Silver Investment Vehicles</Text>
        
        {/* Sovereign Gold Bonds */}
        <View style={[styles.card, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
          <View style={styles.vehicleHeader}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>Tax Free Capital Gains</Text>
            </View>
            <Text style={[styles.vehicleTitle, { color: themeColors.text }]}>Sovereign Gold Bonds (SGB)</Text>
          </View>
          <Text style={[styles.vehicleDesc, { color: themeColors.textSecondary }]}>
            Issued by the RBI. Pays **2.50% annual interest** paid semi-annually. Zero capital gains tax if held till maturity (8 years). Fully backed by the Government of India.
          </Text>
          <View style={styles.specRow}>
            <View style={styles.specCol}>
              <Text style={[styles.specLabel, { color: themeColors.textSecondary }]}>Yield</Text>
              <Text style={[styles.specValue, { color: themeColors.text }]}>2.5% + Capital Gain</Text>
            </View>
            <View style={styles.specCol}>
              <Text style={[styles.specLabel, { color: themeColors.textSecondary }]}>Liquidity</Text>
              <Text style={[styles.specValue, { color: themeColors.text }]}>Traded on NSE/BSE</Text>
            </View>
          </View>
        </View>

        {/* Gold ETFs */}
        <View style={[styles.card, { backgroundColor: themeColors.surface, borderColor: themeColors.border, marginTop: 12 }]}>
          <View style={styles.vehicleHeader}>
            <View style={[styles.badge, { backgroundColor: '#3b82f615' }]}>
              <Text style={[styles.badgeText, { color: '#3b82f6' }]}>High Liquidity</Text>
            </View>
            <Text style={[styles.vehicleTitle, { color: themeColors.text }]}>Gold BeES & ETFs</Text>
          </View>
          <Text style={[styles.vehicleDesc, { color: themeColors.textSecondary }]}>
            Trade units representing physical gold on the stock exchange. Buy & sell instantly via your Zerodha demat account. No making charges or storage security risks.
          </Text>
          <View style={styles.specRow}>
            <View style={styles.specCol}>
              <Text style={[styles.specLabel, { color: themeColors.textSecondary }]}>Slippage</Text>
              <Text style={[styles.specValue, { color: themeColors.text }]}>Extremely Low</Text>
            </View>
            <View style={styles.specCol}>
              <Text style={[styles.specLabel, { color: themeColors.textSecondary }]}>Minimum Investment</Text>
              <Text style={[styles.specValue, { color: themeColors.text }]}>1 Unit (~₹65)</Text>
            </View>
          </View>
        </View>

        {/* Set Price Alert */}
        <View style={[styles.card, { backgroundColor: themeColors.surface, borderColor: themeColors.border, marginTop: 12 }]}>
          <Text style={[styles.cardTitle, { color: themeColors.text }]}>⚡ Setup Bullion Price Alert</Text>
          <View style={styles.alertForm}>
            <View style={styles.metalToggleRow}>
              <TouchableOpacity
                onPress={() => setAlertMetal('Gold')}
                style={[styles.metalToggleBtn, alertMetal === 'Gold' && { backgroundColor: themeColors.primary }]}
              >
                <Text style={[styles.metalToggleTxt, { color: alertMetal === 'Gold' ? '#fff' : themeColors.text }]}>Gold (22K)</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setAlertMetal('Silver')}
                style={[styles.metalToggleBtn, alertMetal === 'Silver' && { backgroundColor: themeColors.primary }]}
              >
                <Text style={[styles.metalToggleTxt, { color: alertMetal === 'Silver' ? '#fff' : themeColors.text }]}>Silver</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.formLabel, { color: themeColors.textSecondary, marginTop: 10 }]}>Alert Condition</Text>
            <View style={styles.metalToggleRow}>
              <TouchableOpacity
                onPress={() => setAlertTriggerType('below')}
                style={[styles.metalToggleBtn, alertTriggerType === 'below' && { backgroundColor: themeColors.primary }]}
              >
                <Text style={[styles.metalToggleTxt, { color: alertTriggerType === 'below' ? '#fff' : themeColors.text }]}>📉 Falls Below</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setAlertTriggerType('above')}
                style={[styles.metalToggleBtn, alertTriggerType === 'above' && { backgroundColor: themeColors.primary }]}
              >
                <Text style={[styles.metalToggleTxt, { color: alertTriggerType === 'above' ? '#fff' : themeColors.text }]}>📈 Rises Above</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.formLabel, { color: themeColors.textSecondary, marginTop: 10 }]}>Trigger Price (₹/gram)</Text>
            <View style={styles.alertInputRow}>
              <TextInput
                style={[styles.alertInput, { color: themeColors.text, borderColor: themeColors.border, backgroundColor: themeColors.surfaceLight }]}
                placeholder={alertMetal === 'Gold' ? 'e.g. 14000' : 'e.g. 235'}
                placeholderTextColor={themeColors.textSecondary}
                keyboardType="numeric"
                value={alertTargetPrice}
                onChangeText={setAlertTargetPrice}
              />
              <TouchableOpacity onPress={handleCreateAlert} style={[styles.alertSubmitBtn, { backgroundColor: themeColors.primary }]}>
                <Text style={styles.alertSubmitText}>Set Alert</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Active Alerts List */}
          <View style={styles.activeAlertsBox}>
            <Text style={[styles.activeAlertsLabel, { color: themeColors.text }]}>Active Price Alerts ({activeAlerts.length})</Text>
            {activeAlerts.length === 0 ? (
              <Text style={[styles.emptyAlertsText, { color: themeColors.textSecondary }]}>
                No active alerts. Use the setup form above to add a Gold (22K) or Silver target alert.
              </Text>
            ) : (
              activeAlerts.map(a => (
                <View key={a.id} style={[styles.activeAlertRow, { borderBottomColor: themeColors.border }]}>
                  <View style={styles.alertInfo}>
                    <Text style={[styles.activeAlertText, { color: themeColors.text }]}>
                      🔔 Notify if {a.metal === 'Gold' ? 'Gold (22K)' : 'Silver'} {(a.type || (a.price >= a.initialPrice ? 'above' : 'below')) === 'above' ? 'rises above' : 'falls below'} ₹{a.price.toLocaleString('en-IN')}/g
                    </Text>
                    <Text style={[styles.alertTimeText, { color: themeColors.textSecondary }]}>
                      Set: {a.createdAt}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleDeleteAlert(a.id)} style={styles.deleteBtn}>
                    <Ionicons name="trash-outline" size={14} color={themeColors.danger} />
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  alertInfo: {
    flexDirection: 'column',
    flex: 0.9,
  },
  alertTimeText: {
    fontSize: 9,
    fontWeight: '500',
    marginTop: 2,
  },
  emptyAlertsText: {
    fontSize: 11,
    fontWeight: '500',
    fontStyle: 'italic',
    paddingVertical: 12,
    textAlign: 'center',
  },
  deleteBtn: {
    padding: 6,
  },
  center: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 0.5,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 4,
  },
  statusBadgeText: {
    fontSize: 9,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  spotGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  spotCard: {
    flex: 0.485,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  metalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  metalLabel: {
    fontSize: 9,
    fontWeight: '700',
    marginLeft: 6,
    letterSpacing: 0.5,
  },
  spotPrice: {
    fontSize: 16,
    fontWeight: '800',
  },
  gramText: {
    fontSize: 11,
    fontWeight: '500',
  },
  changeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  changeText: {
    fontSize: 10,
    fontWeight: '600',
    marginLeft: 2,
  },
  subPriceText: {
    fontSize: 8.5,
    fontWeight: '500',
    marginTop: 10,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  chartHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  toggleRow: {
    flexDirection: 'row',
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.15)',
  },
  toggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 0.5,
    borderColor: 'transparent',
  },
  toggleText: {
    fontSize: 10,
    fontWeight: '700',
  },
  chartWrapper: {
    alignItems: 'center',
    marginBottom: 16,
  },
  chartLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 8,
    marginTop: 6,
  },
  chartBoundText: {
    fontSize: 9,
    fontWeight: '600',
  },
  historyList: {
    marginTop: 10,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.1)',
  },
  historyDate: {
    fontSize: 12,
    fontWeight: '600',
  },
  historyValues: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  historyPrice: {
    fontSize: 12,
    fontWeight: '700',
  },
  historyChange: {
    fontSize: 10,
    fontWeight: '600',
    marginLeft: 10,
    width: 50,
    textAlign: 'right',
  },
  vehicleHeader: {
    flexDirection: 'column-reverse',
    marginBottom: 8,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#10b98115',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
    marginTop: 4,
  },
  badgeText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#10b981',
  },
  vehicleTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  vehicleDesc: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '500',
  },
  specRow: {
    flexDirection: 'row',
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.1)',
    paddingTop: 10,
  },
  specCol: {
    flex: 1,
  },
  specLabel: {
    fontSize: 8,
    fontWeight: '600',
  },
  specValue: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  alertForm: {
    marginTop: 12,
  },
  metalToggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metalToggleBtn: {
    flex: 0.48,
    height: 38,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  metalToggleTxt: {
    fontSize: 11,
    fontWeight: '700',
  },
  formLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 4,
  },
  alertInputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  alertInput: {
    flex: 0.68,
    height: 40,
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  alertSubmitBtn: {
    flex: 0.28,
    height: 40,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  alertSubmitText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  activeAlertsBox: {
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.1)',
    paddingTop: 12,
  },
  activeAlertsLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 8,
  },
  activeAlertRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 0.5,
  },
  activeAlertText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
