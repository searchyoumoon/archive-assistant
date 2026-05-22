import {
  Archive,
  ClipboardList,
  FileCog,
  FolderOpen,
  FolderTree,
  History,
  ListChecks,
  Settings
} from "lucide-react";
import type { ChangeEvent, ComponentType } from "react";
import { useEffect, useMemo, useRef, useState } from "react";

type PageId = "dashboard" | "archive" | "rules" | "ledger" | "history";

interface NavItem {
  id: PageId;
  label: string;
  icon: ComponentType<{ size?: number }>;
}

interface ArchiveRuleConfig {
  rootDir: string;
  directoryTemplate: string;
  filenameTemplate: string;
  ledgerFilename: string;
  projects: string[];
  workflowStages: string[];
}

interface ArchiveForm {
  sourcePath: string;
  sourceFilename: string;
  sourceSize: number;
  projectName: string;
  workflowStage: string;
  contentLabel: string;
  changePurpose: string;
  changeSummary: string;
  archivedBy: string;
  note: string;
}

interface ArchiveRecord extends ArchiveForm {
  archivedAt: string;
  archivedFilename: string;
  targetDir: string;
  targetPath: string;
  version: string;
  fileType: string;
}

interface ArchivePreview {
  targetDir: string;
  targetFilename: string;
  targetPath: string;
  version: string;
}

interface PreflightResult {
  errors: string[];
  ok: boolean;
  sourceSize: number;
  targetExists: boolean;
  warnings: string[];
}

const navItems: NavItem[] = [
  { id: "dashboard", label: "归档工作台", icon: Archive },
  { id: "archive", label: "新建归档", icon: FileCog },
  { id: "rules", label: "规则配置", icon: Settings },
  { id: "ledger", label: "变更台账", icon: ClipboardList },
  { id: "history", label: "历史版本", icon: History }
];

const defaultRule: ArchiveRuleConfig = {
  rootDir: "D:/ArchiveDemo",
  directoryTemplate: "{项目名称}/{流程阶段}/{年份}/{月份}/{文件内容}",
  filenameTemplate: "{项目名称}_{流程阶段}_{文件内容}_{日期}_{修改目的}_v{版本号}{扩展名}",
  ledgerFilename: "archive-ledger.json",
  projects: ["项目A", "项目B", "内部流程优化"],
  workflowStages: ["设计阶段", "评审阶段", "发布阶段", "归档阶段"]
};

const defaultForm: ArchiveForm = {
  sourcePath: "",
  sourceFilename: "",
  sourceSize: 0,
  projectName: "项目A",
  workflowStage: "设计阶段",
  contentLabel: "",
  changePurpose: "",
  changeSummary: "",
  archivedBy: "张三",
  note: ""
};

