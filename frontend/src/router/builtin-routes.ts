import type { RouteRecordRaw, RouteRecordSingleView } from 'vue-router'

const AppLayout = () => import('@/components/layout/AppLayout.vue')

function withLayout(page: RouteRecordSingleView): RouteRecordRaw {
  return { path: page.path, component: AppLayout, children: [{ ...page, path: '' }] }
}

export const builtinRoutes: RouteRecordRaw[] = [
  withLayout(
    {
      path: '/system/ai',
      name: 'SystemAiConfig',
      component: () => import('@/views/system/ai/index.vue'),
      meta: { title: 'AI 模型接入', permission: 'system:ai-config' },
    },
  ),
  withLayout(
    {
      path: '/ar-ap',
      name: 'ArAp',
      component: () => import('@/builtins/ar-ap/index.js').then(module => module.ArApPage),
      meta: { title: '应收应付', permission: 'ar-ap' },
    },
  ),
  withLayout(
    {
      path: '/settings/banks',
      name: 'SettingBanks',
      component: () => import('@/builtins/banks/index.js').then(module => module.BanksPage),
      meta: { title: '资金账户', permission: 'settings:bank' },
    },
  ),
  withLayout(
    {
      path: '/cash-bank',
      name: 'CashBank',
      component: () => import('@/builtins/cash-bank/index.js').then(module => module.CashBankPage),
      meta: { title: '现金银行', permission: 'cash-bank' },
    },
  ),
  withLayout(
    {
      path: '/cash/bank-stmt',
      name: 'BankStmt',
      component: () => import('@/builtins/cash-bank/index.js').then(module => module.BankStmtPage),
      meta: { title: '银行流水', permission: 'bank-stmt' },
    },
  ),
  withLayout(
    {
      path: '/contracts',
      name: 'Contracts',
      component: () => import('@/builtins/contracts/index.js').then(module => module.ContractsPage),
      meta: { title: '合同管理', permission: 'contracts' },
    },
  ),
  withLayout(
    {
      path: '/settings/departments',
      name: 'SettingDepartments',
      component: () => import('@/builtins/departments/index.js').then(module => module.DepartmentsPage),
      meta: { title: '部门管理', permission: 'settings:department' },
    },
  ),
  withLayout(
    {
      path: '/hr/employees',
      name: 'HrEmployees',
      component: () => import('@/builtins/hr/index.js').then(module => module.HrEmployeesPage),
      meta: { title: '员工管理', permission: 'hr:employee' },
    },
  ),
  withLayout(
    {
      path: '/hr/expense-claims',
      name: 'HrExpenseClaims',
      component: () => import('@/builtins/hr/index.js').then(module => module.HrExpenseClaimsPage),
      meta: { title: '报销单', permission: 'hr:expense-claim' },
    },
  ),
  withLayout(
    {
      path: '/hr/loans',
      name: 'HrLoans',
      component: () => import('@/builtins/hr/index.js').then(module => module.HrLoansPage),
      meta: { title: '借款单', permission: 'hr:loan' },
    },
  ),
  withLayout(
    {
      path: '/hr/payrolls',
      name: 'HrPayrolls',
      component: () => import('@/builtins/hr/index.js').then(module => module.HrPayrollsPage),
      meta: { title: '工资表', permission: 'hr:payroll' },
    },
  ),
  withLayout(
    {
      path: '/hr/payrolls/:id/edit',
      name: 'HrPayrollEdit',
      component: () => import('@/builtins/hr/index.js').then(module => module.HrPayrollEditPage),
      meta: { title: '编辑工资明细', permission: 'hr:payroll:update', activeMenu: '/hr/payrolls' },
    },
  ),
  withLayout(
    {
      path: '/system/users',
      name: 'SystemUsers',
      component: () => import('@/builtins/iam/index.js').then(module => module.IamUsersPage),
      meta: { title: '用户管理', permission: 'system:user' },
    },
  ),
  withLayout(
    {
      path: '/system/roles',
      name: 'SystemRoles',
      component: () => import('@/builtins/iam/index.js').then(module => module.IamRolesPage),
      meta: { title: '角色管理', permission: 'system:role' },
    },
  ),
  withLayout(
    {
      path: '/system/permissions',
      name: 'SystemPermissions',
      component: () => import('@/builtins/iam/index.js').then(module => module.IamPermissionsPage),
      meta: { title: '权限管理', permission: 'system:permission' },
    },
  ),
  withLayout(
    {
      path: '/income-expense',
      name: 'IncomeExpense',
      component: () => import('@/builtins/income-expense/index.js').then(module => module.IncomeExpensePage),
      meta: { title: '其他收支', permission: 'income-expense' },
    },
  ),
  withLayout(
    {
      path: '/cash/fixed-expense',
      name: 'FixedExpense',
      component: () => import('@/builtins/income-expense/index.js').then(module => module.FixedExpensePage),
      meta: { title: '固定费用', permission: 'fixed-expense' },
    },
  ),
  withLayout(
    {
      path: '/settings/companies',
      name: 'SettingCompanies',
      component: () => import('@/builtins/multi-company/index.js').then(module => module.MultiCompanyPage),
      meta: { title: '记账公司', permission: 'settings:company-manage' },
    },
  ),
  withLayout(
    {
      path: '/system/companies',
      name: 'SystemCompanies',
      component: () => import('@/builtins/multi-company/index.js').then(module => module.MultiCompanyPage),
      meta: { title: '记账公司', permission: 'system:company' },
    },
  ),
  withLayout(
    {
      path: '/settings/projects',
      name: 'SettingProjects',
      component: () => import('@/builtins/projects/index.js').then(module => module.ProjectsPage),
      meta: { title: '项目管理', permission: 'settings:project' },
    },
  ),
  withLayout(
    {
      path: '/dashboard',
      name: 'Dashboard',
      component: () => import('@/builtins/report-pack/index.js').then(module => module.DashboardPage),
      meta: { title: '工作台', permission: 'dashboard' },
    },
  ),
  {
    path: '/reports',
    component: AppLayout,
    redirect: '/reports/balance-sheet',
    meta: { title: '财务报表', permission: 'reports' },
    children: [
      {
        path: 'balance-sheet',
        name: 'ReportBalanceSheet',
        component: () => import('@/builtins/report-pack/index.js').then(module => module.ReportBalanceSheetPage),
        meta: { title: '资产负债表', permission: 'reports:balance-sheet' },
      },
      {
        path: 'profit-loss',
        name: 'ReportProfitLoss',
        component: () => import('@/builtins/report-pack/index.js').then(module => module.ReportProfitLossPage),
        meta: { title: '利润表', permission: 'reports:profit-loss' },
      },
      {
        path: 'ledger',
        name: 'ReportLedger',
        component: () => import('@/builtins/report-pack/index.js').then(module => module.ReportLedgerPage),
        meta: { title: '票据台账', permission: 'reports:ledger' },
      },
      {
        path: 'cash-flow',
        name: 'ReportCashFlow',
        component: () => import('@/builtins/report-pack/index.js').then(module => module.ReportCashFlowPage),
        meta: { title: '现金流量简表', permission: 'reports:cash-flow' },
      },
      {
        path: 'expense-analysis',
        name: 'ReportExpenseAnalysis',
        component: () => import('@/builtins/report-pack/index.js').then(module => module.ReportExpenseAnalysisPage),
        meta: { title: '费用结构分析', permission: 'reports:expense-analysis' },
      },
      {
        path: 'monthly-close',
        name: 'ReportMonthlyClose',
        component: () => import('@/builtins/report-pack/index.js').then(module => module.ReportMonthlyClosePage),
        meta: { title: '一键月结', permission: 'reports:monthly-close' },
      },
    ],
  },
]
