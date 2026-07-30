export interface TaxInputs {
  grossSalary: number;
  section80C: number; // Max 1,50,000
  section80D: number; // Max 25,000 (Self) + 50,000 (Parents)
  nps80CCD: number; // Max 50,000
  homeLoanInterest: number; // Max 2,00,000
  hraExemption: number;
  otherDeductions: number;
}

export interface TaxRegimeResult {
  taxableIncome: number;
  standardDeduction: number;
  totalDeductions: number;
  slabTax: number;
  cess: number;
  totalTax: number;
  effectiveRate: number;
}

export interface ComparisonResult {
  oldRegime: TaxRegimeResult;
  newRegime: TaxRegimeResult;
  recommendedRegime: 'old' | 'new';
  savings: number;
  taxSavingsTips: string[];
}

export const calculateTaxOldRegime = (inputs: TaxInputs): TaxRegimeResult => {
  const standardDeduction = 50000;
  
  // Cap deductions
  const capped80C = Math.min(inputs.section80C, 150000);
  const capped80D = Math.min(inputs.section80D, 75000); // Self (25k) + Parents (50k)
  const cappedNps = Math.min(inputs.nps80CCD, 50000);
  const cappedHomeLoan = Math.min(inputs.homeLoanInterest, 200000);
  
  const totalDeductions = 
    standardDeduction + 
    capped80C + 
    capped80D + 
    cappedNps + 
    cappedHomeLoan + 
    inputs.hraExemption + 
    inputs.otherDeductions;
    
  const taxableIncome = Math.max(inputs.grossSalary - totalDeductions, 0);

  // Slabs:
  // Up to 2.5L: Nil
  // 2.5L to 5L: 5%
  // 5L to 10L: 20%
  // Above 10L: 30%
  let slabTax = 0;
  if (taxableIncome > 1000000) {
    slabTax += (taxableIncome - 1000000) * 0.3;
    slabTax += 500000 * 0.2; // 5L to 10L
    slabTax += 250000 * 0.05; // 2.5L to 5L
  } else if (taxableIncome > 500000) {
    slabTax += (taxableIncome - 500000) * 0.2;
    slabTax += 250000 * 0.05; // 2.5L to 5L
  } else if (taxableIncome > 250000) {
    slabTax += (taxableIncome - 250000) * 0.05;
  }

  // Rebate under 87A for Old Regime: if taxable income is <= 5,00,000, rebate of 100% up to 12,500
  if (taxableIncome <= 500000) {
    slabTax = 0;
  }

  const cess = slabTax * 0.04; // 4% Health & Education Cess
  const totalTax = slabTax + cess;
  const effectiveRate = inputs.grossSalary > 0 ? (totalTax / inputs.grossSalary) * 100 : 0;

  return {
    taxableIncome,
    standardDeduction,
    totalDeductions: totalDeductions - standardDeduction, // investment deductions
    slabTax,
    cess,
    totalTax,
    effectiveRate,
  };
};

