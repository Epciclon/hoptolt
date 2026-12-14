import { createClient } from '@/utils/supabase/client';
import api from '@/lib/api';
import type { Profile, RegisterDto, LoginDto, SyncProfileResponse, LoginResponse } from '../types/auth.types';
import { translateAuthError } from '../utils/auth-errors';

export const authService = {

  async register(payload: RegisterDto): Promise<Profile> {
    const supabase = createClient();

    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        data: {
          username: payload.username,
          fullName: payload.fullName,
        },
      },
    });

    if (error) throw new Error(translateAuthError(error));
    if (!data.user) throw new Error('No se pudo crear el usuario en Supabase.');

    const { data: syncData } = await api.post<SyncProfileResponse>('/auth/sync-profile', {
      id: data.user.id,
      email: payload.email,
      fullName: payload.fullName,
      username: payload.username,
    });

    return syncData.user;
  },

  async login(payload: LoginDto): Promise<void> {
    const supabase = createClient();

    const { data: loginData } = await api.post<LoginResponse>('/auth/login', {
      identifier: payload.identifier,
      password: payload.password,
    });

    if (!loginData?.session?.access_token || !loginData?.session?.refresh_token) {
      throw new Error('No se pudo iniciar sesión.');
    }

    const { data, error } = await supabase.auth.setSession({
      access_token: loginData.session.access_token,
      refresh_token: loginData.session.refresh_token,
    });

    if (error) {
      throw new Error(translateAuthError(error));
    }

    if (!data.session) throw new Error('No se pudo iniciar sesión.');

    const authUser = data.user || loginData.user;
    if (authUser?.id && authUser?.email) {
      try {
        await api.post('/auth/sync-profile', {
          id: authUser.id,
          email: authUser.email,
          fullName: authUser.user_metadata?.fullName || '',
          username: authUser.user_metadata?.username || authUser.email.split('@')[0],
        });
      } catch (syncError: unknown) {
        console.warn('Sincronización de perfil no requerida (posiblemente creada por trigger):', syncError instanceof Error ? syncError.message : String(syncError));
      }
    }
  },

  async logout(): Promise<void> {
    const supabase = createClient();
    await supabase.auth.signOut();
  },

  async getMe(): Promise<Profile> {
    const { data } = await api.get<{ success: boolean; user: Profile }>('/auth/me');
    return data.user;
  },

  async setActiveGalpon(galponId: number | null): Promise<Profile> {
    const { data } = await api.patch<{ success: boolean; user: Profile }>('/auth/active-galpon', { galponId });
    return data.user;
  },

  async getSession() {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    return session;
  },

  async updateProfile(fullName: string, username: string): Promise<Profile> {
    const supabase = createClient();
    const { error: supabaseError } = await supabase.auth.updateUser({
      data: { fullName, username },
    });
    if (supabaseError) throw new Error(translateAuthError(supabaseError));

    const { data } = await api.put<{ success: boolean; user: Profile }>('/auth/profile', {
      fullName,
      username,
    });
    return data.user;
  },

  async updatePassword(currentPassword: string, newPassword: string): Promise<void> {
    const supabase = createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.email) throw new Error('Usuario no autenticado.');

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });
    if (signInError) {
      throw new Error('La contraseña actual es incorrecta.');
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (updateError) throw new Error(translateAuthError(updateError));
  },

  async deleteAccount(currentPassword: string): Promise<void> {
    await api.post('/auth/profile/delete', { currentPassword });
    const supabase = createClient();
    await supabase.auth.signOut();
  },

  async requestPasswordReset(identifier: string): Promise<void> {
    const supabase = createClient();

    let email = identifier.trim();
    if (!email.includes('@')) {
      const { data: resolveData } = await api.get<{ success: boolean; email: string }>(
        `/auth/resolve-email?identifier=${encodeURIComponent(identifier)}`
      );
      email = resolveData.email;
    }

    const redirectTo = typeof window !== 'undefined'
      ? `${window.location.origin}/reset-password`
      : undefined;

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    if (error) {
      throw new Error(translateAuthError(error));
    }
  },

  async resetPassword(newPassword: string): Promise<void> {
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      throw new Error(translateAuthError(error));
    }
  },
};
