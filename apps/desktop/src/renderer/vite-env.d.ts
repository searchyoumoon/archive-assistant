/// <reference types="vite/client" />

interface DesktopApi {
  loadArchiveConfig(): Promise<any | null>;
  saveArchiveConfig(config: any): Promise<boolean>;
  selectArchiveFile(): Promise<{
    path: string;
    filename: string;
    size: number;
  } | null>;
  selectArchiveDirectory(): Promise<string | null>;
  openPath(pathValue: string): Promise<boolean>;
  loadArchiveRecords(rule: {
    ledgerFilename: string;
    rootDir: string;
  }): Promise<any[]>;
  archiveFile(payload: {
    sourcePath: string;
    targetPath: string;
    rule: {
      ledgerFilename: string;
      rootDir: string;
    };
    record: any;
  }): Promise<any>;
  checkArchivePreflight(payload: {
    sourcePath: string;
    targetPath: string;
  }): Promise<{
    errors: string[];
    ok: boolean;
    sourceSize: number;
    targetExists: boolean;
    warnings: string[];
  }>;
}

interface Window {
  desktopApi: DesktopApi;
}
