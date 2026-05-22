export interface ArchiveRule {
  rootDir: string;
  directoryTemplate: string;
  filenameTemplate: string;
  ledgerFilename: string;
}

export interface ArchiveInput {
  sourcePath: string;
  projectName: string;
  workflowStage: string;
  contentLabel: string;
  changePurpose: string;
  changeSummary: string;
  archivedBy: string;
  note?: string;
}

export interface ArchivePreview {
  targetDir: string;
  targetFilename: string;
  targetPath: string;
  version: string;
}

export interface ArchiveRecord extends ArchiveInput {
  archivedAt: string;
  originalFilename: string;
  archivedFilename: string;
  version: string;
  fileType: string;
  fileSize: number;
  targetPath: string;
}

const illegalFilenameChars = /[<>:"/\\|?*]/g;

export function sanitizePathSegment(value: string) {
  return value.trim().replace(illegalFilenameChars, "_").replace(/\s+/g, " ");
}

export function getExtension(sourcePath: string) {
  const filename = sourcePath.split(/[\\/]/).pop() ?? "";
  const index = filename.lastIndexOf(".");
  return index >= 0 ? filename.slice(index) : "";
}

export function getFileType(sourcePath: string) {
  return getExtension(sourcePath).replace(".", "").toUpperCase() || "UNKNOWN";
}

export function buildTemplateValues(input: ArchiveInput, version: string, now = new Date()) {
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hour = String(now.getHours()).padStart(2, "0");
  const minute = String(now.getMinutes()).padStart(2, "0");

  return {
    "{项目名称}": input.projectName,
    "{流程阶段}": input.workflowStage,
    "{文件内容}": input.contentLabel,
    "{年份}": year,
    "{月份}": month,
    "{日期}": `${year}${month}${day}`,
    "{时间}": `${hour}${minute}`,
    "{文件类型}": getFileType(input.sourcePath),
    "{归档人}": input.archivedBy,
    "{版本号}": version,
    "{修改目的}": input.changePurpose,
    "{扩展名}": getExtension(input.sourcePath)
  };
}

export function renderTemplate(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce((result, [key, value]) => {
    return result.replaceAll(key, sanitizePathSegment(value));
  }, template);
}

export function buildArchivePreview(rule: ArchiveRule, input: ArchiveInput, version = "001", now = new Date()): ArchivePreview {
  const values = buildTemplateValues(input, version, now);
  const relativeDir = renderTemplate(rule.directoryTemplate, values);
  const targetFilename = renderTemplate(rule.filenameTemplate, values);
  const targetDir = [rule.rootDir, relativeDir].filter(Boolean).join("/");

  return {
    targetDir,
    targetFilename,
    targetPath: `${targetDir}/${targetFilename}`,
    version
  };
}

