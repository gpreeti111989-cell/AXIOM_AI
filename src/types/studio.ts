export type StudioModelId = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
export type StudioThinkingLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
export type ResponseStyle = 'balanced' | 'concise' | 'detailed' | 'creative';
export type WorkspaceTab = 'chat' | 'studio' | 'solver' | 'preview' | 'admin';

export const ADMIN_EMAIL = 'gpreeti111989@gmail.com';
export const DEFAULT_TRIAL_TOKENS = 1000;
export const DEFAULT_TRIAL_DAYS = 200;
export const LOVE_BONUS_TOKENS = 10000;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin' | 'user';
  isUnlimited: boolean;
  tokenLimit: number;
  tokensUsed: number;
  trialDays: number;
  trialStartedAt: string;
  trialEndsAt: string;
  lovedAppBonusClaimed: boolean;
  loveFeedback?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminEmailGrant {
  email: string;
  canAccessAdminPanel: boolean;
  canEditGemini: boolean;
  canManageUsers: boolean;
  infiniteTokens: boolean;
  note?: string;
  addedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppConfig {
  appName: string;
  welcomeHeadline: string;
  welcomeSubtitle: string;
  footerText: string;
  announcement: string;
  defaultTheme: 'dark' | 'light';
  activeModel: StudioModelId;
  thinkingLevel: StudioThinkingLevel;
  responseStyle: ResponseStyle;
  geminiSystemInstruction: string;
  geminiWritingGuidelines: string;
  customKnowledge: string;
  defaultTrialTokens: number;
  defaultTrialDays: number;
  loveBonusTokens: number;
  enableWebSearch: boolean;
  enableIdeaStudio: boolean;
  enableProblemSolver: boolean;
  enableInteractivePreview: boolean;
  enableQuickStarters: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ChatMessageItem {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  previewHtml?: string;
  sources?: GroundingSource[];
  tokensUsed: number;
  createdAt: string;
}

export interface Conversation {
  id: string;
  ownerId: string;
  title: string;
  mode: 'chat' | 'studio' | 'solver' | 'preview';
  tokensSpent: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudioToolResult {
  title: string;
  category: string;
  summary: string;
  content: string;
  highlights: string[];
  nextIdeas: string[];
  tokensUsed: number;
}

export interface ProblemSolveResult {
  title: string;
  summary: string;
  diagnosis: string;
  steps: string[];
  keyTakeaways: string[];
  tokensUsed: number;
}

export interface InteractivePreviewResult {
  title: string;
  summary: string;
  previewHtml: string;
  features: string[];
  nextIdeas: string[];
  tokensUsed: number;
}
