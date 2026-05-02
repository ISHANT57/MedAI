import { pgTable, serial, text, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const prescriptionRecordsTable = pgTable("prescription_records", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id"),
  prescription: text("prescription").notNull(),
  warnings: jsonb("warnings").$type<Array<{
    type: string;
    severity: string;
    message: string;
    medicines: string[];
  }>>().notNull().default([]),
  safe: boolean("safe").notNull(),
  adviceSummary: text("advice_summary").notNull(),
  severity: text("severity").notNull().default("low"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertPrescriptionRecordSchema = createInsertSchema(prescriptionRecordsTable).omit({ id: true, createdAt: true });
export type InsertPrescriptionRecord = z.infer<typeof insertPrescriptionRecordSchema>;
export type PrescriptionRecord = typeof prescriptionRecordsTable.$inferSelect;
