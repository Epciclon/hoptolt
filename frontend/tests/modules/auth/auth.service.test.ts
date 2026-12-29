import { describe, it, expect, vi, beforeEach } from 'vitest';
import api from '@/lib/api';

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('@/utils/supabase/client', () => ({
  createClient: vi.fn(() => ({
    auth: {
      signUp: vi.fn(),
      signInWithPassword: vi.fn(),
      setSession: vi.fn(),
      signOut: vi.fn(),
      getSession: vi.fn(),
      getUser: vi.fn(),
      updateUser: vi.fn(),
    },
  })),
}));

describe('authService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getMe fetches profile from /auth/me', async () => {
    const mockProfile = { id: '1', email: 'test@test.com', username: 'test' };
    vi.mocked(api.get).mockResolvedValue({ data: { success: true, user: mockProfile } });

    const { authService } = await import('@/modules/auth/services/auth.service');
    const result = await authService.getMe();

    expect(api.get).toHaveBeenCalledWith('/auth/me');
    expect(result).toEqual(mockProfile);
  });

  it('setActiveGalpon patches /auth/active-galpon', async () => {
    const mockProfile = { id: '1', activeGalponId: 5 };
    vi.mocked(api.patch).mockResolvedValue({ data: { success: true, user: mockProfile } });

    const { authService } = await import('@/modules/auth/services/auth.service');
    const result = await authService.setActiveGalpon(5);

    expect(api.patch).toHaveBeenCalledWith('/auth/active-galpon', { galponId: 5 });
    expect(result).toEqual(mockProfile);
  });

  it('updateProfile updates user metadata and API', async () => {
    const mockProfile = { id: '1', fullName: 'Updated', username: 'updatedUser' };
    const supabaseModule = await import('@/utils/supabase/client');
    const mockUpdateUser = vi.fn().mockResolvedValue({ error: null });
    vi.mocked(supabaseModule.createClient).mockReturnValue({
      auth: { updateUser: mockUpdateUser, signInWithPassword: vi.fn(), getUser: vi.fn(), signOut: vi.fn(), getSession: vi.fn(), signUp: vi.fn() },
    } as any);
    vi.mocked(api.put).mockResolvedValue({ data: { success: true, user: mockProfile } });

    const { authService } = await import('@/modules/auth/services/auth.service');
    const result = await authService.updateProfile('Updated', 'updatedUser');

    expect(mockUpdateUser).toHaveBeenCalledWith({ data: { fullName: 'Updated', username: 'updatedUser' } });
    expect(api.put).toHaveBeenCalledWith('/auth/profile', { fullName: 'Updated', username: 'updatedUser' });
    expect(result).toEqual(mockProfile);
  });

  it('deleteAccount posts and signs out', async () => {
    const supabaseModule = await import('@/utils/supabase/client');
    const mockSignOut = vi.fn().mockResolvedValue({});
    vi.mocked(supabaseModule.createClient).mockReturnValue({
      auth: { signOut: mockSignOut, signInWithPassword: vi.fn(), getUser: vi.fn(), updateUser: vi.fn(), getSession: vi.fn(), signUp: vi.fn() },
    } as any);
    vi.mocked(api.post).mockResolvedValue({ data: { success: true } });

    const { authService } = await import('@/modules/auth/services/auth.service');
    await authService.deleteAccount('password123');

    expect(api.post).toHaveBeenCalledWith('/auth/profile/delete', { currentPassword: 'password123' });
    expect(mockSignOut).toHaveBeenCalled();
  });

  it('getSession returns session from supabase', async () => {
    const mockSession = { user: { id: '1' }, access_token: 'token' };
    const supabaseModule = await import('@/utils/supabase/client');
    const mockGetSession = vi.fn().mockResolvedValue({ data: { session: mockSession } });
    vi.mocked(supabaseModule.createClient).mockReturnValue({
      auth: { getSession: mockGetSession, signInWithPassword: vi.fn(), signUp: vi.fn(), signOut: vi.fn(), getUser: vi.fn(), updateUser: vi.fn() },
    } as any);

    const { authService } = await import('@/modules/auth/services/auth.service');
    const result = await authService.getSession();

    expect(mockGetSession).toHaveBeenCalled();
    expect(result).toEqual(mockSession);
  });

  it('login posts to /auth/login and sets Supabase session', async () => {
    const supabaseModule = await import('@/utils/supabase/client');
    const mockSetSession = vi.fn().mockResolvedValue({
      data: {
        session: { access_token: 'acc-1', refresh_token: 'ref-1' },
        user: {
          id: 'u-1',
          email: 'user@test.com',
          user_metadata: { fullName: 'Test User', username: 'testuser' },
        },
      },
      error: null,
    });
    vi.mocked(supabaseModule.createClient).mockReturnValue({
      auth: { setSession: mockSetSession, signInWithPassword: vi.fn(), signUp: vi.fn(), signOut: vi.fn(), getSession: vi.fn(), getUser: vi.fn(), updateUser: vi.fn() },
    } as any);
    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        success: true,
        session: { access_token: 'acc-1', refresh_token: 'ref-1' },
        user: { id: 'u-1', email: 'user@test.com' },
      },
    });

    const { authService } = await import('@/modules/auth/services/auth.service');
    await authService.login({ identifier: 'user@test.com', password: 'secret123' });

    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith('/auth/login', {
      identifier: 'user@test.com',
      password: 'secret123',
    });
    expect(mockSetSession).toHaveBeenCalledWith({
      access_token: 'acc-1',
      refresh_token: 'ref-1',
    });
  });

  it('login propagates backend error without calling setSession', async () => {
    const supabaseModule = await import('@/utils/supabase/client');
    const mockSetSession = vi.fn();
    vi.mocked(supabaseModule.createClient).mockReturnValue({
      auth: { setSession: mockSetSession, signInWithPassword: vi.fn(), signUp: vi.fn(), signOut: vi.fn(), getSession: vi.fn(), getUser: vi.fn(), updateUser: vi.fn() },
    } as any);
    vi.mocked(api.post).mockRejectedValueOnce(new Error('Demasiados intentos de acceso para esta cuenta o red. Intente nuevamente en 15 minutos.'));

    const { authService } = await import('@/modules/auth/services/auth.service');
    await expect(authService.login({ identifier: 'user@test.com', password: 'wrong' })).rejects.toThrow('Demasiados intentos');
    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it('login throws translated error when setSession fails', async () => {
    const supabaseModule = await import('@/utils/supabase/client');
    const mockSetSession = vi.fn().mockResolvedValue({
      data: { session: null, user: null },
      error: { message: 'Invalid login credentials' },
    });
    vi.mocked(supabaseModule.createClient).mockReturnValue({
      auth: { setSession: mockSetSession, signInWithPassword: vi.fn(), signUp: vi.fn(), signOut: vi.fn(), getSession: vi.fn(), getUser: vi.fn(), updateUser: vi.fn() },
    } as any);
    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        success: true,
        session: { access_token: 'acc-1', refresh_token: 'ref-1' },
      },
    });

    const { authService } = await import('@/modules/auth/services/auth.service');
    await expect(authService.login({ identifier: 'user@test.com', password: 'secret123' })).rejects.toThrow('Credenciales incorrectas');
  });

  it('resolveEmail queries /auth/resolve-email even when input contains @ so username aliases work', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: { success: true, email: 'real@test.com' } });
    const { authService } = await import('@/modules/auth/services/auth.service');
    const result = await authService.resolveEmail(' alias@test.com ');
    expect(api.get).toHaveBeenCalledWith('/auth/resolve-email?identifier=alias%40test.com');
    expect(result).toBe('real@test.com');
  });

  it('resolveEmail queries /auth/resolve-email when input is a username', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: { success: true, email: 'worker@test.com' } });
    const { authService } = await import('@/modules/auth/services/auth.service');
    const result = await authService.resolveEmail('WorkerOne');
    expect(api.get).toHaveBeenCalledWith('/auth/resolve-email?identifier=WorkerOne');
    expect(result).toBe('worker@test.com');
  });

  it('resendVerificationEmail posts normalized email to /auth/resend-verification', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: { success: true, message: 'Correo de verificación reenviado correctamente.' },
    });
    const { authService } = await import('@/modules/auth/services/auth.service');
    const result = await authService.resendVerificationEmail(' User@Test.com ');
    expect(api.post).toHaveBeenCalledWith('/auth/resend-verification', { email: 'user@test.com' });
    expect(result).toBe('Correo de verificación reenviado correctamente.');
  });

  it('register checks availability before calling supabase signUp', async () => {
    const supabaseModule = await import('@/utils/supabase/client');
    const mockSignUp = vi.fn().mockResolvedValue({
      data: { user: { id: 'u-1', identities: [{}] } },
      error: null,
    });
    vi.mocked(supabaseModule.createClient).mockReturnValue({
      auth: { signUp: mockSignUp, signInWithPassword: vi.fn(), setSession: vi.fn(), signOut: vi.fn(), getSession: vi.fn(), getUser: vi.fn(), updateUser: vi.fn() },
    } as any);
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: { success: true, available: true } })
      .mockResolvedValueOnce({ data: { success: true, user: { id: 'u-1', email: 'new@test.com', username: 'newuser' } } });

    const { authService } = await import('@/modules/auth/services/auth.service');
    await authService.register({
      fullName: 'Juan Pérez',
      username: 'NewUser',
      email: 'New@Test.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
    });

    expect(api.post).toHaveBeenNthCalledWith(1, '/auth/check-availability', {
      email: 'new@test.com',
      username: 'newuser',
    });
    expect(mockSignUp).toHaveBeenCalled();
    expect(api.post).toHaveBeenNthCalledWith(2, '/auth/sync-profile', {
      id: 'u-1',
      email: 'New@Test.com',
      fullName: 'Juan Pérez',
      username: 'NewUser',
    });
  });
});
