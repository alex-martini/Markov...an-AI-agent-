import { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogleWorkspace,
  signOutGoogleWorkspace,
} from '../firebase';
import type { ChatThemeId, ThemeMode } from '../types/agent';
import {
  createSeedArtifacts,
  createSeedMemories,
  createSeedMessages,
  createSeedSources,
  createSeedWorkplaces,
} from '../data/seedWorkspace';
import { sanitizeId } from '../utils/knowledgeEngine';
import {
  createSavedChatRecord,
  createWorkplaceRecord,
} from '../utils/workplaceUtils';
import type {
  AgentMessage,
  CooperativeArtifact,
  DataSource,
  LearnedMemory,
  SavedChat,
  Workplace,
  WorkplaceAccent,
} from '../types/agent';

const GUEST_UID = 'guest_local';
const LS_KEYS = {
  sources: 'markov_v3_sources',
  memories: 'markov_v3_memories',
  artifacts: 'markov_v3_artifacts',
  messages: 'markov_v3_messages',
  workplaces: 'markov_v3_workplaces',
  savedChats: 'markov_v3_saved_chats',
};

export function isLegacyIntroMessage(msgText: string, msgId?: string): boolean {
  if (!msgText && !msgId) return false;
  const text = (msgText || '').toLowerCase();
  return (
    msgId === 'msg_welcome_1' ||
    text.includes('namaste') ||
    text.includes('chitprakriti') ||
    text.includes('चित्प्रकृति') ||
    text.includes('watershed & solar telemetry')
  );
}

try {
  localStorage.removeItem('chitprakriti_v1_messages');
  localStorage.removeItem('chitprakriti_v1_artifacts');
  localStorage.removeItem('chitprakriti_v1_sources');
  localStorage.removeItem('chitprakriti_v1_memories');
} catch {
  // ignore
}

