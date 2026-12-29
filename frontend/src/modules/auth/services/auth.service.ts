import { createClient } from '@/utils/supabase/client';
import api from '@/lib/api';
import type { Profile, RegisterDto, LoginDto, SyncProfileResponse, LoginResponse } from '../types/auth.types';
import { translateAuthError } from '../utils/auth-errors';

export const authService = {

  async register(payload: RegisterDto): Promise<Profile> {
    await api.post('/auth/check-availability', {
      email: payload.email.trim().toLowerCase(),
      username: payload.username.trim().toLowerCase(),
    });

    const supabase = createClient();
    const emailRedirectTo = typeof window !== 'undefined'
      ? `${window.location.origin}/login`
      : undefined;

    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        emailRedirectTo,
        data: {
          username: payload.username,
          fullName: payload.fullName,
        },
      },
    });

    if (error) throw new Error(translateAuthError(error));
    if (!data.user) throw new Error('No se pudo crear el usuario en Supabase.');
    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('Ya existe una cuenta registrada con este correo electrónico.');
    }

    const { data: syncData } = await api.post<SyncProfileResponse>('/auth/sync-profile', {
      id: data.user.id,
      email: payload.email,
      fullName: payload.fullName,
      username: payload.username,
    });

    return syncData.user;
  },

  async resolveEmail(identifier: string): Promise<string> {
    const clean = identifier.trim();
    const { data: resolveData } = await api.get<{ success: boolean; email: string }>(
      `/auth/resolve-email?identifier=${encodeURIComponent(clean)}`
    );
    return resolveData.email;
  },

  async resendVerificationEmail(email: string): Promise<string> {
    const { data } = await api.post<{ success: boolean; message?: string; email?: string }>(
      '/auth/resend-verification',
      { email: email.trim().toLowerCase() }
    );
    return data.message || 'Correo de verificación reenviado correctamente.';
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
    const email = await this.resolveEmail(identifier);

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
