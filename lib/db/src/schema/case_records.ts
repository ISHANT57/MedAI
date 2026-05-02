import { pgTable, serial, text, integer, real, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const caseRecordsTable = pgTable("case_records", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id"),
  symptoms: text("symptoms").notNull(),
  subjective: text("subjective").notNull(),
  objective: text("objective").notNull(),
  assessment: text("assessment").notNull(),
  plan: text("plan").notNull(),
  triageDecision: text("triage_decision").notNull(),
  confidence: real("confidence").notNull(),
  redFlags: jsonb("red_flags").$type<string[]>().notNull().default([]),
  summary: text("summary").notNull(),
  severity: text("severity").notNull().default("low"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertCaseRecordSchema = createInsertSchema(caseRecordsTable).omit({ id: true, createdAt: true });
export type InsertCaseRecord = z.infer<typeof insertCaseRecordSchema>;
export type CaseRecord = typeof caseRecordsTable.$inferSelect;