function tsToMs(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'toMillis' in val) {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

function loadGuestList<T>(key: string, fallback: () => T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      const seeded = fallback();
      localStorage.setItem(key, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback();
  } catch {
    return fallback();
  }
}

export function useChitprakritiStore() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [remoteThemePrefs, setRemoteThemePrefs] = useState<{
    themeMode?: unknown;
    chatTheme?: unknown;
  } | null>(null);

  const [sources, setSources] = useState<DataSource[]>(() =>
    loadGuestList(LS_KEYS.sources, () => createSeedSources(GUEST_UID))
  );
  const [memories, setMemories] = useState<LearnedMemory[]>(() =>
    loadGuestList(LS_KEYS.memories, () => createSeedMemories(GUEST_UID))
  );
  const [artifacts, setArtifacts] = useState<CooperativeArtifact[]>(() =>
    loadGuestList(LS_KEYS.artifacts, () => createSeedArtifacts(GUEST_UID))
  );
  const [messages, setMessages] = useState<AgentMessage[]>(() =>
    loadGuestList(LS_KEYS.messages, () => createSeedMessages(GUEST_UID)).filter(
      (m) => !isLegacyIntroMessage(m.text, m.id)
    )
  );
  const [workplaces, setWorkplaces] = useState<Workplace[]>(() =>
    loadGuestList(LS_KEYS.workplaces, () => createSeedWorkplaces(GUEST_UID))
  );
  const [savedChats, setSavedChats] = useState<SavedChat[]>(() =>
    loadGuestList(LS_KEYS.savedChats, () => [])
  );

  const artifactWriteTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const persistGuest = useCallback(
    (
      nextSources: DataSource[],
      nextMemories: LearnedMemory[],
      nextArtifacts: CooperativeArtifact[],
      nextMessages: AgentMessage[],
      nextWorkplaces: Workplace[],
      nextSavedChats: SavedChat[]
    ) => {
      try {
        localStorage.setItem(LS_KEYS.sources, JSON.stringify(nextSources));
        localStorage.setItem(LS_KEYS.memories, JSON.stringify(nextMemories));
        localStorage.setItem(LS_KEYS.artifacts, JSON.stringify(nextArtifacts));
        try {
          localStorage.setItem(LS_KEYS.messages, JSON.stringify(nextMessages));
        } catch {
          const compactMessages = nextMessages.map((m) => ({
            ...m,
            images: undefined,
            generatedImageUrl: undefined,
          }));
          localStorage.setItem(LS_KEYS.messages, JSON.stringify(compactMessages));
        }
        localStorage.setItem(LS_KEYS.workplaces, JSON.stringify(nextWorkplaces));
        localStorage.setItem(LS_KEYS.savedChats, JSON.stringify(nextSavedChats));
      } catch {
        // Ignore storage quota issues in private browsing
      }
    },
    []
  );

  useEffect(() => {
    if (!user && authReady) {
      persistGuest(sources, memories, artifacts, messages, workplaces, savedChats);
    }
  }, [user, authReady, sources, memories, artifacts, messages, workplaces, savedChats, persistGuest]);

  const ensureUserRoot = useCallback(async (u: User) => {
    const userRef = doc(db, 'users', u.uid);
    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const displayName = (u.displayName || u.email || 'Markov Explorer').slice(0, 120);
        const payload: Record<string, unknown> = {
          uid: u.uid,
          displayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (u.photoURL) {
          payload.photoUrl = u.photoURL.slice(0, 512);
        }
        await setDoc(userRef, payload);
        return null;
      }
      return snap.data() as { themeMode?: unknown; chatTheme?: unknown };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${u.uid}`);
    }
  }, []);

  const syncThemePreferencesToCloud = useCallback(
    async (mode: ThemeMode, chatTheme: ChatThemeId) => {
      if (!user) return;
      const userRef = doc(db, 'users', user.uid);
      try {
        await ensureUserRoot(user);
        await updateDoc(userRef, {
          themeMode: mode,
          chatTheme,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user, ensureUserRoot]
  );

  const loadCloudWorkspace = useCallback(
    async (u: User) => {
      setLoadingData(true);
      const profileData = await ensureUserRoot(u);
      if (profileData && (profileData.themeMode || profileData.chatTheme)) {
        setRemoteThemePrefs({
          themeMode: profileData.themeMode,
          chatTheme: profileData.chatTheme,
        });
      }

      const loadCollection = async <T>(
        sub: string,
        mapper: (d: Record<string, unknown>) => T
      ): Promise<T[]> => {
        const colPath = `users/${u.uid}/${sub}`;
        try {
          const q = query(
            collection(db, colPath),
            where('ownerId', '==', u.uid),
            limit(50)
          );
          const snap = await getDocs(q);
          return snap.docs.map((docSnap) => mapper(docSnap.data()));
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, colPath);
        }
      };

      try {
        const [
          cloudSources,
          cloudMemories,
          cloudArtifacts,
          cloudMessages,
          cloudWorkplaces,
          cloudSavedChats,
        ] = await Promise.all([
          loadCollection<DataSource>('sources', (d) => ({
            id: String(d.id),
            ownerId: String(d.ownerId),
            title: String(d.title),
            kind: d.kind as DataSource['kind'],
            content: String(d.content),
            summary: typeof d.summary === 'string' ? d.summary : undefined,
            learnedCount: Number(d.learnedCount ?? 0),
            createdAtMs: tsToMs(d.createdAt),
            updatedAtMs: tsToMs(d.updatedAt),
          })),
          loadCollection<LearnedMemory>('memories', (d) => ({
            id: String(d.id),
            ownerId: String(d.ownerId),
            sourceId: String(d.sourceId),
            category: d.category as LearnedMemory['category'],
            fact: String(d.fact),
            confidence: Number(d.confidence ?? 0.8),
            createdAtMs: tsToMs(d.createdAt),
            updatedAtMs: tsToMs(d.updatedAt),
          })),
          loadCollection<CooperativeArtifact>('artifacts', (d) => ({
            id: String(d.id),
            ownerId: String(d.ownerId),
            title: String(d.title),
            kind: d.kind as CooperativeArtifact['kind'],
            summary: typeof d.summary === 'string' ? d.summary : undefined,
            language: typeof d.language === 'string' ? d.language : undefined,
            codeText: typeof d.codeText === 'string' ? d.codeText : undefined,
            sheetColumns: Array.isArray(d.sheetColumns)
              ? (d.sheetColumns as string[])
              : undefined,
            sheetRows: Array.isArray(d.sheetRows)
              ? (d.sheetRows as CooperativeArtifact['sheetRows'])
              : undefined,
            workflowSteps: Array.isArray(d.workflowSteps)
              ? (d.workflowSteps as CooperativeArtifact['workflowSteps'])
              : undefined,
            animationConfig:
              d.animationConfig && typeof d.animationConfig === 'object'
                ? (d.animationConfig as CooperativeArtifact['animationConfig'])
                : undefined,
            createdAtMs: tsToMs(d.createdAt),
            updatedAtMs: tsToMs(d.updatedAt),
          })),
          loadCollection<AgentMessage>('messages', (d) => ({
            id: String(d.id),
            ownerId: String(d.ownerId),
            role: d.role as AgentMessage['role'],
            mode: d.mode as AgentMessage['mode'],
            text: String(d.text),
            artifactId: typeof d.artifactId === 'string' ? d.artifactId : undefined,
            citedSourceIds: Array.isArray(d.citedSourceIds)
              ? (d.citedSourceIds as string[])
              : undefined,
            createdAtMs: tsToMs(d.createdAt),
          })),
          loadCollection<Workplace>('workplaces', (d) => ({
            id: String(d.id),
            ownerId: String(d.ownerId),
            name: String(d.name),
            description: typeof d.description === 'string' ? d.description : undefined,
            accent: (d.accent as WorkplaceAccent) || 'ocean',
            linkedRepos: Array.isArray(d.linkedRepos) ? (d.linkedRepos as string[]) : [],
            chatCount: Number(d.chatCount ?? 0),
            createdAtMs: tsToMs(d.createdAt),
            updatedAtMs: tsToMs(d.updatedAt),
          })),
          loadCollection<SavedChat>('savedChats', (d) => ({
            id: String(d.id),
            ownerId: String(d.ownerId),
            workplaceId: String(d.workplaceId),
            title: String(d.title),
            summary: typeof d.summary === 'string' ? d.summary : undefined,
            linkedRepo: typeof d.linkedRepo === 'string' ? d.linkedRepo : undefined,
            messages: Array.isArray(d.messages)
              ? (d.messages as SavedChat['messages'])
              : [],
            messageCount: Number(d.messageCount ?? 0),
            createdAtMs: tsToMs(d.createdAt),
            updatedAtMs: tsToMs(d.updatedAt),
          })),
        ]);

        // Seed starter workplaces once if signed-in user has none yet
        let finalWorkplaces = cloudWorkplaces;
        if (cloudWorkplaces.length === 0) {
          const starter = createSeedWorkplaces(u.uid);
          const batch = writeBatch(db);
          for (const wp of starter) {
            batch.set(doc(db, `users/${u.uid}/workplaces/${wp.id}`), {
              id: wp.id,
              ownerId: u.uid,
              name: wp.name,
              description: wp.description ?? '',
              accent: wp.accent,
              linkedRepos: wp.linkedRepos,
              chatCount: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
          finalWorkplaces = starter;
        }

        setSources(cloudSources.sort((a, b) => b.updatedAtMs - a.updatedAtMs));
        setMemories(cloudMemories.sort((a, b) => b.updatedAtMs - a.updatedAtMs));
        setArtifacts(cloudArtifacts.sort((a, b) => b.updatedAtMs - a.updatedAtMs));
        setMessages(
          cloudMessages
            .filter((m) => !isLegacyIntroMessage(m.text, m.id))
            .sort((a, b) => a.createdAtMs - b.createdAtMs)
        );
        setWorkplaces(finalWorkplaces.sort((a, b) => b.updatedAtMs - a.updatedAtMs));
        setSavedChats(cloudSavedChats.sort((a, b) => b.updatedAtMs - a.updatedAtMs));
      } finally {
        setLoadingData(false);
      }
    },
    [ensureUserRoot]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        void loadCloudWorkspace(u);
      } else {
        setSources(loadGuestList(LS_KEYS.sources, () => createSeedSources(GUEST_UID)));
        setMemories(loadGuestList(LS_KEYS.memories, () => createSeedMemories(GUEST_UID)));
        setArtifacts(loadGuestList(LS_KEYS.artifacts, () => createSeedArtifacts(GUEST_UID)));
        setMessages(loadGuestList(LS_KEYS.messages, () => createSeedMessages(GUEST_UID)));
        setWorkplaces(loadGuestList(LS_KEYS.workplaces, () => createSeedWorkplaces(GUEST_UID)));
        setSavedChats(loadGuestList(LS_KEYS.savedChats, () => []));
      }
    });
    return unsub;
  }, [loadCloudWorkspace]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogleWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOutGoogleWorkspace();
  }, []);

  const addSourceWithMemories = useCallback(
    async (
      draftSource: Omit<DataSource, 'id' | 'ownerId' | 'createdAtMs' | 'updatedAtMs'>,
      draftMemories: Array<Pick<LearnedMemory, 'category' | 'fact' | 'confidence'>>
    ): Promise<DataSource> => {
      const ownerId = user?.uid ?? GUEST_UID;
      const now = Date.now();
      const sourceId = sanitizeId(`src_${now}_${Math.random().toString(36).slice(2, 6)}`);

      const cleanSource: DataSource = {
        id: sourceId,
        ownerId,
        title: draftSource.title.trim().slice(0, 160),
        kind: draftSource.kind,
        content: draftSource.content.slice(0, 60000),
        summary: draftSource.summary?.slice(0, 1000),
        learnedCount: Math.min(500, draftMemories.length),
        createdAtMs: now,
        updatedAtMs: now,
      };

      const cleanMemories: LearnedMemory[] = draftMemories.slice(0, 10).map((m, idx) => ({
        id: sanitizeId(`mem_${now}_${idx}`),
        ownerId,
        sourceId,
        category: m.category,
        fact: m.fact.trim().slice(0, 600),
        confidence: Math.min(1, Math.max(0, m.confidence)),
        createdAtMs: now + idx,
        updatedAtMs: now + idx,
      }));

      setSources((prev) => [cleanSource, ...prev]);
      if (cleanMemories.length > 0) {
        setMemories((prev) => [...cleanMemories, ...prev]);
      }

      if (user) {
        const srcPath = `users/${user.uid}/sources/${sourceId}`;
        try {
          const srcPayload: Record<string, unknown> = {
            id: cleanSource.id,
            ownerId: user.uid,
            title: cleanSource.title,
            kind: cleanSource.kind,
            content: cleanSource.content,
            learnedCount: cleanSource.learnedCount,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (cleanSource.summary) {
            srcPayload.summary = cleanSource.summary;
          }
          await setDoc(doc(db, srcPath), srcPayload);

          for (const mem of cleanMemories) {
            const memPath = `users/${user.uid}/memories/${mem.id}`;
            await setDoc(doc(db, memPath), {
              id: mem.id,
              ownerId: user.uid,
              sourceId: mem.sourceId,
              category: mem.category,
              fact: mem.fact,
              confidence: mem.confidence,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, srcPath);
        }
      }

      return cleanSource;
    },
    [user]
  );

  const deleteSource = useCallback(
    async (sourceId: string) => {
      const removedMemories = memories.filter((m) => m.sourceId === sourceId);
      setSources((prev) => prev.filter((s) => s.id !== sourceId));
      setMemories((prev) => prev.filter((m) => m.sourceId !== sourceId));

      if (user) {
        const srcPath = `users/${user.uid}/sources/${sourceId}`;
        try {
          for (const mem of removedMemories) {
            await deleteDoc(doc(db, `users/${user.uid}/memories/${mem.id}`));
          }
          await deleteDoc(doc(db, srcPath));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, srcPath);
        }
      }
    },
    [user, memories]
  );

  const deleteMemory = useCallback(
    async (memoryId: string) => {
      setMemories((prev) => prev.filter((m) => m.id !== memoryId));
      if (user) {
        const memPath = `users/${user.uid}/memories/${memoryId}`;
        try {
          await deleteDoc(doc(db, memPath));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, memPath);
        }
      }
    },
    [user]
  );

  const buildArtifactPayload = (
    art: CooperativeArtifact,
    uid: string,
    isCreate: boolean
  ): Record<string, unknown> => {
    const payload: Record<string, unknown> = {
      id: art.id,
      ownerId: uid,
      title: art.title.slice(0, 160),
      kind: art.kind,
      updatedAt: serverTimestamp(),
    };
    if (isCreate) {
      payload.createdAt = serverTimestamp();
    }
    if (art.summary) payload.summary = art.summary.slice(0, 1000);
    if (art.language) payload.language = art.language.slice(0, 40);
    if (typeof art.codeText === 'string') payload.codeText = art.codeText.slice(0, 80000);
    if (Array.isArray(art.sheetColumns)) payload.sheetColumns = art.sheetColumns.slice(0, 20);
    if (Array.isArray(art.sheetRows)) payload.sheetRows = art.sheetRows.slice(0, 100);
    if (Array.isArray(art.workflowSteps)) payload.workflowSteps = art.workflowSteps.slice(0, 25);
    if (art.animationConfig) payload.animationConfig = art.animationConfig;
    return payload;
  };

  const upsertArtifact = useCallback(
    async (artifact: CooperativeArtifact, immediate = false): Promise<CooperativeArtifact> => {
      const ownerId = user?.uid ?? GUEST_UID;
      const now = Date.now();
      const existsLocally = artifacts.some((a) => a.id === artifact.id);
      const nextArt: CooperativeArtifact = {
        ...artifact,
        id: sanitizeId(artifact.id),
        ownerId,
        createdAtMs: existsLocally ? artifact.createdAtMs : now,
        updatedAtMs: now,
      };

      setArtifacts((prev) => {
        const found = prev.some((a) => a.id === nextArt.id);
        return found
          ? prev.map((a) => (a.id === nextArt.id ? nextArt : a))
          : [nextArt, ...prev];
      });

      if (user) {
        const writeFn = async () => {
          const artPath = `users/${user.uid}/artifacts/${nextArt.id}`;
          try {
            if (existsLocally) {
              await updateDoc(doc(db, artPath), buildArtifactPayload(nextArt, user.uid, false));
            } else {
              await setDoc(doc(db, artPath), buildArtifactPayload(nextArt, user.uid, true));
            }
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, artPath);
          }
        };

        const existingTimer = artifactWriteTimers.current.get(nextArt.id);
        if (existingTimer) clearTimeout(existingTimer);

        if (immediate || !existsLocally) {
          await writeFn();
        } else {
          const timer = setTimeout(() => {
            void writeFn();
            artifactWriteTimers.current.delete(nextArt.id);
          }, 1100);
          artifactWriteTimers.current.set(nextArt.id, timer);
        }
      }

      return nextArt;
    },
    [user, artifacts]
  );

  const appendMessage = useCallback(
    async (
      msg: Omit<AgentMessage, 'id' | 'ownerId' | 'createdAtMs'>
    ): Promise<AgentMessage> => {
      const ownerId = user?.uid ?? GUEST_UID;
      const now = Date.now();
      const id = sanitizeId(`msg_${now}_${Math.random().toString(36).slice(2, 6)}`);
      const cleanMsg: AgentMessage = {
        ...msg,
        id,
        ownerId,
        text: msg.text.slice(0, 12000),
        citedSourceIds: msg.citedSourceIds?.slice(0, 10),
        images: msg.images?.slice(0, 3),
        generatedImageUrl: msg.generatedImageUrl,
        generatedImagePrompt: msg.generatedImagePrompt?.slice(0, 500),
        createdAtMs: now,
      };

      setMessages((prev) => [...prev, cleanMsg]);

      if (user) {
        const msgPath = `users/${user.uid}/messages/${id}`;
        try {
          const payload: Record<string, unknown> = {
            id,
            ownerId: user.uid,
            role: cleanMsg.role,
            mode: cleanMsg.mode,
            text: cleanMsg.text,
            createdAt: serverTimestamp(),
          };
          if (cleanMsg.artifactId) payload.artifactId = sanitizeId(cleanMsg.artifactId);
          if (cleanMsg.citedSourceIds && cleanMsg.citedSourceIds.length > 0) {
            payload.citedSourceIds = cleanMsg.citedSourceIds.map((s) => sanitizeId(s));
          }
          await setDoc(doc(db, msgPath), payload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, msgPath);
        }
      }

      return cleanMsg;
    },
    [user]
  );

  const createWorkplace = useCallback(
    async (
      name: string,
      description = '',
      accent: WorkplaceAccent = 'ocean'
    ): Promise<Workplace> => {
      const ownerId = user?.uid ?? GUEST_UID;
      const wp = createWorkplaceRecord(ownerId, name, description, accent);
      setWorkplaces((prev) => [wp, ...prev]);

      if (user) {
        await ensureUserRoot(user);
        const wpPath = `users/${user.uid}/workplaces/${wp.id}`;
        try {
          const payload: Record<string, unknown> = {
            id: wp.id,
            ownerId: user.uid,
            name: wp.name,
            accent: wp.accent,
            linkedRepos: wp.linkedRepos,
            chatCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (wp.description) payload.description = wp.description;
          await setDoc(doc(db, wpPath), payload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, wpPath);
        }
      }

      return wp;
    },
    [user, ensureUserRoot]
  );

  const deleteWorkplace = useCallback(
    async (workplaceId: string) => {
      const chatsToRemove = savedChats.filter((c) => c.workplaceId === workplaceId);
      setSavedChats((prev) => prev.filter((c) => c.workplaceId !== workplaceId));
      setWorkplaces((prev) => prev.filter((w) => w.id !== workplaceId));

      if (user) {
        const wpPath = `users/${user.uid}/workplaces/${workplaceId}`;
        try {
          for (const chat of chatsToRemove) {
            await deleteDoc(doc(db, `users/${user.uid}/savedChats/${chat.id}`));
          }
          await deleteDoc(doc(db, wpPath));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, wpPath);
        }
      }
    },
    [user, savedChats]
  );

  const linkRepoToWorkplace = useCallback(
    async (workplaceId: string, repoFullName: string) => {
      const cleanRepo = repoFullName.trim().slice(0, 160);
      if (!cleanRepo) return;

      const target = workplaces.find((w) => w.id === workplaceId);
      if (!target) return;
      if (target.linkedRepos.includes(cleanRepo)) return;

      const nextRepos = [cleanRepo, ...target.linkedRepos].slice(0, 12);
      const now = Date.now();

      setWorkplaces((prev) =>
        prev.map((w) =>
          w.id === workplaceId ? { ...w, linkedRepos: nextRepos, updatedAtMs: now } : w
        )
      );

      if (user) {
        const wpPath = `users/${user.uid}/workplaces/${workplaceId}`;
        try {
          await updateDoc(doc(db, wpPath), {
            linkedRepos: nextRepos,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, wpPath);
        }
      }
    },
    [user, workplaces]
  );

  const unlinkRepoFromWorkplace = useCallback(
    async (workplaceId: string, repoFullName: string) => {
      const target = workplaces.find((w) => w.id === workplaceId);
      if (!target) return;

      const nextRepos = target.linkedRepos.filter((r) => r !== repoFullName);
      const now = Date.now();

      setWorkplaces((prev) =>
        prev.map((w) =>
          w.id === workplaceId ? { ...w, linkedRepos: nextRepos, updatedAtMs: now } : w
        )
      );

      if (user) {
        const wpPath = `users/${user.uid}/workplaces/${workplaceId}`;
        try {
          await updateDoc(doc(db, wpPath), {
            linkedRepos: nextRepos,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, wpPath);
        }
      }
    },
    [user, workplaces]
  );

  const saveChatToWorkplace = useCallback(
    async (params: {
      workplaceId: string;
      title: string;
      messagesToSave: AgentMessage[];
      linkedRepo?: string;
    }): Promise<SavedChat> => {
      const ownerId = user?.uid ?? GUEST_UID;
      const saved = createSavedChatRecord({
        ownerId,
        workplaceId: params.workplaceId,
        title: params.title,
        messages: params.messagesToSave,
        linkedRepo: params.linkedRepo,
      });

      const targetWp = workplaces.find((w) => w.id === params.workplaceId);
      const nextCount = Math.min(500, (targetWp?.chatCount ?? 0) + 1);
      const nextRepos =
        saved.linkedRepo && targetWp && !targetWp.linkedRepos.includes(saved.linkedRepo)
          ? [saved.linkedRepo, ...targetWp.linkedRepos].slice(0, 12)
          : targetWp?.linkedRepos;

      setSavedChats((prev) => [saved, ...prev]);
      setWorkplaces((prev) =>
        prev.map((w) =>
          w.id === params.workplaceId
            ? {
                ...w,
                chatCount: nextCount,
                linkedRepos: nextRepos ?? w.linkedRepos,
                updatedAtMs: saved.updatedAtMs,
              }
            : w
        )
      );

      if (user) {
        await ensureUserRoot(user);
        const chatPath = `users/${user.uid}/savedChats/${saved.id}`;
        try {
          const payload: Record<string, unknown> = {
            id: saved.id,
            ownerId: user.uid,
            workplaceId: saved.workplaceId,
            title: saved.title,
            messages: saved.messages,
            messageCount: saved.messageCount,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (saved.summary) payload.summary = saved.summary;
          if (saved.linkedRepo) payload.linkedRepo = saved.linkedRepo;
          await setDoc(doc(db, chatPath), payload);

          const wpUpdate: Record<string, unknown> = {
            chatCount: nextCount,
            updatedAt: serverTimestamp(),
          };
          if (nextRepos) wpUpdate.linkedRepos = nextRepos;
          await updateDoc(doc(db, `users/${user.uid}/workplaces/${saved.workplaceId}`), wpUpdate);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, chatPath);
        }
      }

      return saved;
    },
    [user, workplaces, ensureUserRoot]
  );

  const deleteSavedChat = useCallback(
    async (chatId: string) => {
      const existing = savedChats.find((c) => c.id === chatId);
      setSavedChats((prev) => prev.filter((c) => c.id !== chatId));
      if (existing) {
        setWorkplaces((prev) =>
          prev.map((w) =>
            w.id === existing.workplaceId
              ? { ...w, chatCount: Math.max(0, w.chatCount - 1) }
              : w
          )
        );
      }

      if (user) {
        const chatPath = `users/${user.uid}/savedChats/${chatId}`;
        try {
          await deleteDoc(doc(db, chatPath));
          if (existing) {
            const wp = workplaces.find((w) => w.id === existing.workplaceId);
            if (wp) {
              await updateDoc(doc(db, `users/${user.uid}/workplaces/${wp.id}`), {
                chatCount: Math.max(0, wp.chatCount - 1),
                updatedAt: serverTimestamp(),
              });
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, chatPath);
        }
      }
    },
    [user, savedChats, workplaces]
  );

  const loadSavedChatIntoSession = useCallback(
    (saved: SavedChat) => {
      const ownerId = user?.uid ?? GUEST_UID;
      const hydrated: AgentMessage[] = saved.messages.map((m, idx) => ({
        id: m.id || `loaded_${saved.id}_${idx}`,
        ownerId,
        role: m.role,
        mode: 'auto',
        text: m.text,
        createdAtMs: m.createdAtMs || saved.createdAtMs + idx,
      }));
      setMessages(hydrated);
    },
    [user]
  );

  const startFreshChat = useCallback(() => {
    setMessages([]);
  }, []);

  const seedStarterWorkspaceToCloud = useCallback(async () => {
    if (!user) return;
    await ensureUserRoot(user);
    const seedSrcs = createSeedSources(user.uid);
    const seedMems = createSeedMemories(user.uid);
    const seedArts = createSeedArtifacts(user.uid);
    const seedMsgs = createSeedMessages(user.uid);

    try {
      const batch = writeBatch(db);
      for (const s of seedSrcs) {
        batch.set(doc(db, `users/${user.uid}/sources/${s.id}`), {
          id: s.id,
          ownerId: user.uid,
          title: s.title,
          kind: s.kind,
          content: s.content,
          summary: s.summary ?? '',
          learnedCount: s.learnedCount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const m of seedMems) {
        batch.set(doc(db, `users/${user.uid}/memories/${m.id}`), {
          id: m.id,
          ownerId: user.uid,
          sourceId: m.sourceId,
          category: m.category,
          fact: m.fact,
          confidence: m.confidence,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const a of seedArts) {
        batch.set(
          doc(db, `users/${user.uid}/artifacts/${a.id}`),
          buildArtifactPayload(a, user.uid, true)
        );
      }
      for (const msg of seedMsgs) {
        batch.set(doc(db, `users/${user.uid}/messages/${msg.id}`), {
          id: msg.id,
          ownerId: user.uid,
          role: msg.role,
          mode: msg.mode,
          text: msg.text,
          artifactId: msg.artifactId,
          citedSourceIds: msg.citedSourceIds ?? [],
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await loadCloudWorkspace(user);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    }
  }, [user, ensureUserRoot, loadCloudWorkspace]);

  const resetGuestWorkspace = useCallback(() => {
    if (user) return;
    const s = createSeedSources(GUEST_UID);
    const m = createSeedMemories(GUEST_UID);
    const a = createSeedArtifacts(GUEST_UID);
    const msg = createSeedMessages(GUEST_UID);
    const wp = createSeedWorkplaces(GUEST_UID);
    setSources(s);
    setMemories(m);
    setArtifacts(a);
    setMessages(msg);
    setWorkplaces(wp);
    setSavedChats([]);
    persistGuest(s, m, a, msg, wp, []);
  }, [user, persistGuest]);

  return {
    user,
    authReady,
    loadingData,
    authError,
    isGuest: !user,
    sources,
    memories,
    artifacts,
    messages,
    workplaces,
    savedChats,
    signInWithGoogle,
    signOutUser,
    addSourceWithMemories,
    deleteSource,
    deleteMemory,
    upsertArtifact,
    appendMessage,
    createWorkplace,
    deleteWorkplace,
    linkRepoToWorkplace,
    unlinkRepoFromWorkplace,
    saveChatToWorkplace,
    deleteSavedChat,
    loadSavedChatIntoSession,
    startFreshChat,
    seedStarterWorkspaceToCloud,
    resetGuestWorkspace,
    syncThemePreferencesToCloud,
    remoteThemePrefs,
  };
}