export const calculateTaxNewRegime = (inputs: TaxInputs): TaxRegimeResult => {
  // New Regime for FY 2025-26 / FY 2026-27: Standard Deduction is 75,000.
  // Deductions are not allowed under New Regime (except Employer NPS 80CCD(2), which we skip for simplicity).
  const standardDeduction = 75000;
  const totalDeductions = standardDeduction;
  
  const taxableIncome = Math.max(inputs.grossSalary - totalDeductions, 0);

  // Slabs (FY 2025-26 & FY 2026-27 New Tax Slabs):
  // Up to 3,00,000: Nil
  // 3,00,001 to 7,00,000: 5%
  // 7,00,001 to 10,00,000: 10%
  // 10,00,001 to 12,00,000: 15%
  // 12,00,001 to 15,00,000: 20%
  // Above 15,00,000: 30%
  let slabTax = 0;
  if (taxableIncome > 1500000) {
    slabTax += (taxableIncome - 1500000) * 0.30;
    slabTax += 300000 * 0.20; // 12L to 15L
    slabTax += 200000 * 0.15; // 10L to 12L
    slabTax += 300000 * 0.10; // 7L to 10L
    slabTax += 400000 * 0.05; // 3L to 7L
  } else if (taxableIncome > 1200000) {
    slabTax += (taxableIncome - 1200000) * 0.20;
    slabTax += 200000 * 0.15; // 10L to 12L
    slabTax += 300000 * 0.10; // 7L to 10L
    slabTax += 400000 * 0.05; // 3L to 7L
  } else if (taxableIncome > 1000000) {
    slabTax += (taxableIncome - 1000000) * 0.15;
    slabTax += 300000 * 0.10; // 7L to 10L
    slabTax += 400000 * 0.05; // 3L to 7L
  } else if (taxableIncome > 700000) {
    slabTax += (taxableIncome - 700000) * 0.10;
    slabTax += 400000 * 0.05; // 3L to 7L
  } else if (taxableIncome > 300000) {
    slabTax += (taxableIncome - 300000) * 0.05;
  }

  // Rebate under 87A (New Regime): Zero tax if taxable income <= 7,00,000 (after 75k deduction, so gross <= 7,75,000)
  if (taxableIncome <= 700000) {
    slabTax = 0;
  }

  const cess = slabTax * 0.04;
  const totalTax = slabTax + cess;
  const effectiveRate = inputs.grossSalary > 0 ? (totalTax / inputs.grossSalary) * 100 : 0;

  return {
    taxableIncome,
    standardDeduction,
    totalDeductions: 0, // no investment deductions allowed
    slabTax,
    cess,
    totalTax,
    effectiveRate,
  };
};

export const compareRegimes = (inputs: TaxInputs): ComparisonResult => {
  const oldRegime = calculateTaxOldRegime(inputs);
  const newRegime = calculateTaxNewRegime(inputs);
  
  const recommendedRegime = oldRegime.totalTax < newRegime.totalTax ? 'old' : 'new';
  const savings = Math.abs(oldRegime.totalTax - newRegime.totalTax);
  
  const taxSavingsTips: string[] = [];
  
  // Generate customized advice
  if (inputs.section80C < 150000) {
    const space80C = 150000 - inputs.section80C;
    taxSavingsTips.push(`Maximize Section 80C: Invest ₹${space80C.toLocaleString('en-IN')} more in ELSS Mutual Funds, PPF, or Term Insurance to save up to ₹${(space80C * 0.3).toLocaleString('en-IN')} in taxes (under Old Regime).`);
  }
  
  if (inputs.nps80CCD < 50000) {
    const spaceNps = 50000 - inputs.nps80CCD;
    taxSavingsTips.push(`National Pension Scheme (NPS): Invest ₹${spaceNps.toLocaleString('en-IN')} under Section 80CCD(1B) to save an additional ₹${(spaceNps * 0.3).toLocaleString('en-IN')} in tax (under Old Regime).`);
  }
  
  if (inputs.section80D < 25000) {
    const space80D = 25000 - inputs.section80D;
    taxSavingsTips.push(`Health Insurance (80D): Buy premium health cover for family to utilize the remaining ₹${space80D.toLocaleString('en-IN')} deduction limit.`);
  }

  if (recommendedRegime === 'new' && inputs.grossSalary < 1200000) {
    taxSavingsTips.push(`Since you are in the New Regime, you don't need to lock money in ELSS/insurance to save tax. You can invest freely in liquid Smallcap/Midcap equity SIPs based on goals.`);
  } else if (recommendedRegime === 'new') {
    taxSavingsTips.push(`The New Regime is better for you by ₹${savings.toLocaleString('en-IN')}. It offers lower rates and simplifies your investments.`);
  } else {
    taxSavingsTips.push(`The Old Regime is saving you ₹${savings.toLocaleString('en-IN')}. Maintain your active ELSS SIPs and NPS accounts to continue these savings.`);
  }

  return {
    oldRegime,
    newRegime,
    recommendedRegime,
    savings,
    taxSavingsTips,
  };
};
