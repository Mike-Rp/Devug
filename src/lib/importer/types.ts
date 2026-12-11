export type FieldType =
  | "text"
  | "longtext"
  | "enum"
  | "number"
  | "date"
  | "boolean"
  | "relation"
  | "tags";
export interface FieldOption {
  value: string;
  label: string;
  aliases?: string[];
}
export interface ImportField {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: FieldOption[];
  aliases?: string[];
  defaultValue?: string;
  example?: string;
  maxLength?: number;
  minLength?: number;
}
export type ImportValues = Record<string, string>;
export interface SourceData {
  headers: string[];
  rows: ImportValues[];
  hasHeaders: boolean;
  format: string;
}
export interface ImportResult {
  importId: string;
  created: { key: string; id: string }[];
  failed: { key: string; reason: string }[];
}
export interface ImportConfig {
  entity: string;
  label: string;
  fields: ImportField[];
  duplicateKey: string[];
  maxRows: number;
  existing: ImportValues[];
  canCreate: boolean;
  list: {
    title: string;
    detail?: string;
    groupField?: string;
    checkbox?: { field: string; on: string; off: string };
  };
  labelField?: string;
  createBatch: (
    rows: { key: string; values: ImportValues }[],
    importId: string,
  ) => Promise<ImportResult>;
  undo: (importId: string) => Promise<void>;
}
