import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "..", "data");

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, "capability.db");
const db = new Database(dbPath);

// Enable WAL mode for better concurrent access
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS dimensions (
    key TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    score INTEGER NOT NULL DEFAULT 80
  );

  CREATE TABLE IF NOT EXISTS people (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    department TEXT NOT NULL DEFAULT '未分配单位',
    role TEXT NOT NULL DEFAULT '警员',
    level TEXT NOT NULL DEFAULT '警员',
    manager TEXT NOT NULL DEFAULT '管理员',
    status TEXT NOT NULL DEFAULT 'active',
    tags TEXT NOT NULL DEFAULT '[]',
    summary TEXT NOT NULL DEFAULT '请补充评估摘要。',
    updated_at TEXT NOT NULL DEFAULT '',
    gender TEXT DEFAULT '男',
    age INTEGER DEFAULT 0,
    education TEXT DEFAULT '',
    joined_at TEXT DEFAULT '',
    political_status TEXT DEFAULT '',
    evaluation_task TEXT DEFAULT '',
    evaluation_method TEXT DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS capability_scores (
    person_id TEXT NOT NULL,
    capability_key TEXT NOT NULL,
    score INTEGER NOT NULL DEFAULT 75,
    PRIMARY KEY (person_id, capability_key),
    FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE,
    FOREIGN KEY (capability_key) REFERENCES dimensions(key) ON DELETE CASCADE
  );
`);

// Seed default data if database is empty
const dimensionCount = db.prepare("SELECT COUNT(*) as count FROM dimensions").get() as {
  count: number;
};

if (dimensionCount.count === 0) {
  seedDefaultData();
}

function seedDefaultData() {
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

  const insertDimension = db.prepare(
    "INSERT OR IGNORE INTO dimensions (key, label, description, score) VALUES (?, ?, ?, ?)"
  );

  const seedTransaction = db.transaction(() => {
    for (const d of defaultDimensions) {
      insertDimension.run(d.key, d.label, d.description, d.score);
    }
  });
  seedTransaction();

  const defaultPeople = [
    {
      id: "p-001",
      name: "张伟",
      phone: "012345",
      department: "刑侦支队",
      role: "一级警长",
      level: "一级警长",
      manager: "陈教导员",
      status: "active",
      tags: JSON.stringify(["办案骨干", "重点培养"]),
      summary: "执法能力和职业素养表现突出，适合承担疑难案件侦办和跨警种协同任务。",
      updatedAt: "2024-05-20",
      gender: "男",
      age: 32,
      education: "本科",
      joinedAt: "2016-07-15",
      politicalStatus: "中共党员",
      evaluationTask: "2024年度能力评估",
      evaluationMethod: "360度评估",
      scores: [85, 78, 82, 76, 88, 80, 70, 90],
    },
    {
      id: "p-002",
      name: "李想",
      phone: "012346",
      department: "经侦大队",
      role: "警长",
      level: "警长",
      manager: "陈教导员",
      status: "active",
      tags: JSON.stringify(["群众工作", "综合协调"]),
      summary: "侦查分析和科技应用能力较强，适合承担经济犯罪线索研判任务。",
      updatedAt: "2024-05-20",
      gender: "女",
      age: 29,
      education: "本科",
      joinedAt: "2018-09-01",
      politicalStatus: "中共党员",
      evaluationTask: "2024年度能力评估",
      evaluationMethod: "360度评估",
      scores: [72, 85, 75, 80, 76, 88, 65, 82],
    },
    {
      id: "p-003",
      name: "王磊",
      phone: "012347",
      department: "治安大队",
      role: "一级警员",
      level: "一级警员",
      manager: "陈教导员",
      status: "active",
      tags: JSON.stringify(["实战训练", "处突备勤"]),
      summary: "应急处突和服务群众能力较强，侦查分析能力需要专项提升。",
      updatedAt: "2024-05-20",
      gender: "男",
      age: 27,
      education: "大专",
      joinedAt: "2020-11-03",
      politicalStatus: "共青团员",
      evaluationTask: "2024年度能力评估",
      evaluationMethod: "360度评估",
      scores: [78, 65, 88, 70, 82, 72, 80, 75],
    },
    {
      id: "p-004",
      name: "陈晨",
      phone: "012348",
      department: "交警大队",
      role: "警长",
      level: "警长",
      manager: "陈教导员",
      status: "active",
      tags: JSON.stringify(["网安研判"]),
      summary: "综合能力均衡，适合在交通勤务和现场处置方面持续积累。",
      updatedAt: "2024-05-20",
      gender: "女",
      age: 30,
      education: "硕士",
      joinedAt: "2017-04-12",
      politicalStatus: "中共党员",
      evaluationTask: "2024年度能力评估",
      evaluationMethod: "360度评估",
      scores: [74, 76, 75, 72, 73, 78, 74, 74],
    },
    {
      id: "p-005",
      name: "刘洋",
      phone: "012349",
      department: "派出所",
      role: "警员",
      level: "警员",
      manager: "陈教导员",
      status: "active",
      tags: JSON.stringify(["基层勤务", "社区警务"]),
      summary: "基层勤务经验持续积累中，需提升执法能力和应急处突能力。",
      updatedAt: "2024-05-20",
      gender: "男",
      age: 34,
      education: "本科",
      joinedAt: "2014-03-20",
      politicalStatus: "中共党员",
      evaluationTask: "2024年度能力评估",
      evaluationMethod: "360度评估",
      scores: [70, 72, 68, 73, 76, 69, 72, 70],
    },
  ];

  const insertPerson = db.prepare(
    `INSERT OR IGNORE INTO people (id, name, phone, department, role, level, manager, status, tags, summary, updated_at, gender, age, education, joined_at, political_status, evaluation_task, evaluation_method)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertScore = db.prepare(
    "INSERT OR IGNORE INTO capability_scores (person_id, capability_key, score) VALUES (?, ?, ?)"
  );

  const dimensionKeys = defaultDimensions.map((d) => d.key);

  const seedTransaction2 = db.transaction(() => {
    for (const p of defaultPeople) {
      insertPerson.run(
        p.id, p.name, p.phone, p.department, p.role, p.level, p.manager, p.status,
        p.tags, p.summary, p.updatedAt, p.gender, p.age, p.education, p.joinedAt,
        p.politicalStatus, p.evaluationTask, p.evaluationMethod
      );
      for (let i = 0; i < dimensionKeys.length; i++) {
        insertScore.run(p.id, dimensionKeys[i], p.scores[i]);
      }
    }
  });
  seedTransaction2();
}

export function getDb() {
  return db;
}

export function closeDb() {
  db.close();
}
