import {
  StrictMode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  BadgeCheck,
  BarChart3,
  Check,
  Database,
  Download,
  ListChecks,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Target,
  Trash2,
  Upload,
  UsersRound,
} from "lucide-react";
import { RadarChart } from "./components/RadarChart";
import type { CapabilityScore, Person } from "./types/person";
import {
  createDimension as apiCreateDimension,
  createPerson as apiCreatePerson,
  deleteDimension as apiDeleteDimension,
  deletePerson as apiDeletePerson,
  downloadJson,
  fetchDimensions,
  fetchExportData,
  fetchPeople,
  importData,
  resetData,
  updateDimension as apiUpdateDimension,
  updatePerson as apiUpdatePerson,
} from "./api";
import "./styles.css";

type ModuleId = "compare" | "officers" | "dimensions";
type OfficerDraftField =
  | "name"
  | "phone"
  | "department"
  | "role"
  | "level"
  | "manager"
  | "gender"
  | "summary";

// MTDS 数据色板（克制 5 色：蓝 / 青绿 / 橙 / 紫 / 灰蓝）
const chartColors = ["#2e5aac", "#0e7a6e", "#c97a2b", "#6d4fa8", "#64748b"];

const modules: Array<{
  id: ModuleId;
  label: string;
  icon: ReactNode;
  description: string;
}> = [
  {
    id: "compare",
    label: "能力比对",
    icon: <BarChart3 size={18} />,
    description: "对多名警员的能力模型进行雷达图比对与结论分析。",
  },
  {
    id: "officers",
    label: "警员管理",
    icon: <UsersRound size={18} />,
    description: "新增、删除警员，并维护警员基础信息和能力维度数值。",
  },
  {
    id: "dimensions",
    label: "能力维度管理",
    icon: <ListChecks size={18} />,
    description: "管理能力模型包含多少个维度，以及每个维度的名称。",
  },
];

function averageScore(person: Person) {
  if (person.capabilities.length === 0) return 0;
  const total = person.capabilities.reduce((sum, item) => sum + item.score, 0);
  return Math.round((total / person.capabilities.length) * 10) / 10;
}

function scoreStatus(score: number) {
  if (score >= 85) return "优秀";
  if (score >= 75) return "达标";
  return "关注";
}

function capabilityScore(person: Person, capabilityKey: string) {
  return person.capabilities.find((item) => item.key === capabilityKey)?.score ?? 0;
}

