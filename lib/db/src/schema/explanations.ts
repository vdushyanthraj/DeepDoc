import { pgTable, text, serial, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const explanationsTable = pgTable("explanations", {
  id: serial("id").primaryKey(),
  selectedText: text("selected_text").notNull(),
  pdfTitle: text("pdf_title"),
  explanation: text("explanation").notNull(),
  avatarType: text("avatar_type").notNull().default("human"),
  question: text("question"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertExplanationSchema = createInsertSchema(explanationsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertExplanation = z.infer<typeof insertExplanationSchema>;
export type Explanation = typeof explanationsTable.$inferSelect;
