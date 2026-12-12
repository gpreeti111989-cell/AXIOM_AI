import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ADMIN_EMAIL,
  DEFAULT_TRIAL_DAYS,
  DEFAULT_TRIAL_TOKENS,
  LOVE_BONUS_TOKENS,
  type AdminEmailGrant,
  type AppConfig,
  type ChatMessageItem,
  type Conversation,
  type ResponseStyle,
  type UserProfile,
} from '../types/studio';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export const DEFAULT_APP_CONFIG: AppConfig = {
  appName: 'AXIOM AI',
  welcomeHeadline: 'Ask anything, solve problems, and create interactive experiences.',
  welcomeSubtitle:
    'A vibrant Gemini-powered AI workspace for smart conversations, writing, step-by-step problem solving, and live interactive previews.',
  footerText: 'Made by Aniket',
  announcement: '',
  defaultTheme: 'dark',
  activeModel: 'gemini-4-hydrogen',
  thinkingLevel: 'HIGH',
  responseStyle: 'balanced',
  geminiSystemInstruction:
    'You are AXIOM AI, a warm, brilliant, and deeply helpful AI companion powered by Gemini. Give clear, structured, accurate answers tailored to the user. Focus on practical explanations, insights, and interactive visual results without dumping raw source code.',
  geminiWritingGuidelines:
    'Write clearly in natural human language. Use headings, concise bullet points, and step-by-step clarity when helpful. Never output raw source code blocks unless specifically necessary.',
  customKnowledge: '',
  defaultTrialTokens: DEFAULT_TRIAL_TOKENS,
  defaultTrialDays: DEFAULT_TRIAL_DAYS,
  loveBonusTokens: LOVE_BONUS_TOKENS,
  enableWebSearch: true,
  enableIdeaStudio: true,
  enableProblemSolver: true,
  enableInteractivePreview: true,
  enableQuickStarters: true,
  updatedAt: new Date().toISOString(),
  updatedBy: ADMIN_EMAIL,
};

function toIsoString(value: unknown, fallback = new Date().toISOString()): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return fallback;
}

export function isAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

function mapAppConfigData(d: Record<string, unknown>): AppConfig {
  const rawName = String(d.appName || DEFAULT_APP_CONFIG.appName);
  const normalizedName = rawName === 'AuraChat AI' ? 'AXIOM AI' : rawName;
  const validStyles: ResponseStyle[] = ['balanced', 'concise', 'detailed', 'creative'];
  const styleVal = typeof d.responseStyle === 'string' && validStyles.includes(d.responseStyle as ResponseStyle)
    ? (d.responseStyle as ResponseStyle)
    : 'balanced';

  return {
    ...DEFAULT_APP_CONFIG,
    appName: normalizedName,
    welcomeHeadline: String(d.welcomeHeadline || DEFAULT_APP_CONFIG.welcomeHeadline),
    welcomeSubtitle: String(d.welcomeSubtitle ?? DEFAULT_APP_CONFIG.welcomeSubtitle),
    footerText: String(d.footerText || DEFAULT_APP_CONFIG.footerText),
    announcement: String(d.announcement || ''),
    defaultTheme: d.defaultTheme === 'light' ? 'light' : 'dark',
    activeModel:
      d.activeModel === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen',
    thinkingLevel: ['LOW', 'MEDIUM', 'HIGH', 'XHIGH'].includes(String(d.thinkingLevel))
      ? (d.thinkingLevel as AppConfig['thinkingLevel'])
      : 'HIGH',
    responseStyle: styleVal,
    geminiSystemInstruction: String(
      d.geminiSystemInstruction ?? DEFAULT_APP_CONFIG.geminiSystemInstruction
    ),
    geminiWritingGuidelines: String(
      d.geminiWritingGuidelines ?? DEFAULT_APP_CONFIG.geminiWritingGuidelines
    ),
    customKnowledge: String(d.customKnowledge || ''),
    defaultTrialTokens: Number(d.defaultTrialTokens ?? DEFAULT_TRIAL_TOKENS),
    defaultTrialDays: Number(d.defaultTrialDays ?? DEFAULT_TRIAL_DAYS),
    loveBonusTokens: Number(d.loveBonusTokens ?? LOVE_BONUS_TOKENS),
    enableWebSearch: Boolean(d.enableWebSearch ?? true),
    enableIdeaStudio: Boolean(d.enableIdeaStudio ?? true),
    enableProblemSolver: Boolean(d.enableProblemSolver ?? true),
    enableInteractivePreview: Boolean(d.enableInteractivePreview ?? true),
    enableQuickStarters: Boolean(d.enableQuickStarters ?? true),
    updatedAt: toIsoString(d.updatedAt),
    updatedBy: String(d.updatedBy || ADMIN_EMAIL),
  };
}