function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [activeModule, setActiveModule] = useState<ModuleId>("compare");
  // 默认收起侧栏；用户手动展开后记住选择
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem("ability-sidebar") !== "expanded",
  );
  const [dimensions, setDimensions] = useState<CapabilityScore[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState("");
  const [storageMessage, setStorageMessage] = useState("正在连接服务端…");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ── Toast 通知（操作结果反馈）────────────────────────
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(0);
  const pushToast = useCallback(
    (message: string, type: ToastItem["type"] = "success") => {
      const id = ++toastIdRef.current;
      setToasts((current) => [...current.slice(-2), { id, type, message }]);
      window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, 2400);
    },
    [],
  );
  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  // ── 应用内确认弹窗（替代原生 confirm）──────────────
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

  // Draft state for officer editing (local, not auto-saved)
  const [draft, setDraft] = useState<Person | null>(null);
  const [draftDirty, setDraftDirty] = useState(false);

  // ── Load initial data from server ────────────────────────
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [dims, ppl] = await Promise.all([fetchDimensions(), fetchPeople()]);
        if (cancelled) return;
        setDimensions(dims);
        setPeople(ppl);
        setActiveId((prev) => prev || ppl[0]?.id || "");
        setEditingId((prev) => prev || ppl[0]?.id || "");
        setSelectedIds((prev) => (prev.length > 0 ? prev : ppl.slice(0, 3).map((p) => p.id)));
        setStorageMessage("已连接服务端");
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "连接服务端失败");
        setStorageMessage("服务端连接失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  // ── Sidebar preference (persisted) ──────────────────────
  useEffect(() => {
    localStorage.setItem("ability-sidebar", sidebarCollapsed ? "collapsed" : "expanded");
  }, [sidebarCollapsed]);

  // ── 键盘快捷键：/ 聚焦搜索 · 1/2/3 切换模块 · Esc 关闭弹窗 ──
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target != null &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (event.key === "Escape") {
        setConfirm(null);
        return;
      }
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "/") {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === "1") {
        setActiveModule("compare");
      } else if (event.key === "2") {
        setActiveModule("officers");
      } else if (event.key === "3") {
        setActiveModule("dimensions");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  const activeModuleMeta = modules.find((item) => item.id === activeModule) ?? modules[0];
  const keyword = query.trim().toLowerCase();

  const filteredPeople = useMemo(() => {
    if (!keyword) return people;
    return people.filter((person) =>
      [person.name, person.phone, person.department, person.role]
        .join(" ")
        .toLowerCase()
        .includes(keyword),
    );
  }, [people, keyword]);

  const filteredDimensions = useMemo(() => {
    if (!keyword) return dimensions;
    return dimensions.filter((dimension) =>
      [dimension.label, dimension.description].join(" ").toLowerCase().includes(keyword),
    );
  }, [dimensions, keyword]);

  const selectedPeople = selectedIds
    .map((id) => people.find((person) => person.id === id))
    .filter(Boolean) as Person[];

  const activePerson =
    people.find((person) => person.id === activeId) ?? selectedPeople[0] ?? people[0];
  const editingPerson =
    people.find((person) => person.id === editingId) ?? people[0] ?? undefined;

  const teamAverage =
    people.length === 0
      ? 0
      : people.reduce((sum, person) => sum + averageScore(person), 0) / people.length;
  const attentionCount = people.filter((person) => averageScore(person) < 75).length;

  // ── Actions ─────────────────────────────────────────────

  const applyServerData = useCallback(
    (data: { dimensions: CapabilityScore[]; people: Person[] }) => {
      setDimensions(data.dimensions);
      setPeople(data.people);
      const personIds = data.people.map((p) => p.id);
      setActiveId((prev) => (personIds.includes(prev) ? prev : data.people[0]?.id ?? ""));
      setEditingId((prev) => (personIds.includes(prev) ? prev : data.people[0]?.id ?? ""));
      setSelectedIds((prev) => {
        const valid = prev.filter((id) => personIds.includes(id));
        return valid.length > 0 ? valid.slice(0, 5) : data.people.slice(0, 3).map((p) => p.id);
      });
      setActiveModule("compare");
    },
    [],
  );

  const exportBackup = useCallback(async () => {
    try {
      const data = await fetchExportData();
      downloadJson(
        `警员能力模型备份-${new Date().toISOString().slice(0, 10)}.json`,
        data,
      );
      pushToast("备份文件已导出");
    } catch {
      pushToast("导出失败", "error");
    }
  }, [pushToast]);

  const importBackup = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? ""));
        const data = await importData(parsed);
        applyServerData(data);
        pushToast("备份数据已导入");
      } catch {
        pushToast("导入失败：请确认是系统导出的 JSON 备份文件", "error");
      }
    };
    reader.readAsText(file);
  }, [applyServerData, pushToast]);

  const performResetData = useCallback(async () => {
    try {
      const data = await resetData();
      applyServerData(data);
      pushToast("已恢复默认样例数据");
    } catch {
      pushToast("恢复失败", "error");
    }
  }, [applyServerData, pushToast]);

  const resetLocalData = useCallback(() => {
    setConfirm({
      title: "恢复默认数据",
      message: "确定恢复为默认样例数据吗？当前数据会被覆盖。",
      danger: true,
      confirmLabel: "恢复",
      onConfirm: () => {
        setConfirm(null);
        void performResetData();
      },
    });
  }, [performResetData]);

  const toggleCompare = useCallback((person: Person) => {
    setSelectedIds((current) => {
      if (current.includes(person.id)) {
        if (current.length === 1) return current;
        const next = current.filter((id) => id !== person.id);
        setActiveId((prev) => (prev === person.id ? next[0] : prev));
        return next;
      }
      setActiveId(person.id);
      if (current.length >= 5) return [...current.slice(1), person.id];
      return [...current, person.id];
    });
  }, []);

  const addOfficer = useCallback(async () => {
    try {
      const nextIndex = people.length + 1;
      const newPeople = await apiCreatePerson({
        name: `新警员${nextIndex}`,
        phone: `NO${String(nextIndex).padStart(4, "0")}`,
        department: "未分配单位",
        role: "警员",
        level: "警员",
        manager: "管理员",
        status: "active",
        tags: [],
        summary: "请补充评估摘要。",
        gender: "男",
      });
      setPeople(newPeople);
      const newId = newPeople[0]?.id ?? "";
      if (newId) {
        setActiveId(newId);
        setEditingId(newId);
        setSelectedIds((current) => [newId, ...current].slice(0, 5));
      }
      setActiveModule("officers");
      pushToast("警员已新增");
    } catch {
      pushToast("新增失败", "error");
    }
  }, [people.length, pushToast]);

  const performDeleteOfficer = useCallback(async (id: string) => {
    try {
      const updatedPeople = await apiDeletePerson(id);
      setPeople(updatedPeople);
      setSelectedIds((current) => {
        const next = current.filter((item) => item !== id);
        return next.length > 0 ? next : [updatedPeople[0].id];
      });
      if (activeId === id) setActiveId(updatedPeople[0].id);
      if (editingId === id) setEditingId(updatedPeople[0].id);
      pushToast("警员已删除");
    } catch {
      pushToast("删除失败", "error");
    }
  }, [activeId, editingId, pushToast]);

  const deleteOfficer = useCallback(
    (id: string) => {
      if (people.length <= 1) return;
      const target = people.find((p) => p.id === id);
      setConfirm({
        title: "删除警员",
        message: `确定删除警员「${target?.name ?? id}」吗？此操作不可撤销。`,
        danger: true,
        confirmLabel: "删除",
        onConfirm: () => {
          setConfirm(null);
          void performDeleteOfficer(id);
        },
      });
    },
    [people, performDeleteOfficer],
  );

  // Sync draft when editing target changes
  useEffect(() => {
    const target = people.find((p) => p.id === editingId);
    if (target) {
      setDraft(JSON.parse(JSON.stringify(target)));
      setDraftDirty(false);
    }
  }, [editingId, people]);

  // Local draft setters (no API call)
  const updateDraftField = useCallback((field: OfficerDraftField, value: string) => {
    setDraft((prev) => prev ? { ...prev, [field]: value } : prev);
    setDraftDirty(true);
  }, []);

  const updateDraftScore = useCallback((capabilityKey: string, score: number) => {
    const normalizedScore = Math.max(0, Math.min(100, Math.round(score)));
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        capabilities: prev.capabilities.map((cap) =>
          cap.key === capabilityKey ? { ...cap, score: normalizedScore } : cap
        ),
      };
    });
    setDraftDirty(true);
  }, []);

  const saveOfficer = useCallback(async () => {
    if (!draft) return;
    try {
      const updatedPeople = await apiUpdatePerson(draft.id, {
        name: draft.name,
        phone: draft.phone,
        department: draft.department,
        role: draft.role,
        level: draft.level,
        manager: draft.manager,
        summary: draft.summary,
        gender: draft.gender,
        capabilities: draft.capabilities,
      });
      setPeople(updatedPeople);
      setDraftDirty(false);
      pushToast("警员信息已保存");
    } catch {
      pushToast("保存失败", "error");
    }
  }, [draft, pushToast]);

  const addDimension = useCallback(async () => {
    try {
      const data = await apiCreateDimension({
        label: `新能力维度${dimensions.length + 1}`,
        description: "自定义能力维度",
      });
      setDimensions(data.dimensions);
      setPeople(data.people);
      pushToast("维度已新增");
    } catch {
      pushToast("新增维度失败", "error");
    }
  }, [dimensions.length, pushToast]);

  const updateDimensionName = useCallback(async (key: string, label: string) => {
    try {
      const data = await apiUpdateDimension(key, { label });
      setDimensions(data.dimensions);
      setPeople(data.people);
    } catch {
      pushToast("更新维度失败", "error");
    }
  }, [pushToast]);

  const performDeleteDimension = useCallback(async (key: string) => {
    try {
      const data = await apiDeleteDimension(key);
      setDimensions(data.dimensions);
      setPeople(data.people);
      pushToast("维度已删除");
    } catch {
      pushToast("删除维度失败", "error");
    }
  }, [pushToast]);

  const deleteDimension = useCallback(
    (key: string) => {
      if (dimensions.length <= 1) return;
      const target = dimensions.find((d) => d.key === key);
      setConfirm({
        title: "删除能力维度",
        message: `确定删除维度「${target?.label ?? key}」吗？所有警员的该维度评分也将一并移除。`,
        danger: true,
        confirmLabel: "删除",
        onConfirm: () => {
          setConfirm(null);
          void performDeleteDimension(key);
        },
      });
    },
    [dimensions, performDeleteDimension],
  );

  // ── Loading / Error screens ─────────────────────────────

  if (loading) {
    return (
      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand">
            <span><Shield size={24} /></span>
            <div><strong>警员能力模型系统</strong><small>能力评估工作台</small></div>
          </div>
        </aside>
        <main className="main" style={{ display: "grid", placeItems: "center" }}>
          <div style={{ textAlign: "center", color: "var(--muted)" }}>
            <Loader2 size={32} style={{ animation: "spin 1s linear infinite", marginBottom: 12 }} />
            <p>正在连接服务端…</p>
          </div>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand">
            <span><Shield size={24} /></span>
            <div><strong>警员能力模型系统</strong><small>能力评估工作台</small></div>
          </div>
        </aside>
        <main className="main" style={{ display: "grid", placeItems: "center" }}>
          <div style={{ textAlign: "center", color: "var(--red)" }}>
            <p>服务端连接失败</p>
            <small>{error}</small>
            <br />
            <button
              className="primary-button"
              type="button"
              style={{ marginTop: 16 }}
              onClick={() => window.location.reload()}
            >
              重试
            </button>
          </div>
        </main>
      </div>
    );
  }

  // ── Main UI (unchanged from original) ───────────────────

  return (
    <div className={`app-shell ${sidebarCollapsed ? "collapsed" : ""}`}>
      <aside className="sidebar">
        <div className="brand">
          <span>
            <Shield size={24} />
          </span>
          <div>
            <strong>警员能力模型系统</strong>
            <small>能力评估工作台</small>
          </div>
        </div>

        <nav className="nav">
          {modules.map((item) => (
            <button
              className={activeModule === item.id ? "active" : ""}
              type="button"
              key={item.id}
              title={sidebarCollapsed ? item.label : undefined}
              onClick={() => setActiveModule(item.id)}
            >
              {item.icon}
              <span className="nav-label">{item.label}</span>
            </button>
          ))}
        </nav>

        <section className="storage-card">
          <div>
            <span>
              <Database size={14} />
              服务端数据
            </span>
            <small>{storageMessage}</small>
          </div>
          <div className="storage-actions">
            <button
              type="button"
              title="导入备份"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} />
            </button>
            <button type="button" title="导出备份" onClick={exportBackup}>
              <Download size={15} />
            </button>
            <button type="button" title="恢复默认数据" onClick={resetLocalData}>
              <RotateCcw size={15} />
            </button>
          </div>
          <input
            ref={fileInputRef}
            className="file-input"
            type="file"
            accept="application/json,.json"
            onChange={importBackup}
          />
        </section>

        <button
          className="collapse-toggle"
          type="button"
          aria-label={sidebarCollapsed ? "展开侧边栏" : "收起侧边栏"}
          title={sidebarCollapsed ? "展开侧边栏" : "收起侧边栏"}
          onClick={() => setSidebarCollapsed((current) => !current)}
        >
          {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          <span className="collapse-label">
            {sidebarCollapsed ? "展开" : "收起侧栏"}
          </span>
        </button>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h1>{activeModuleMeta.label}</h1>
            <p>{activeModuleMeta.description}</p>
          </div>
          <label className="search-field">
            <Search size={16} />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                activeModule === "dimensions"
                  ? "搜索能力维度"
                  : "搜索姓名、警号、单位"
              }
            />
          </label>
          {activeModule === "officers" ? (
            <button className="primary-button" type="button" onClick={addOfficer}>
              <Plus size={16} />
              新增警员
            </button>
          ) : activeModule === "dimensions" ? (
            <button className="primary-button" type="button" onClick={addDimension}>
              <Plus size={16} />
              新增维度
            </button>
          ) : (
            <button className="primary-button" type="button" onClick={exportBackup}>
              <Download size={16} />
              导出报告
            </button>
          )}
        </header>

        <section className="summary-strip">
          <Metric label="警员数量" value={people.length} icon={<UsersRound size={16} />} />
          <Metric
            label="平均得分"
            value={teamAverage.toFixed(1)}
            icon={<BarChart3 size={16} />}
          />
          <Metric label="需关注" value={attentionCount} icon={<Target size={16} />} />
          <Metric label="能力维度" value={`${dimensions.length} 维`} icon={<BadgeCheck size={16} />} />
        </section>

        {activeModule === "compare" && activePerson && (
          <CompareWorkspace
            activePerson={activePerson}
            filteredPeople={filteredPeople}
            selectedIds={selectedIds}
            selectedPeople={selectedPeople}
            colors={chartColors}
            onActivePerson={setActiveId}
            onToggleCompare={toggleCompare}
          />
        )}

        {activeModule === "officers" && editingPerson && draft && (
          <OfficerManagement
            draft={draft}
            editingId={editingId}
            draftDirty={draftDirty}
            people={filteredPeople}
            onAdd={addOfficer}
            onDelete={deleteOfficer}
            onEdit={setEditingId}
            onFieldChange={updateDraftField}
            onScoreChange={updateDraftScore}
            onSave={saveOfficer}
          />
        )}

        {activeModule === "dimensions" && (
          <DimensionManagement
            dimensions={filteredDimensions}
            totalCount={dimensions.length}
            onAdd={addDimension}
            onDelete={deleteDimension}
            onRename={updateDimensionName}
          />
        )}
      </main>

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          danger={confirm.danger}
          confirmLabel={confirm.confirmLabel}
          onConfirm={confirm.onConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

// ── Sub-components (unchanged from original) ──────────────

function CompareWorkspace({
  activePerson,
  filteredPeople,
  selectedIds,
  selectedPeople,
  colors,
  onActivePerson,
  onToggleCompare,
}: {
  activePerson: Person;
  filteredPeople: Person[];
  selectedIds: string[];
  selectedPeople: Person[];
  colors: string[];
  onActivePerson: (id: string) => void;
  onToggleCompare: (person: Person) => void;
}) {
  return (
    <section className="workspace">
      <section className="panel people-panel">
        <PanelTitle title="评估对象" extra={`${selectedPeople.length}/5`} />
        <div className="people-list">
          {filteredPeople.map((person) => {
            const selected = selectedIds.includes(person.id);
            const active = activePerson.id === person.id;
            const score = averageScore(person);
            return (
              <PersonRow
                key={person.id}
                person={person}
                score={score}
                selected={selected}
                active={active}
                onClick={() => onActivePerson(person.id)}
                onToggle={() => onToggleCompare(person)}
              />
            );
          })}
        </div>
      </section>

      <section className="panel chart-panel">
        <div className="chart-header">
          <div className="officer-context">
            <OfficerAvatar person={activePerson} large />
            <div>
              <span>当前评估对象</span>
              <h2>{activePerson.name}</h2>
              <p>
                警号 {activePerson.phone} · {activePerson.department} · {activePerson.role}
              </p>
            </div>
          </div>
          <div className="current-score">
            <strong>{averageScore(activePerson).toFixed(1)}</strong>
            <span>综合得分</span>
          </div>
        </div>

        <div className="legend">
          {selectedPeople.map((person, index) => (
            <span key={person.id}>
              <i style={{ backgroundColor: colors[index % colors.length] }} />
              {person.name}
            </span>
          ))}
        </div>

        <div className="radar-wrap">
          <RadarChart people={selectedPeople} colors={colors} />
        </div>

        <DimensionTable
          people={selectedPeople}
          dimensions={activePerson.capabilities}
          colors={colors}
        />
      </section>

      <QuantitativeConclusion
        people={selectedPeople}
        dimensions={activePerson.capabilities}
        colors={colors}
      />
    </section>
  );
}

function OfficerManagement({
  draft,
  editingId,
  draftDirty,
  people,
  onAdd,
  onDelete,
  onEdit,
  onFieldChange,
  onScoreChange,
  onSave,
}: {
  draft: Person;
  editingId: string;
  draftDirty: boolean;
  people: Person[];
  onAdd: () => void;
  onDelete: (id: string) => void;
  onEdit: (id: string) => void;
  onFieldChange: (field: OfficerDraftField, value: string) => void;
  onScoreChange: (capabilityKey: string, score: number) => void;
  onSave: () => void;
}) {
  return (
    <section className="management-grid">
      <section className="panel management-list-panel">
        <PanelTitle title="警员列表" extra={`${people.length} 人`} />
        <div className="management-list">
          {people.map((person) => (
            <button
              className={`management-row ${editingId === person.id ? "active" : ""}`}
              type="button"
              key={person.id}
              onClick={() => onEdit(person.id)}
            >
              <OfficerAvatar person={person} />
              <span>
                <strong>{person.name}</strong>
                <small>
                  {person.department} · {person.role}
                </small>
              </span>
              <b>{averageScore(person).toFixed(1)}</b>
              <Trash2
                size={16}
                onClick={(event) => {
                  event.stopPropagation();
                  onDelete(person.id);
                }}
              />
            </button>
          ))}
        </div>
        <button className="secondary-button full" type="button" onClick={onAdd}>
          <Plus size={15} />
          新增警员
        </button>
      </section>

      <section className="panel editor-panel">
        <PanelTitle
          title="警员信息"
          extra={draftDirty ? "未保存" : ""}
        />
        <div className="form-grid">
          <Field
            label="姓名"
            value={draft.name}
            onChange={(value) => onFieldChange("name", value)}
          />
          <Field
            label="警号"
            value={draft.phone}
            onChange={(value) => onFieldChange("phone", value)}
          />
          <Field
            label="单位"
            value={draft.department}
            onChange={(value) => onFieldChange("department", value)}
          />
          <Field
            label="职务"
            value={draft.role}
            onChange={(value) => onFieldChange("role", value)}
          />
          <Field
            label="级别"
            value={draft.level}
            onChange={(value) => onFieldChange("level", value)}
          />
          <Field
            label="评估人"
            value={draft.manager}
            onChange={(value) => onFieldChange("manager", value)}
          />
        </div>

        <label className="textarea-field">
          <span>评估摘要</span>
          <textarea
            value={draft.summary}
            onChange={(event) =>
              onFieldChange("summary", event.target.value)
            }
          />
        </label>

        <section className="score-editor-panel">
          <PanelTitle title="能力维度数值" extra={`${averageScore(draft).toFixed(1)} 分`} />
          <div className="score-editor-grid">
            {draft.capabilities.map((capability) => (
              <label className="score-editor-row" key={capability.key}>
                <span>{capability.label}</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={capability.score}
                  style={{ "--fill": `${capability.score}%` } as CSSProperties}
                  onChange={(event) =>
                    onScoreChange(capability.key, Number(event.target.value))
                  }
                />
                <input
                  className="score-number"
                  type="number"
                  min="0"
                  max="100"
                  value={capability.score}
                  onChange={(event) =>
                    onScoreChange(capability.key, Number(event.target.value))
                  }
                />
              </label>
            ))}
          </div>
        </section>

        <button
          className="primary-button full save-button"
          type="button"
          disabled={!draftDirty}
          onClick={onSave}
        >
          保存修改
        </button>
      </section>
    </section>
  );
}

function DimensionManagement({
  dimensions,
  totalCount,
  onAdd,
  onDelete,
  onRename,
}: {
  dimensions: CapabilityScore[];
  totalCount: number;
  onAdd: () => void;
  onDelete: (key: string) => void;
  onRename: (key: string, label: string) => void;
}) {
  return (
    <section className="panel dimension-management-panel">
      <div className="dimension-topline">
        <div>
          <h2>能力维度管理</h2>
          <p>当前模型共 {totalCount} 个维度。新增或删除维度后，所有警员的评分项会同步更新。</p>
        </div>
        <button className="primary-button" type="button" onClick={onAdd}>
          <Plus size={16} />
          新增维度
        </button>
      </div>

      <div className="dimension-manage-list">
        {dimensions.map((dimension, index) => (
          <article className="dimension-manage-row" key={dimension.key}>
            <span className="dimension-index">{String(index + 1).padStart(2, "0")}</span>
            <label>
              <span>维度名称</span>
              <input
                value={dimension.label}
                onChange={(event) => onRename(dimension.key, event.target.value)}
              />
            </label>
            <span className="dimension-key">{dimension.key}</span>
            <button
              className="danger-button"
              type="button"
              disabled={totalCount <= 1}
              onClick={() => onDelete(dimension.key)}
            >
              <Trash2 size={15} />
              删除
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

function PersonRow({
  person,
  score,
  selected,
  active,
  onClick,
  onToggle,
}: {
  person: Person;
  score: number;
  selected: boolean;
  active: boolean;
  onClick: () => void;
  onToggle: () => void;
}) {
  return (
    <button className={`person-row ${active ? "active" : ""}`} type="button" onClick={onClick}>
      <OfficerAvatar person={person} />
      <span className="person-main">
        <strong>{person.name}</strong>
        <small>
          {person.department} · {person.role}
        </small>
      </span>
      <span
        className={`score-tag ${score >= 85 ? "excellent" : score < 75 ? "warn" : ""}`}
      >
        {score.toFixed(1)}
        <small>{scoreStatus(score)}</small>
      </span>
      <span
        className={`checkbox ${selected ? "checked" : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
      >
        {selected && <Check size={13} />}
      </span>
    </button>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function Metric({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
}) {
  return (
    <article className="metric">
      <span>{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </article>
  );
}

function PanelTitle({ title, extra }: { title: string; extra?: string }) {
  return (
    <div className="panel-title">
      <h2>{title}</h2>
      {extra && <span>{extra}</span>}
    </div>
  );
}

// ── Toast / Confirm 类型与组件（MTDS Dialog / Toast）─────────

interface ToastItem {
  id: number;
  type: "success" | "error" | "info";
  message: string;
}

interface ConfirmState {
  title: string;
  message: string;
  danger?: boolean;
  confirmLabel?: string;
  onConfirm: () => void;
}

function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast ${toast.type}`}>
          <i aria-hidden="true" />
          <span>{toast.message}</span>
          <button type="button" aria-label="关闭通知" onClick={() => onDismiss(toast.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

function ConfirmDialog({
  title,
  message,
  danger = false,
  confirmLabel = "确定",
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  danger?: boolean;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="dialog-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="dialog-actions">
          <button
            className="secondary-button"
            type="button"
            onClick={onCancel}
            autoFocus={danger}
          >
            取消
          </button>
          <button
            className={danger ? "danger-solid-button" : "primary-button"}
            type="button"
            onClick={onConfirm}
            autoFocus={!danger}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function QuantitativeConclusion({
  people,
  dimensions,
  colors,
}: {
  people: Person[];
  dimensions: CapabilityScore[];
  colors: string[];
}) {
  const overallScores = people
    .map((person) => ({ person, score: averageScore(person) }))
    .sort((a, b) => b.score - a.score);

  const topOverallScore = overallScores[0]?.score ?? 0;
  const overallLeaders = overallScores.filter((item) => item.score === topOverallScore);
  const multiPerson = people.length > 1;

  // 团队各维度平均分
  const teamDimensionAverages = dimensions.map((dimension) => {
    const total = people.reduce((sum, p) => sum + capabilityScore(p, dimension.key), 0);
    return { key: dimension.key, label: dimension.label, avg: Math.round(total / people.length) };
  });

  const dimensionLeaders = dimensions.map((dimension) => {
    const scores = people
      .map((person) => ({
        person,
        score: capabilityScore(person, dimension.key),
      }))
      .sort((a, b) => b.score - a.score);
    const topScore = scores[0]?.score ?? 0;
    const secondScore = scores[1]?.score ?? topScore;
    const gap = topScore - secondScore;
    const leaders = scores.filter((item) => item.score === topScore);
    const firstLeader = leaders[0]?.person;
    const personIndex = firstLeader
      ? people.findIndex((p) => p.id === firstLeader.id)
      : 0;
    return {
      dimension,
      leaders,
      score: topScore,
      gap,
      color: colors[Math.max(personIndex, 0) % colors.length],
    };
  });

  // 找出当前活跃人物的优劣势
  const activePerson = people[0];
  const strengths = activePerson
    ? [...activePerson.capabilities]
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
    : [];
  const weaknesses = activePerson
    ? [...activePerson.capabilities]
        .sort((a, b) => a.score - b.score)
        .slice(0, 3)
    : [];

  return (
    <aside className="panel quantitative-panel">
      <PanelTitle title="量化结论" extra={`${people.length} 人比对`} />

      {multiPerson ? (
        <>
          {/* 多人对比：显示综合最高分 */}
          <section className="overall-leader">
            <div>
              <span>综合得分最高</span>
              <h3>{overallLeaders.length > 0 ? overallLeaders.map((l) => l.person.name).join("、") : "暂无人员"}</h3>
              <p>
                {overallLeaders.length > 1
                  ? "并列第 1"
                  : overallScores.length > 1
                    ? `领先第 2 名 ${(topOverallScore - overallScores[1].score).toFixed(1)} 分`
                    : "当前比对排名第 1"}
              </p>
            </div>
            <strong>
              {topOverallScore.toFixed(1)}
              <small>分</small>
            </strong>
          </section>

          {/* 团队维度平均 */}
          <section className="team-average-strip">
            {teamDimensionAverages.map((item) => (
              <div key={item.key} className="team-avg-item">
                <span>{item.label}</span>
                <b>{item.avg}</b>
              </div>
            ))}
          </section>
        </>
      ) : (
        <>
          {/* 单人模式：显示能力概况 */}
          <section className="overall-leader single-overview">
            <div>
              <span>能力概况</span>
              <h3>{activePerson?.name ?? "—"}</h3>
              <p>
                综合 {averageScore(activePerson!).toFixed(1)} 分 ·{" "}
                <span style={{ whiteSpace: "nowrap" }}>
                  {averageScore(activePerson!) >= 85 ? "优秀" : averageScore(activePerson!) >= 75 ? "达标" : "需关注"}
                </span>
              </p>
            </div>
            <strong>
              {averageScore(activePerson!).toFixed(1)}
              <small>分</small>
            </strong>
          </section>

          {/* 优势与短板 */}
          <div className="insight-grid">
            <div className="insight-card strengths">
              <span>优势维度</span>
              {strengths.map((cap) => (
                <div key={cap.key} className="insight-row">
                  <em>{cap.label}</em>
                  <b style={{ color: "var(--green)" }}>{cap.score}</b>
                </div>
              ))}
            </div>
            <div className="insight-card weaknesses">
              <span>待提升维度</span>
              {weaknesses.map((cap) => (
                <div key={cap.key} className="insight-row">
                  <em>{cap.label}</em>
                  <b style={{ color: cap.score < 75 ? "var(--amber)" : "var(--muted)" }}>{cap.score}</b>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <section className="dimension-leader-section">
        <div className="dimension-leader-title">
          <h3>{multiPerson ? "各维度最高分" : "各维度得分"}</h3>
          <span>{multiPerson ? "按当前选择人员计算" : "满分 100"}</span>
        </div>

        <div className="dimension-leader-list">
          {dimensionLeaders.map((item, index) => (
            <article className="dimension-leader-row" key={item.dimension.key}>
              <span className="dimension-rank">{String(index + 1).padStart(2, "0")}</span>
              <div className="dimension-leader-main">
                <strong>{item.dimension.label}</strong>
                {multiPerson ? (
                  <span>
                    <i style={{ backgroundColor: item.color }} />
                    {item.leaders.map((l) => l.person.name).join("、")}
                    {item.leaders.length > 1 && " 并列"}
                    {item.gap > 0 && (
                      <small className="gap-badge">+{item.gap}</small>
                    )}
                  </span>
                ) : (
                  <span>
                    <i style={{ backgroundColor: colors[0] }} />
                    {activePerson?.name ?? "—"}
                  </span>
                )}
                <em>
                  <b
                    style={{
                      width: `${item.score}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </em>
              </div>
              <b className="dimension-leader-score">{item.score}</b>
            </article>
          ))}
        </div>
      </section>
    </aside>
  );
}

function DimensionTable({
  people,
  dimensions,
  colors,
}: {
  people: Person[];
  dimensions: CapabilityScore[];
  colors: string[];
}) {
  return (
    <section className="dimension-table">
      <div className="table-title">
        <h2>维度得分</h2>
        <span>满分 100</span>
      </div>
      <div className="compact-score-grid">
        {dimensions.map((dimension) => (
          <div className="score-row" key={dimension.key}>
            <strong>{dimension.label}</strong>
            <div className="score-bars">
              {people.map((person, index) => {
                const score =
                  person.capabilities.find((item) => item.key === dimension.key)?.score ?? 0;
                return (
                  <span key={`${person.id}-${dimension.key}`}>
                    <em>{person.name}</em>
                    <i>
                      <b
                        style={{
                          width: `${score}%`,
                          backgroundColor: colors[index % colors.length],
                        }}
                      />
                    </i>
                    <small>{score}</small>
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function OfficerAvatar({
  person,
  large = false,
}: {
  person: Person;
  large?: boolean;
}) {
  const tone =
    person.gender === "女"
      ? "female"
      : `tone-${(Math.abs(hashCode(person.id || person.name)) % 5) + 1}`;
  return (
    <span className={`avatar ${large ? "large" : ""} ${tone}`}>
      {person.name.trim().charAt(0) || "员"}
    </span>
  );
}

function hashCode(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return hash;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
