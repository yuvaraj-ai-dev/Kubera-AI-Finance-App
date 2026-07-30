# Kubera App

Kubera App is a premium personal finance utility built with Expo and React Native. It offers a modern mobile-first UI for tracking expenses, managing recurring payments, evaluating financial goals, and interacting with an AI finance copilot.

## 🚀 Project Overview

Kubera App helps users take control of their spending with smart automation, visual insights, and AI-driven guidance.

Key capabilities:
- Expense and transaction tracking with manual entry and SMS/statement parsing.
- Recurring bill scheduling and approval workflow.
- Financial planning tools for goals, tax optimization, and savings projections.
- Intelligent CFO chat powered by Gemini API support.
- Live-style market tickers and category-based spending review.

## 🎯 User Interface & Screens

The app is designed as a tabbed, mobile-first experience with polished cards, informative banners, and clear action prompts.

### 1. Dashboard
- Summary of net worth, assets, liabilities, and monthly health metrics.
- Live-style Nifty and Sensex tickers for market context.
- Alerts for upcoming bills, budget limits, and recurring dues.
- Clipboard detection for quick transaction capture from SMS content.

### 2. Expenses
- Transaction ledger with categorized spending and subscription detection.
- Manual transaction entry and clean merchant tagging.
- PDF / CSV statement import support with smart parsing.
- Duplicate detection and review workflow for transaction imports.

### 3. CFO Chat
- AI-powered conversational assistant for finance analysis.
- Gemini API integration for natural language advice and financial insights.
- Quick prompts for tax advice, spending leaks, investment comparisons, and goal planning.
- Secure API key storage in local profile configuration.

### 4. Planner
- Goal progress tracking with save-to-target visualizations.
- Monthly SIP recommendations based on future goal dates.
- Tax regime comparison for Indian income tax planning.
- Dynamic planning cards for financial milestones and scenario analysis.

### 5. Scheduled Bills
- Recurring payment schedule creation and management.
- Monthly fixed commitments tracker with due-date reminders.
- Edit, delete and approve workflow for recurring expenses.
- Category-based bill icons to improve readability.

## 🧩 Architecture

Kubera App uses a clean Expo Router-based structure:
- `app/` contains route screens, layouts, and navigation logic.
- `components/` contains reusable UI and theming hooks.
- `lib/` contains business logic for storage, SMS parsing, Gemini integration, and tax rules.
- `constants/` stores shared theme colors and styling values.

## 🛠️ Technology Stack

- `expo` with `expo-router` for fast cross-platform navigation
- `react-native` and `react` for UI implementation
- `@expo/vector-icons` for iconography
- `expo-clipboard` for clipboard reading and SMS capture
- `expo-document-picker` and `expo-file-system` for import workflows
- `@react-native-async-storage/async-storage` for local persistence
- TypeScript for type-safe development

## 📦 Installation

1. Install dependencies:

```bash
npm install
```

2. Start the Expo development server:

```bash
npm start
```

3. Run on a target platform:

```bash
npm run android
npm run ios
npm run web
```

## 🔐 API Keys

The CFO chat requires a Gemini API key for live AI responses. Add the key from the in-app settings panel or use the chat flow to configure it.

## 🧪 Notes

- The app currently uses local storage through `AsyncStorage` for profiles and transaction data.
- Expense and statement parsing support both offline heuristics and online Gemini-based parsing when enabled.
- The app ships as a private Expo project and is ready for customization or further expansion.

## 💡 Recommended Enhancements

- Add screenshot assets for marketing and feature documentation.
- Implement secure backup and restore of financial data.
- Introduce authentication and cloud sync.
- Add support for additional expense categories and bank integrations.

## 📁 File Structure

- `app/` - Expo Router screens and layouts
- `components/` - UI helpers and shared hooks
- `constants/Colors.ts` - theme palette definitions
- `lib/` - storage, parsing, chat and tax logic
- `assets/` - app icons, splash assets, fonts, and images

## 📌 Project Name

The app stores metadata under `app.json` as **Kubera App** with the Expo slug `kubera-app`.

---

If you want, I can also add a short `CONTRIBUTING.md` and a polished changelog template next.