export function App() {
  const browserFileInputRef = useRef<HTMLInputElement | null>(null);
  const [page, setPage] = useState<PageId>("dashboard");
  const [rule, setRule] = useState(defaultRule);
  const [form, setForm] = useState(defaultForm);
  const [records, setRecords] = useState<ArchiveRecord[]>([]);
  const [status, setStatus] = useState("");
  const [lastArchiveDir, setLastArchiveDir] = useState("");
  const [lastArchivePath, setLastArchivePath] = useState("");
  const [configLoaded, setConfigLoaded] = useState(false);
  const [preflight, setPreflight] = useState<PreflightResult | null>(null);

  const preview = useMemo(() => buildPreview(rule, form, records), [form, records, rule]);
  const activeItem = navItems.find((item) => item.id === page);
  const validationErrors = useMemo(() => validateArchive(form, rule, preview), [form, preview, rule]);
  const preflightErrors = preflight?.errors ?? [];
  const preflightWarnings = preflight?.warnings ?? [];
  const blockingErrors = [...validationErrors, ...preflightErrors];

  useEffect(() => {
    async function loadConfig() {
      const fileConfig = await window.desktopApi?.loadArchiveConfig?.();
      const nextRule = normalizeRule(fileConfig ?? loadStoredRule());
      setRule(nextRule);
      setForm((current) => ({
        ...current,
        projectName: nextRule.projects[0] ?? "",
        workflowStage: nextRule.workflowStages[0] ?? ""
      }));
      setConfigLoaded(true);
    }

    loadConfig();
  }, []);

  useEffect(() => {
    window.desktopApi?.loadArchiveRecords?.(rule).then((loaded) => {
      if (Array.isArray(loaded)) {
        setRecords(loaded);
      }
    });
  }, [rule]);

  useEffect(() => {
    if (!configLoaded) {
      return;
    }

    localStorage.setItem("archive-rule-config", JSON.stringify(rule));
    window.desktopApi?.saveArchiveConfig?.(rule).catch((error) => {
      setStatus(error instanceof Error ? error.message : "保存配置失败。");
    });
  }, [configLoaded, rule]);

  useEffect(() => {
    if (!form.sourcePath || !preview.targetPath || !window.desktopApi?.checkArchivePreflight) {
      setPreflight(null);
      return;
    }

    let disposed = false;
    window.desktopApi.checkArchivePreflight({
      sourcePath: form.sourcePath,
      targetPath: preview.targetPath
    }).then((result) => {
      if (!disposed) {
        setPreflight(result);
      }
    }).catch((error) => {
      if (!disposed) {
        setPreflight({
          errors: [error instanceof Error ? error.message : "归档前检查失败。"],
          ok: false,
          sourceSize: 0,
          targetExists: false,
          warnings: []
        });
      }
    });

    return () => {
      disposed = true;
    };
  }, [form.sourcePath, preview.targetPath]);

  function updateRule(nextRule: ArchiveRuleConfig) {
    setRule(nextRule);
    setForm((current) => ({
      ...current,
      projectName: nextRule.projects.includes(current.projectName) ? current.projectName : nextRule.projects[0] ?? "",
      workflowStage: nextRule.workflowStages.includes(current.workflowStage)
        ? current.workflowStage
        : nextRule.workflowStages[0] ?? ""
    }));
    setStatus("");
  }

  function updateForm(patch: Partial<ArchiveForm>) {
    setForm((current) => ({ ...current, ...patch }));
    setStatus("");
  }

  async function selectFile() {
    if (window.desktopApi?.selectArchiveFile) {
      const file = await window.desktopApi.selectArchiveFile();
      if (!file) {
        return;
      }

      applySelectedFile(file.path, file.filename, file.size);
      return;
    }

    browserFileInputRef.current?.click();
  }

  function selectBrowserFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    applySelectedFile(`浏览器预览/${file.name}`, file.name, file.size);
    event.target.value = "";
  }

  function applySelectedFile(sourcePath: string, sourceFilename: string, sourceSize: number) {
    const inferred = inferFormFromFilename(sourceFilename, rule);
    updateForm({
      sourcePath,
      sourceFilename,
      sourceSize,
      contentLabel: inferred.contentLabel,
      projectName: inferred.projectName ?? form.projectName,
      workflowStage: inferred.workflowStage ?? form.workflowStage
    });
  }

  async function archiveFile() {
    if (blockingErrors.length > 0) {
      setStatus(`请先处理：${blockingErrors[0]}`);
      return;
    }

    setStatus("正在归档...");
    const record = buildRecord(form, preview);

    if (!window.desktopApi?.archiveFile) {
      setRecords((current) => [record, ...current]);
      setLastArchiveDir(preview.targetDir);
      setStatus("浏览器预览模式：已生成演示记录，未复制真实文件。");
      setPage("ledger");
      return;
    }

    try {
      const saved = await window.desktopApi.archiveFile({
        record,
        rule,
        sourcePath: form.sourcePath,
        targetPath: preview.targetPath
      });

      setRecords((current) => [saved, ...current.filter((item) => item.targetPath !== saved.targetPath)]);
      setLastArchiveDir(saved.targetDir);
      setLastArchivePath(saved.targetPath);
      setStatus(`归档完成：${saved.targetPath}`);
      setPage("ledger");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "归档失败。");
    }
  }

  async function copyLastArchivePath() {
    if (!lastArchivePath) {
      return;
    }

    await navigator.clipboard.writeText(lastArchivePath);
    setStatus("已复制归档路径。");
  }

  function continueSameArchiveType() {
    setForm((current) => ({
      ...current,
      sourcePath: "",
      sourceFilename: "",
      sourceSize: 0,
      contentLabel: "",
      changePurpose: "",
      changeSummary: "",
      note: ""
    }));
    setStatus("");
    setPage("archive");
  }

  async function openLastArchiveDir() {
    if (!lastArchiveDir || !window.desktopApi?.openPath) {
      return;
    }

    try {
      await window.desktopApi.openPath(lastArchiveDir);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "打开目录失败。");
    }
  }

  async function openRecordPath(pathValue: string) {
    if (!pathValue || !window.desktopApi?.openPath) {
      return;
    }

    try {
      await window.desktopApi.openPath(pathValue);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "打开路径失败。");
    }
  }

  function exportLedgerCsv(targetRecords: ArchiveRecord[]) {
    if (targetRecords.length === 0) {
      setStatus("没有可导出的台账记录。");
      return;
    }

    const csv = buildLedgerCsv(targetRecords);
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `archive-ledger-${formatDateForFilename(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setStatus("已导出台账 CSV。");
  }

  return (
    <div className="app-shell">
      <input hidden onChange={selectBrowserFile} ref={browserFileInputRef} type="file" />
      <aside className="sidebar">
        <div className="brand">
          <FolderTree size={25} />
          <div>
            <strong>文件变更归档助手</strong>
            <span>部门归档工具</span>
          </div>
        </div>
        <nav>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                className={item.id === page ? "nav-item active" : "nav-item"}
                key={item.id}
                onClick={() => setPage(item.id)}
                type="button"
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      <main className="content">
        <header className="topbar">
          <div>
            <span className="eyebrow">可配置目录、规范命名、变更可追溯</span>
            <h1>{activeItem?.label}</h1>
          </div>
          <div className="status-pill">MVP：先做规则化归档，后续再加 AI</div>
        </header>

        {status && (
          <div className="toast">
            <span>{status}</span>
            {lastArchiveDir && page === "ledger" && (
              <div className="toast-actions">
                <button className="link-button" onClick={openLastArchiveDir} type="button">打开归档目录</button>
                <button className="link-button" onClick={copyLastArchivePath} type="button">复制路径</button>
                <button className="link-button" onClick={continueSameArchiveType} type="button">继续归档同类文件</button>
              </div>
            )}
          </div>
        )}
        {page === "dashboard" && <Dashboard onNavigate={setPage} recordCount={records.length} />}
        {page === "archive" && (
          <ArchivePage
            errors={validationErrors}
            form={form}
            onArchive={archiveFile}
            onChange={updateForm}
            onSelectFile={selectFile}
            preview={preview}
            preflightErrors={preflightErrors}
            preflightWarnings={preflightWarnings}
            rule={rule}
          />
        )}
        {page === "rules" && <RulesPage rule={rule} onChange={updateRule} />}
        {page === "ledger" && <LedgerPage onExport={exportLedgerCsv} onOpenPath={openRecordPath} records={records} />}
        {page === "history" && <HistoryPage onOpenPath={openRecordPath} records={records} />}
      </main>
    </div>
  );
}

function Dashboard({ onNavigate, recordCount }: { onNavigate: (page: PageId) => void; recordCount: number }) {
  const cards = [
    { page: "archive" as const, title: "新建归档", text: "选择文件，自动识别文件内容，填写变更信息并预览归档结果。" },
    { page: "rules" as const, title: "配置规则", text: "维护项目、流程阶段、根目录、目录模板和文件命名模板。" },
    { page: "ledger" as const, title: "变更台账", text: `当前已有 ${recordCount} 条归档记录。` },
    { page: "history" as const, title: "历史版本", text: "按项目、阶段、文件内容查看历史归档版本。" }
  ];

  return (
    <section className="home-grid">
      {cards.map((card) => (
        <button className="feature-card" key={card.page} onClick={() => onNavigate(card.page)} type="button">
          <strong>{card.title}</strong>
          <span>{card.text}</span>
        </button>
      ))}
      <div className="info-panel">
        <h2>当前重点</h2>
        <p>工具会把文件复制到规则生成的目录，自动生成规范文件名，并把修改目的、修改内容、归档人和路径写入台账。</p>
      </div>
    </section>
  );
}

function ArchivePage({
  errors,
  form,
  onArchive,
  onChange,
  onSelectFile,
  preview,
  preflightErrors,
  preflightWarnings,
  rule
}: {
  errors: string[];
  form: ArchiveForm;
  onArchive: () => void;
  onChange: (patch: Partial<ArchiveForm>) => void;
  onSelectFile: () => void;
  preview: ArchivePreview;
  preflightErrors: string[];
  preflightWarnings: string[];
  rule: ArchiveRuleConfig;
}) {
  const blockingErrors = [...errors, ...preflightErrors];

  return (
    <section className="archive-grid">
      <div className="panel form-panel">
        <div className="section-title">
          <ListChecks size={18} />
          <h2>归档信息</h2>
        </div>
        <label>
          <span>待归档文件</span>
          <div className="file-row">
            <input readOnly placeholder="请选择需要归档的文件" value={form.sourcePath} />
            <button className="secondary-button" onClick={onSelectFile} type="button">选择</button>
          </div>
        </label>
        <div className="field-grid">
          <SelectField label="项目名称" options={rule.projects} value={form.projectName} onChange={(value) => onChange({ projectName: value })} />
          <SelectField label="流程阶段" options={rule.workflowStages} value={form.workflowStage} onChange={(value) => onChange({ workflowStage: value })} />
          <TextField label="文件内容" value={form.contentLabel} onChange={(value) => onChange({ contentLabel: value })} />
          <TextField label="归档人" value={form.archivedBy} onChange={(value) => onChange({ archivedBy: value })} />
        </div>
        <TextField label="修改目的" value={form.changePurpose} onChange={(value) => onChange({ changePurpose: value })} />
        <label>
          <span>修改内容</span>
          <textarea value={form.changeSummary} onChange={(event) => onChange({ changeSummary: event.target.value })} />
        </label>
        <TextField label="备注" value={form.note} onChange={(value) => onChange({ note: value })} />
      </div>

      <div className="panel preview-panel">
        <div className="section-title">
          <Archive size={18} />
          <h2>归档预览</h2>
        </div>
        <PreviewRow label="目标目录" value={preview.targetDir} />
        <PreviewRow label="归档文件名" value={preview.targetFilename} />
        <PreviewRow label="完整路径" value={preview.targetPath} />
        <PreviewRow label="版本号" value={`v${preview.version}`} />
        <PreviewRow label="文件类型" value={getFileType(form.sourceFilename)} />
        <PreviewRow label="文件大小" value={formatBytes(form.sourceSize)} />
        {blockingErrors.length > 0 && (
          <div className="error-list">
            {blockingErrors.map((error) => <p key={error}>{error}</p>)}
          </div>
        )}
        {preflightWarnings.length > 0 && (
          <div className="warning-list">
            {preflightWarnings.map((warning) => <p key={warning}>{warning}</p>)}
          </div>
        )}
        <div className="ledger-preview">
          <strong>即将写入台账</strong>
          <p>{form.projectName || "-"} / {form.workflowStage || "-"} / {form.contentLabel || "-"}</p>
          <p>{form.changePurpose || "未填写修改目的"}</p>
          <p>{form.changeSummary || "未填写修改内容"}</p>
        </div>
        <button className="primary-button" disabled={blockingErrors.length > 0} onClick={onArchive} type="button">执行归档</button>
      </div>
    </section>
  );
}

function RulesPage({ rule, onChange }: { rule: ArchiveRuleConfig; onChange: (rule: ArchiveRuleConfig) => void }) {
  async function selectRootDir() {
    const selected = await window.desktopApi?.selectArchiveDirectory?.();
    if (selected) {
      onChange({ ...rule, rootDir: selected.replace(/\\/g, "/") });
    }
  }

  return (
    <section className="settings-layout">
      <div className="panel settings-panel">
        <label>
          <span>归档根目录</span>
          <div className="file-row">
            <input onChange={(event) => onChange({ ...rule, rootDir: event.target.value })} value={rule.rootDir} />
            <button className="secondary-button" onClick={selectRootDir} type="button">
              <FolderOpen size={16} />
              <span>选择</span>
            </button>
          </div>
        </label>
        <TextField label="目录结构模板" value={rule.directoryTemplate} onChange={(value) => onChange({ ...rule, directoryTemplate: value })} />
        <TextField label="文件命名模板" value={rule.filenameTemplate} onChange={(value) => onChange({ ...rule, filenameTemplate: value })} />
        <TextField label="台账文件名" value={rule.ledgerFilename} onChange={(value) => onChange({ ...rule, ledgerFilename: value })} />
        <ListEditor label="项目列表" values={rule.projects} onChange={(values) => onChange({ ...rule, projects: values })} />
        <ListEditor label="流程阶段列表" values={rule.workflowStages} onChange={(values) => onChange({ ...rule, workflowStages: values })} />
      </div>
      <div className="info-panel">
        <h2>可用变量</h2>
        <p>{"{项目名称} {流程阶段} {文件内容} {年份} {月份} {日期} {时间} {文件类型} {归档人} {版本号} {修改目的} {扩展名}"}</p>
        <h2>建议目录模板</h2>
        <code>{defaultRule.directoryTemplate}</code>
        <h2>建议文件模板</h2>
        <code>{defaultRule.filenameTemplate}</code>
        <p>项目和阶段每行一个。保存后，新建归档页会立即使用最新选项。</p>
      </div>
    </section>
  );
}

function LedgerPage({
  onExport,
  onOpenPath,
  records
}: {
  onExport: (records: ArchiveRecord[]) => void;
  onOpenPath: (pathValue: string) => void;
  records: ArchiveRecord[];
}) {
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const filteredRecords = filterRecords(records, query, projectFilter, stageFilter);
  const projects = uniqueValues(records.map((record) => record.projectName));
  const stages = uniqueValues(records.map((record) => record.workflowStage));

  return (
    <section className="ledger-layout">
      <div className="panel ledger-toolbar">
        <input
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索文件名、修改目的、文件内容..."
          value={query}
        />
        <select onChange={(event) => setProjectFilter(event.target.value)} value={projectFilter}>
          <option value="">全部项目</option>
          {projects.map((project) => <option key={project} value={project}>{project}</option>)}
        </select>
        <select onChange={(event) => setStageFilter(event.target.value)} value={stageFilter}>
          <option value="">全部阶段</option>
          {stages.map((stage) => <option key={stage} value={stage}>{stage}</option>)}
        </select>
        <button className="secondary-button" onClick={() => onExport(filteredRecords)} type="button">导出 CSV</button>
      </div>
      <div className="panel table-panel">
        <table>
          <thead>
            <tr>
              <th>归档时间</th>
              <th>项目</th>
              <th>阶段</th>
              <th>文件内容</th>
              <th>版本</th>
              <th>修改目的</th>
              <th>归档文件名</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {filteredRecords.length === 0 ? (
              <tr><td colSpan={8}>暂无匹配记录。</td></tr>
            ) : filteredRecords.map((record, index) => (
              <tr key={`${record.targetPath}-${index}`}>
                <td>{record.archivedAt}</td>
                <td>{record.projectName}</td>
                <td>{record.workflowStage}</td>
                <td>{record.contentLabel}</td>
                <td>v{record.version}</td>
                <td>{record.changePurpose}</td>
                <td>{record.archivedFilename}</td>
                <td>
                  <div className="table-actions">
                    <button className="link-button" onClick={() => onOpenPath(record.targetPath)} type="button">打开文件</button>
                    <button className="link-button" onClick={() => onOpenPath(record.targetDir)} type="button">打开目录</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function HistoryPage({ onOpenPath, records }: { onOpenPath: (pathValue: string) => void; records: ArchiveRecord[] }) {
  const grouped = records.reduce<Record<string, ArchiveRecord[]>>((result, record) => {
    const key = `${record.projectName}/${record.workflowStage}/${record.contentLabel}`;
    result[key] = result[key] ?? [];
    result[key].push(record);
    return result;
  }, {});

  return (
    <section className="history-list">
      {Object.keys(grouped).length === 0 ? (
        <div className="panel empty-state">暂无历史版本。</div>
      ) : Object.entries(grouped).map(([key, items]) => (
        <div className="panel history-card" key={key}>
          <h2>{key}</h2>
          {items.map((item) => (
            <div className="version-row" key={item.targetPath}>
              <strong>v{item.version}</strong>
              <span>{item.archivedFilename}</span>
              <em>{item.changePurpose}</em>
              <button className="link-button" onClick={() => onOpenPath(item.targetDir)} type="button">打开目录</button>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

function TextField({ label, onChange, value }: { label: string; onChange: (value: string) => void; value: string }) {
  return (
    <label>
      <span>{label}</span>
      <input onChange={(event) => onChange(event.target.value)} value={value} />
    </label>
  );
}

function ListEditor({ label, onChange, values }: { label: string; onChange: (values: string[]) => void; values: string[] }) {
  return (
    <label>
      <span>{label}</span>
      <textarea
        className="textarea-list"
        onChange={(event) => onChange(parseList(event.target.value))}
        value={values.join("\n")}
      />
    </label>
  );
}

function SelectField({
  label,
  onChange,
  options,
  value
}: {
  label: string;
  onChange: (value: string) => void;
  options: string[];
  value: string;
}) {
  return (
    <label>
      <span>{label}</span>
      <select onChange={(event) => onChange(event.target.value)} value={value}>
        {options.length === 0 ? <option value="">请先配置选项</option> : options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
}

function PreviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="preview-row">
      <span>{label}</span>
      <strong>{value || "-"}</strong>
    </div>
  );
}

function buildRecord(form: ArchiveForm, preview: ArchivePreview): ArchiveRecord {
  return {
    ...form,
    archivedAt: new Date().toLocaleString("zh-CN", { hour12: false }),
    archivedFilename: preview.targetFilename,
    targetDir: preview.targetDir,
    targetPath: preview.targetPath,
    version: preview.version,
    fileType: getFileType(form.sourceFilename)
  };
}

function buildPreview(rule: ArchiveRuleConfig, form: ArchiveForm, records: ArchiveRecord[]) {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hour = String(now.getHours()).padStart(2, "0");
  const minute = String(now.getMinutes()).padStart(2, "0");
  const version = getNextVersion(form, records);
  const extension = getExtension(form.sourceFilename);
  const values: Record<string, string> = {
    "{项目名称}": form.projectName,
    "{流程阶段}": form.workflowStage,
    "{文件内容}": form.contentLabel,
    "{年份}": year,
    "{月份}": month,
    "{日期}": `${year}${month}${day}`,
    "{时间}": `${hour}${minute}`,
    "{文件类型}": getFileType(form.sourceFilename),
    "{归档人}": form.archivedBy,
    "{版本号}": version,
    "{修改目的}": form.changePurpose,
    "{扩展名}": extension
  };
  const relativeDir = renderTemplate(rule.directoryTemplate, values);
  const targetFilename = renderTemplate(rule.filenameTemplate, values);
  const targetDir = joinPath(rule.rootDir, relativeDir);

  return {
    targetDir,
    targetFilename,
    targetPath: joinPath(targetDir, targetFilename),
    version
  };
}

function validateArchive(form: ArchiveForm, rule: ArchiveRuleConfig, preview: ArchivePreview) {
  const errors: string[] = [];

  if (!form.sourcePath || !form.sourceFilename) errors.push("请选择待归档文件");
  if (!rule.rootDir.trim()) errors.push("请配置归档根目录");
  if (!form.projectName.trim()) errors.push("请选择项目名称");
  if (!form.workflowStage.trim()) errors.push("请选择流程阶段");
  if (!form.contentLabel.trim()) errors.push("请填写文件内容");
  if (!form.changePurpose.trim()) errors.push("请填写修改目的");
  if (!form.changeSummary.trim()) errors.push("请填写修改内容");
  if (!form.archivedBy.trim()) errors.push("请填写归档人");
  if (preview.targetPath.length > 250) errors.push("归档路径过长，请缩短文件内容、修改目的或归档根目录");

  return errors;
}

function inferFormFromFilename(filename: string, rule: ArchiveRuleConfig) {
  const normalizedName = normalizeFilenameText(filename);
  const projectName = findIncludedOption(normalizedName, rule.projects);
  const workflowStage = findIncludedOption(normalizedName, rule.workflowStages);

  return {
    contentLabel: inferContentLabel(filename, projectName, workflowStage),
    projectName,
    workflowStage
  };
}

function findIncludedOption(normalizedName: string, options: string[]) {
  return options.find((option) => normalizedName.includes(normalizeFilenameText(option)));
}

function inferContentLabel(filename: string, projectName = "", workflowStage = "") {
  const baseName = filename.replace(/\.[^.]+$/, "");
  let cleaned = baseName;

  [projectName, workflowStage].filter(Boolean).forEach((value) => {
    cleaned = cleaned.replace(new RegExp(escapeRegExp(value), "gi"), "");
  });

  cleaned = cleaned
    .replace(/\b(19|20)\d{2}[-_.年]?\d{1,2}[-_.月]?\d{0,2}日?\b/g, "")
    .replace(/\b\d{8}\b/g, "")
    .replace(/\b\d{4}[-_.]\d{1,2}[-_.]\d{1,2}\b/g, "");

  const parts = cleaned.split(/[_\-\s]+/).filter(Boolean);

  if (parts.length >= 3 && parts[1].includes("阶段")) {
    return removeVersionWords(parts.slice(2).join("_"));
  }

  if (parts.length >= 2) {
    return removeVersionWords(parts[1]);
  }

  return removeVersionWords(cleaned) || removeVersionWords(baseName);
}

function removeVersionWords(value: string) {
  return value
    .replace(/v\d+$/i, "")
    .replace(/初版|终版|最终版|修改版|修订版|最新版/g, "")
    .replace(/[_\-\s]+$/g, "")
    .trim();
}

function normalizeFilenameText(value: string) {
  return value.replace(/\.[^.]+$/, "").replace(/[_\-\s]+/g, "").toLowerCase();
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getNextVersion(form: ArchiveForm, records: ArchiveRecord[]) {
  const related = records.filter((record) =>
    record.projectName === form.projectName &&
    record.workflowStage === form.workflowStage &&
    record.contentLabel === form.contentLabel &&
    getExtension(record.sourceFilename) === getExtension(form.sourceFilename)
  );
  const max = related.reduce((value, record) => Math.max(value, Number(record.version) || 0), 0);
  return String(max + 1).padStart(3, "0");
}

function renderTemplate(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce((result, [key, value]) => result.replaceAll(key, sanitizeSegment(value)), template);
}

function parseList(value: string) {
  return Array.from(new Set(value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean)));
}

function sanitizeSegment(value: string) {
  return value.trim().replace(/[<>:"/\\|?*]/g, "_").replace(/\s+/g, " ");
}

function joinPath(...parts: string[]) {
  return parts.filter(Boolean).join("/").replace(/\/+/g, "/");
}

function getExtension(filename: string) {
  const index = filename.lastIndexOf(".");
  return index >= 0 ? filename.slice(index) : "";
}

function getFileType(filename: string) {
  return getExtension(filename).replace(".", "").toUpperCase() || "UNKNOWN";
}

function formatBytes(size: number) {
  if (!size) return "未知";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function loadStoredRule() {
  try {
    const raw = localStorage.getItem("archive-rule-config");
    if (!raw) return defaultRule;
    return normalizeRule(JSON.parse(raw));
  } catch {
    return defaultRule;
  }
}

function normalizeRule(value: unknown): ArchiveRuleConfig {
  const parsed = typeof value === "object" && value !== null ? value as Partial<ArchiveRuleConfig> : {};

  return {
    rootDir: typeof parsed.rootDir === "string" ? parsed.rootDir : defaultRule.rootDir,
    directoryTemplate: typeof parsed.directoryTemplate === "string" ? parsed.directoryTemplate : defaultRule.directoryTemplate,
    filenameTemplate: typeof parsed.filenameTemplate === "string" ? parsed.filenameTemplate : defaultRule.filenameTemplate,
    ledgerFilename: typeof parsed.ledgerFilename === "string" ? parsed.ledgerFilename : defaultRule.ledgerFilename,
    projects: Array.isArray(parsed.projects) && parsed.projects.length > 0 ? parsed.projects : defaultRule.projects,
    workflowStages: Array.isArray(parsed.workflowStages) && parsed.workflowStages.length > 0
      ? parsed.workflowStages
      : defaultRule.workflowStages
  };
}

function filterRecords(records: ArchiveRecord[], query: string, project: string, stage: string) {
  const normalizedQuery = query.trim().toLowerCase();

  return records.filter((record) => {
    const matchesProject = !project || record.projectName === project;
    const matchesStage = !stage || record.workflowStage === stage;
    const searchable = [
      record.archivedFilename,
      record.sourceFilename,
      record.projectName,
      record.workflowStage,
      record.contentLabel,
      record.changePurpose,
      record.changeSummary,
      record.archivedBy
    ].filter(Boolean).join(" ").toLowerCase();
    const matchesQuery = !normalizedQuery || searchable.includes(normalizedQuery);

    return matchesProject && matchesStage && matchesQuery;
  });
}

function uniqueValues(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

function buildLedgerCsv(records: ArchiveRecord[]) {
  const headers = [
    "归档时间",
    "项目名称",
    "流程阶段",
    "文件内容",
    "原文件名",
    "归档文件名",
    "版本号",
    "修改目的",
    "修改内容",
    "归档人",
    "文件类型",
    "文件大小",
    "文件路径",
    "备注"
  ];
  const rows = records.map((record) => [
    record.archivedAt,
    record.projectName,
    record.workflowStage,
    record.contentLabel,
    record.sourceFilename,
    record.archivedFilename,
    `v${record.version}`,
    record.changePurpose,
    record.changeSummary,
    record.archivedBy,
    record.fileType,
    String(record.sourceSize),
    record.targetPath,
    record.note
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\n");
}

function escapeCsvCell(value: string) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function formatDateForFilename(date: Date) {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${year}${month}${day}-${hour}${minute}`;
}
