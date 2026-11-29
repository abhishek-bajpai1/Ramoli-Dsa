import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { getFirebaseAuth, initFirebaseAnalytics } from './firebase';
import { DsaLead, DsaMember, DsaStatus, LeadStatus, LoanType, UserRole } from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

interface PortalContextValue {
  hydrated: boolean;
  loadingDsas: boolean;
  apiError: string | null;
  user: AuthUser | null;
  role: UserRole;
  login: (
    email: string,
    password: string,
    expectedRole?: UserRole
  ) => Promise<{ ok: boolean; error?: string }>;
  loginWithGoogle: (expectedRole?: UserRole) => Promise<{ ok: boolean; error?: string }>;
  signup: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  resetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  dsas: DsaMember[];
  leads: DsaLead[];
  refreshDsas: () => Promise<void>;
  refreshLeads: () => Promise<void>;
  createLead: (data: {
    dsaId?: string;
    loanType: LoanType;
    loanAmount: number;
    customerName: string;
    customerMobile: string;
    city: string;
    notes?: string;
  }) => Promise<{ ok: boolean; lead?: DsaLead; error?: string }>;
  updateLeadStatus: (id: string, status: LeadStatus) => Promise<void>;
  saveDsa: (
    data: Omit<DsaMember, 'id' | 'referenceNo' | 'status' | 'createdAt' | 'updatedAt'>,
    asDraft: boolean,
    captchaToken?: string
  ) => Promise<{ ok: boolean; member?: DsaMember; error?: string }>;
  verifyCaptcha: (captchaToken: string) => Promise<{ ok: boolean; error?: string }>;
  updateStatus: (id: string, status: DsaStatus, remarks?: string) => Promise<void>;
  markPanVerified: (id: string, verified: boolean) => Promise<void>;
  uploadDocument: (
    file: File,
    docType: 'PAN' | 'CHEQUE' | 'OTHER'
  ) => Promise<{ ok: boolean; id?: string; fileName?: string; error?: string }>;
  getDocumentUrl: (docId: string) => string;
  openDocument: (docId: string) => Promise<{ ok: boolean; error?: string }>;
  verifyAadhaarXml: (
    file: File,
    shareCode: string
  ) => Promise<{
    ok: boolean;
    error?: string;
    data?: {
      maskedAadhaar: string;
      name: string;
      dob: string;
      city: string;
      address: string;
      hasDigitalSignature: boolean;
    };
  }>;
}

const PortalContext = createContext<PortalContextValue | null>(null);

