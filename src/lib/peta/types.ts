export type Criticality = "High" | "Medium" | "Low";
export type Priority = Criticality;
export type DepType =
  | "DATA"
  | "STATE"
  | "CALCULATION"
  | "WORKFLOW"
  | "PERMISSION"
  | "EVENT"
  | "VALIDATION";
export type TestStatus = "Belum diuji" | "Lulus" | "Gagal" | "Perlu konfirmasi" | "Terblokir";
export type ImpactStatus =
  | "Tidak terindikasi"
  | "Potensi terdampak"
  | "Perlu diuji ulang"
  | "Terverifikasi";

export const DEP_TYPES: DepType[] = [
  "DATA",
  "STATE",
  "CALCULATION",
  "WORKFLOW",
  "PERMISSION",
  "EVENT",
  "VALIDATION",
];
export const CRITICALITIES: Criticality[] = ["High", "Medium", "Low"];

export interface Page {
  id: string;
  name: string;
  route: string;
}
export interface Feature {
  id: string;
  pageId: string;
  name: string;
  criticality: Criticality;
  archived?: true;
}
export interface Dependency {
  id: string;
  sourceId: string;
  targetId: string;
  type: DepType;
  trigger: string;
  condition: string;
  /** false = belum dipastikan apakah kondisi berlaku; ditandai untuk konfirmasi */
  conditionKnown: boolean;
  expected: string;
  criticality: Criticality;
  active: boolean;
}
export interface TestRun {
  id: string;
  name: string;
  build: string;
  environment: string;
  revision: number;
  startedAt: string;
}
export interface TestResult {
  id: string;
  runId: string;
  featureId: string;
  status: Exclude<TestStatus, "Belum diuji">;
  note: string;
  testedAt: string;
  testedBy: string;
}
export interface Impact {
  id: string;
  runId: string;
  sourceResultId: string;
  sourceFeatureId: string;
  targetFeatureId: string;
  status: Exclude<ImpactStatus, "Tidak terindikasi">;
  priority: Priority;
  /** dependency ids dari sumber ke target */
  path: string[];
  distance: number;
  conditionUnknown: boolean;
  verifiedByResultId?: string;
}
export interface Revision {
  revision: number;
  note: string;
  at: string;
}
export interface PetaState {
  project: { name: string; description: string };
  pages: Page[];
  features: Feature[];
  deps: Dependency[];
  runs: TestRun[];
  activeRunId: string;
  results: TestResult[];
  impacts: Impact[];
  revisions: Revision[];
}
