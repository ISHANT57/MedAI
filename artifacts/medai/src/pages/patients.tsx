import { useState, useMemo } from "react";
import { useListPatients, useCreatePatient, useDeletePatient } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListPatientsQueryKey } from "@workspace/api-client-react";
import { Users, Plus, Trash2, ChevronRight, Loader2, Droplets, Search, Filter, Brain } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function initials(name: string) {
  return name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

const AVATAR_COLORS = [
  "from-indigo-400 to-indigo-600",
  "from-violet-400 to-purple-600",
  "from-sky-400 to-blue-600",
  "from-emerald-400 to-teal-600",
  "from-rose-400 to-red-600",
  "from-amber-400 to-orange-600",
];

function AddPatientDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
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
    name: "", age: "", gender: "male", bloodGroup: "",
    conditions: "", allergies: "", currentMedications: "", emergencyContact: "",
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
        currentMedications: form.currentMedications ? form.currentMedications.split(",").map((s) => s.trim()) : [],
        emergencyContact: form.emergencyContact || undefined,
      },
    });
  };

  const field = (key: keyof typeof form, label: string, type = "text", placeholder = "") => (
    <div className="space-y-1.5">
      <Label htmlFor={key} className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{label}</Label>
      <Input
        id={key} type={type} placeholder={placeholder}
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className="rounded-xl"
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-violet-400 to-purple-600 flex items-center justify-center">
              <Users className="w-4 h-4 text-white" />
            </div>
            Register New Patient
          </DialogTitle>
          <DialogDescription>Add patient to the clinical registry.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          {field("name", "Full Name", "text", "e.g. Ravi Shankar")}
          <div className="grid grid-cols-2 gap-4">
            {field("age", "Age", "number", "e.g. 45")}
            <div className="space-y-1.5">
              <Label htmlFor="gender" className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Gender</Label>
              <select
                id="gender"
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={form.gender}
                onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bloodGroup" className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Blood Group</Label>
            <select
              id="bloodGroup"
              className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={form.bloodGroup}
              onChange={(e) => setForm((f) => ({ ...f, bloodGroup: e.target.value }))}
            >
              <option value="">Unknown</option>
              {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
            </select>
          </div>
          {field("conditions", "Conditions (comma-separated)", "text", "e.g. Diabetes, Hypertension")}
          {field("allergies", "Allergies (comma-separated)", "text", "e.g. Penicillin, Sulfa")}
          {field("currentMedications", "Current Medications (comma-separated)", "text", "e.g. Metformin 500mg")}
          {field("emergencyContact", "Emergency Contact", "text", "e.g. +91-9876543210")}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">Cancel</Button>
            <Button type="submit" disabled={!form.name || !form.age || createMutation.isPending} className="rounded-xl gap-2 active:scale-95">
              {createMutation.isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
              ) : "Register Patient"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function PatientsPage() {
  const [addOpen, setAddOpen] = useState(false);
  const [search, setSearch]           = useState("");
  const [conditionFilter, setConditionFilter] = useState("");
  const queryClient = useQueryClient();
  const { data: patients = [], isLoading } = useListPatients();
  const deleteMutation = useDeletePatient({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListPatientsQueryKey() });
      },
    },
  });

  const allConditions = useMemo(() => {
    const set = new Set<string>();
    patients.forEach((p) => (p.conditions ?? []).forEach((c) => set.add(c)));
    return Array.from(set).slice(0, 8);
  }, [patients]);

  const filteredPatients = useMemo(() => {
    return patients.filter((p) => {
      const q = search.toLowerCase();
      const matchSearch = !q ||
        p.name.toLowerCase().includes(q) ||
        String(p.age).includes(q) ||
        (p.conditions ?? []).some((c) => c.toLowerCase().includes(q)) ||
        (p.allergies ?? []).some((a) => a.toLowerCase().includes(q));
      const matchCondition = !conditionFilter ||
        (p.conditions ?? []).some((c) => c.toLowerCase() === conditionFilter.toLowerCase());
      return matchSearch && matchCondition;
    });
  }, [patients, search, conditionFilter]);

  return (
    <div className="p-8 max-w-5xl mx-auto w-full space-y-8">
      <PageHeader
        icon={<Users />}
        iconGradient="from-blue-500 to-blue-700"
        title="Patient Registry"
        description="Manage patient profiles and emergency summary cards."
        actions={
          <Button onClick={() => setAddOpen(true)} className="rounded-xl gap-2 shadow-sm active:scale-95">
            <Plus className="w-4 h-4" /> Add Patient
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="rounded-2xl animate-pulse bg-muted border-none h-36" />
          ))}
        </div>
      ) : patients.length === 0 ? (
        <Card className="border-dashed rounded-2xl">
          <CardContent className="p-16 flex flex-col items-center text-center text-muted-foreground gap-3">
            <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center">
              <Users className="w-8 h-8 opacity-30" />
            </div>
            <div>
              <p className="font-semibold text-sm">No patients registered yet.</p>
              <p className="text-xs mt-1">Add your first patient to get started.</p>
            </div>
            <Button onClick={() => setAddOpen(true)} variant="outline" size="sm" className="rounded-xl mt-2 gap-2">
              <Plus className="w-3.5 h-3.5" /> Add First Patient
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Search + condition filter */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, age, condition, or allergy…"
                className="pl-9 rounded-xl"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {allConditions.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <Filter className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                <button
                  onClick={() => setConditionFilter("")}
                  className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                    !conditionFilter
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground border-border hover:border-primary/40 hover:text-primary"
                  }`}
                >
                  All
                </button>
                {allConditions.map((cond) => (
                  <button
                    key={cond}
                    onClick={() => setConditionFilter(conditionFilter === cond ? "" : cond)}
                    className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                      conditionFilter === cond
                        ? "bg-primary/10 text-primary border-primary/30"
                        : "bg-card text-muted-foreground border-border hover:border-primary/40 hover:text-primary"
                    }`}
                  >
                    {cond}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredPatients.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No patients match the current filters.</p>
          ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPatients.map((patient, idx) => {
            const avatarGrad = AVATAR_COLORS[idx % AVATAR_COLORS.length];
            return (
              <Card
                key={patient.id}
                className="rounded-2xl shadow-sm hover:shadow-xl hover:scale-[1.01] transition-all duration-300 group"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {/* Avatar */}
                      <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${avatarGrad} flex items-center justify-center text-white font-bold text-sm shadow-md flex-shrink-0`}>
                        {initials(patient.name)}
                      </div>
                      <div>
                        <CardTitle className="text-base leading-tight">{patient.name}</CardTitle>
                        <CardDescription className="capitalize text-xs mt-0.5">
                          {patient.gender} · {patient.age} yrs
                          {patient.bloodGroup && (
                            <span className="ml-1.5 inline-flex items-center gap-0.5">
                              <Droplets className="w-3 h-3 text-red-400" />
                              {patient.bloodGroup}
                            </span>
                          )}
                        </CardDescription>
                      </div>
                    </div>
                    <div className="flex gap-1 flex-shrink-0 opacity-60 group-hover:opacity-100 transition-opacity">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-lg text-destructive hover:text-destructive hover:bg-red-50"
                        onClick={() => deleteMutation.mutate({ id: patient.id })}
                        disabled={deleteMutation.isPending}
                      >
                        {deleteMutation.isPending
                          ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          : <Trash2 className="w-3.5 h-3.5" />
                        }
                      </Button>
                      <Link href={`/patients/${patient.id}`}>
                        <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg hover:bg-primary/10">
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 pt-0">
                  {patient.conditions && patient.conditions.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {patient.conditions.map((c, i) => (
                        <Badge key={i} variant="secondary" className="text-xs rounded-md">{c}</Badge>
                      ))}
                    </div>
                  )}
                  {patient.allergies && patient.allergies.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {patient.allergies.map((a, i) => (
                        <Badge key={i} variant="outline" className="text-xs rounded-md text-destructive border-destructive/40 bg-red-50">
                          ⚠ {a}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {patient.currentMedications && patient.currentMedications.length > 0 && (
                    <p className="text-xs text-muted-foreground font-mono leading-relaxed line-clamp-1">
                      Rx: {patient.currentMedications.join(", ")}
                    </p>
                  )}
                  {/* Analyze Case action */}
                  <div className="pt-2 border-t border-border/40">
                    <Link href={`/patients/${patient.id}`}>
                      <button className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-md px-2 py-1.5 transition-colors w-full">
                        <Brain className="w-3.5 h-3.5" />
                        Analyze Case
                      </button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
          )}
        </>
      )}

      <AddPatientDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}
