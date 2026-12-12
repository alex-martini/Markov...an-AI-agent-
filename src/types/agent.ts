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

export type VoiceGender = 'female' | 'male';

export type ImageAspectRatio = '1:1' | '16:9' | '4:3' | '3:4';

export interface AttachedImage {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  base64: string;
}

export interface MessageImageAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface AgentMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  mode: AgentMode;
  text: string;
  artifactId?: string;
  citedSourceIds?: string[];
  images?: MessageImageAttachment[];
  generatedImageUrl?: string;
  generatedImagePrompt?: string;
  createdAtMs: number;
}

export type WorkplaceAccent = 'ocean' | 'slate' | 'emerald' | 'indigo' | 'amber';

export interface Workplace {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  accent: WorkplaceAccent;
  linkedRepos: string[];
  chatCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SavedChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAtMs: number;
}

export interface SavedChat {
  id: string;
  ownerId: string;
  workplaceId: string;
  title: string;
  summary?: string;
  linkedRepo?: string;
  messages: SavedChatMessage[];
  messageCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GitHubUser {
  login: string;
  name?: string | null;
  avatar_url?: string | null;
  html_url?: string | null;
}

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  owner: string;
  description: string | null;
  private: boolean;
  stargazers_count: number;
  language: string | null;
  default_branch: string;
  updated_at: string;
  html_url: string;
}

export interface GitHubTreeItem {
  path: string;
  type: 'blob' | 'tree';
  size?: number;
}

export type ThemeMode = 'light' | 'dark';

export type ChatThemeId = 'frost' | 'sky' | 'emerald' | 'amber' | 'violet';

export interface AttachedRepoFile {
  id: string;
  repoFullName: string;
  path: string;
  content: string;
  size: number;
  sourceType?: 'github' | 'gmail' | 'drive' | 'classroom' | 'spotify' | 'icloud' | 'youtube';
}

export interface YouTubeItem {
  id: string;
  title: string;
  channelTitle: string;
  videoId: string;
  thumbnailUrl?: string;
  duration?: string;
  description?: string;
  url: string;
}

export interface SpotifyUserProfile {
  id: string;
  displayName: string;
  email?: string | null;
  product?: string | null;
  avatarUrl?: string | null;
  profileUrl?: string | null;
}

export interface SpotifyTrackItem {
  id: string;
  name: string;
  artists: string;
  album: string;
  playedAt?: string;
  durationMs?: number;
  externalUrl?: string | null;
}

export interface SpotifyPlaylistItem {
  id: string;
  name: string;
  ownerName: string;
  tracksTotal: number;
  imageUrl?: string | null;
  externalUrl?: string | null;
  isPublic?: boolean;
}

export interface AppleUserProfile {
  sub: string;
  email?: string | null;
  emailVerified?: boolean;
  name?: string | null;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  unread: boolean;
}

export interface GmailMessageDetail extends GmailMessageSummary {
  to: string;
  body: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  size?: string;
  webViewLink?: string;
}

export interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  room?: string;
  courseState?: string;
  alternateLink?: string;
}

export interface ClassroomItem {
  id: string;
  courseId: string;
  kind: 'coursework' | 'material' | 'announcement';
  title: string;
  text: string;
  updatedAt: string;
  dueDateLabel?: string;
  alternateLink?: string;
}

