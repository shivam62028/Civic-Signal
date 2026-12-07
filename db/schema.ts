import { doublePrecision, integer, pgTable, text } from "drizzle-orm/pg-core";

export const complaints = pgTable("complaints", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  address: text("address").notNull(),
  borough: text("borough").notNull(),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  locationStatus: text("location_status"),
  category: text("category").notNull(),
  suggestedCategory: text("suggested_category").notNull(),
  confidence: integer("confidence").notNull(),
  modelVersion: text("model_version").notNull().default("keyword-rules"),
  status: text("status").notNull().default("new"),
  duplicateOf: text("duplicate_of"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
