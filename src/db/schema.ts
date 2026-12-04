import { relations } from 'drizzle-orm';
import {
  pgTable,
  text,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
} from 'drizzle-orm/pg-core';

// Authenticated ERP users linked directly to Auth UID
export const users = pgTable('users', {
  uid: text('uid').primaryKey(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Isolated Multi-Tenant Holding Workspaces (each subscribing Holding gets its own isolated tenant record)
export const holdings = pgTable('holdings', {
  id: text('id').primaryKey(),
  tenantCode: text('tenant_code').unique(),
  isolationMode: text('isolation_mode').default('ISOLATED_TENANT').notNull(),
  subscriptionPlan: text('subscription_plan').default('TRIAL_14D').notNull(),
  ownerUid: text('owner_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  nameKu: text('name_ku'),
  nameAr: text('name_ar'),
  chairmanName: text('chairman_name'),
  chairmanEmail: text('chairman_email'),
  legalRegNo: text('legal_reg_no'),
  currency: text('currency').default('USD').notNull(),
  totalRevenueUsd: doublePrecision('total_revenue_usd').default(0).notNull(),
  totalExpensesUsd: doublePrecision('total_expenses_usd').default(0).notNull(),
  logoUrl: text('logo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Per-Holding Authorized Members (strictly scopes team access to ONE specific Holding tenant)
export const tenantMembers = pgTable('tenant_members', {
  id: text('id').primaryKey(),
  holdingId: text('holding_id')
    .references(() => holdings.id, { onDelete: 'cascade' })
    .notNull(),
  userUid: text('user_uid').references(() => users.uid, { onDelete: 'set null' }),
  email: text('email').notNull(),
  role: text('role').default('MEMBER').notNull(),
  invitedByUid: text('invited_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Subsidiary Companies strictly isolated by holding_id
export const companies = pgTable('companies', {
  id: text('id').primaryKey(),
  holdingId: text('holding_id')
    .references(() => holdings.id, { onDelete: 'cascade' })
    .notNull(),
  ownerUid: text('owner_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  nameKu: text('name_ku'),
  nameAr: text('name_ar'),
  sector: text('sector'),
  generalManager: text('general_manager'),
  gmPhone: text('gm_phone'),
  annualBudgetUsd: doublePrecision('annual_budget_usd').default(0).notNull(),
  spentUsd: doublePrecision('spent_usd').default(0).notNull(),
  employeeCount: integer('employee_count').default(0).notNull(),
  status: text('status').default('ACTIVE').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Engineering & Strategic Projects strictly isolated by holding_id + company_id
export const projects = pgTable('projects', {
  id: text('id').primaryKey(),
  holdingId: text('holding_id')
    .references(() => holdings.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: text('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  ownerUid: text('owner_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  nameKu: text('name_ku'),
  nameAr: text('name_ar'),
  location: text('location'),
  manager: text('manager'),
  budgetUsd: doublePrecision('budget_usd').default(0).notNull(),
  spentUsd: doublePrecision('spent_usd').default(0).notNull(),
  progress: integer('progress').default(0).notNull(),
  status: text('status').default('ACTIVE').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Procurement Purchase Orders strictly isolated by holding_id + company_id
export const purchaseOrders = pgTable('purchase_orders', {
  id: text('id').primaryKey(),
  holdingId: text('holding_id')
    .references(() => holdings.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: text('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  ownerUid: text('owner_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  poNumber: text('po_number').notNull(),
  supplierName: text('supplier_name').notNull(),
  purpose: text('purpose'),
  totalAmountUsd: doublePrecision('total_amount_usd').default(0).notNull(),
  currency: text('currency').default('USD').notNull(),
  requestedBy: text('requested_by').notNull(),
  status: text('status').default('PENDING_OWNER_APPROVAL').notNull(),
  ownerDecisionNote: text('owner_decision_note'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Audit Trail strictly isolated by holding_id
export const activityLogs = pgTable('activity_logs', {
  id: text('id').primaryKey(),
  holdingId: text('holding_id')
    .references(() => holdings.id, { onDelete: 'cascade' })
    .notNull(),
  ownerUid: text('owner_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  actorEmail: text('actor_email').notNull(),
  action: text('action').notNull(),
  summary: text('summary').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Full ERP Operational Module Snapshots strictly isolated by holding_id + module_key
// Covers Finance Ledgers, Warehouse, HR/Payroll, Foreign Workers, HSE, Camps, Technical, Correspondence, Logistics, Reports, Meetings, IT Assets, Intercompany & Messages
export const holdingModuleRecords = pgTable('holding_module_records', {
  id: text('id').primaryKey(),
  holdingId: text('holding_id')
    .references(() => holdings.id, { onDelete: 'cascade' })
    .notNull(),
  moduleKey: text('module_key').notNull(),
  recordCount: integer('record_count').default(0).notNull(),
  payloadJson: jsonb('payload_json').notNull(),
  updatedByUid: text('updated_by_uid').references(() => users.uid, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  holdings: many(holdings),
  memberships: many(tenantMembers),
}));

export const holdingsRelations = relations(holdings, ({ one, many }) => ({
  owner: one(users, {
    fields: [holdings.ownerUid],
    references: [users.uid],
  }),
  members: many(tenantMembers),
  companies: many(companies),
  projects: many(projects),
  purchaseOrders: many(purchaseOrders),
  activityLogs: many(activityLogs),
  moduleRecords: many(holdingModuleRecords),
}));

export const tenantMembersRelations = relations(tenantMembers, ({ one }) => ({
  holding: one(holdings, {
    fields: [tenantMembers.holdingId],
    references: [holdings.id],
  }),
  user: one(users, {
    fields: [tenantMembers.userUid],
    references: [users.uid],
  }),
}));

export const companiesRelations = relations(companies, ({ one, many }) => ({
  holding: one(holdings, {
    fields: [companies.holdingId],
    references: [holdings.id],
  }),
  projects: many(projects),
  purchaseOrders: many(purchaseOrders),
}));

export const projectsRelations = relations(projects, ({ one }) => ({
  holding: one(holdings, {
    fields: [projects.holdingId],
    references: [holdings.id],
  }),
  company: one(companies, {
    fields: [projects.companyId],
    references: [companies.id],
  }),
}));

export const purchaseOrdersRelations = relations(purchaseOrders, ({ one }) => ({
  holding: one(holdings, {
    fields: [purchaseOrders.holdingId],
    references: [holdings.id],
  }),
  company: one(companies, {
    fields: [purchaseOrders.companyId],
    references: [companies.id],
  }),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  holding: one(holdings, {
    fields: [activityLogs.holdingId],
    references: [holdings.id],
  }),
}));

export const holdingModuleRecordsRelations = relations(holdingModuleRecords, ({ one }) => ({
  holding: one(holdings, {
    fields: [holdingModuleRecords.holdingId],
    references: [holdings.id],
  }),
}));
