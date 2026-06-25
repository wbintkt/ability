import { Save, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { capabilityDimensions } from "../data/people";
import type { Person, PersonFormData, PersonStatus } from "../types/person";

interface PersonEditorProps {
  person?: Person;
  onClose: () => void;
  onSave: (person: Person) => void;
}

const statusOptions: Array<{ value: PersonStatus; label: string }> = [
  { value: "active", label: "在岗" },
  { value: "probation", label: "见习" },
  { value: "inactive", label: "调离" },
];

const toFormData = (person?: Person): PersonFormData => ({
  name: person?.name ?? "",
  phone: person?.phone ?? "",
  department: person?.department ?? "",
  role: person?.role ?? "",
  level: person?.level ?? "",
  manager: person?.manager ?? "",
  status: person?.status ?? "active",
  summary: person?.summary ?? "",
  tags: person?.tags.join("、") ?? "",
  capabilities:
    person?.capabilities.map((capability) => ({ ...capability })) ??
    capabilityDimensions.map((capability) => ({ ...capability })),
});

export function PersonEditor({ person, onClose, onSave }: PersonEditorProps) {
  const [form, setForm] = useState<PersonFormData>(() => toFormData(person));

  const update = <K extends keyof PersonFormData>(
    field: K,
    value: PersonFormData[K],
  ) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const updateScore = (key: string, score: number) => {
    setForm((current) => ({
      ...current,
      capabilities: current.capabilities.map((capability) =>
        capability.key === key ? { ...capability, score } : capability,
      ),
    }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized: Person = {
      id: person?.id ?? `p-${Date.now()}`,
      name: form.name.trim(),
      phone: form.phone.trim(),
      department: form.department.trim(),
      role: form.role.trim(),
      level: form.level.trim(),
      manager: form.manager.trim(),
      status: form.status,
      summary: form.summary.trim(),
      tags: form.tags
        .split(/[、,，]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
      capabilities: form.capabilities,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    onSave(normalized);
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal" role="dialog" aria-modal="true">
        <header className="modal-header">
          <div>
            <p className="eyebrow">警员档案</p>
            <h2>{person ? "编辑警员" : "添加警员"}</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} title="关闭">
            <X size={18} />
          </button>
        </header>

        <form className="person-form" onSubmit={handleSubmit}>
          <div className="form-grid">
            <label>
              姓名
              <input
                required
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
              />
            </label>
            <label>
              警号
              <input
                required
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
              />
            </label>
            <label>
              单位部门
              <input
                required
                value={form.department}
                onChange={(event) => update("department", event.target.value)}
              />
            </label>
            <label>
              职务
              <input
                required
                value={form.role}
                onChange={(event) => update("role", event.target.value)}
              />
            </label>
            <label>
              警衔/层级
              <input
                required
                value={form.level}
                onChange={(event) => update("level", event.target.value)}
              />
            </label>
            <label>
              评估人
              <input
                required
                value={form.manager}
                onChange={(event) => update("manager", event.target.value)}
              />
            </label>
            <label>
              状态
              <select
                value={form.status}
                onChange={(event) =>
                  update("status", event.target.value as PersonStatus)
                }
              >
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              标签
              <input
                value={form.tags}
                onChange={(event) => update("tags", event.target.value)}
              />
            </label>
          </div>

          <label>
            评估摘要
            <textarea
              value={form.summary}
              onChange={(event) => update("summary", event.target.value)}
            />
          </label>

          <div className="score-editor">
            {form.capabilities.map((capability) => (
              <label className="score-row" key={capability.key}>
                <span>
                  <strong>{capability.label}</strong>
                  <small>{capability.description}</small>
                </span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={capability.score}
                  onChange={(event) =>
                    updateScore(capability.key, Number(event.target.value))
                  }
                />
                <input
                  className="score-input"
                  type="number"
                  min="0"
                  max="100"
                  value={capability.score}
                  onChange={(event) =>
                    updateScore(capability.key, Number(event.target.value))
                  }
                />
              </label>
            ))}
          </div>

          <footer className="modal-actions">
            <button className="text-button" type="button" onClick={onClose}>
              取消
            </button>
            <button className="primary-button" type="submit">
              <Save size={16} />
              保存
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
