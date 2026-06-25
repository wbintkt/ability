import { Router } from "express";
import { getDb } from "../db";
import { getAllPeopleWithScores } from "./dimensions";

const router = Router();

// GET /api/people — list all people with capability scores
router.get("/", (req, res) => {
  const db = getDb();
  const people = getAllPeopleWithScores(db);

  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
  if (search) {
    const filtered = people.filter((p) =>
      [p.name, p.phone, p.department, p.role].join(" ").toLowerCase().includes(search)
    );
    res.json(filtered);
    return;
  }

  res.json(people);
});

// POST /api/people — create a new person with default capability scores
router.post("/", (req, res) => {
  const db = getDb();
  const {
    name = "新警员",
    phone = "",
    department = "未分配单位",
    role = "警员",
    level = "警员",
    manager = "管理员",
    status = "active",
    tags = [],
    summary = "请补充评估摘要。",
    gender = "男",
    age,
    education,
    joinedAt,
    politicalStatus,
    evaluationTask,
    evaluationMethod,
  } = req.body;

  if (!name) {
    res.status(400).json({ error: "姓名不能为空" });
    return;
  }

  const id = `p-${Date.now()}`;
  const updatedAt = new Date().toISOString().slice(0, 10);
  const tagsJson = JSON.stringify(Array.isArray(tags) ? tags : []);

  const create = db.transaction(() => {
    db.prepare(
      `INSERT INTO people (id, name, phone, department, role, level, manager, status, tags, summary, updated_at, gender, age, education, joined_at, political_status, evaluation_task, evaluation_method)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id, name, phone, department, role, level, manager, status,
      tagsJson, summary, updatedAt, gender, age ?? null, education ?? "",
      joinedAt ?? "", politicalStatus ?? "", evaluationTask ?? "", evaluationMethod ?? ""
    );

    const dimensions = db.prepare("SELECT key FROM dimensions").all() as Array<{ key: string }>;
    const insertScore = db.prepare(
      "INSERT INTO capability_scores (person_id, capability_key, score) VALUES (?, ?, 75)"
    );
    for (const dim of dimensions) {
      insertScore.run(id, dim.key);
    }
  });
  create();

  const people = getAllPeopleWithScores(db);
  res.status(201).json(people);
});

// PUT /api/people/:id — update person info and capability scores
router.put("/:id", (req, res) => {
  const db = getDb();
  const { id } = req.params;

  const existing = db.prepare("SELECT * FROM people WHERE id = ?").get(id);
  if (!existing) {
    res.status(404).json({ error: "警员不存在" });
    return;
  }

  const {
    name,
    phone,
    department,
    role,
    level,
    manager,
    status,
    tags,
    summary,
    capabilities,
    gender,
    age,
    education,
    joinedAt,
    politicalStatus,
    evaluationTask,
    evaluationMethod,
  } = req.body;

  const updatedAt = new Date().toISOString().slice(0, 10);

  const update = db.transaction(() => {
    const row = existing as Record<string, unknown>;
    db.prepare(
      `UPDATE people SET
        name = ?, phone = ?, department = ?, role = ?, level = ?, manager = ?,
        status = ?, tags = ?, summary = ?, updated_at = ?,
        gender = ?, age = ?, education = ?, joined_at = ?,
        political_status = ?, evaluation_task = ?, evaluation_method = ?
       WHERE id = ?`
    ).run(
      name ?? row.name,
      phone ?? row.phone,
      department ?? row.department,
      role ?? row.role,
      level ?? row.level,
      manager ?? row.manager,
      status ?? row.status,
      tags !== undefined ? JSON.stringify(Array.isArray(tags) ? tags : []) : row.tags,
      summary ?? row.summary,
      updatedAt,
      gender ?? row.gender,
      age ?? row.age,
      education ?? row.education,
      joinedAt ?? row.joined_at,
      politicalStatus ?? row.political_status,
      evaluationTask ?? row.evaluation_task,
      evaluationMethod ?? row.evaluation_method,
      id
    );

    if (Array.isArray(capabilities)) {
      const updateScore = db.prepare(
        "INSERT OR REPLACE INTO capability_scores (person_id, capability_key, score) VALUES (?, ?, ?)"
      );
      for (const cap of capabilities) {
        if (cap.key && typeof cap.score === "number") {
          const score = Math.max(0, Math.min(100, Math.round(cap.score)));
          updateScore.run(id, cap.key, score);
        }
      }
    }
  });
  update();

  const people = getAllPeopleWithScores(db);
  res.json(people);
});

// DELETE /api/people/:id — delete a person
router.delete("/:id", (req, res) => {
  const db = getDb();
  const { id } = req.params;

  const peopleCount = db.prepare("SELECT COUNT(*) as count FROM people").get() as { count: number };
  if (peopleCount.count <= 1) {
    res.status(400).json({ error: "至少保留一名警员" });
    return;
  }

  db.prepare("DELETE FROM people WHERE id = ?").run(id);

  const people = getAllPeopleWithScores(db);
  res.json(people);
});

// POST /api/reset — reset to default seed data
router.post("/reset", (_req, res) => {
  const db = getDb();

  db.transaction(() => {
    db.prepare("DELETE FROM capability_scores").run();
    db.prepare("DELETE FROM people").run();
    db.prepare("DELETE FROM dimensions").run();
  })();

  // Re-seed with default data
  const defaultDimensions = [
    { key: "law", label: "执法能力", description: "执法办案、法律适用", score: 80 },
    { key: "intelligence", label: "侦查分析能力", description: "线索分析、案件侦查", score: 80 },
    { key: "emergency", label: "应急处突能力", description: "现场处置、应急指挥", score: 80 },
    { key: "communication", label: "沟通协调能力", description: "沟通表达、团队协作", score: 80 },
    { key: "service", label: "服务群众能力", description: "为民服务、群众工作", score: 80 },
    { key: "technology", label: "科技应用能力", description: "信息化应用、数据分析", score: 80 },
    { key: "fitness", label: "体能素质", description: "身体素质、心理素质", score: 80 },
    { key: "professionalism", label: "职业素养", description: "职业道德、纪律意识", score: 80 },
  ];

  const defaultPeople = [
    { id: "p-001", name: "张伟", phone: "012345", department: "刑侦支队", role: "一级警长", level: "一级警长", manager: "陈教导员", status: "active", tags: ["办案骨干", "重点培养"], summary: "执法能力和职业素养表现突出，适合承担疑难案件侦办和跨警种协同任务。", updatedAt: "2024-05-20", gender: "男", age: 32, education: "本科", joinedAt: "2016-07-15", politicalStatus: "中共党员", evaluationTask: "2024年度能力评估", evaluationMethod: "360度评估", scores: [85, 78, 82, 76, 88, 80, 70, 90] },
    { id: "p-002", name: "李想", phone: "012346", department: "经侦大队", role: "警长", level: "警长", manager: "陈教导员", status: "active", tags: ["群众工作", "综合协调"], summary: "侦查分析和科技应用能力较强，适合承担经济犯罪线索研判任务。", updatedAt: "2024-05-20", gender: "女", age: 29, education: "本科", joinedAt: "2018-09-01", politicalStatus: "中共党员", evaluationTask: "2024年度能力评估", evaluationMethod: "360度评估", scores: [72, 85, 75, 80, 76, 88, 65, 82] },
    { id: "p-003", name: "王磊", phone: "012347", department: "治安大队", role: "一级警员", level: "一级警员", manager: "陈教导员", status: "active", tags: ["实战训练", "处突备勤"], summary: "应急处突和服务群众能力较强，侦查分析能力需要专项提升。", updatedAt: "2024-05-20", gender: "男", age: 27, education: "大专", joinedAt: "2020-11-03", politicalStatus: "共青团员", evaluationTask: "2024年度能力评估", evaluationMethod: "360度评估", scores: [78, 65, 88, 70, 82, 72, 80, 75] },
    { id: "p-004", name: "陈晨", phone: "012348", department: "交警大队", role: "警长", level: "警长", manager: "陈教导员", status: "active", tags: ["网安研判"], summary: "综合能力均衡，适合在交通勤务和现场处置方面持续积累。", updatedAt: "2024-05-20", gender: "女", age: 30, education: "硕士", joinedAt: "2017-04-12", politicalStatus: "中共党员", evaluationTask: "2024年度能力评估", evaluationMethod: "360度评估", scores: [74, 76, 75, 72, 73, 78, 74, 74] },
    { id: "p-005", name: "刘洋", phone: "012349", department: "派出所", role: "警员", level: "警员", manager: "陈教导员", status: "active", tags: ["基层勤务", "社区警务"], summary: "基层勤务经验持续积累中，需提升执法能力和应急处突能力。", updatedAt: "2024-05-20", gender: "男", age: 34, education: "本科", joinedAt: "2014-03-20", politicalStatus: "中共党员", evaluationTask: "2024年度能力评估", evaluationMethod: "360度评估", scores: [70, 72, 68, 73, 76, 69, 72, 70] },
  ];

  const dimensionKeys = defaultDimensions.map((d) => d.key);

  db.transaction(() => {
    const insertDim = db.prepare("INSERT INTO dimensions (key, label, description, score) VALUES (?, ?, ?, ?)");
    for (const d of defaultDimensions) {
      insertDim.run(d.key, d.label, d.description, d.score);
    }

    const insertPerson = db.prepare(
      `INSERT INTO people (id, name, phone, department, role, level, manager, status, tags, summary, updated_at, gender, age, education, joined_at, political_status, evaluation_task, evaluation_method)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertScore = db.prepare("INSERT INTO capability_scores (person_id, capability_key, score) VALUES (?, ?, ?)");

    for (const p of defaultPeople) {
      insertPerson.run(p.id, p.name, p.phone, p.department, p.role, p.level, p.manager, p.status, JSON.stringify(p.tags), p.summary, p.updatedAt, p.gender, p.age, p.education, p.joinedAt, p.politicalStatus, p.evaluationTask, p.evaluationMethod);
      for (let i = 0; i < dimensionKeys.length; i++) {
        insertScore.run(p.id, dimensionKeys[i], p.scores[i]);
      }
    }
  })();

  const dimensions = db.prepare("SELECT key, label, description, score FROM dimensions ORDER BY key").all();
  const people = getAllPeopleWithScores(db);
  res.json({ dimensions, people });
});

// POST /api/import — import data from JSON backup
router.post("/import", (req, res) => {
  const db = getDb();
  const { dimensions: importedDimensions, people: importedPeople } = req.body;

  if (!Array.isArray(importedDimensions) || !Array.isArray(importedPeople)) {
    res.status(400).json({ error: "数据格式不正确" });
    return;
  }

  try {
    db.transaction(() => {
      db.prepare("DELETE FROM capability_scores").run();
      db.prepare("DELETE FROM people").run();
      db.prepare("DELETE FROM dimensions").run();

      const insertDim = db.prepare("INSERT INTO dimensions (key, label, description, score) VALUES (?, ?, ?, ?)");
      for (const dim of importedDimensions) {
        if (dim.key && dim.label) {
          insertDim.run(dim.key, dim.label, dim.description || "", dim.score || 80);
        }
      }

      const insertPerson = db.prepare(
        `INSERT INTO people (id, name, phone, department, role, level, manager, status, tags, summary, updated_at, gender, age, education, joined_at, political_status, evaluation_task, evaluation_method)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insertScore = db.prepare("INSERT INTO capability_scores (person_id, capability_key, score) VALUES (?, ?, ?)");

      for (const p of importedPeople) {
        if (!p.id || !p.name) continue;
        insertPerson.run(
          p.id, p.name, p.phone || "", p.department || "未分配单位", p.role || "警员",
          p.level || "警员", p.manager || "管理员",
          p.status === "probation" || p.status === "inactive" ? p.status : "active",
          JSON.stringify(Array.isArray(p.tags) ? p.tags : []),
          p.summary || "请补充评估摘要。",
          p.updatedAt || new Date().toISOString().slice(0, 10),
          p.gender || "男", p.age ?? null, p.education || "", p.joinedAt || "",
          p.politicalStatus || "", p.evaluationTask || "", p.evaluationMethod || ""
        );
        if (Array.isArray(p.capabilities)) {
          for (const cap of p.capabilities) {
            if (cap.key && typeof cap.score === "number") {
              const score = Math.max(0, Math.min(100, Math.round(cap.score)));
              try {
                insertScore.run(p.id, cap.key, score);
              } catch {
                // Skip scores for unknown dimensions
              }
            }
          }
        }
      }
    })();

    const dimensions = db.prepare("SELECT key, label, description, score FROM dimensions ORDER BY key").all();
    const people = getAllPeopleWithScores(db);
    res.json({ dimensions, people });
  } catch (err) {
    res.status(500).json({ error: "导入失败，数据格式不正确" });
  }
});

// GET /api/export — export all data as JSON snapshot
router.get("/export", (_req, res) => {
  const db = getDb();
  const dimensions = db.prepare("SELECT key, label, description, score FROM dimensions ORDER BY key").all();
  const people = getAllPeopleWithScores(db);
  const snapshot = {
    version: 1,
    savedAt: new Date().toISOString(),
    dimensions,
    people,
  };
  res.json(snapshot);
});

export default router;
