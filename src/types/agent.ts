export type DataSourceKind = 'note' | 'csv' | 'json' | 'code' | 'markdown';

export type MemoryCategory =
  | 'pattern'
  | 'preference'
  | 'schema'
  | 'formula'
  | 'workflow'
  | 'principle';

export type ArtifactKind = 'code' | 'spreadsheet' | 'workflow' | 'animation';

export type AgentMode = 'auto' | ArtifactKind;

export type WorkflowStepStatus = 'ready' | 'running' | 'completed' | 'paused';

export type WorkflowStepKind =
  | 'ingest'
  | 'transform'
  | 'compute'
  | 'code'
  | 'export';

export interface SheetRow {
  cells: string[];
}

export interface WorkflowStep {
  id: string;
  title: string;
  description: string;
  operation: WorkflowStepKind;
  status: WorkflowStepStatus;
  requiresApproval: boolean;
  outputPreview?: string;
}

export type AnimationPreset = 'phyllotaxis' | 'waves' | 'orbitals' | 'lattice';

export interface AnimationConfig {
  preset: AnimationPreset;
  speed: number;
  density: number;
  amplitude: number;
  palette: 'sage' | 'mineral' | 'amber' | 'slate';
  caption: string;
}

export interface DataSource {
  id: string;
  ownerId: string;
  title: string;
  kind: DataSourceKind;
  content: string;
  summary?: string;
  learnedCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LearnedMemory {
  id: string;
  ownerId: string;
  sourceId: string;
  category: MemoryCategory;
  fact: string;
  confidence: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CooperativeArtifact {
  id: string;
  ownerId: string;
  title: string;
  kind: ArtifactKind;
  summary?: string;
  language?: string;
  codeText?: string;
  sheetColumns?: string[];
  sheetRows?: SheetRow[];
  workflowSteps?: WorkflowStep[];
  animationConfig?: AnimationConfig;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AgentMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  mode: AgentMode;
  text: string;
  artifactId?: string;
  citedSourceIds?: string[];
  createdAtMs: number;
}
