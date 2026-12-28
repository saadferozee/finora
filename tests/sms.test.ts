import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSms, type SmsResult } from '../src/lib/sms.ts'

// Message layouts follow the sanitised samples published by the MIT-licensed
// nadimtuhin/bd-trx-parser project. Names, numbers and IDs are made up.
const NOW = new Date(2026, 11, 27, 18, 0).getTime()

const cases: [string, string, Partial<SmsResult> | null][] = [
  ['bKash received', 'You have received Tk 10,000.00 from 01800000002. Ref family. Fee Tk 0.00. Balance Tk 15,234.56. TrxID AB12CD34EF at 12/10/2026 13:45',
    { type: 'income', provider: 'bkash', amount: 1000000, balance: 1523456, trx: 'AB12CD34EF', category: 'otherIn', at: new Date(2026, 9, 12, 13, 45).getTime() }],
  ['bKash payment', 'Payment Tk 300.00 to SHOPNO-RM12345 successful. Fee Tk 0.00. Balance Tk 1,234.56. TrxID AB12CD34EF at 12/10/2026 13:45',
    { type: 'expense', provider: 'bkash', amount: 30000, category: 'bazar', party: 'SHOPNO' }],
  ['bKash payment, "is successful"', 'Payment of Tk 50.00 to Grameenphone Ltd-MyGP is successful. Balance Tk 1,184.56. TrxID GH56IJ78KL',
    { type: 'expense', provider: 'bkash', amount: 5000, category: 'recharge' }],
  ['bKash send money', 'Send Money Tk 500.00 to 01912000077 successful. Ref rent. Fee Tk 5.00. Balance Tk 679.56. TrxID QW12ER34TY at 01/12/2026 09:05',
    { type: 'expense', provider: 'bkash', amount: 50000, fee: 500, balance: 67956, party: '01912000077' }],
  ['bKash cash out', 'Cash Out Tk 1,000.00 to 01712000099 successful. Fee Tk 18.50. Balance Tk 2,345.00. TrxID ST34UV56WX',
    { type: 'transfer', dir: 'out', provider: 'bkash', amount: 100000, fee: 1850, balance: 234500 }],
  ['bKash cash in', 'Cash In Tk 2,000.00 from 01812000088 successful. Fee Tk 0.00. Balance Tk 4,345.00. TrxID YZ78AB90CD',
    { type: 'transfer', dir: 'in', provider: 'bkash', amount: 200000 }],
  ['bKash recharge', 'Received Recharge request of Tk 400.00 for 01700000001. Balance Tk 1,000.00. TrxID WX34YZ56AB',
    { type: 'expense', provider: 'bkash', amount: 40000, category: 'recharge' }],
  ['bKash bill', 'Bill successfully paid.\nBiller: DESCO (POSTPAID)\nA/C: 12000078\nAmount: Tk 2,910.00\nFee: Tk 0.00\nTrxID: BB12CC34DD',
    { type: 'expense', provider: 'bkash', amount: 291000, category: 'bills', party: 'DESCO' }],
  ['bKash cashback', 'You have received Cashback Tk 67.30 for Payment to SHOPNO. Balance Tk 1,301.86.',
    { type: 'income', provider: 'bkash', amount: 6730, category: 'cashback' }],
  ['bKash remittance', 'You have received remittance.\nAmount: Tk 36,597.11\nSender: JOHN DOE\nCountry: UAE\nTrxID: KL56MN78OP',
    { type: 'income', provider: 'bkash', amount: 3659711, category: 'remittance' }],
  ['bKash bank deposit', 'You have received deposit from iBanking of Tk 2,500.00 from Pubali Bank. Fee Tk 0.00. Balance Tk 9,000.00. TrxID MN12OP34QR at 14/07/2026 16:43',
    { type: 'income', provider: 'bkash', amount: 250000 }],
  ['Nagad received', 'Money Received.\nAmount: Tk 1,500.00\nSender: 01712000099\nRef: N/A\nTxnID: 73ABCD12\nBalance: Tk 2,345.67\n12/10/2026 14:05',
    { type: 'income', provider: 'nagad', amount: 150000, balance: 234567, trx: '73ABCD12' }],
  ['Nagad cash out', 'Cash Out Successful.\nAmount: Tk 1,000.00\nUddokta: 01912000077\nTxnID: 73IJKL56\nCharge: Tk 12.50\nBalance: Tk 800.00',
    { type: 'transfer', dir: 'out', provider: 'nagad', amount: 100000, fee: 1250, balance: 80000 }],
  ['Nagad send money', 'Send Money Successful.\nAmount: Tk 500.00\nReceiver: 01612000066\nRef: rent\nTxnID: 73MNOP78\nCharge: Tk 5.00\nBalance: Tk 300.00',
    { type: 'expense', provider: 'nagad', amount: 50000, fee: 500, party: '01612000066' }],
  ['Nagad payment', 'Payment Successful.\nAmount: Tk 250.00\nMerchant: DEMO STORE\nTxnID: 73QRST90\nBalance: Tk 3,578.17',
    { type: 'expense', provider: 'nagad', amount: 25000, party: 'DEMO STORE' }],
  ['DBBL ATM', 'Dear Customer, your A/C ***1234 debited (ATM Cash Withdrawal) by Tk5,000.00 on 12-Oct-26 10:22:11. C/B Tk12,345.67',
    { type: 'transfer', dir: 'out', provider: 'bank', amount: 500000, balance: 1234567, at: new Date(2026, 9, 12, 10, 22).getTime() }],
  ['DBBL credit', 'Dear Customer, your A/C ***1234 credited (Fund Transfer) by Tk1,00,000.00 on 14-Oct-26. C/B Tk1,10,295.17',
    { type: 'income', provider: 'bank', amount: 10000000, balance: 11029517 }],
  ['DBBL POS', 'Dear Customer, your A/C ***1234 debited (POS Purchase) by Tk1,200.50 on 13-Oct-26. C/B Tk10,295.17',
    { type: 'expense', provider: 'bank', amount: 120050 }],
  ['EBL credit', 'AC 101***111 is credited with BDT 25,000.00 BEFTN Inward from ACME TRADING LTD. Balance is BDT 1,02,345.67. EBL',
    { type: 'income', provider: 'bank', amount: 2500000, balance: 10234567 }],
  ['EBL debit', 'AC 101***111 is debited with BDT 2,000.00 NPSB Fund Transfer to 1234****5678. Balance is BDT 98,765.43',
    { type: 'expense', provider: 'bank', amount: 200000, balance: 9876543 }],
  ['EBL card', 'Purchase txn BDT 1,499 from DARAZ.COM.BD.Card 422222**2222 on 01-Oct-26 09:10.',
    { type: 'expense', provider: 'bank', amount: 149900, category: 'shopping' }],
  ['EBL cash withdrawal', 'Cash WD BDT5000 from EBL ATM. Card 452017**9006. Your A/C 127**9952 Balance BDT 17984.3.',
    { type: 'transfer', dir: 'out', provider: 'bank', amount: 500000, balance: 1798430 }],
  ['City Bank salary', '13-Oct-2026\nSalary ACME LTD\nTk. 80,000.00 Deposit\nTk. 1,00,345.50 Balance\nA/C: 9900***0042',
    { type: 'income', provider: 'bank', amount: 8000000, balance: 10034550, category: 'salary' }],
  ['City Bank withdrawal', '12-Oct-2026\nCitytouch Fund Transfer\nTk. 5,000.00 Withdrawal\nTk. 20,345.50 Balance\nA/C: 9900***0042',
    { type: 'expense', provider: 'bank', amount: 500000, balance: 2034550 }],
  ['AMEX purchase', 'BDT 1,816.00 purchased at PIZZA BURG on 25-Oct-26. CARD NO: 376***010. Bal BDT 780,554.82.',
    { type: 'expense', provider: 'bank', amount: 181600, category: 'food', balance: 78055482 }],
  ['AIBL debit', 'Your A/C 100200****300 has been Debited by BDT 2,750.00 on 12-OCT-26. Ref: FT26285ABCD. Balance: BDT 45,678.90',
    { type: 'expense', provider: 'bank', amount: 275000, balance: 4567890 }],

  ['OTP is ignored', 'Your Nagad verification code is 482910. It expires in 2 minutes.', null],
  ['bank OTP is ignored', 'Your EBL OTP is 123456 for Tk 500.00. Do not share it with anyone.', null],
  ['advert is ignored', 'Get 10% cashback up to Tk 100 on your next Payment with bKash! T&C apply.', null],
  ['failed recharge is ignored', 'Mobile Recharge request has failed. Tk 108.00 returned to your bKash account.', null],
  ['reversal is ignored', 'Your Send Money Tk 500.00 to 01912000077 has been reversed. Balance Tk 1,000.00. TrxID ZZ12YY34XX', null],
  ['ordinary text is ignored', 'Bhai kal dekha hobe, 5 tar dike asho', null],
  ['card bill notice is ignored', 'Dear Cardmember, your MDB Card# 455555*5555 bill on 15-Oct-2026 is BDT 12,345.00 Dr. Min due BDT 617.00.', null],
]

for (const [name, text, want] of cases) {
  test(name, () => {
    const got = parseSms(text, NOW)
    if (want === null) return assert.equal(got, null)
    assert.ok(got, 'should parse')
    for (const [k, v] of Object.entries(want)) assert.deepEqual(got[k as keyof SmsResult], v, k)
  })
}

test('a date in the future is not trusted', () => {
  const got = parseSms('Cash Out Tk 1,000.00 to 01712000099 successful. TrxID ST34UV56WX at 12/10/2027 13:45', NOW)
  assert.equal(got?.at, undefined)
})
