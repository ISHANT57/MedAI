import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, patientsTable } from "@workspace/db";
import {
  CreatePatientBody,
  GetPatientParams,
  GetPatientResponse,
  UpdatePatientParams,
  UpdatePatientBody,
  UpdatePatientResponse,
  DeletePatientParams,
  ListPatientsResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/medai/patients", async (_req, res): Promise<void> => {
  const patients = await db
    .select()
    .from(patientsTable)
    .orderBy(desc(patientsTable.createdAt));

  const result = ListPatientsResponse.parse(
    patients.map((p) => ({
      ...p,
      conditions: Array.isArray(p.conditions) ? p.conditions : [],
      allergies: Array.isArray(p.allergies) ? p.allergies : [],
      currentMedications: Array.isArray(p.currentMedications) ? p.currentMedications : [],
      createdAt: p.createdAt.toISOString(),
    }))
  );

  res.json(result);
});

router.post("/medai/patients", async (req, res): Promise<void> => {
  const parsed = CreatePatientBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [patient] = await db
    .insert(patientsTable)
    .values({
      name: parsed.data.name,
      age: parsed.data.age,
      gender: parsed.data.gender,
      bloodGroup: parsed.data.bloodGroup ?? null,
      conditions: parsed.data.conditions ?? [],
      allergies: parsed.data.allergies ?? [],
      currentMedications: parsed.data.currentMedications ?? [],
      emergencyContact: parsed.data.emergencyContact ?? null,
    })
    .returning();

  const result = GetPatientResponse.parse({
    ...patient,
    conditions: Array.isArray(patient.conditions) ? patient.conditions : [],
    allergies: Array.isArray(patient.allergies) ? patient.allergies : [],
    currentMedications: Array.isArray(patient.currentMedications) ? patient.currentMedications : [],
    createdAt: patient.createdAt.toISOString(),
  });

  res.status(201).json(result);
});

router.get("/medai/patients/:id", async (req, res): Promise<void> => {
  const params = GetPatientParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [patient] = await db
    .select()
    .from(patientsTable)
    .where(eq(patientsTable.id, params.data.id));

  if (!patient) {
    res.status(404).json({ error: "Patient not found" });
    return;
  }

  const result = GetPatientResponse.parse({
    ...patient,
    conditions: Array.isArray(patient.conditions) ? patient.conditions : [],
    allergies: Array.isArray(patient.allergies) ? patient.allergies : [],
    currentMedications: Array.isArray(patient.currentMedications) ? patient.currentMedications : [],
    createdAt: patient.createdAt.toISOString(),
  });

  res.json(result);
});

router.put("/medai/patients/:id", async (req, res): Promise<void> => {
  const params = UpdatePatientParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdatePatientBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [patient] = await db
    .update(patientsTable)
    .set({
      name: parsed.data.name,
      age: parsed.data.age,
      gender: parsed.data.gender,
      bloodGroup: parsed.data.bloodGroup ?? null,
      conditions: parsed.data.conditions ?? [],
      allergies: parsed.data.allergies ?? [],
      currentMedications: parsed.data.currentMedications ?? [],
      emergencyContact: parsed.data.emergencyContact ?? null,
    })
    .where(eq(patientsTable.id, params.data.id))
    .returning();

  if (!patient) {
    res.status(404).json({ error: "Patient not found" });
    return;
  }

  const result = UpdatePatientResponse.parse({
    ...patient,
    conditions: Array.isArray(patient.conditions) ? patient.conditions : [],
    allergies: Array.isArray(patient.allergies) ? patient.allergies : [],
    currentMedications: Array.isArray(patient.currentMedications) ? patient.currentMedications : [],
    createdAt: patient.createdAt.toISOString(),
  });

  res.json(result);
});

router.delete("/medai/patients/:id", async (req, res): Promise<void> => {
  const params = DeletePatientParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [patient] = await db
    .delete(patientsTable)
    .where(eq(patientsTable.id, params.data.id))
    .returning();

  if (!patient) {
    res.status(404).json({ error: "Patient not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
