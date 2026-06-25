import type { CapabilityScore, Person } from "./types/person";

const BASE = "/api";

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || `请求失败 (${res.status})`);
  }
  return res.json() as Promise<T>;
}

// ── Dimensions ──────────────────────────────────────────

export async function fetchDimensions(): Promise<CapabilityScore[]> {
  return request<CapabilityScore[]>("/dimensions");
}

export async function createDimension(data: {
  label: string;
  description?: string;
}): Promise<{ dimensions: CapabilityScore[]; people: Person[] }> {
  return request("/dimensions", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateDimension(
  key: string,
  data: { label: string }
): Promise<{ dimensions: CapabilityScore[]; people: Person[] }> {
  return request(`/dimensions/${encodeURIComponent(key)}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteDimension(
  key: string
): Promise<{ dimensions: CapabilityScore[]; people: Person[] }> {
  return request(`/dimensions/${encodeURIComponent(key)}`, {
    method: "DELETE",
  });
}

// ── People ──────────────────────────────────────────────

export async function fetchPeople(): Promise<Person[]> {
  return request<Person[]>("/people");
}

export async function createPerson(data: Record<string, unknown>): Promise<Person[]> {
  return request("/people", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updatePerson(
  id: string,
  data: Record<string, unknown>
): Promise<Person[]> {
  return request(`/people/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deletePerson(id: string): Promise<Person[]> {
  return request(`/people/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// ── Data Management ─────────────────────────────────────

export async function resetData(): Promise<{
  dimensions: CapabilityScore[];
  people: Person[];
}> {
  return request("/people/reset", { method: "POST" });
}

export async function importData(json: unknown): Promise<{
  dimensions: CapabilityScore[];
  people: Person[];
}> {
  return request("/people/import", {
    method: "POST",
    body: JSON.stringify(json),
  });
}

export async function fetchExportData(): Promise<unknown> {
  return request("/people/export");
}

export function downloadJson(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
