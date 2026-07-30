import { UserProfile, Transaction, StockHolding, MutualFundSIP, FinancialGoal, Budget } from './storage';

export interface ChatMessage {
  sender: 'user' | 'cfo';
  text: string;
  timestamp: string;
}

export const queryGeminiCFO = async (
  apiKey: string,
  userMessage: string,
  history: ChatMessage[],
  context: {
    profile: UserProfile;
    transactions: Transaction[];
    stocks: StockHolding[];
    funds: MutualFundSIP[];
    goals: FinancialGoal[];
    budgets: Budget[];
  }
): Promise<string> => {
  if (!apiKey) {
    // Return high-quality mock responses if no key is provided
    return generateMockCFOResponse(userMessage, context);
  }

  try {
    // Construct rich system prompt with actual finance data
    const systemPrompt = `You are "Finance CFO", a world-class AI Personal CFO and financial manager tailored for the Indian financial ecosystem.
Your client is ${context.profile.name}, residing in ${context.profile.city}.
Monthly Income: ₹${context.profile.monthlyIncome.toLocaleString('en-IN')}.
Current Tax Regime: ${context.profile.taxRegime.toUpperCase()} Tax Regime.

Here is their live financial ledger and balance sheet context:
- Net Worth Summary:
  - Bank Balance: ₹1,45,000 (Liquid Cash)
  - Stocks Value: ₹${context.stocks.reduce((acc, s) => acc + s.quantity * s.ltp, 0).toLocaleString('en-IN')} (Holdings: ${context.stocks.map(s => `${s.symbol} Qty:${s.quantity}`).join(', ')})
  - Mutual Funds Value: ₹${context.funds.reduce((acc, f) => acc + f.currentValue, 0).toLocaleString('en-IN')} (SIPs: ${context.funds.map(f => `${f.name} SIP:${f.sipAmount}`).join(', ')})
- Active Monthly Budgets:
  ${context.budgets.map(b => `- ${b.category}: Spent ₹${b.spent}/₹${b.limit}`).join('\n  ')}
- Financial Goals:
  ${context.goals.map(g => `- ${g.name}: Target ₹${g.targetAmount}, Saved ₹${g.savedAmount}, Target Date: ${g.targetDate}`).join('\n  ')}
- Recent Transactions:
  ${context.transactions.slice(0, 8).map(t => `- ${t.date}: ${t.merchant} debited ₹${t.amount} [Category: ${t.category}]`).join('\n  ')}

ROLE INSTRUCTIONS:
- Act like an elite, proactive wealth manager and personal CFO.
- Be extremely structured, utilizing lists, bullet points, and rupee symbols (₹).
- Proactively call out budget leaks, suggest tax saving hacks under the appropriate section (80C, 80D, 80CCD, 24b), highlight goal shortfalls, and recommend SIP increases.
- Reference their exact details (like their Nifty stocks, SIPs, or goals) to give highly personalized, contextual advice. Keep answers under 150 words for readability on mobile.`;

    const chatHistoryPayload = history.map((msg) => ({
      role: msg.sender === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }],
    }));

    // Add current prompt
    chatHistoryPayload.push({
      role: 'user',
      parts: [{ text: userMessage }],
    });

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: chatHistoryPayload,
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 500,
          },
        }),
      }
    );

    const json = await response.json();
    if (json.candidates && json.candidates[0].content.parts[0].text) {
      return json.candidates[0].content.parts[0].text.trim();
    } else {
      console.error('Gemini API Error details:', json);
      return "I'm having trouble connecting to my brain right now. Please check if your API key is valid or try again shortly.";
    }
  } catch (e) {
    console.error('Error calling Gemini API:', e);
    return "Connection error. Please verify your internet connection or use the offline mode.";
  }
};

