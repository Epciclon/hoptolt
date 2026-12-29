require('../../setup');

jest.mock('../../../src/modules/auth/auth.repository');
jest.mock('../../../src/common/middlewares/auth.middleware', () => ({
  supabase: {
    auth: {
      signInWithPassword: jest.fn().mockResolvedValue({ error: null }),
      resend: jest.fn().mockResolvedValue({ error: null }),
    },
  },
  clearCache: jest.fn(),
}));

const authService = require('../../../src/modules/auth/auth.service');
const authRepository = require('../../../src/modules/auth/auth.repository');
const { supabase } = require('../../../src/common/middlewares/auth.middleware');
const { Profile, Galpon, Cage, Rabbit, Incident, FarmMember, Notification, AuditLog } = require('../../../src/domain/models');

describe('AuthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('checkAvailability', () => {
    it('returns available true when email and username are free', async () => {
      authRepository.findByEmail.mockResolvedValue(null);
      authRepository.findByUsername.mockResolvedValue(null);

      await expect(authService.checkAvailability(' Free@Example.com ', ' NewUser ')).resolves.toEqual({ available: true });
      expect(authRepository.findByEmail).toHaveBeenCalledWith('free@example.com');
      expect(authRepository.findByUsername).toHaveBeenCalledWith('newuser');
    });

    it('throws 400 when email is already registered', async () => {
      authRepository.findByEmail.mockResolvedValue({ id: '1', email: 'taken@example.com' });
      await expect(authService.checkAvailability('taken@example.com', 'newuser')).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 400 when username is already taken', async () => {
      authRepository.findByEmail.mockResolvedValue(null);
      authRepository.findByUsername.mockResolvedValue({ id: '2', username: 'takenuser' });
      await expect(authService.checkAvailability('free@example.com', 'takenuser')).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('syncProfile', () => {
    it('creates/upserts profile with valid data', async () => {
      authRepository.findByUsername.mockResolvedValue(null);
      authRepository.upsert.mockResolvedValue({ id: '1', email: 'j@e.com', fullName: 'John', username: 'jdoe' });

      const result = await authService.syncProfile({ id: '1', email: 'J@E.COM', fullName: 'John', username: 'Jdoe' });

      expect(authRepository.upsert).toHaveBeenCalledWith({
        id: '1',
        email: 'j@e.com',
        fullName: 'John',
        username: 'jdoe',
      });
      expect(result.username).toBe('jdoe');
    });

    it('throws 400 when id or email is missing', async () => {
      await expect(authService.syncProfile({ id: '1' })).rejects.toMatchObject({ statusCode: 400 });
      await expect(authService.syncProfile({ email: 'j@e.com' })).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 400 when username is already taken', async () => {
      authRepository.findByUsername.mockResolvedValue({ id: '2', username: 'jdoe' });
      await expect(authService.syncProfile({ id: '1', email: 'j@e.com', username: 'jdoe' })).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 400 when username containing @ matches another user email', async () => {
      authRepository.findByUsername.mockResolvedValue(null);
      authRepository.findByEmail.mockResolvedValue({ id: '2', email: 'other@e.com' });
      await expect(authService.syncProfile({ id: '1', email: 'j@e.com', username: 'other@e.com' })).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('getMe', () => {
    it('returns profile when found', async () => {
      authRepository.findById.mockResolvedValue({ id: '1', email: 'j@e.com' });
      const result = await authService.getMe('1');
      expect(result.id).toBe('1');
    });

    it('throws 404 when profile not found', async () => {
      authRepository.findById.mockResolvedValue(null);
      await expect(authService.getMe('nonexistent')).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('setActiveGalpon', () => {
    it('updates and returns profile', async () => {
      authRepository.updateActiveGalpon.mockResolvedValue({ id: '1', activeGalponId: 5 });
      const result = await authService.setActiveGalpon('1', 5);
      expect(result.activeGalponId).toBe(5);
    });

    it('throws 404 when profile not found', async () => {
      authRepository.updateActiveGalpon.mockResolvedValue(null);
      await expect(authService.setActiveGalpon('1', 5)).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('resolveEmail', () => {
    it('resolves by email', async () => {
      authRepository.findByEmail.mockResolvedValue({ email: 'j@e.com' });
      const result = await authService.resolveEmail('J@E.COM');
      expect(result).toBe('j@e.com');
    });

    it('resolves by username', async () => {
      authRepository.findByUsername.mockResolvedValue({ email: 'j@e.com' });
      const result = await authService.resolveEmail('jdoe');
      expect(result).toBe('j@e.com');
    });

    it('throws 404 when not found by email', async () => {
      authRepository.findByEmail.mockResolvedValue(null);
      authRepository.findByUsername.mockResolvedValue(null);
      await expect(authService.resolveEmail('unknown@e.com')).rejects.toMatchObject({ statusCode: 404 });
    });

    it('resolves by username when identifier contains @ and is not an email', async () => {
      authRepository.findByEmail.mockResolvedValue(null);
      authRepository.findByUsername.mockResolvedValue({ email: 'owner@e.com' });
      const result = await authService.resolveEmail('alias@e.com');
      expect(result).toBe('owner@e.com');
    });

    it('throws 404 when not found by username', async () => {
      authRepository.findByUsername.mockResolvedValue(null);
      await expect(authService.resolveEmail('unknown')).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('resendVerification', () => {
    const originalFrontendUrl = process.env.FRONTEND_URL;

    afterEach(() => {
      if (originalFrontendUrl === undefined) {
        delete process.env.FRONTEND_URL;
      } else {
        process.env.FRONTEND_URL = originalFrontendUrl;
      }
    });

    it('resends signup confirmation email by email address using FRONTEND_URL', async () => {
      process.env.FRONTEND_URL = 'https://hoptolt.vercel.app/';
      authRepository.findByEmail.mockResolvedValue({ email: 'user@example.com' });
      supabase.auth.resend.mockResolvedValue({ error: null });

      const result = await authService.resendVerification(' USER@Example.com ');

      expect(authRepository.findByEmail).toHaveBeenCalledWith('user@example.com');
      expect(supabase.auth.resend).toHaveBeenCalledWith({
        type: 'signup',
        email: 'user@example.com',
        options: { emailRedirectTo: 'https://hoptolt.vercel.app/login' },
      });
      expect(result).toEqual({ email: 'user@example.com' });
    });

    it('resends signup confirmation email by username without FRONTEND_URL', async () => {
      delete process.env.FRONTEND_URL;
      authRepository.findByUsername.mockResolvedValue({ email: 'worker@example.com' });
      supabase.auth.resend.mockResolvedValue({ error: null });

      const result = await authService.resendVerification('WorkerOne');

      expect(authRepository.findByUsername).toHaveBeenCalledWith('workerone');
      expect(supabase.auth.resend).toHaveBeenCalledWith({
        type: 'signup',
        email: 'worker@example.com',
      });
      expect(result).toEqual({ email: 'worker@example.com' });
    });

    it('throws 400 when identifier is missing', async () => {
      await expect(authService.resendVerification('   ')).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 404 when account does not exist', async () => {
      authRepository.findByEmail.mockResolvedValue(null);
      authRepository.findByUsername.mockResolvedValue(null);
      await expect(authService.resendVerification('missing@example.com')).rejects.toMatchObject({ statusCode: 404 });
    });

    it('maps cooldown seconds and rate limit errors to 429', async () => {
      authRepository.findByEmail.mockResolvedValue({ email: 'user@example.com' });
      supabase.auth.resend.mockResolvedValueOnce({ error: { message: 'For security purposes, you can only request this after 42 seconds.' } });
      await expect(authService.resendVerification('user@example.com')).rejects.toMatchObject({
        statusCode: 429,
        message: expect.stringContaining('42 segundos'),
      });

      supabase.auth.resend.mockResolvedValueOnce({ error: { message: 'over_email_send_rate_limit' } });
      await expect(authService.resendVerification('user@example.com')).rejects.toMatchObject({ statusCode: 429 });
    });

    it('maps network errors to 503', async () => {
      authRepository.findByEmail.mockResolvedValue({ email: 'user@example.com' });
      supabase.auth.resend.mockResolvedValueOnce({ error: { message: 'fetch failed' } });
      await expect(authService.resendVerification('user@example.com')).rejects.toMatchObject({ statusCode: 503 });
    });
  });

  describe('login', () => {
    it('logs in directly using email identifier without calling findByUsername', async () => {
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          session: { access_token: 'access-123', refresh_token: 'refresh-123' },
          user: { id: 'u-1', email: 'user@example.com' }
        },
        error: null
      });

      const result = await authService.login(' USER@Example.com ', 'secret123');

      expect(authRepository.findByUsername).not.toHaveBeenCalled();
      expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'user@example.com',
        password: 'secret123'
      });
      expect(result).toEqual({
        session: { access_token: 'access-123', refresh_token: 'refresh-123' },
        user: { id: 'u-1', email: 'user@example.com' }
      });
    });

    it('resolves email when logging in with username', async () => {
      authRepository.findByUsername.mockResolvedValue({ email: 'j@e.com' });
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          session: { access_token: 'access-456', refresh_token: 'refresh-456' },
          user: { id: 'u-2', email: 'j@e.com' }
        },
        error: null
      });

      const result = await authService.login('Jdoe', 'secret123');

      expect(authRepository.findByUsername).toHaveBeenCalledWith('jdoe');
      expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'j@e.com',
        password: 'secret123'
      });
      expect(result.session.access_token).toBe('access-456');
    });

    it('throws 400 when identifier or password is missing', async () => {
      await expect(authService.login('', 'secret123')).rejects.toMatchObject({ statusCode: 400 });
      await expect(authService.login('user@example.com', '')).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 401 when username is not found', async () => {
      authRepository.findByUsername.mockResolvedValue(null);
      await expect(authService.login('missinguser', 'secret123')).rejects.toMatchObject({ statusCode: 401 });
    });

    it('throws 401 when supabase returns invalid login credentials', async () => {
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: { session: null, user: null },
        error: { message: 'Invalid login credentials' }
      });

      await expect(authService.login('user@example.com', 'wrong')).rejects.toMatchObject({ statusCode: 401 });
    });

    it('throws 403 when supabase returns email not confirmed', async () => {
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: { session: null, user: null },
        error: { message: 'Email not confirmed' }
      });

      await expect(authService.login('user@example.com', 'secret123')).rejects.toMatchObject({ statusCode: 403 });
    });

    it('throws 429 when supabase returns rate limit error', async () => {
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: { session: null, user: null },
        error: { message: 'Request rate limit reached' }
      });

      await expect(authService.login('user@example.com', 'secret123')).rejects.toMatchObject({ statusCode: 429 });
    });

    it('throws 401 when supabase returns no session tokens', async () => {
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: { session: null, user: null },
        error: null
      });

      await expect(authService.login('user@example.com', 'secret123')).rejects.toMatchObject({ statusCode: 401 });
    });

    it('includes attempt counter without parentheses when rateLimitInfo is provided on invalid credentials', async () => {
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: { session: null, user: null },
        error: { message: 'Invalid login credentials' }
      });

      await expect(authService.login('user@example.com', 'wrong', { used: 1, limit: 5 })).rejects.toMatchObject({
        statusCode: 401,
        message: 'Credenciales incorrectas. Verifica tu usuario y contraseña. Intento 1 de 5.'
      });
    });

    it('includes attempt counter without parentheses when username is not found', async () => {
      authRepository.findByUsername.mockResolvedValue(null);

      await expect(authService.login('missinguser', 'wrong', { used: 2, limit: 5 })).rejects.toMatchObject({
        statusCode: 401,
        message: 'Credenciales incorrectas. Verifica tu usuario y contraseña. Intento 2 de 5.'
      });
    });

    it('throws 503 when supabase fails with network error', async () => {
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: { session: null, user: null },
        error: { message: 'fetch failed' }
      });

      await expect(authService.login('user@example.com', 'secret123')).rejects.toMatchObject({
        statusCode: 503
      });
    });

    it('retries login using profile email when identifier with @ is a username alias', async () => {
      supabase.auth.signInWithPassword
        .mockResolvedValueOnce({
          data: { session: null, user: null },
          error: { message: 'Invalid login credentials' }
        })
        .mockResolvedValueOnce({
          data: {
            session: { access_token: 'acc-alias', refresh_token: 'ref-alias' },
            user: { id: 'u-alias', email: 'real@example.com' }
          },
          error: null
        });
      authRepository.findByUsername.mockResolvedValue({ id: 'u-alias', email: 'real@example.com' });

      const result = await authService.login('alias@example.com', 'secret123');

      expect(authRepository.findByUsername).toHaveBeenCalledWith('alias@example.com');
      expect(supabase.auth.signInWithPassword).toHaveBeenNthCalledWith(2, {
        email: 'real@example.com',
        password: 'secret123'
      });
      expect(result.session.access_token).toBe('acc-alias');
    });

    it('creates missing profile automatically on successful login', async () => {
      authRepository.findById.mockResolvedValue(null);
      authRepository.upsert.mockResolvedValue({ id: 'u-new', email: 'new@example.com' });
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          session: { access_token: 'acc', refresh_token: 'ref' },
          user: {
            id: 'u-new',
            email: 'new@example.com',
            user_metadata: { fullName: 'New User', username: 'NewUser' }
          }
        },
        error: null
      });

      await authService.login('new@example.com', 'secret123');

      expect(authRepository.upsert).toHaveBeenCalledWith({
        id: 'u-new',
        email: 'new@example.com',
        fullName: 'New User',
        username: 'newuser'
      });
    });
  });

  describe('updateProfile', () => {
    beforeEach(() => {
      authRepository.findByUsername.mockReset();
    });

    it('updates fullName and username', async () => {
      authRepository.findByUsername.mockResolvedValue(null);
      const mockUpdate = jest.fn().mockResolvedValue({ id: '1', fullName: 'New Name', username: 'newname' });
      Profile.findByPk.mockResolvedValue({ id: '1', update: mockUpdate });

      const result = await authService.updateProfile('1', { fullName: 'New Name', username: 'newname' });
      expect(mockUpdate).toHaveBeenCalled();
    });

    it('throws 400 when fields missing', async () => {
      await expect(authService.updateProfile('1', { fullName: '' })).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 400 on duplicate username', async () => {
      authRepository.findByUsername.mockResolvedValue({ id: '2', username: 'taken' });
      await expect(authService.updateProfile('1', { fullName: 'Name', username: 'taken' })).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 404 when profile not found', async () => {
      authRepository.findByUsername.mockResolvedValue(null);
      Profile.findByPk.mockResolvedValue(null);
      await expect(authService.updateProfile('1', { fullName: 'Name', username: 'new' })).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('deleteAccount', () => {
    it('deletes account with valid password', async () => {
      Profile.findByPk.mockResolvedValue({ id: '1', email: 'j@e.com' });
      supabase.auth.signInWithPassword.mockResolvedValue({ error: null });
      Galpon.findAll.mockResolvedValue([]);
      FarmMember.findAll.mockResolvedValue([]);
      Notification.destroy.mockResolvedValue(0);
      AuditLog.destroy.mockResolvedValue(0);

      await expect(authService.deleteAccount('1', 'pass')).resolves.not.toThrow();
    });

    it('cascades owned galpones, soft-deleted rabbits, incidents, and clears activeGalponId', async () => {
      Profile.findByPk.mockResolvedValue({ id: '1', email: 'j@e.com' });
      supabase.auth.signInWithPassword.mockResolvedValue({ error: null });
      Galpon.findAll.mockResolvedValue([{ id: 10 }]);
      Cage.findAll.mockResolvedValue([{ id: 20 }]);
      Rabbit.findAll.mockResolvedValue([{ id: 30 }]);
      FarmMember.findAll.mockResolvedValue([{ id: 40 }]);
      Incident.update = jest.fn().mockResolvedValue([0]);
      Incident.destroy = jest.fn().mockResolvedValue(1);
      Profile.update = jest.fn().mockResolvedValue([1]);

      await authService.deleteAccount('1', 'pass');

      expect(Rabbit.findAll).toHaveBeenCalledWith(expect.objectContaining({ paranoid: false }));
      expect(Rabbit.destroy).toHaveBeenCalledWith(expect.objectContaining({ force: true }));
      expect(Incident.update).toHaveBeenCalledWith({ reviewedBy: null }, expect.any(Object));
      expect(Incident.destroy).toHaveBeenCalled();
      expect(Profile.update).toHaveBeenCalledWith({ activeGalponId: null }, expect.any(Object));
    });

    it('throws 401 on wrong password', async () => {
      Profile.findByPk.mockResolvedValue({ id: '1', email: 'j@e.com' });
      supabase.auth.signInWithPassword.mockResolvedValue({ error: new Error('Invalid') });

      await expect(authService.deleteAccount('1', 'wrong')).rejects.toMatchObject({ statusCode: 401 });
    });
  });
});
