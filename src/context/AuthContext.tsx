import { unsubscribePush } from '../lib/webPush';
import { canDo } from '../lib/permissions';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';

export type RoleCode = 'super_admin' | 'founder' | 'assistant';

export interface NotificationPrefs {
  chatDevice: boolean;
  chatToast: boolean;
  chatSound: boolean;
  systemDevice: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  chatDevice: true,
  chatToast: true,
  chatSound: true,
  systemDevice: true,
};

interface UserProfile {
  id: string;
  username: string | null;
  fullName: string;
  email: string;
  phone: string | null;
  roleCode: RoleCode;
  preferredTheme: 'dark' | 'light';
  preferredPalette: string | null;
  preferredLanguage: 'ar' | 'en';
  avatarUrl: string | null;
  notificationPrefs: NotificationPrefs;
}

interface TenantMembership {
  tenantId: string;
  isFounder: boolean;
  allowedScreens?: string[] | null;
  allowedClassIds?: string[] | null;
  allowedActions?: string[] | null;
}

interface AuthContextType {
  session: Session | null;
  profile: UserProfile | null;
  tenantMemberships: TenantMembership[];
  reloadMemberships: () => Promise<void>;
  activeTenantId: string | null;
  setActiveTenantId: (id: string) => void;
  allowedScreens: string[] | null;
  allowedClassIds: string[] | null;
  can: (key: string) => boolean;
  viewAs: { tenantId: string; name: string } | null;
  startViewAs: (tenantId: string, name: string) => Promise<string | null>;
  stopViewAs: () => Promise<void>;
  loading: boolean;
  signInWithIdentifier: (identifier: string, password: string) => Promise<{ error: string | null }>;
  signUp: (params: {
    username: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<{ error: string | null; needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ error: string | null }>;
  requestUsernameRecovery: (email: string) => Promise<{ error: string | null }>;
  changePassword: (newPassword: string) => Promise<{ error: string | null }>;
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<{ error: string | null }>;
  updatePreferredTheme: (theme: 'dark' | 'light') => Promise<void>;
  updatePreferredLanguage: (lang: 'ar' | 'en') => Promise<void>;
  updateNotificationPrefs: (prefs: NotificationPrefs) => Promise<void>;
  updateProfileDetails: (details: { fullName?: string; phone?: string }) => Promise<{ error: string | null }>;
  uploadAvatar: (file: File) => Promise<{ error: string | null }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [realProfile, setProfile] = useState<UserProfile | null>(null);
  const [realMemberships, setTenantMemberships] = useState<TenantMembership[]>([]);
  const [realActiveTenantId, setActiveTenantIdState] = useState<string | null>(null);
  const [viewAs, setViewAs] = useState<{ tenantId: string; name: string } | null>(null);
  const effectiveView = viewAs && realProfile?.roleCode === 'super_admin' ? viewAs : null;
  const profile = useMemo(() => (effectiveView && realProfile ? { ...realProfile, roleCode: 'founder' as RoleCode } : realProfile), [realProfile, effectiveView]);
  const tenantMemberships = useMemo(() => (effectiveView ? [{ tenantId: effectiveView.tenantId, isFounder: true }] : realMemberships), [realMemberships, effectiveView]);
  const activeTenantId = effectiveView ? effectiveView.tenantId : realActiveTenantId;
  const allowedScreens = profile?.roleCode === 'assistant' ? tenantMemberships.find((m) => m.tenantId === activeTenantId)?.allowedScreens ?? null : null;
  const allowedClassIds = profile?.roleCode === 'assistant' ? tenantMemberships.find((m) => m.tenantId === activeTenantId)?.allowedClassIds ?? null : null;
  const allowedActions = profile?.roleCode === 'assistant' ? tenantMemberships.find((m) => m.tenantId === activeTenantId)?.allowedActions ?? null : null;
  const can = (key: string) => canDo(profile?.roleCode, allowedActions, key);
  const profileIdRef = React.useRef<string | null>(null);
  const setActiveTenantId = (id: string | null) => {
    setActiveTenantIdState(id);
    try {
      if (id && profileIdRef.current) localStorage.setItem(`nexus_active_tenant_${profileIdRef.current}`, id);
    } catch { /* ignore */ }
  };
  const [loading, setLoading] = useState(true);

  const loadedAuthUidRef = React.useRef<string | null>(null);

  const fetchUserRow = async (authUid: string) => {
    let last: { data: any; error: any } = { data: null, error: null };
    for (let attempt = 0; attempt < 3; attempt++) {
      last = await supabase.from('users').select('*, roles(code)').eq('auth_uid', authUid).maybeSingle();
      if (!last.error) return last;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
    return last;
  };

  const loadProfile = async (currentSession: Session) => {
    const { data: userRow, error } = await fetchUserRow(currentSession.user.id);

    if (error) {
      console.error('Profile load failed, keeping current state:', error.message);
      return;
    }

    if (!userRow && loadedAuthUidRef.current === currentSession.user.id) return;

    if (!userRow) {
      loadedAuthUidRef.current = null;
      setProfile(null);
      setTenantMemberships([]);
      setActiveTenantIdState(null);
      return;
    }

    const roleRow = (userRow as any).roles;
    if ((!roleRow || !roleRow.code) && loadedAuthUidRef.current === currentSession.user.id) return;
    if (!roleRow || !roleRow.code) {
      console.error('User row has no matching role (orphaned role_id):', userRow.id);
      setProfile(null);
      setTenantMemberships([]);
      setActiveTenantIdState(null);
      return;
    }

    profileIdRef.current = userRow.id;
    loadedAuthUidRef.current = currentSession.user.id;
    const nextProfile: UserProfile = {
      id: userRow.id,
      username: userRow.username,
      fullName: userRow.full_name,
      email: userRow.email,
      phone: userRow.phone,
      roleCode: roleRow.code,
      preferredTheme: (userRow.preferred_theme === 'light' ? 'light' : 'dark') as 'dark' | 'light',
      preferredPalette: (userRow as any).preferred_palette || null,
      preferredLanguage: ((userRow as any).preferred_language === 'en' ? 'en' : 'ar') as 'ar' | 'en',
      notificationPrefs: (() => {
        let stored: any = (userRow as any).notification_prefs;
        if (!stored) {
          try {
            stored = JSON.parse(localStorage.getItem(`nexus_notif_${userRow.id}`) || 'null');
          } catch {
            stored = null;
          }
        }
        return { ...DEFAULT_NOTIFICATION_PREFS, ...(stored && typeof stored === 'object' ? stored : {}) };
      })(),
      avatarUrl: userRow.avatar_url || null,
    };

    if (roleRow.code !== 'super_admin') {
      let membershipsRes: any = await supabase
        .from('tenant_users')
        .select('tenant_id, is_founder, allowed_screens, allowed_class_ids, allowed_actions')
        .eq('user_id', userRow.id);
      if (membershipsRes.error) {
        membershipsRes = await supabase.from('tenant_users').select('tenant_id, is_founder, allowed_screens, allowed_class_ids').eq('user_id', userRow.id);
      }
      if (membershipsRes.error) {
        membershipsRes = await supabase.from('tenant_users').select('tenant_id, is_founder, allowed_screens').eq('user_id', userRow.id);
      }
      if (membershipsRes.error) {
        membershipsRes = await supabase.from('tenant_users').select('tenant_id, is_founder').eq('user_id', userRow.id);
      }
      const memberships = membershipsRes.data as any[] | null;

      const list = (memberships || []).map((m) => ({
        tenantId: m.tenant_id,
        isFounder: m.is_founder,
        allowedScreens: Array.isArray(m.allowed_screens) ? (m.allowed_screens as string[]) : null,
        allowedClassIds: Array.isArray(m.allowed_class_ids) ? (m.allowed_class_ids as string[]) : null,
        allowedActions: Array.isArray(m.allowed_actions) ? (m.allowed_actions as string[]) : null,
      }));
      setTenantMemberships(list);
      if (list.length > 0) {
        let saved: string | null = null;
        try { saved = localStorage.getItem(`nexus_active_tenant_${userRow.id}`); } catch { /* ignore */ }
        setActiveTenantIdState((cur) => {
          if (cur && list.some((m) => m.tenantId === cur)) return cur;
          if (saved && list.some((m) => m.tenantId === saved)) return saved;
          return list[0].tenantId;
        });
      }
    }
    setProfile(nextProfile);
  };

  useEffect(() => {
    let active = true;

    const guard = setTimeout(() => {
      if (active) setLoading(false);
    }, 8000);

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        setSession(data.session);
        if (data.session) await loadProfile(data.session);
      })
      .catch((err) => console.error('Session init failed:', err))
      .finally(() => {
        if (active) setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'INITIAL_SESSION') return;
      setSession(newSession);
      if (newSession && (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') && loadedAuthUidRef.current === newSession.user.id) return;
      setTimeout(async () => {
        if (!active) return;
        try {
          if (newSession) {
            await loadProfile(newSession);
          } else {
            loadedAuthUidRef.current = null;
            setProfile(null);
            setTenantMemberships([]);
            setActiveTenantIdState(null);
          }
        } catch (err) {
          console.error('Auth change handling failed:', err);
        }
      }, 0);
    });

    return () => {
      active = false;
      clearTimeout(guard);
      listener.subscription.unsubscribe();
    };
  }, []);

  const signInWithIdentifier = async (identifier: string, password: string) => {
    const trimmed = identifier.trim().toLowerCase();
    let email = trimmed;

    if (trimmed.indexOf('@') === -1) {
      const { data, error } = await supabase.rpc('fn_resolve_email_by_username', {
        p_username: trimmed,
      });
      if (error || !data) return { error: 'Invalid username/email or password.' };
      email = (data as string).toLowerCase();
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? error.message : null };
  };

  const signUp = async (params: { username: string; email: string; phone: string; password: string }) => {
    const usernamePattern = /^[A-Za-z0-9]+$/;
    if (!usernamePattern.test(params.username)) {
      return { error: 'Username must be letters and numbers only, no spaces.', needsEmailConfirmation: false };
    }

    const usernameCheck = await supabase.rpc('fn_is_username_taken', { p_username: params.username });
    if (usernameCheck.data) {
      return { error: 'This username is already taken.', needsEmailConfirmation: false };
    }

    const emailCheck = await supabase.rpc('fn_is_email_taken', { p_email: params.email });
    if (emailCheck.data) {
      return { error: 'This email is already registered. Please sign in instead.', needsEmailConfirmation: false };
    }

    if (params.phone) {
      const phoneCheck = await supabase.rpc('fn_is_phone_taken', { p_phone: params.phone });
      if (phoneCheck.data) {
        return { error: 'This mobile number is already registered.', needsEmailConfirmation: false };
      }
    }

    const { data, error } = await supabase.auth.signUp({
      email: params.email,
      password: params.password,
      options: {
        data: { username: params.username, phone: params.phone },
        emailRedirectTo: window.location.href,
      },
    });

    if (error) {
      const rawMessage = (error.message || '').trim();
      const isUnhelpful = !rawMessage || rawMessage === '{}' || rawMessage.startsWith('{') || rawMessage.length < 4;
      const friendlyMessage = isUnhelpful
        ? 'Something went wrong while creating your account. This usually means the confirmation email could not be sent. Please try again or contact support.'
        : rawMessage;
      return { error: friendlyMessage, needsEmailConfirmation: false };
    }

    return { error: null, needsEmailConfirmation: !data.session };
  };

  const startViewAs = async (tenantId: string, name: string) => {
    const { error } = await supabase.rpc('fn_start_admin_view', { p_tenant_id: tenantId, p_minutes: 120 });
    if (error) return error.message;
    setViewAs({ tenantId, name });
    return null;
  };

  const stopViewAs = async () => {
    const cur = viewAs;
    setViewAs(null);
    if (cur) await supabase.rpc('fn_end_admin_view', { p_tenant_id: cur.tenantId });
  };

  const signOut = async () => {
    if (viewAs) await supabase.rpc('fn_end_admin_view', { p_tenant_id: viewAs.tenantId });
    setViewAs(null);
    await unsubscribePush();
    await supabase.auth.signOut();
  };

  const requestPasswordReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.href,
    });
    return { error: error ? error.message : null };
  };

  const requestUsernameRecovery = async (email: string) => {
    const { error } = await supabase.functions.invoke('recover-username', {
      body: { method: 'email', value: email },
    });
    return { error: error ? error.message : null };
  };

  const changePassword = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return { error: error ? error.message : null };
  };

  const changeOwnPassword = async (currentPassword: string, newPassword: string) => {
    if (!profile) return { error: 'Not signed in' };
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: profile.email,
      password: currentPassword,
    });
    if (verifyError) return { error: 'WRONG_CURRENT_PASSWORD' };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return { error: error ? error.message : null };
  };

  const updatePreferredTheme = async (theme: 'dark' | 'light') => {
    if (!profile) return;
    setProfile({ ...profile, preferredTheme: theme });
    await supabase.from('users').update({ preferred_theme: theme }).eq('id', profile.id);
  };

  const updatePreferredLanguage = async (lang: 'ar' | 'en') => {
    if (!profile) return;
    setProfile({ ...profile, preferredLanguage: lang });
    await supabase.from('users').update({ preferred_language: lang }).eq('id', profile.id);
  };

  const updateNotificationPrefs = async (prefs: NotificationPrefs) => {
    if (!profile) return;
    setProfile({ ...profile, notificationPrefs: prefs });
    try {
      localStorage.setItem(`nexus_notif_${profile.id}`, JSON.stringify(prefs));
    } catch {}
    await supabase.from('users').update({ notification_prefs: prefs }).eq('id', profile.id);
  };

  const updateProfileDetails = async (details: { fullName?: string; phone?: string }) => {
    if (!profile) return { error: 'Not signed in' };
    const payload: Record<string, any> = {};
    if (details.fullName !== undefined) payload.full_name = details.fullName;
    if (details.phone !== undefined) payload.phone = details.phone;

    const { error } = await supabase.from('users').update(payload).eq('id', profile.id);
    if (error) return { error: error.message };

    setProfile({
      ...profile,
      fullName: details.fullName !== undefined ? details.fullName : profile.fullName,
      phone: details.phone !== undefined ? details.phone : profile.phone,
    });
    return { error: null };
  };

  const uploadAvatar = async (file: File) => {
    if (!profile || !session) return { error: 'Not signed in' };
    const ext = file.name.split('.').pop() || 'jpg';
    const path = `${session.user.id}/avatar.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(path, file, { upsert: true, cacheControl: '3600' });

    if (uploadError) return { error: uploadError.message };

    try {
      const { data: existing } = await supabase.storage.from('avatars').list(session.user.id);
      const stale = (existing || []).filter((f) => f.name !== `avatar.${ext}`).map((f) => `${session.user.id}/${f.name}`);
      if (stale.length) await supabase.storage.from('avatars').remove(stale);
    } catch { /* ignore */ }

    const { data: publicUrlData } = supabase.storage.from('avatars').getPublicUrl(path);
    const url = `${publicUrlData.publicUrl}?t=${Date.now()}`;

    const { error: dbError } = await supabase.from('users').update({ avatar_url: url }).eq('id', profile.id);
    if (dbError) return { error: dbError.message };

    setProfile({ ...profile, avatarUrl: url });
    return { error: null };
  };

  const reloadMemberships = async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) await loadProfile(data.session);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        tenantMemberships,
        reloadMemberships,
        activeTenantId,
        setActiveTenantId,
        allowedScreens,
        allowedClassIds,
        can,
        viewAs: effectiveView,
        startViewAs,
        stopViewAs,
        loading,
        signInWithIdentifier,
        signUp,
        signOut,
        requestPasswordReset,
        requestUsernameRecovery,
        changePassword,
        changeOwnPassword,
        updatePreferredTheme,
        updatePreferredLanguage,
        updateNotificationPrefs,
        updateProfileDetails,
        uploadAvatar,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
