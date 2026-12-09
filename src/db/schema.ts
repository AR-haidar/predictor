import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface ForecastPointPayload {
  date: string;
  label: string;
  predicted: number;
  lower80: number;
  upper80: number;
  lower95: number;
  upper95: number;
}

export interface ForecastPayloadJson {
  modelDetail: string;
  points: ForecastPointPayload[];
  dailyPoints: ForecastPointPayload[];
  arimaMetrics: { mape: number; rmse: number; detail: string };
  etsMetrics: { mape: number; rmse: number; detail: string };
  usedFallback: boolean;
  engineSource?: 'python-service' | 'ts-fallback';
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  name: text('name').notNull().default('Pengguna UMKM'),
  umkmName: text('umkm_name').notNull().default('Toko UMKM Saya'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const datasets = pgTable(
  'datasets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    fileName: text('file_name').notNull(),
    isSample: boolean('is_sample').notNull().default(false),
    periodStart: text('period_start').notNull(),
    periodEnd: text('period_end').notNull(),
    totalRows: integer('total_rows').notNull().default(0),
    filledZeroDays: integer('filled_zero_days').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('datasets_user_id_idx').on(table.userId)]
);

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    datasetId: integer('dataset_id')
      .references(() => datasets.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    unit: text('unit').notNull().default('pcs'),
    leadTimeDays: integer('lead_time_days').notNull().default(3),
    serviceLevel: numeric('service_level', { precision: 4, scale: 2 })
      .notNull()
      .default('0.95'),
    avgShelfLifeDays: integer('avg_shelf_life_days'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('products_dataset_id_idx').on(table.datasetId)]
);

export const salesHistories = pgTable(
  'sales_histories',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    saleDate: text('sale_date').notNull(),
    qtySold: integer('qty_sold').notNull().default(0),
    isGapFilled: boolean('is_gap_filled').notNull().default(false),
  },
  (table) => [index('sales_histories_product_date_idx').on(table.productId, table.saleDate)]
);

export const productBatches = pgTable(
  'product_batches',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    recordedDate: text('recorded_date').notNull(),
    stockQty: integer('stock_qty').notNull().default(0),
    expiredDate: text('expired_date'),
    isExpired: boolean('is_expired').notNull().default(false),
  },
  (table) => [index('product_batches_product_id_idx').on(table.productId)]
);

export const forecasts = pgTable(
  'forecasts',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    methodUsed: text('method_used').notNull(), // 'ARIMA' | 'ETS'
    selectionMode: text('selection_mode').notNull().default('AUTO'), // 'AUTO' | 'ARIMA' | 'ETS'
    aggregation: text('aggregation').notNull().default('daily'), // 'daily' | 'weekly'
    horizonDays: integer('horizon_days').notNull().default(14),
    mape: numeric('mape', { precision: 8, scale: 4 }).notNull(),
    rmse: numeric('rmse', { precision: 10, scale: 4 }).notNull(),
    altRmse: numeric('alt_rmse', { precision: 10, scale: 4 }).notNull().default('0'),
    residualStd: numeric('residual_std', { precision: 10, scale: 4 }).notNull(),
    forecastPayload: jsonb('forecast_payload').$type<ForecastPayloadJson>().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('forecasts_product_id_idx').on(table.productId)]
);

export const usersRelations = relations(users, ({ many }) => ({
  datasets: many(datasets),
}));

export const datasetsRelations = relations(datasets, ({ one, many }) => ({
  user: one(users, {
    fields: [datasets.userId],
    references: [users.id],
  }),
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  dataset: one(datasets, {
    fields: [products.datasetId],
    references: [datasets.id],
  }),
  salesHistories: many(salesHistories),
  productBatches: many(productBatches),
  forecasts: many(forecasts),
}));

export const salesHistoriesRelations = relations(salesHistories, ({ one }) => ({
  product: one(products, {
    fields: [salesHistories.productId],
    references: [products.id],
  }),
}));

export const productBatchesRelations = relations(productBatches, ({ one }) => ({
  product: one(products, {
    fields: [productBatches.productId],
    references: [products.id],
  }),
}));

export const forecastsRelations = relations(forecasts, ({ one }) => ({
  product: one(products, {
    fields: [forecasts.productId],
    references: [products.id],
  }),
}));