function friendlyFirebaseError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.';
    case 'auth/operation-not-allowed':
      return 'Enable Email/Password sign-in in Firebase Console → Authentication → Sign-in method.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed.';
  }
}

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [role, setRoleState] = useState<UserRole>('DSA');
  const [dsas, setDsas] = useState<DsaMember[]>([]);
  const [leads, setLeads] = useState<DsaLead[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [loadingDsas, setLoadingDsas] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const syncWithBackend = useCallback(
    async (
      idToken: string,
      firebaseUid: string,
      email: string,
      name: string
    ): Promise<AuthUser> => {
      try {
        const res = await fetch(`${API_BASE}/auth/firebase-sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ name }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.user) return data.user;
        }
      } catch {
        // Fallback to DSA role if backend is temporarily unreachable
      }
      return {
        id: firebaseUid,
        email,
        name: name || email.split('@')[0],
        role: 'DSA',
      };
    },
    []
  );

  useEffect(() => {
    initFirebaseAnalytics().catch(() => {});
    const fbAuth = getFirebaseAuth();
    if (!fbAuth) {
      setHydrated(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(fbAuth, async (fbUser) => {
      if (fbUser && fbUser.email) {
        const idToken = await fbUser.getIdToken();
        const synced = await syncWithBackend(
          idToken,
          fbUser.uid,
          fbUser.email,
          fbUser.displayName || fbUser.email.split('@')[0]
        );
        setToken(idToken);
        setUser(synced);
        setRoleState(synced.role);
      } else {
        setToken(null);
        setUser(null);
        setDsas([]);
      }
      setHydrated(true);
    });

    return () => unsubscribe();
  }, [syncWithBackend]);

  const getFreshAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const fbAuth = getFirebaseAuth();
    const freshToken = fbAuth?.currentUser ? await fbAuth.currentUser.getIdToken() : token;
    return freshToken ? { Authorization: `Bearer ${freshToken}` } : {};
  }, [token]);

  const refreshDsas = useCallback(async () => {
    if (!user?.email) return;
    setLoadingDsas(true);
    setApiError(null);
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch(`${API_BASE}/dsas`, { headers });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Failed to load DSAs from backend');
      }
      const data: DsaMember[] = await res.json();
      setDsas(data);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to reach backend API');
    } finally {
      setLoadingDsas(false);
    }
  }, [getFreshAuthHeaders, user?.email]);

  const refreshLeads = useCallback(async () => {
    if (!user?.email) return;
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch(`${API_BASE}/leads`, { headers });
      if (!res.ok) return;
      const data: DsaLead[] = await res.json();
      setLeads(data);
    } catch {
      // ignore transient errors
    }
  }, [getFreshAuthHeaders, user?.email]);

  useEffect(() => {
    if (hydrated && user) {
      refreshDsas();
      refreshLeads();
    }
  }, [hydrated, user, refreshDsas, refreshLeads]);

  const login = async (
    email: string,
    password: string,
    expectedRole?: UserRole
  ): Promise<{ ok: boolean; error?: string }> => {
    const fbAuth = getFirebaseAuth();
    if (!fbAuth) {
      return { ok: false, error: 'Firebase Auth is not configured.' };
    }
    try {
      const cred = await signInWithEmailAndPassword(fbAuth, email.trim(), password);
      const idToken = await cred.user.getIdToken();
      const synced = await syncWithBackend(
        idToken,
        cred.user.uid,
        cred.user.email || email.trim(),
        cred.user.displayName || email.split('@')[0]
      );
      if (expectedRole === 'ADMIN' && synced.role !== 'ADMIN') {
        await signOut(fbAuth);
        return {
          ok: false,
          error: 'This account does not have Admin access. Please sign in under DSA Partner.',
        };
      }
      setToken(idToken);
      setUser(synced);
      setRoleState(synced.role);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyFirebaseError(err) };
    }
  };

  const loginWithGoogle = async (
    expectedRole?: UserRole
  ): Promise<{ ok: boolean; error?: string }> => {
    const fbAuth = getFirebaseAuth();
    if (!fbAuth) {
      return { ok: false, error: 'Firebase Auth is not configured.' };
    }
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(fbAuth, provider);
      const idToken = await cred.user.getIdToken();
      const synced = await syncWithBackend(
        idToken,
        cred.user.uid,
        cred.user.email || '',
        cred.user.displayName || (cred.user.email || 'user').split('@')[0]
      );
      if (expectedRole === 'ADMIN' && synced.role !== 'ADMIN') {
        await signOut(fbAuth);
        return {
          ok: false,
          error: 'This Google account is not an Admin. Please sign in under DSA Partner.',
        };
      }
      setToken(idToken);
      setUser(synced);
      setRoleState(synced.role);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyFirebaseError(err) };
    }
  };

  const signup = async (
    name: string,
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const fbAuth = getFirebaseAuth();
    if (!fbAuth) {
      return { ok: false, error: 'Firebase Auth is not configured.' };
    }
    try {
      const cred = await createUserWithEmailAndPassword(fbAuth, email.trim(), password);
      await updateProfile(cred.user, { displayName: name.trim() });
      const idToken = await cred.user.getIdToken();
      const synced = await syncWithBackend(
        idToken,
        cred.user.uid,
        cred.user.email || email.trim(),
        name.trim()
      );
      setToken(idToken);
      setUser(synced);
      setRoleState(synced.role);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyFirebaseError(err) };
    }
  };

  const resetPassword = async (email: string): Promise<{ ok: boolean; error?: string }> => {
    const fbAuth = getFirebaseAuth();
    if (!fbAuth) {
      return { ok: false, error: 'Firebase Auth is not configured.' };
    }
    try {
      await sendPasswordResetEmail(fbAuth, email.trim());
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyFirebaseError(err) };
    }
  };

  const logout = async () => {
    const fbAuth = getFirebaseAuth();
    if (fbAuth) {
      await signOut(fbAuth);
    }
    setUser(null);
    setToken(null);
    setDsas([]);
  };

  const verifyCaptcha = async (
    captchaToken: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch(`${API_BASE}/auth/verify-captcha`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ captchaToken }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.ok) {
        return { ok: false, error: body.error || 'Please complete the Google reCAPTCHA check.' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to verify reCAPTCHA with backend.' };
    }
  };

  const saveDsa = async (
    data: Omit<DsaMember, 'id' | 'referenceNo' | 'status' | 'createdAt' | 'updatedAt'>,
    asDraft: boolean,
    captchaToken?: string
  ): Promise<{ ok: boolean; member?: DsaMember; error?: string }> => {
    try {
      const auth = await getFreshAuthHeaders();
      const res = await fetch(`${API_BASE}/dsas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...auth,
        },
        body: JSON.stringify({ ...data, asDraft, captchaToken }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: body.error || 'Failed to save DSA record.' };
      }
      setDsas((prev) => [body, ...prev]);
      return { ok: true, member: body };
    } catch {
      return { ok: false, error: 'Cannot connect to backend server.' };
    }
  };

  const updateStatus = async (id: string, status: DsaStatus, remarks?: string) => {
    try {
      const auth = await getFreshAuthHeaders();
      const res = await fetch(`${API_BASE}/dsas/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...auth,
        },
        body: JSON.stringify({ status, remarks }),
      });
      if (!res.ok) return;
      const updated: DsaMember = await res.json();
      setDsas((prev) => prev.map((item) => (item.id === id ? updated : item)));
    } catch {
      setApiError('Failed to update DSA status.');
    }
  };

  const markPanVerified = async (id: string, verified: boolean) => {
    try {
      const auth = await getFreshAuthHeaders();
      const res = await fetch(`${API_BASE}/dsas/${id}/verify-pan`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...auth,
        },
        body: JSON.stringify({ verified }),
      });
      if (!res.ok) return;
      const updated: DsaMember = await res.json();
      setDsas((prev) => prev.map((item) => (item.id === id ? updated : item)));
    } catch {
      setApiError('Failed to update PAN verification status.');
    }
  };

  const uploadDocument = async (
    file: File,
    docType: 'PAN' | 'CHEQUE' | 'OTHER'
  ): Promise<{ ok: boolean; id?: string; fileName?: string; error?: string }> => {
    if (file.size > 3.5 * 1024 * 1024) {
      return { ok: false, error: 'File must be under 3.5 MB.' };
    }
    try {
      const auth = await getFreshAuthHeaders();
      const formData = new FormData();
      formData.append('file', file);
      formData.append('docType', docType);
      const res = await fetch(`${API_BASE}/documents/upload`, {
        method: 'POST',
        headers: auth,
        body: formData,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: body.error || 'Document upload failed.' };
      }
      return { ok: true, id: body.id, fileName: body.fileName };
    } catch {
      return { ok: false, error: 'Cannot connect to backend for document upload.' };
    }
  };

  const getDocumentUrl = (docId: string) => `${API_BASE}/documents/${docId}`;

  const openDocument = async (docId: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const auth = await getFreshAuthHeaders();
      const res = await fetch(`${API_BASE}/documents/${docId}/signed-url`, {
        method: 'POST',
        headers: auth,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.token) {
        return { ok: false, error: body.error || 'Could not authorize document view.' };
      }
      window.open(
        `${API_BASE}/documents/${docId}?token=${encodeURIComponent(body.token)}`,
        '_blank',
        'noopener,noreferrer'
      );
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to open document.' };
    }
  };

  const createLead = async (data: {
    dsaId?: string;
    loanType: LoanType;
    loanAmount: number;
    customerName: string;
    customerMobile: string;
    city: string;
    notes?: string;
  }): Promise<{ ok: boolean; lead?: DsaLead; error?: string }> => {
    try {
      const auth = await getFreshAuthHeaders();
      const res = await fetch(`${API_BASE}/leads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...auth,
        },
        body: JSON.stringify(data),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: body.error || 'Failed to submit lead.' };
      }
      setLeads((prev) => [body, ...prev]);
      refreshDsas();
      return { ok: true, lead: body };
    } catch {
      return { ok: false, error: 'Cannot connect to backend server.' };
    }
  };

  const updateLeadStatus = async (id: string, status: LeadStatus) => {
    try {
      const auth = await getFreshAuthHeaders();
      const res = await fetch(`${API_BASE}/leads/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...auth,
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) return;
      const updated: DsaLead = await res.json();
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
    } catch {
      setApiError('Failed to update lead status.');
    }
  };

  const verifyAadhaarXml = async (file: File, shareCode: string) => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('shareCode', shareCode);
      const res = await fetch(`${API_BASE}/kyc/verify-aadhaar-xml`, {
        method: 'POST',
        body: formData,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: body.error || 'Failed to verify UIDAI Offline XML.' };
      }
      return { ok: true, data: body };
    } catch {
      return { ok: false, error: 'Cannot reach backend server for Aadhaar XML verification.' };
    }
  };

  return (
    <PortalContext.Provider
      value={{
        hydrated,
        loadingDsas,
        apiError,
        user,
        role,
        login,
        loginWithGoogle,
        signup,
        resetPassword,
        logout,
        dsas,
        leads,
        refreshDsas,
        refreshLeads,
        createLead,
        updateLeadStatus,
        saveDsa,
        verifyCaptcha,
        updateStatus,
        markPanVerified,
        uploadDocument,
        getDocumentUrl,
        openDocument,
        verifyAadhaarXml,
      }}
    >
      {children}
    </PortalContext.Provider>
  );
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}