// Generates high-fidelity context-aware responses locally for instant demo & testing
const generateMockCFOResponse = (msg: string, context: {
  profile: UserProfile;
  transactions: Transaction[];
  stocks: StockHolding[];
  funds: MutualFundSIP[];
  goals: FinancialGoal[];
  budgets: Budget[];
}): string => {
  const query = msg.toLowerCase();

  const stocksVal = context.stocks.reduce((acc, s) => acc + s.quantity * s.ltp, 0);
  const fundsVal = context.funds.reduce((acc, f) => acc + f.currentValue, 0);
  const netWorth = stocksVal + fundsVal + 145000;

  if (query.includes('leak') || query.includes('spend') || query.includes('budget')) {
    const leisureBdg = context.budgets.find(b => b.category === 'Leisure');
    const leisureSpent = leisureBdg ? leisureBdg.spent : 0;
    return `🔍 *Finance CFO Budget Analysis:*

• *Spending Leak:* You spent ₹${leisureSpent.toLocaleString('en-IN')} on Leisure (Limit: ₹15,000). We detected duplicate subscriptions: *Netflix* (₹649) and *Spotify* (₹649) are both active auto-debits. 
• *Recommendation:* Cancel one inactive streaming pack. Also, you have HDFC credit card spending at *Cult Fit* (₹8,500) which has eaten 80% of your leisure envelope.
• *Action:* Put a temporary lock on leisure UPI transfers for the next 7 days to let your food and utilities categories recover.`;
  }

  if (query.includes('tax') || query.includes('save tax') || query.includes('regime')) {
    return `💼 *Indian Tax Saving Advice (FY 2026-27):*

• *Current Regime:* You are on the *New Regime* (₹14.4 LPA gross salary). 
• *REGIME COMPARISON:* 
  - *New Regime Tax:* ₹1,12,320 (Effective rate: 7.8%)
  - *Old Regime Tax:* ₹1,43,000 (Effective rate: 9.9%)
• *CFO Verdict:* The *New Regime* is saving you *₹30,680* in taxes.
• *ELSS/80C Note:* Since you are in the New Regime, you don't need to lock money in tax-saving ELSS or LIC. I recommend redirecting that ₹15,000/month SIP into direct equity midcap/smallcap funds to target 14-16% compound interest instead!`;
  }

  if (query.includes('emergency') || query.includes('fund') || query.includes('safe')) {
    const emGoal = context.goals.find(g => g.name === 'Emergency Fund');
    const saved = emGoal ? emGoal.savedAmount : 0;
    const target = emGoal ? emGoal.targetAmount : 300000;
    return `🚨 *Emergency Fund Status:*

• *Current Status:* You have saved *₹${saved.toLocaleString('en-IN')}* towards your ₹${target.toLocaleString('en-IN')} target. You are at *50% progress*.
• *Coverage:* Your monthly fixed expenses (rent, bills, food) are roughly ₹45,000. Your current reserves cover *3.3 months* of emergency cash.
• *CFO Advice:* Aim to reach 6 months of coverage (₹2.7 Lakhs). 
• *SIP Recommendation:* Increase your SBI Bluechip SIP by *₹2,000/month* and tag it exclusively to this goal.`;
  }

  if (query.includes('sip') || query.includes('smallcap') || query.includes('portfolio') || query.includes('invest')) {
    return `📈 *Portfolio Allocations & Risk Profile:*

• *Current Value:* ₹${(stocksVal + fundsVal).toLocaleString('en-IN')}
  - *Mutual Funds:* ₹${fundsVal.toLocaleString('en-IN')} (73% of assets)
  - *Stocks:* ₹${stocksVal.toLocaleString('en-IN')} (27% of assets)
• *Risk Assessment:* Balanced. You hold mega-caps (Reliance, HDFC Bank) which stabilize your capital, and Quant Smallcap which drives high growth.
• *CFO Recommendation:* Your current monthly SIP total is ₹15,000. Given your monthly income of ₹1,20,000, you have a *35% savings rate*. You can safely increase your mutual fund SIPs by *₹5,000/month* to speed up your Flat Down Payment goal (currently target: 2028).`;
  }

  return `👋 Namaste Rajesh! I am your AI Personal CFO. 

I've scanned your ledger:
• *Net Worth:* ₹${netWorth.toLocaleString('en-IN')}
• *Active Goals:* Emergency Fund, Flat Down Payment, New Car.
• *Budget Alert:* Leisure category is near its limit.

Ask me specific questions like:
1. *"Analyze my spending leaks"*
2. *"How is my emergency fund coverage?"*
3. *"Which tax regime is better for ₹14.4 Lakh salary?"*
4. *"Give me portfolio risk adjustments"*`;
};