export async function getAdminGrantForEmail(email?: string | null): Promise<AdminEmailGrant | null> {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === ADMIN_EMAIL) {
    return {
      email: ADMIN_EMAIL,
      canAccessAdminPanel: true,
      canEditGemini: true,
      canManageUsers: true,
      infiniteTokens: true,
      note: 'Primary Owner',
      addedBy: ADMIN_EMAIL,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
  const path = `admin_emails/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'admin_emails', normalized));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      email: String(d.email || normalized),
      canAccessAdminPanel: Boolean(d.canAccessAdminPanel),
      canEditGemini: Boolean(d.canEditGemini),
      canManageUsers: Boolean(d.canManageUsers),
      infiniteTokens: Boolean(d.infiniteTokens),
      note: typeof d.note === 'string' ? d.note : undefined,
      addedBy: String(d.addedBy || ADMIN_EMAIL),
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch (error) {
    // Non-admins without a grant might not exist; only throw on unexpected errors
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserProfile(
  user: User,
  globalConfig?: AppConfig
): Promise<{ profile: UserProfile; adminGrant: AdminEmailGrant | null }> {
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const emailLower = (user.email || '').trim().toLowerCase();
  const isOwnerAdmin = isAdminEmail(emailLower) && user.emailVerified;
  const grant = user.emailVerified ? await getAdminGrantForEmail(emailLower) : null;
  const hasAdminPanelAccess = isOwnerAdmin || Boolean(grant?.canAccessAdminPanel);
  const hasInfinite = isOwnerAdmin || Boolean(grant?.infiniteTokens);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      const shouldBeRole = hasAdminPanelAccess ? 'admin' : data.role === 'admin' && !grant ? 'user' : data.role;
      const shouldBeUnlimited = hasInfinite ? true : Boolean(data.isUnlimited);

      if (
        (hasAdminPanelAccess && (data.role !== 'admin' || (hasInfinite && !data.isUnlimited))) ||
        (!isOwnerAdmin && grant && !grant.canAccessAdminPanel && data.role === 'admin')
      ) {
        if (hasAdminPanelAccess) {
          await setDoc(
            doc(db, 'admins', user.uid),
            {
              uid: user.uid,
              email: user.email || emailLower,
              createdAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
        await updateDoc(userRef, {
          role: shouldBeRole,
          isUnlimited: shouldBeUnlimited,
          updatedAt: serverTimestamp(),
        });
      }

      const profile: UserProfile = {
        uid: String(data.uid || user.uid),
        email: String(data.email || user.email || ''),
        displayName: String(data.displayName || user.displayName || user.email?.split('@')[0] || 'User'),
        role: hasAdminPanelAccess ? 'admin' : data.role === 'admin' ? 'admin' : 'user',
        isUnlimited: shouldBeUnlimited,
        tokenLimit: Number(data.tokenLimit ?? DEFAULT_TRIAL_TOKENS),
        tokensUsed: Number(data.tokensUsed ?? 0),
        trialDays: Number(data.trialDays ?? DEFAULT_TRIAL_DAYS),
        trialStartedAt: toIsoString(data.trialStartedAt),
        trialEndsAt: toIsoString(data.trialEndsAt),
        lovedAppBonusClaimed: Boolean(data.lovedAppBonusClaimed),
        loveFeedback: typeof data.loveFeedback === 'string' ? data.loveFeedback : undefined,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
      return { profile, adminGrant: grant };
    }

    const nowMs = Date.now();
    const initialLimit = hasInfinite
      ? 0
      : Number(globalConfig?.defaultTrialTokens ?? DEFAULT_TRIAL_TOKENS);
    const trialDays = hasAdminPanelAccess
      ? 36500
      : Number(globalConfig?.defaultTrialDays ?? DEFAULT_TRIAL_DAYS);
    const trialEnds = Timestamp.fromDate(new Date(nowMs + trialDays * 86400000));
    const displayName =
      (user.displayName || user.email?.split('@')[0] || 'Explorer').slice(0, 120);

    if (hasAdminPanelAccess) {
      await setDoc(doc(db, 'admins', user.uid), {
        uid: user.uid,
        email: user.email || emailLower,
        createdAt: serverTimestamp(),
      });
    }

    await setDoc(userRef, {
      uid: user.uid,
      email: user.email || '',
      displayName,
      role: hasAdminPanelAccess ? 'admin' : 'user',
      isUnlimited: hasInfinite,
      tokenLimit: initialLimit,
      tokensUsed: 0,
      trialDays,
      trialStartedAt: serverTimestamp(),
      trialEndsAt: trialEnds,
      lovedAppBonusClaimed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const createdSnap = await getDoc(userRef);
    const created = createdSnap.data() || {};
    return {
      adminGrant: grant,
      profile: {
        uid: user.uid,
        email: String(created.email || user.email || ''),
        displayName,
        role: hasAdminPanelAccess ? 'admin' : 'user',
        isUnlimited: hasInfinite,
        tokenLimit: initialLimit,
        tokensUsed: 0,
        trialDays,
        trialStartedAt: toIsoString(created.trialStartedAt),
        trialEndsAt: toIsoString(created.trialEndsAt, trialEnds.toDate().toISOString()),
        lovedAppBonusClaimed: false,
        createdAt: toIsoString(created.createdAt),
        updatedAt: toIsoString(created.updatedAt),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadGlobalConfig(): Promise<AppConfig> {
  const path = 'app_config/global';
  try {
    const snap = await getDoc(doc(db, 'app_config', 'global'));
    if (!snap.exists()) {
      return DEFAULT_APP_CONFIG;
    }
    return mapAppConfigData(snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeToGlobalConfig(
  onChange: (cfg: AppConfig) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'app_config/global';
  return onSnapshot(
    doc(db, 'app_config', 'global'),
    (snap) => {
      if (!snap.exists()) {
        onChange(DEFAULT_APP_CONFIG);
      } else {
        onChange(mapAppConfigData(snap.data() as Record<string, unknown>));
      }
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export async function saveGlobalConfig(config: AppConfig, adminEmail: string): Promise<void> {
  const path = 'app_config/global';
  try {
    await setDoc(doc(db, 'app_config', 'global'), {
      appName: config.appName.trim().slice(0, 60) || 'AXIOM AI',
      welcomeHeadline: config.welcomeHeadline.trim().slice(0, 200) || DEFAULT_APP_CONFIG.welcomeHeadline,
      welcomeSubtitle: config.welcomeSubtitle.trim().slice(0, 400),
      footerText: config.footerText.trim().slice(0, 100) || 'Made by Aniket',
      announcement: (config.announcement || '').trim().slice(0, 240),
      defaultTheme: config.defaultTheme === 'light' ? 'light' : 'dark',
      activeModel: config.activeModel,
      thinkingLevel: config.thinkingLevel,
      responseStyle: config.responseStyle || 'balanced',
      geminiSystemInstruction: config.geminiSystemInstruction.slice(0, 4000),
      geminiWritingGuidelines: config.geminiWritingGuidelines.slice(0, 4000),
      customKnowledge: (config.customKnowledge || '').slice(0, 4000),
      defaultTrialTokens: Math.max(0, Math.min(1000000, Number(config.defaultTrialTokens) || 1000)),
      defaultTrialDays: Math.max(1, Math.min(3650, Number(config.defaultTrialDays) || 200)),
      loveBonusTokens: Math.max(0, Math.min(1000000, Number(config.loveBonusTokens) || 10000)),
      enableWebSearch: Boolean(config.enableWebSearch),
      enableIdeaStudio: Boolean(config.enableIdeaStudio),
      enableProblemSolver: Boolean(config.enableProblemSolver),
      enableInteractivePreview: Boolean(config.enableInteractivePreview),
      enableQuickStarters: Boolean(config.enableQuickStarters ?? true),
      updatedAt: serverTimestamp(),
      updatedBy: adminEmail,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listAdminEmailGrants(): Promise<AdminEmailGrant[]> {
  const path = 'admin_emails';
  try {
    const q = query(collection(db, 'admin_emails'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        email: String(d.email || docSnap.id),
        canAccessAdminPanel: Boolean(d.canAccessAdminPanel),
        canEditGemini: Boolean(d.canEditGemini),
        canManageUsers: Boolean(d.canManageUsers),
        infiniteTokens: Boolean(d.infiniteTokens),
        note: typeof d.note === 'string' ? d.note : undefined,
        addedBy: String(d.addedBy || ADMIN_EMAIL),
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertAdminEmailGrant(
  input: {
    email: string;
    canAccessAdminPanel: boolean;
    canEditGemini: boolean;
    canManageUsers: boolean;
    infiniteTokens: boolean;
    note?: string;
  },
  addedByEmail: string
): Promise<void> {
  const normalized = input.email.trim().toLowerCase();
  const path = `admin_emails/${normalized}`;
  try {
    const ref = doc(db, 'admin_emails', normalized);
    const existingSnap = await getDoc(ref);
    await setDoc(ref, {
      email: normalized,
      canAccessAdminPanel: Boolean(input.canAccessAdminPanel),
      canEditGemini: Boolean(input.canEditGemini),
      canManageUsers: Boolean(input.canManageUsers),
      infiniteTokens: Boolean(input.infiniteTokens),
      ...(input.note?.trim() ? { note: input.note.trim().slice(0, 200) } : {}),
      addedBy: addedByEmail,
      createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // If this Gmail user already has a profile in /users, update their role & infinite flag immediately
    const matchingUsers = await getDocs(
      query(collection(db, 'users'), where('email', '==', normalized), limit(5))
    );
    for (const userDoc of matchingUsers.docs) {
      await updateDoc(doc(db, 'users', userDoc.id), {
        role: input.canAccessAdminPanel ? 'admin' : 'user',
        isUnlimited: Boolean(input.infiniteTokens),
        updatedAt: serverTimestamp(),
      });
      if (!input.canAccessAdminPanel && userDoc.id !== auth.currentUser?.uid) {
        try {
          await deleteDoc(doc(db, 'admins', userDoc.id));
        } catch {
          // ignore if marker didn't exist
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeAdminEmailGrant(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (normalized === ADMIN_EMAIL) return;
  const path = `admin_emails/${normalized}`;
  try {
    await deleteDoc(doc(db, 'admin_emails', normalized));
    const matchingUsers = await getDocs(
      query(collection(db, 'users'), where('email', '==', normalized), limit(5))
    );
    for (const userDoc of matchingUsers.docs) {
      await updateDoc(doc(db, 'users', userDoc.id), {
        role: 'user',
        isUnlimited: false,
        updatedAt: serverTimestamp(),
      });
      if (userDoc.id !== auth.currentUser?.uid) {
        try {
          await deleteDoc(doc(db, 'admins', userDoc.id));
        } catch {
          // ignore if marker didn't exist
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordTokenUsage(
  profile: UserProfile,
  deltaTokens: number
): Promise<number> {
  if (profile.isUnlimited) {
    return profile.tokensUsed;
  }
  const boundedDelta = Math.max(1, Math.min(500, Math.round(deltaTokens)));
  const nextUsed = Math.min(profile.tokenLimit, profile.tokensUsed + boundedDelta);
  const path = `users/${profile.uid}`;
  try {
    await updateDoc(doc(db, 'users', profile.uid), {
      tokensUsed: nextUsed,
      updatedAt: serverTimestamp(),
    });
    return nextUsed;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function claimLoveBonus(
  profile: UserProfile,
  feedback: string,
  bonusAmount = LOVE_BONUS_TOKENS
): Promise<number> {
  if (profile.lovedAppBonusClaimed) {
    return profile.tokenLimit;
  }
  const path = `users/${profile.uid}`;
  const nextLimit = profile.tokenLimit + bonusAmount;
  try {
    await updateDoc(doc(db, 'users', profile.uid), {
      lovedAppBonusClaimed: true,
      loveFeedback: (feedback.trim() || 'Love using AXIOM AI!').slice(0, 500),
      tokenLimit: nextLimit,
      updatedAt: serverTimestamp(),
    });
    return nextLimit;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listAllUsersForAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        uid: String(d.uid || docSnap.id),
        email: String(d.email || ''),
        displayName: String(d.displayName || 'User'),
        role: d.role === 'admin' ? 'admin' : 'user',
        isUnlimited: Boolean(d.isUnlimited),
        tokenLimit: Number(d.tokenLimit ?? DEFAULT_TRIAL_TOKENS),
        tokensUsed: Number(d.tokensUsed ?? 0),
        trialDays: Number(d.trialDays ?? DEFAULT_TRIAL_DAYS),
        trialStartedAt: toIsoString(d.trialStartedAt),
        trialEndsAt: toIsoString(d.trialEndsAt),
        lovedAppBonusClaimed: Boolean(d.lovedAppBonusClaimed),
        loveFeedback: typeof d.loveFeedback === 'string' ? d.loveFeedback : undefined,
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUserQuota(
  targetUser: UserProfile,
  updates: {
    tokenLimit?: number;
    tokensUsed?: number;
    isUnlimited?: boolean;
    trialDays?: number;
    role?: 'admin' | 'user';
  }
): Promise<void> {
  const path = `users/${targetUser.uid}`;
  const nextTrialDays =
    typeof updates.trialDays === 'number' ? Math.max(1, updates.trialDays) : targetUser.trialDays;
  const baseStart = new Date(targetUser.trialStartedAt || Date.now()).getTime();
  const nextEndsAt = Timestamp.fromDate(new Date(baseStart + nextTrialDays * 86400000));

  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      role: updates.role || targetUser.role,
      tokenLimit:
        typeof updates.tokenLimit === 'number'
          ? Math.max(0, updates.tokenLimit)
          : targetUser.tokenLimit,
      tokensUsed:
        typeof updates.tokensUsed === 'number'
          ? Math.max(0, updates.tokensUsed)
          : targetUser.tokensUsed,
      isUnlimited:
        typeof updates.isUnlimited === 'boolean' ? updates.isUnlimited : targetUser.isUnlimited,
      trialDays: nextTrialDays,
      trialEndsAt: nextEndsAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadUserConversations(uid: string): Promise<Conversation[]> {
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations'),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        ownerId: String(d.ownerId || uid),
        title: String(d.title || 'New Chat'),
        mode: d.mode || 'chat',
        tokensSpent: Number(d.tokensSpent ?? 0),
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createConversationRecord(
  uid: string,
  conversationId: string,
  title: string,
  mode: Conversation['mode']
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', conversationId), {
      id: conversationId,
      ownerId: uid,
      title: title.slice(0, 140) || 'New Chat',
      mode,
      tokensSpent: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadConversationMessages(
  uid: string,
  conversationId: string
): Promise<ChatMessageItem[]> {
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        ownerId: String(d.ownerId || uid),
        role: d.role === 'assistant' ? 'assistant' : 'user',
        content: String(d.content || ''),
        previewHtml: typeof d.previewHtml === 'string' ? d.previewHtml : undefined,
        sources: Array.isArray(d.sources) ? d.sources : undefined,
        tokensUsed: Number(d.tokensUsed ?? 0),
        createdAt: toIsoString(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveConversationMessage(
  uid: string,
  conversationId: string,
  msg: ChatMessageItem,
  newTotalSpent?: number,
  updatedTitle?: string
): Promise<void> {
  const msgPath = `users/${uid}/conversations/${conversationId}/messages/${msg.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', conversationId, 'messages', msg.id), {
      id: msg.id,
      ownerId: uid,
      role: msg.role,
      content: msg.content.slice(0, 20000),
      ...(msg.previewHtml ? { previewHtml: msg.previewHtml.slice(0, 120000) } : {}),
      ...(msg.sources && msg.sources.length > 0 ? { sources: msg.sources.slice(0, 20) } : {}),
      tokensUsed: msg.tokensUsed,
      createdAt: serverTimestamp(),
    });

    if (typeof newTotalSpent === 'number' || updatedTitle) {
      const convRef = doc(db, 'users', uid, 'conversations', conversationId);
      const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (typeof newTotalSpent === 'number') patch.tokensSpent = newTotalSpent;
      if (updatedTitle) patch.title = updatedTitle.slice(0, 140);
      await updateDoc(convRef, patch);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
}
