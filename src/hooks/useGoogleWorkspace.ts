import { useCallback, useEffect, useState } from 'react';
import {
  clearWorkspaceAccessToken,
  getWorkspaceAccessToken,
  signInWithGoogleWorkspace,
  subscribeWorkspaceToken,
} from '../firebase';
import type {
  ClassroomCourse,
  ClassroomItem,
  DriveFileItem,
  GmailMessageDetail,
  GmailMessageSummary,
} from '../types/agent';

export function useGoogleWorkspace() {
  const [accessToken, setAccessToken] = useState<string | null>(() => getWorkspaceAccessToken());
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Gmail state
  const [emails, setEmails] = useState<GmailMessageSummary[]>([]);
  const [emailsLoading, setEmailsLoading] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState<GmailMessageDetail | null>(null);
  const [emailDetailLoading, setEmailDetailLoading] = useState(false);

  // Drive state
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);

  // Classroom state
  const [courses, setCourses] = useState<ClassroomCourse[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [courseItems, setCourseItems] = useState<ClassroomItem[]>([]);
  const [courseItemsLoading, setCourseItemsLoading] = useState(false);

  useEffect(() => {
    return subscribeWorkspaceToken((nextToken) => {
      setAccessToken(nextToken);
      if (!nextToken) {
        setEmails([]);
        setSelectedEmail(null);
        setDriveFiles([]);
        setCourses([]);
        setCourseItems([]);
        setSelectedCourseId(null);
      }
    });
  }, []);

  const connectGoogleWorkspace = useCallback(async (): Promise<string | null> => {
    setConnecting(true);
    setError(null);
    try {
      const result = await signInWithGoogleWorkspace();
      if (!result.accessToken) {
        setError('Google sign-in completed, but no Workspace access token was returned.');
        return null;
      }
      setAccessToken(result.accessToken);
      return result.accessToken;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setError(msg);
      return null;
    } finally {
      setConnecting(false);
    }
  }, []);

  const workspaceFetch = useCallback(
    async (url: string, init: RequestInit = {}): Promise<Response> => {
      const token = getWorkspaceAccessToken();
      if (!token) {
        throw new Error('NEEDS_AUTH');
      }
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${token}`);
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const resp = await fetch(url, { ...init, headers });
      if (resp.status === 401) {
        clearWorkspaceAccessToken();
        throw new Error('NEEDS_AUTH');
      }
      return resp;
    },
    []
  );

  // ---- Gmail Operations ----
  const loadEmails = useCallback(
    async (queryText = '') => {
      if (!getWorkspaceAccessToken()) return;
      setEmailsLoading(true);
      setError(null);
      try {
        const params = queryText.trim() ? `?q=${encodeURIComponent(queryText.trim())}` : '';
        const resp = await workspaceFetch(`/api/workspace/gmail/messages${params}`);
        const data = (await resp.json()) as {
          messages?: GmailMessageSummary[];
          error?: string;
        };
        if (!resp.ok) throw new Error(data.error || 'Failed to load Gmail messages.');
        setEmails(Array.isArray(data.messages) ? data.messages : []);
      } catch (err) {
        if (err instanceof Error && err.message === 'NEEDS_AUTH') {
          setAccessToken(null);
        } else {
          setError(err instanceof Error ? err.message : 'Unable to load Gmail messages.');
        }
      } finally {
        setEmailsLoading(false);
      }
    },
    [workspaceFetch]
  );

  const readEmail = useCallback(
    async (messageId: string): Promise<GmailMessageDetail | null> => {
      setEmailDetailLoading(true);
      setError(null);
      try {
        const resp = await workspaceFetch(
          `/api/workspace/gmail/messages/${encodeURIComponent(messageId)}`
        );
        const data = (await resp.json()) as GmailMessageDetail & { error?: string };
        if (!resp.ok) throw new Error(data.error || 'Unable to load email body.');
        setSelectedEmail(data);
        return data;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to read email.');
        return null;
      } finally {
        setEmailDetailLoading(false);
      }
    },
    [workspaceFetch]
  );

  const sendEmail = useCallback(
    async (params: { to: string; subject: string; body: string }) => {
      setError(null);
      const resp = await workspaceFetch('/api/workspace/gmail/send', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Failed to send email.');
      await loadEmails();
    },
    [workspaceFetch, loadEmails]
  );

  const trashEmail = useCallback(
    async (messageId: string) => {
      setError(null);
      const resp = await workspaceFetch(
        `/api/workspace/gmail/messages/${encodeURIComponent(messageId)}/trash`,
        { method: 'POST' }
      );
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Failed to move email to trash.');
      setEmails((prev) => prev.filter((m) => m.id !== messageId));
      if (selectedEmail?.id === messageId) {
        setSelectedEmail(null);
      }
    },
    [workspaceFetch, selectedEmail]
  );

  // ---- Drive Operations ----
  const loadDriveFiles = useCallback(
    async (queryText = '') => {
      if (!getWorkspaceAccessToken()) return;
      setDriveLoading(true);
      setError(null);
      try {
        const params = queryText.trim() ? `?q=${encodeURIComponent(queryText.trim())}` : '';
        const resp = await workspaceFetch(`/api/workspace/drive/files${params}`);
        const data = (await resp.json()) as { files?: DriveFileItem[]; error?: string };
        if (!resp.ok) throw new Error(data.error || 'Failed to list Drive files.');
        setDriveFiles(Array.isArray(data.files) ? data.files : []);
      } catch (err) {
        if (err instanceof Error && err.message === 'NEEDS_AUTH') {
          setAccessToken(null);
        } else {
          setError(err instanceof Error ? err.message : 'Unable to reach Google Drive.');
        }
      } finally {
        setDriveLoading(false);
      }
    },
    [workspaceFetch]
  );

  const readDriveFileContent = useCallback(
    async (
      fileId: string
    ): Promise<{ id: string; name: string; mimeType: string; content: string }> => {
      const resp = await workspaceFetch(
        `/api/workspace/drive/files/${encodeURIComponent(fileId)}/content`
      );
      const data = (await resp.json()) as {
        id: string;
        name: string;
        mimeType: string;
        content: string;
        error?: string;
      };
      if (!resp.ok) throw new Error(data.error || 'Unable to read Drive file.');
      return data;
    },
    [workspaceFetch]
  );

  const createDriveFile = useCallback(
    async (params: { name: string; content: string }) => {
      setError(null);
      const resp = await workspaceFetch('/api/workspace/drive/files', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      const data = (await resp.json()) as { file?: DriveFileItem; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Unable to create Drive file.');
      await loadDriveFiles();
      return data.file;
    },
    [workspaceFetch, loadDriveFiles]
  );

  const trashDriveFile = useCallback(
    async (fileId: string) => {
      setError(null);
      const resp = await workspaceFetch(
        `/api/workspace/drive/files/${encodeURIComponent(fileId)}`,
        { method: 'DELETE' }
      );
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Unable to move Drive file to trash.');
      setDriveFiles((prev) => prev.filter((f) => f.id !== fileId));
    },
    [workspaceFetch]
  );

  // ---- Classroom Operations ----
  const loadCourses = useCallback(async () => {
    if (!getWorkspaceAccessToken()) return;
    setCoursesLoading(true);
    setError(null);
    try {
      const resp = await workspaceFetch('/api/workspace/classroom/courses');
      const data = (await resp.json()) as { courses?: ClassroomCourse[]; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Failed to load Classroom courses.');
      const list = Array.isArray(data.courses) ? data.courses : [];
      setCourses(list);
    } catch (err) {
      if (err instanceof Error && err.message === 'NEEDS_AUTH') {
        setAccessToken(null);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to reach Google Classroom.');
      }
    } finally {
      setCoursesLoading(false);
    }
  }, [workspaceFetch]);

  const loadCourseDetails = useCallback(
    async (courseId: string) => {
      setSelectedCourseId(courseId);
      setCourseItemsLoading(true);
      setError(null);
      try {
        const resp = await workspaceFetch(
          `/api/workspace/classroom/courses/${encodeURIComponent(courseId)}/details`
        );
        const data = (await resp.json()) as { items?: ClassroomItem[]; error?: string };
        if (!resp.ok) throw new Error(data.error || 'Unable to load course content.');
        setCourseItems(Array.isArray(data.items) ? data.items : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load Classroom items.');
      } finally {
        setCourseItemsLoading(false);
      }
    },
    [workspaceFetch]
  );

  const postAnnouncement = useCallback(
    async (courseId: string, text: string) => {
      setError(null);
      const resp = await workspaceFetch(
        `/api/workspace/classroom/courses/${encodeURIComponent(courseId)}/announcements`,
        {
          method: 'POST',
          body: JSON.stringify({ text }),
        }
      );
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Unable to post announcement.');
      await loadCourseDetails(courseId);
    },
    [workspaceFetch, loadCourseDetails]
  );

  return {
    hasToken: Boolean(accessToken),
    needsAuth: !accessToken,
    connecting,
    error,
    setError,
    connectGoogleWorkspace,
    emails,
    emailsLoading,
    selectedEmail,
    emailDetailLoading,
    loadEmails,
    readEmail,
    sendEmail,
    trashEmail,
    driveFiles,
    driveLoading,
    loadDriveFiles,
    readDriveFileContent,
    createDriveFile,
    trashDriveFile,
    courses,
    coursesLoading,
    selectedCourseId,
    courseItems,
    courseItemsLoading,
    loadCourses,
    loadCourseDetails,
    postAnnouncement,
  };
}
