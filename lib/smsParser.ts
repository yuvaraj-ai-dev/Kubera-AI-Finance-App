export interface ParsedSMSResult {
  amount: number;
  merchant: string;
  type: 'debit' | 'credit';
  category: 'Food' | 'Shopping' | 'Investment' | 'Utilities' | 'Leisure' | 'Salary' | 'Others';
  account: string;
  date: string;
  isSubscription: boolean;
  rawText: string;
  isStatementAlert?: boolean;
  minDue?: number;
  dueDate?: string;
  cardLastFour?: string;
}

const CATEGORY_KEYWORDS: Record<string, Array<string>> = {
  Food: ['zomato', 'swiggy', 'starbucks', 'restaur', 'cafe', 'bazaar', 'food', 'eats', 'a2b', 'barbeque', 'dominos', 'pizza', 'mcdonalds'],
  Shopping: ['amazon', 'flipkart', 'myntra', 'nykaa', 'reliance digital', 'croma', 'reliance trends', 'trends', 'decathlon', 'zara', 'h&m'],
  Leisure: ['netflix', 'spotify', 'cult.fit', 'cult fit', 'pvr', 'inox', 'bookmyshow', 'hotstar', 'disney', 'prime video', 'youtube premium', 'playstation', 'steam'],
  Utilities: ['jio', 'airtel', 'vi ', 'bescom', 'water', 'electricity', 'broadband', 'recharge', 'actcorp', 'tata play', 'billpay'],
  Investment: ['groww', 'zerodha', 'sip', 'mutual fund', 'stocks', 'coin', 'indmoney', 'wazirx', 'smallcase', 'axis mutual'],
  Salary: ['salary', 'sal ', 'payroll', 'credited by techcorp', 'employer'],
};

const SUBSCRIPTION_MERCHANTS = [
  'netflix', 'spotify', 'youtube premium', 'prime video', 'disney', 'hotstar', 
  'cult.fit', 'cult fit', 'broadband', 'rent', 'gym', 'newsletter'
];

