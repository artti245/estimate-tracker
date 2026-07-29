import { relations } from 'drizzle-orm';
import { boolean, doublePrecision, integer, json, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  username: text('username').notNull(),
  role: text('role').notNull(), // 'owner' | 'foreman' | 'pending' (дефолт для новых аккаунтов — без доступа)
  objectIds: json('object_ids'), // array of project IDs assigned
  createdAt: timestamp('created_at').defaultNow(),
});

export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  client: text('client').notNull(),
  contractNo: text('contract_no'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const estimateLines = pgTable('estimate_lines', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id').references(() => projects.id).notNull(),
  articlePath: text('article_path').notNull(),
  systemCode: text('system_code'),
  name: text('name').notNull(),
  unit: text('unit'),
  plannedQty: doublePrecision('planned_qty'),
  materialCost: doublePrecision('material_cost'),
  workRateClient: doublePrecision('work_rate_client'),
  isGroup: boolean('is_group').notNull().default(false),
});

export const brigadeRates = pgTable('brigade_rates', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id').references(() => projects.id),
  workKey: text('work_key').notNull(),
  unit: text('unit').notNull(),
  rate: doublePrecision('rate').notNull(),
});

export const workers = pgTable('workers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  active: boolean('active').notNull().default(true),
});

export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id').references(() => projects.id).notNull(),
  foremanId: integer('foreman_id').references(() => users.id).notNull(),
  periodStart: text('period_start').notNull(), 
  periodEnd: text('period_end').notNull(), 
  status: text('status').notNull(), // draft | submitted | approved | rejected
  submittedAt: timestamp('submitted_at'),
  approvedAt: timestamp('approved_at'),
});

export const completionLines = pgTable('completion_lines', {
  id: serial('id').primaryKey(),
  reportId: integer('report_id').references(() => reports.id).notNull(),
  workerId: integer('worker_id').references(() => workers.id).notNull(),
  estimateLineId: integer('estimate_line_id').references(() => estimateLines.id),
  workDesc: text('work_desc').notNull(),
  unit: text('unit').notNull(),
  qty: doublePrecision('qty').notNull(),
  brigadeRateSnapshot: doublePrecision('brigade_rate_snapshot'),
  isExtra: boolean('is_extra').notNull().default(false),
  note: text('note'),
});

export const importTemplates = pgTable('import_templates', {
  id: serial('id').primaryKey(),
  client: text('client').notNull(),
  headerTokens: json('header_tokens'),
  columnMap: json('column_map').notNull(), 
  dataStartOffset: integer('data_start_offset').notNull(),
  systemCodeRule: json('system_code_rule'), 
});

export const usersRelations = relations(users, ({ many }) => ({
  reports: many(reports),
}));

export const projectsRelations = relations(projects, ({ many }) => ({
  estimateLines: many(estimateLines),
  reports: many(reports),
  brigadeRates: many(brigadeRates),
}));

export const reportsRelations = relations(reports, ({ one, many }) => ({
  foreman: one(users, {
    fields: [reports.foremanId],
    references: [users.id],
  }),
  project: one(projects, {
    fields: [reports.projectId],
    references: [projects.id],
  }),
  completionLines: many(completionLines),
}));

export const completionLinesRelations = relations(completionLines, ({ one }) => ({
  report: one(reports, {
    fields: [completionLines.reportId],
    references: [reports.id],
  }),
  worker: one(workers, {
    fields: [completionLines.workerId],
    references: [workers.id],
  }),
  estimateLine: one(estimateLines, {
    fields: [completionLines.estimateLineId],
    references: [estimateLines.id],
  }),
}));
