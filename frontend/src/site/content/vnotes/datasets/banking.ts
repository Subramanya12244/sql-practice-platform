/** Retail Banking dataset note: authored narrative (Agent B). Numbers are checked in src/test/vnotesDatasets.test.ts. */
import type { DatasetContent } from "../../../lib/vnotes/datasets/types";

const SIGNED = "CASE t.direction WHEN 'C' THEN t.amount ELSE -t.amount END";

export const BANKING_CONTENT: DatasetContent = {
  id: "banking",
  summary: "A retail bank's ledger: customers hold accounts at branches, money moves as positive amounts with a credit/debit flag, and loans carry a status from pending to defaulted.",
  intro: [
    "Eight **branches**, about two hundred **customers**, their checking, savings and business **accounts**, every **transaction** posted to those accounts in 2024 and 2025, and the **loans** the bank has written.",
    "The defining detail is the ledger convention: `amount` is always positive and `direction` says whether it is a credit (`C`, money in) or a debit (`D`, money out). Almost every balance or flow question starts by turning that into a signed number.",
  ],
  context: {
    business: [
      "Banks analyse deposits and outflows per branch, product mix, dormant and frozen accounts, loan portfolio risk (default rates by product) and suspicious or duplicated postings.",
    ],
    technical: [
      "Sign convention: `CASE direction WHEN 'C' THEN amount ELSE -amount END` gives the signed amount.",
      "`transactions` references `accounts` twice: `account_id` (the posting account) and `counterparty_account_id` (the other side of a transfer, else NULL).",
      "`loans` link to customers and branches directly, not to accounts: a customer can borrow without holding an account.",
      "`accounts.balance` is a snapshot; the transactions do not include opening balances, so they do not add up to it.",
    ],
  },
  purpose: [
    "Practise signed sums and conditional aggregation on a debit/credit ledger.",
    "Compute running balances and movements with window functions ordered by timestamp.",
    "Use anti-joins for dormant accounts, account-less customers and empty branches.",
    "Detect duplicate postings and duplicate customers, two classic data-quality checks.",
  ],
  tables: {
    branches: { role: "Branch offices in eight cities with their opening date.", grain: "one branch." },
    customers: { role: "Bank customers with date of birth, contact details and KYC status.", grain: "one customer record." },
    accounts: { role: "Checking, savings and business accounts: owner, branch, status, open/close dates and current balance.", grain: "one account." },
    transactions: { role: "Every posting: account, timestamp, type, direction, positive amount, optional counterparty account.", grain: "one posting to one account." },
    loans: { role: "Mortgage, auto, personal and student loans with principal, rate, term and status.", grain: "one loan." },
  },
  groups: [
    { label: "Bank", tables: ["branches"] },
    { label: "Customers and products", tables: ["customers", "accounts", "loans"] },
    { label: "Ledger", tone: "highlight", tables: ["transactions"] },
  ],
  glossary: [
    { table: "transactions", column: "direction", md: "`C` credit (money in) or `D` debit (money out). It, not the amount, carries the sign.", tone: "warning" },
    { table: "transactions", column: "amount", md: "Always > 0. Never `SUM(amount)` for a balance: sign it first." },
    { table: "transactions", column: "txn_type", md: "deposit, withdrawal, transfer_in, transfer_out, fee or interest." },
    { table: "transactions", column: "counterparty_account_id", md: "The other account of a transfer (set on all 410 transfers); NULL otherwise.", tone: "definition" },
    { table: "transactions", column: "txn_time", md: "Timestamp of the posting; order by it (and the id, for ties) for running totals." },
    { table: "accounts", column: "status", md: "open, closed or frozen. Closed accounts have a `closed_date` and a balance of 0." },
    { table: "accounts", column: "balance", md: "Current balance snapshot; not derivable from the transactions in this data.", tone: "warning" },
    { table: "customers", column: "kyc_status", md: "verified, pending or rejected identity checks." },
    { table: "loans", column: "status", md: "active, paid_off, defaulted or pending (not yet disbursed)." },
    { table: "loans", column: "principal", md: "Amount lent; mortgages dominate the total." },
  ],
  keyPaths: [
    { title: "Posting to account to branch", tables: ["transactions", "accounts", "branches"], md: "Branch-level money movement: the branch is on the account, not on the transaction." },
    { title: "Account to owner", tables: ["accounts", "customers"], md: "One customer, many accounts; 16 customers have none." },
    { title: "Loan to customer and branch", tables: ["loans", "customers", "branches"], md: "Loans bypass accounts. A customer can have loans and no account." },
  ],
  samples: [
    { table: "transactions", columns: ["transaction_id", "account_id", "txn_time", "txn_type", "direction", "amount"], orderBy: "txn_time, transaction_id", where: "account_id = 1", limit: 4, note: "account 1's first postings: credits and a debit, amounts always positive." },
    { table: "accounts", columns: ["account_id", "customer_id", "branch_id", "account_type", "status", "balance"], orderBy: "account_id", limit: 4 },
    { table: "customers", columns: ["customer_id", "first_name", "last_name", "date_of_birth", "email", "kyc_status"], orderBy: "customer_id", where: "customer_id IN (10, 201)", limit: 2, note: "customer 201 duplicates customer 10, without an email." },
    { table: "loans", columns: ["loan_id", "customer_id", "loan_type", "principal", "interest_rate", "term_months", "status"], orderBy: "loan_id", limit: 4 },
    { table: "branches", columns: ["branch_id", "branch_name", "city", "opened_date"], orderBy: "branch_id", limit: 4 },
  ],
  concepts: [
    { label: "CASE for signs", md: "Credits plus, debits minus, before any sum.", guide: "conditional-aggregation-pivot" },
    { label: "Running total", md: "Net movement of one account over time.", guide: "running-total" },
    { label: "NOT EXISTS", md: "Dormant accounts and customers with loans but no account.", guide: "exists-vs-in" },
    { label: "GROUP BY and HAVING", md: "Default rates per loan type; duplicate postings.", guide: "group-by-having" },
    { label: "Finding duplicates", md: "Same account, time, amount and type posted twice.", guide: "find-duplicates" },
    { label: "Joins through a hub", md: "Transactions reach branches only through accounts.", guide: "inner-join" },
  ],
  questions: [
    "What is the net inflow per branch this year?",
    "How did one account's money move over time?",
    "Which loan products default most?",
    "Which accounts are dormant, and which customers borrow without an account?",
    "Are there duplicate postings or duplicate customer records?",
    "How much is held in open, frozen and closed accounts per account type?",
  ],
  useCases: [
    "**Branch performance:** deposits, withdrawals and net flow per branch.",
    "**Credit risk:** default and pay-off rates per loan type and branch.",
    "**Operations:** dormant and frozen accounts, KYC backlog.",
    "**Reconciliation and fraud checks:** duplicate postings and transfer pairs.",
    "**Customer data quality:** duplicate customers with the same name and date of birth.",
  ],
  queries: [
    {
      id: "branch-net-flow", kind: "join", title: "Net flow per branch, 2025",
      question: "How much money flowed into each branch's accounts in 2025, net of outflows?",
      sql: `SELECT b.branch_name,
       COUNT(DISTINCT a.account_id) AS accounts,
       ROUND(SUM(${SIGNED}), 2) AS net_flow
FROM transactions t
JOIN accounts a ON a.account_id = t.account_id
JOIN branches b ON b.branch_id = a.branch_id
WHERE t.txn_time >= TIMESTAMP '2025-01-01'
GROUP BY b.branch_name
ORDER BY net_flow DESC;`,
      explain: "Transactions carry no branch, so they reach `branches` through `accounts`. The `CASE` turns each posting into a signed amount before `SUM`. Toronto Bay St is missing: branch 8 has no accounts.",
      flow: {
        nodes: [
          { id: "t", label: "transactions", sub: "2025 postings", shape: "db" },
          { id: "s", label: "Signed amount", sub: "C = +, D = −", tone: "definition" },
          { id: "a", label: "accounts", sub: "branch_id", shape: "db" },
          { id: "b", label: "branches", shape: "db" },
          { id: "g", label: "SUM per branch", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "t", to: "s" }, { from: "t", to: "a", label: "account_id" }, { from: "a", to: "b", label: "branch_id" }, { from: "s", to: "g" }, { from: "b", to: "g" }],
      },
      annotations: [{ line: 3, note: "sign first, then sum", tone: "warning" }],
    },
    {
      id: "loan-default-rates", kind: "aggregation", title: "Default rate per loan type",
      question: "Which loan products default most often?",
      sql: `SELECT loan_type,
       COUNT(*) AS loans,
       ROUND(SUM(principal), 2) AS principal,
       COUNT(*) FILTER (WHERE status = 'defaulted') AS defaulted,
       ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'defaulted')
             / COUNT(*) FILTER (WHERE status <> 'pending'), 1) AS default_pct
FROM loans
GROUP BY loan_type
ORDER BY default_pct DESC, loan_type;`,
      explain: "Pending loans have not been paid out, so they cannot default: the denominator counts only disbursed loans. Two filtered counts in one expression give the rate without a subquery.",
      flow: {
        nodes: [
          { id: "l", label: "loans", shape: "db" },
          { id: "g", label: "GROUP BY loan_type" },
          { id: "n", label: "defaulted", sub: "FILTER status = defaulted" },
          { id: "d", label: "disbursed", sub: "FILTER status <> pending" },
          { id: "r", label: "default %", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "l", to: "g" }, { from: "g", to: "n" }, { from: "g", to: "d" }, { from: "n", to: "r" }, { from: "d", to: "r", dashed: true }],
      },
    },
    {
      id: "loans-without-accounts", kind: "subquery", title: "Borrowers without an account",
      question: "Which customers have loans but no account with the bank?",
      sql: `SELECT c.customer_id,
       c.first_name || ' ' || c.last_name AS customer,
       COUNT(*) AS loans,
       SUM(l.principal) AS principal
FROM customers c
JOIN loans l ON l.customer_id = c.customer_id
WHERE NOT EXISTS (
  SELECT 1 FROM accounts a WHERE a.customer_id = c.customer_id
)
GROUP BY c.customer_id
ORDER BY c.customer_id;`,
      explain: "The join keeps borrowers; `NOT EXISTS` removes anyone who also holds an account. Grouping by `c.customer_id` alone is enough because it is the primary key, so the name is functionally dependent on it.",
      flow: {
        nodes: [
          { id: "c", label: "customers", shape: "db" },
          { id: "l", label: "loans", shape: "db" },
          { id: "x", label: "Has an account?", shape: "diamond" },
          { id: "g", label: "COUNT, SUM per customer", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "c", to: "l", label: "customer_id" }, { from: "l", to: "x" }, { from: "x", to: "g", label: "no" }],
      },
      show: 7,
    },
    {
      id: "account-running-movement", kind: "window", title: "Running movement of one account",
      question: "How did money move through account 1, posting by posting?",
      sql: `SELECT t.transaction_id, t.txn_time, t.txn_type, t.direction, t.amount,
       SUM(${SIGNED})
         OVER (ORDER BY t.txn_time, t.transaction_id) AS running_net
FROM transactions t
WHERE t.account_id = 1
ORDER BY t.txn_time, t.transaction_id;`,
      explain: "The window sums signed amounts from the first posting up to the current one. Ordering by `transaction_id` after the time makes the order unique, so equal timestamps cannot be summed together. For every account at once, add `PARTITION BY t.account_id`.",
      flow: {
        nodes: [
          { id: "t", label: "Account 1 postings", shape: "db" },
          { id: "s", label: "Signed amount", tone: "definition" },
          { id: "w", label: "SUM OVER", sub: "ORDER BY time, id", tone: "advanced" },
          { id: "o", label: "Running net per posting", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "t", to: "s" }, { from: "s", to: "w" }, { from: "w", to: "o" }],
      },
      watch: { tone: "warning", md: "The running net ends at 2,293.92 while the account's `balance` says 4,793.92: the opening balance is not in the ledger. Do not present this as the balance." },
      show: 9,
    },
    {
      id: "duplicate-postings", kind: "data-quality", title: "Duplicate postings",
      question: "Which postings appear twice with the same account, time, amount, type and direction?",
      sql: `SELECT account_id, txn_time, txn_type, amount,
       COUNT(*) AS copies,
       MIN(transaction_id) AS first_id,
       MAX(transaction_id) AS last_id
FROM transactions
GROUP BY account_id, txn_time, txn_type, direction, amount
HAVING COUNT(*) > 1
ORDER BY account_id, txn_time;`,
      explain: "Group by everything that describes the posting except its id; any group with more than one row is a duplicate posted under a new id. `MIN`/`MAX` of the id show which copy to keep and which to reverse.",
      flow: {
        nodes: [
          { id: "t", label: "transactions", shape: "db" },
          { id: "g", label: "GROUP BY all but the id" },
          { id: "h", label: "HAVING COUNT > 1", shape: "diamond" },
          { id: "o", label: "4 duplicated postings", tone: "warning", shape: "pill" },
        ],
        edges: [{ from: "t", to: "g" }, { from: "g", to: "h" }, { from: "h", to: "o" }],
      },
    },
  ],
  watchOuts: [
    "`SUM(amount)` mixes money in and money out: always sign by `direction` first.",
    "Account balances do not reconcile with the ledger (opening balances are absent): only 4 of 282 accounts match.",
    "Branch 8 (Toronto) has no accounts, and 16 customers have no account: inner joins hide both.",
    "11 dormant accounts have no transactions at all.",
    "Four postings are duplicated under new ids; customer 201 duplicates customer 10 without an email.",
    "Round withdrawals and fixed fees (12.00 and 35.00) create many equal amounts: break ties by id.",
  ],
  observations: [
    { md: "Withdrawals are the most common posting (864 of 2,304), deposits next (722).", sql: "SELECT COUNT(*) FILTER (WHERE txn_type = 'withdrawal'), COUNT(*) FILTER (WHERE txn_type = 'deposit'), COUNT(*) FROM transactions", expect: [[864, 722, 2304]] },
    { md: "Every branch with accounts gained money in 2025; San Francisco Downtown most (102,561.28 net).", sql: `SELECT MIN(net), (SELECT b.branch_name FROM transactions t JOIN accounts a ON a.account_id = t.account_id JOIN branches b ON b.branch_id = a.branch_id WHERE t.txn_time >= TIMESTAMP '2025-01-01' GROUP BY b.branch_name ORDER BY SUM(${SIGNED}) DESC LIMIT 1), MAX(net) FROM (SELECT ROUND(SUM(${SIGNED}), 2) AS net FROM transactions t JOIN accounts a ON a.account_id = t.account_id WHERE t.txn_time >= TIMESTAMP '2025-01-01' GROUP BY a.branch_id) x`, expect: [["78706.06", "San Francisco Downtown", "102561.28"]] },
    { md: "Student loans default most: 6 of 21 disbursed (28.6 %); no mortgage has defaulted.", sql: "SELECT loan_type, COUNT(*) FILTER (WHERE status = 'defaulted'), COUNT(*) FILTER (WHERE status <> 'pending') FROM loans WHERE loan_type IN ('student', 'mortgage') GROUP BY loan_type ORDER BY loan_type", expect: [["mortgage", 0, 10], ["student", 6, 21]] },
    { md: "Mortgages are 12 of 90 loans but 4,300,000.00 of the 5,743,000.00 principal.", sql: "SELECT COUNT(*) FILTER (WHERE loan_type = 'mortgage'), COUNT(*), SUM(principal) FILTER (WHERE loan_type = 'mortgage'), SUM(principal) FROM loans", expect: [[12, 90, "4300000.00", "5743000.00"]] },
    { md: "7 customers borrow without holding any account.", sql: "SELECT COUNT(DISTINCT l.customer_id) FROM loans l WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.customer_id = l.customer_id)", expect: [[7]] },
    { md: "185 of 201 customers are KYC-verified; 15 are pending and 1 rejected.", sql: "SELECT COUNT(*) FILTER (WHERE kyc_status = 'verified'), COUNT(*) FILTER (WHERE kyc_status = 'pending'), COUNT(*) FILTER (WHERE kyc_status = 'rejected') FROM customers", expect: [[185, 15, 1]] },
  ],
  verify: [
    { md: "balances that reconcile; account 1 running net vs balance", sql: `SELECT (SELECT COUNT(*) FROM (SELECT a.balance, COALESCE(SUM(${SIGNED}), 0) AS s FROM accounts a LEFT JOIN transactions t ON t.account_id = a.account_id GROUP BY a.account_id, a.balance) x WHERE x.balance = x.s), (SELECT SUM(${SIGNED}) FROM transactions t WHERE t.account_id = 1), (SELECT balance FROM accounts WHERE account_id = 1)`, expect: [[4, "2293.92", "4793.92"]] },
    { md: "branch 8 no accounts; customers without accounts; dormant accounts", sql: "SELECT (SELECT COUNT(*) FROM accounts WHERE branch_id = 8), (SELECT branch_name FROM branches WHERE branch_id = 8), (SELECT COUNT(*) FROM customers c WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.customer_id = c.customer_id)), (SELECT COUNT(*) FROM accounts a WHERE NOT EXISTS (SELECT 1 FROM transactions t WHERE t.account_id = a.account_id))", expect: [[0, "Toronto Bay St", 16, 11]] },
    { md: "duplicate postings", sql: "SELECT COUNT(*) FROM (SELECT 1 FROM transactions GROUP BY account_id, txn_time, txn_type, direction, amount HAVING COUNT(*) > 1) d", expect: [[4]] },
    { md: "customer 201 duplicates 10", sql: "SELECT a.first_name = b.first_name AND a.last_name = b.last_name AND a.date_of_birth = b.date_of_birth, b.email FROM customers a, customers b WHERE a.customer_id = 10 AND b.customer_id = 201", expect: [[true, null]] },
    { md: "transfers all have counterparty; non-transfers none", sql: "SELECT COUNT(*) FILTER (WHERE counterparty_account_id IS NOT NULL), COUNT(*) FILTER (WHERE txn_type IN ('transfer_in', 'transfer_out')), COUNT(*) FILTER (WHERE counterparty_account_id IS NOT NULL AND txn_type NOT IN ('transfer_in', 'transfer_out')) FROM transactions", expect: [[410, 410, 0]] },
    { md: "closed accounts have balance 0 and closed_date", sql: "SELECT COUNT(*), COUNT(*) FILTER (WHERE balance = 0 AND closed_date IS NOT NULL) FROM accounts WHERE status = 'closed'", expect: [[25, 25]] },
    { md: "amounts positive; fees are 12 or 35", sql: "SELECT (SELECT COUNT(*) FROM transactions WHERE amount <= 0), (SELECT STRING_AGG(DISTINCT amount::text, ',') FROM transactions WHERE txn_type = 'fee')", expect: [[0, "12.00,35.00"]] },
    { md: "transaction years", sql: "SELECT MIN(EXTRACT(YEAR FROM txn_time))::int, MAX(EXTRACT(YEAR FROM txn_time))::int FROM transactions", expect: [[2024, 2025]] },
  ],
  takeaways: [
    "On a ledger, sign the amount by direction once (in a CTE or view) and build every total on that.",
    "A stored balance and a sum of postings are different facts; reconcile them before trusting either.",
  ],
  tags: ["banking", "ledger", "debit credit", "running total", "loans", "duplicates", "anti-join"],
};