export const parseSMS = (smsText: string): ParsedSMSResult | null => {
  const text = smsText.toLowerCase();
  
  // 1. Check if it's a statement generated alert
  const isStatement = text.includes('statement') && (text.includes('due') || text.includes('minimum') || text.includes('min'));
  
  // 2. Check if it's transactional (must contain keywords like debited, credited, spent, etc.)
  const isTransactional = 
    isStatement ||
    text.includes('debited') || 
    text.includes('credited') || 
    text.includes('spent') || 
    text.includes('withdrawn') || 
    text.includes('sent rs') || 
    text.includes('received rs') || 
    text.includes('txn');
    
  if (!isTransactional) return null;

  // Extract Card Last Four digits if present
  const cardLastFourMatch = smsText.match(/(?:card|a\/c|ending)\s*(?:ending)?\s*\*?(\d{4})/i) || smsText.match(/x(\d{4})/i);
  const cardLastFour = cardLastFourMatch ? cardLastFourMatch[1] : undefined;

  // Handle Statement Alert specifically
  if (isStatement) {
    // Extract Total Due Amount
    const totalDueRegex = /(?:total\s+due|amt\s+due|total\s+amt\s+due|due|outstanding|bal)?\s*(?:rs\.?|inr)\s*([\d,]+(?:\.\d{2})?)/i;
    const totalDueMatch = smsText.match(totalDueRegex);
    const amount = totalDueMatch ? parseFloat(totalDueMatch[1].replace(/,/g, '')) : 0;

    // Extract Minimum Due
    const minDueRegex = /(?:min\s+due|minimum\s+due|min\s+amt\s+due)\s*(?:of\s+)?(?:rs\.?|inr)?\s*([\d,]+(?:\.\d{2})?)/i;
    const minDueMatch = smsText.match(minDueRegex);
    const minDue = minDueMatch ? parseFloat(minDueMatch[1].replace(/,/g, '')) : Math.round(amount * 0.05); // standard 5% default

    // Extract Due Date
    let dueDate = new Date().toISOString().split('T')[0];
    const dateRegex = /(\d{2})[-/](\d{2})[-/](\d{2,4})/;
    const dateMatch = smsText.match(dateRegex);
    if (dateMatch) {
      let day = dateMatch[1];
      let month = dateMatch[2];
      let year = dateMatch[3];
      if (year.length === 2) year = '20' + year;
      dueDate = `${year}-${month}-${day}`;
    }

    return {
      amount,
      merchant: `SBI Credit Card Bill Due`,
      type: 'debit',
      category: 'Utilities',
      account: `SBI Card ${cardLastFour || '4321'}`,
      date: new Date().toISOString().split('T')[0],
      isSubscription: false,
      rawText: smsText,
      isStatementAlert: true,
      minDue,
      dueDate,
      cardLastFour,
    };
  }

  // 3. Extract Amount (Regular Transaction)
  const amountRegex = /(?:rs\.?|inr)\s*([\d,]+(?:\.\d{2})?)/i;
  const amountMatch = smsText.match(amountRegex);
  if (!amountMatch) return null;
  
  const amountStr = amountMatch[1].replace(/,/g, '');
  const amount = parseFloat(amountStr);
  if (isNaN(amount)) return null;

  // 4. Extract Transaction Type
  let type: 'debit' | 'credit' = 'debit';
  if (text.includes('credited') || text.includes('received') || text.includes('deposited')) {
    type = 'credit';
  }

  // 5. Extract Bank / Account info
  let account = 'Bank Account';
  if (text.includes('hdfc')) {
    account = `HDFC A/c ${cardLastFour || '1234'}`;
  } else if (text.includes('icici')) {
    account = `ICICI A/c ${cardLastFour || '7890'}`;
  } else if (text.includes('sbi card') || text.includes('sbi card ending')) {
    account = `SBI Card ${cardLastFour || '4321'}`;
  } else if (text.includes('sbi')) {
    account = `SBI A/c ${cardLastFour || '5555'}`;
  } else if (text.includes('paytm')) {
    account = 'Paytm Wallet';
  } else if (text.includes('phonepe')) {
    account = 'PhonePe Wallet';
  } else {
    if (cardLastFour) {
      account = `A/c *${cardLastFour}`;
    }
  }

  if (text.includes('upi') || text.includes('vpa') || text.includes('bhim')) {
    account += ' (UPI)';
  }

  // 6. Extract Merchant Name
  let merchant = 'Unknown Merchant';
  
  if (text.includes('towards upi-')) {
    const match = smsText.match(/towards\s+upi-([^.]+)/i);
    if (match) merchant = match[1].trim();
  } else if (text.includes('via upi to')) {
    const match = smsText.match(/via\s+upi\s+to\s+([^.]+)/i);
    if (match) merchant = match[1].trim();
  } else if (text.includes('to') && text.includes('vpa')) {
    const match = smsText.match(/to\s+(?:vpa\s+)?([^\s@]+)/i);
    if (match) merchant = match[1].trim();
  } else if (text.includes('debited ... to')) {
    const match = smsText.match(/to\s+([^.]+)/i);
    if (match) merchant = match[1].trim();
  } else if (text.includes(' at ')) {
    const match = smsText.match(/\sat\s+([^.]+)/i);
    if (match) merchant = match[1].trim();
  } else if (text.includes('info: ')) {
    const match = smsText.match(/info:\s*([^.]+)/i);
    if (match) merchant = match[1].trim();
  } else {
    const fallbackMatch = smsText.match(/(?:debited\s+by|spent\s+on)\s+rs\.?\s*\d+\s+at\s+([^.]+)/i) 
      || smsText.match(/(?:debited\s+to|credited\s+by)\s+([^.]+)/i);
    if (fallbackMatch) {
      merchant = fallbackMatch[1].trim();
    }
  }

  merchant = merchant
    .replace(/(?:info:|bank|ac|a\/c|ending|limit|avail|ref|upi|txn).*$/gi, '')
    .replace(/[^\w\s\-\.\:\&]/g, '')
    .trim();

  if (merchant) {
    merchant = merchant
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  if (!merchant || merchant.length < 2) {
    merchant = type === 'credit' ? 'Income' : 'Expense';
  }

  // 7. Categorize based on keywords
  let category: ParsedSMSResult['category'] = 'Others';
  const lowercaseMerchant = merchant.toLowerCase();

  for (const [catName, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const hasKeyword = keywords.some(
      (keyword) => lowercaseMerchant.includes(keyword) || text.includes(keyword)
    );
    if (hasKeyword) {
      category = catName as ParsedSMSResult['category'];
      break;
    }
  }

  if (type === 'credit' && (text.includes('salary') || text.includes('sal '))) {
    category = 'Salary';
  }

  // 8. Check if Subscription
  const isSubscription = SUBSCRIPTION_MERCHANTS.some(
    (subSub) => lowercaseMerchant.includes(subSub) || text.includes(subSub)
  );

  // 9. Date
  let date = new Date().toISOString().split('T')[0];
  const dateRegex = /(\d{2})[-/](\d{2})[-/](\d{2,4})/;
  const dateMatch = smsText.match(dateRegex);
  if (dateMatch) {
    let day = dateMatch[1];
    let month = dateMatch[2];
    let year = dateMatch[3];
    if (year.length === 2) year = '20' + year;
    date = `${year}-${month}-${day}`;
  }

  return {
    amount,
    merchant,
    type,
    category,
    account,
    date,
    isSubscription,
    rawText: smsText,
  };
};
