import { Router } from "express";
import { getDb } from "../db";

const router = Router();

// GET /api/dimensions — list all dimensions
router.get("/", (_req, res) => {
  const db = getDb();
  const dimensions = db.prepare("SELECT key, label, description, score FROM dimensions ORDER BY key").all();
  res.json(dimensions);
});

// POST /api/dimensions — create a new dimension, cascade scores to all people
router.post("/", (req, res) => {
  const db = getDb();
  const { label, description } = req.body;

  if (!label) {
    res.status(400).json({ error: "维度名称不能为空" });
    return;
  }

  const key = `dimension-${Date.now()}`;
  const desc = description || "自定义能力维度";

  const insert = db.transaction(() => {
    db.prepare("INSERT INTO dimensions (key, label, description, score) VALUES (?, ?, ?, 80)").run(
      key,
      label,
      desc
    );

    const people = db.prepare("SELECT id FROM people").all() as Array<{ id: string }>;
    const insertScore = db.prepare(
      "INSERT INTO capability_scores (person_id, capability_key, score) VALUES (?, ?, 75)"
    );
    for (const person of people) {
      insertScore.run(person.id, key);
    }
  });
  insert();

  // Return updated full data
  const dimensions = db.prepare("SELECT key, label, description, score FROM dimensions ORDER BY key").all();
  const people = getAllPeopleWithScores(db);
  res.status(201).json({ dimensions, people });
});

// PUT /api/dimensions/:key — rename dimension, sync labels in people's capabilities
router.put("/:key", (req, res) => {
  const db = getDb();
  const { key } = req.params;
  const { label } = req.body;

  const existing = db.prepare("SELECT * FROM dimensions WHERE key = ?").get(key);
  if (!existing) {
    res.status(404).json({ error: "维度不存在" });
    return;
  }

  if (label) {
    db.prepare("UPDATE dimensions SET label = ? WHERE key = ?").run(label, key);
  }

  const dimensions = db.prepare("SELECT key, label, description, score FROM dimensions ORDER BY key").all();
  const people = getAllPeopleWithScores(db);
  res.json({ dimensions, people });
});

// DELETE /api/dimensions/:key — delete dimension and cascade remove scores
router.delete("/:key", (req, res) => {
  const db = getDb();
  const { key } = req.params;

  const dimensions = db.prepare("SELECT COUNT(*) as count FROM dimensions").get() as { count: number };
  if (dimensions.count <= 1) {
    res.status(400).json({ error: "至少保留一个能力维度" });
    return;
  }

  const del = db.transaction(() => {
    db.prepare("DELETE FROM capability_scores WHERE capability_key = ?").run(key);
    db.prepare("DELETE FROM dimensions WHERE key = ?").run(key);
  });
  del();

  const updatedDimensions = db
    .prepare("SELECT key, label, description, score FROM dimensions ORDER BY key")
    .all();
  const people = getAllPeopleWithScores(db);
  res.json({ dimensions: updatedDimensions, people });
});

function getAllPeopleWithScores(db: ReturnType<typeof getDb>) {
  const people = db.prepare("SELECT * FROM people").all() as Array<Record<string, unknown>>;
  const allScores = db.prepare("SELECT * FROM capability_scores").all() as Array<{
    person_id: string;
    capability_key: string;
    score: number;
  }>;

  const dimensions = db.prepare("SELECT key, label, description, score FROM dimensions ORDER BY key").all() as Array<{
    key: string;
    label: string;
    description: string;
    score: number;
  }>;

  return people.map((person) => {
    const personScores = allScores.filter((s) => s.person_id === person.id);
    const capabilities = dimensions.map((dim) => {
      const existing = personScores.find((s) => s.capability_key === dim.key);
      return {
        key: dim.key,
        label: dim.label,
        description: dim.description,
        score: existing?.score ?? 75,
      };
    });

    let tags: string[] = [];
    try {
      tags = JSON.parse(String(person.tags ?? "[]"));
    } catch {
      tags = [];
    }

    return {
      id: person.id,
      name: person.name,
      phone: person.phone,
      department: person.department,
      role: person.role,
      level: person.level,
      manager: person.manager,
      status: person.status,
      tags,
      capabilities,
      summary: person.summary,
      updatedAt: person.updated_at,
      gender: person.gender,
      age: person.age,
      education: person.education,
      joinedAt: person.joined_at,
      politicalStatus: person.political_status,
      evaluationTask: person.evaluation_task,
      evaluationMethod: person.evaluation_method,
    };
  });
}

export { getAllPeopleWithScores };
export default router;
