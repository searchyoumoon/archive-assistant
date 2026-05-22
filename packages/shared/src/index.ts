export interface ArchiveRuleConfig {
  rootDir: string;
  directoryTemplate: string;
  filenameTemplate: string;
  ledgerFilename: string;
  projects: string[];
  workflowStages: string[];
  contentLabels: string[];
}

export interface ArchiveFormData {
  sourcePath: string;
  projectName: string;
  workflowStage: string;
  contentLabel: string;
  changePurpose: string;
  changeSummary: string;
  archivedBy: string;
  note: string;
}
