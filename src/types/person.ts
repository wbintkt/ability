export type PersonStatus = "active" | "probation" | "inactive";

export type CapabilityKey = string;

export interface CapabilityScore {
  key: CapabilityKey;
  label: string;
  score: number;
  description: string;
}

export interface Person {
  id: string;
  name: string;
  phone: string;
  department: string;
  role: string;
  level: string;
  manager: string;
  status: PersonStatus;
  tags: string[];
  capabilities: CapabilityScore[];
  summary: string;
  updatedAt: string;
  avatarSeed?: string;
  gender?: string;
  age?: number;
  education?: string;
  joinedAt?: string;
  politicalStatus?: string;
  evaluationTask?: string;
  evaluationMethod?: string;
}

export interface PersonFormData {
  name: string;
  phone: string;
  department: string;
  role: string;
  level: string;
  manager: string;
  status: PersonStatus;
  summary: string;
  tags: string;
  capabilities: CapabilityScore[];
}
