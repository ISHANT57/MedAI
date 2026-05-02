import { useState } from "react";
import { useListPatients, useCreatePatient, useDeletePatient } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListPatientsQueryKey } from "@workspace/api-client-react";
import { Users, Plus, Trash2, ChevronRight, Loader2 } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function AddPatientDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const createMutation = useCreatePatient({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListPatientsQueryKey() });
        onOpenChange(false);
      },
    },
  });

  const [form, setForm] = useState({
    name: "",
    age: "",
    gender: "male",
    bloodGroup: "",
    conditions: "",
    allergies: "",
    currentMedications: "",
    emergencyContact: "",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      data: {
        name: form.name,
        age: parseInt(form.age, 10),
        gender: form.gender as "male" | "female" | "other",
        bloodGroup: form.bloodGroup || undefined,
        conditions: form.conditions ? form.conditions.split(",").map((s) => s.trim()) : [],
        allergies: form.allergies ? form.allergies.split(",").map((s) => s.trim()) : [],
        currentMedications: form.currentMedications
          ? form.currentMedications.split(",").map((s) => s.trim())
          : [],
        emergencyContact: form.emergencyContact || undefined,
      },
    });
  };

  const field = (key: keyof typeof form, label: string, type = "text", placeholder = "") => (
    <div className="space-y-1">
      <Label htmlFor={key}>{label}</Label>
      <Input
        id={key}
        type={type}
        placeholder={placeholder}
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Register New Patient</DialogTitle>
          <DialogDescription>Add patient to the clinical registry.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          {field("name", "Full Name", "text", "e.g. Ravi Shankar")}
          <div className="grid grid-cols-2 gap-4">
            {field("age", "Age", "number", "e.g. 45")}
            <div className="space-y-1">
              <Label htmlFor="gender">Gender</Label>
              <select
                id="gender"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={form.gender}
                onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="bloodGroup">Blood Group</Label>
            <select
              id="bloodGroup"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={form.bloodGroup}
              onChange={(e) => setForm((f) => ({ ...f, bloodGroup: e.target.value }))}
            >
              <option value="">Unknown</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>
          {field("conditions", "Conditions (comma-separated)", "text", "e.g. Diabetes, Hypertension")}
          {field("allergies", "Allergies (comma-separated)", "text", "e.g. Penicillin, Sulfa")}
          {field("currentMedications", "Current Medications (comma-separated)", "text", "e.g. Metformin 500mg")}
          {field("emergencyContact", "Emergency Contact", "text", "e.g. +91-9876543210")}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!form.name || !form.age || createMutation.isPending}>
              {createMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...
                </>
              ) : (
                "Register Patient"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function PatientsPage() {
  const [addOpen, setAddOpen] = useState(false);
  const queryClient = useQueryClient();
  const { data: patients = [], isLoading } = useListPatients();
  const deleteMutation = useDeletePatient({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListPatientsQueryKey() });
      },
    },
  });

  return (
    <div className="p-8 max-w-5xl mx-auto w-full space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Users className="w-8 h-8 text-primary" />
            Patient Registry
          </h1>
          <p className="text-muted-foreground mt-2">
            Manage patient profiles and emergency summary cards.
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="w-4 h-4 mr-2" /> Add Patient
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse bg-muted border-none h-32" />
          ))}
        </div>
      ) : patients.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-16 flex flex-col items-center text-center text-muted-foreground">
            <Users className="w-12 h-12 mb-4 opacity-30" />
            <p className="font-medium">No patients registered yet.</p>
            <p className="text-sm mt-1">Add your first patient to get started.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {patients.map((patient) => (
            <Card key={patient.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg">{patient.name}</CardTitle>
                    <CardDescription className="capitalize">
                      {patient.gender}, {patient.age} yrs
                      {patient.bloodGroup ? ` · ${patient.bloodGroup}` : ""}
                    </CardDescription>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      onClick={() => deleteMutation.mutate({ id: patient.id })}
                      disabled={deleteMutation.isPending}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                    <Link href={`/patients/${patient.id}`}>
                      <Button variant="ghost" size="icon">
                        <ChevronRight className="w-4 h-4" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {patient.conditions && patient.conditions.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {patient.conditions.map((c, i) => (
                      <Badge key={i} variant="secondary" className="text-xs">
                        {c}
                      </Badge>
                    ))}
                  </div>
                )}
                {patient.allergies && patient.allergies.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {patient.allergies.map((a, i) => (
                      <Badge key={i} variant="outline" className="text-xs text-destructive border-destructive/40">
                        ⚠ {a}
                      </Badge>
                    ))}
                  </div>
                )}
                {patient.currentMedications && patient.currentMedications.length > 0 && (
                  <p className="text-xs text-muted-foreground font-mono">
                    Rx: {patient.currentMedications.join(", ")}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <AddPatientDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}
