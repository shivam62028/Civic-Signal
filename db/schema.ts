import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const complaints = sqliteTable("complaints", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  address: text("address").notNull(),
  borough: text("borough").notNull(),
  category: text("category").notNull(),
  suggestedCategory: text("suggested_category").notNull(),
  confidence: integer("confidence").notNull(),
  modelVersion: text("model_version").notNull().default("keyword-rules"),
  status: text("status").notNull().default("new"),
  duplicateOf: text("duplicate_of"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
