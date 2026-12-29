const EventEmitter = require('events');
const { apiLimiter, authLimiter, registerLimiter, resendVerificationLimiter, helmetConfig, inputSanitizer } = require('../../../src/common/middlewares/security.middleware');

describe('security middlewares', () => {
  describe('rate limiters', () => {
    const createRunLimiter = (mockApp) => (limiter, extraReq, responseStatus = 200) => new Promise((resolve) => {
      const emitter = new EventEmitter();
      const res = {
        statusCode: responseStatus,
        setHeader: jest.fn(),
        getHeader: jest.fn(),
        on: emitter.on.bind(emitter),
        once: emitter.once.bind(emitter),
        off: emitter.off.bind(emitter),
        removeListener: emitter.removeListener.bind(emitter),
        emit: emitter.emit.bind(emitter),
        status: jest.fn(function status(code) {
          this.statusCode = code;
          return this;
        }),
        json: jest.fn((body) => {
          emitter.emit('finish');
          resolve({ outcome: 'blocked', statusCode: res.statusCode, body });
        }),
        send: jest.fn((body) => {
          emitter.emit('finish');
          resolve({ outcome: 'blocked', statusCode: res.statusCode, body });
        })
      };
      const reqObj = { app: mockApp, headers: {}, ...extraReq };
      limiter(reqObj, res, () => {
        emitter.emit('finish');
        resolve({ outcome: 'next', statusCode: res.statusCode, authRateLimit: reqObj.authRateLimit });
      });
    });

    it('exposes apiLimiter, authLimiter, registerLimiter, and resendVerificationLimiter as middleware functions', () => {
      expect(typeof apiLimiter).toBe('function');
      expect(typeof authLimiter).toBe('function');
      expect(typeof registerLimiter).toBe('function');
      expect(typeof resendVerificationLimiter).toBe('function');
    });

    it('handles OPTIONS preflight, Bearer JWT, malformed JWT, and IP fallback without crashing', async () => {
      const payload = Buffer.from(JSON.stringify({ sub: 'user-uuid-123' })).toString('base64');
      const mockApp = { get: jest.fn().mockReturnValue(1) };
      const runLimiter = createRunLimiter(mockApp);

      const r1 = await runLimiter(apiLimiter, { method: 'OPTIONS' });
      const r2 = await runLimiter(apiLimiter, { method: 'GET', headers: { authorization: `Bearer h.${payload}.s` }, ip: '1.1.1.1' });
      const r3 = await runLimiter(apiLimiter, { method: 'GET', headers: { authorization: 'Bearer bad.jwt' }, socket: { remoteAddress: '2.2.2.2' } });
      const r4 = await runLimiter(authLimiter, { method: 'POST', query: { identifier: 'TestUser' }, ip: '1.1.1.1' });
      const r5 = await runLimiter(registerLimiter, { method: 'POST', body: { email: 'test@example.com' }, ip: '1.1.1.1' });

      expect(r1.outcome).toBe('next');
      expect(r2.outcome).toBe('next');
      expect(r3.outcome).toBe('next');
      expect(r4.outcome).toBe('next');
      expect(r5.outcome).toBe('next');
    });

    it('blocks authLimiter on the 6th failed attempt with x-forwarded-for even when req.ip varies', async () => {
      const mockApp = { get: jest.fn().mockReturnValue(1) };
      const runLimiter = createRunLimiter(mockApp);

      for (let i = 0; i < 5; i += 1) {
        const res = await runLimiter(
          authLimiter,
          {
            method: 'POST',
            body: { identifier: 'victim@example.com' },
            headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' },
            ip: `10.0.0.${i + 1}`
          },
          401
        );
        expect(res.outcome).toBe('next');
        expect(res.authRateLimit).toEqual(expect.objectContaining({ used: i + 1, limit: 5 }));
      }

      const sixth = await runLimiter(
        authLimiter,
        {
          method: 'POST',
          body: { identifier: 'VICTIM@EXAMPLE.COM' },
          headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.99' },
          ip: '10.0.0.99'
        },
        401
      );

      expect(sixth.outcome).toBe('blocked');
      expect(sixth.statusCode).toBe(429);
      expect(sixth.body.message).toContain('15 minutos');

      const otherAccount = await runLimiter(
        authLimiter,
        {
          method: 'POST',
          body: { identifier: 'other@example.com' },
          headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.99' },
          ip: '10.0.0.99'
        },
        401
      );
      expect(otherAccount.outcome).toBe('next');
    });

    it('does not count successful authLimiter responses toward the 5-attempt limit', async () => {
      const mockApp = { get: jest.fn().mockReturnValue(1) };
      const runLimiter = createRunLimiter(mockApp);

      for (let i = 0; i < 7; i += 1) {
        const res = await runLimiter(
          authLimiter,
          {
            method: 'POST',
            body: { identifier: 'happy@example.com' },
            headers: { 'x-forwarded-for': '203.0.113.20' },
            ip: '203.0.113.20'
          },
          200
        );
        expect(res.outcome).toBe('next');
        expect(res.authRateLimit).toEqual(expect.objectContaining({ used: 1, limit: 5 }));
      }
    });
  });

  describe('helmetConfig', () => {
    it('should be a function', () => {
      expect(typeof helmetConfig).toBe('function');
    });

    it('should be defined', () => {
      expect(helmetConfig).toBeDefined();
    });
  });

  describe('inputSanitizer', () => {
    let mockReq;
    let mockRes;
    let mockNext;

    beforeEach(() => {
      mockReq = { body: {}, query: {}, params: {} };
      mockRes = {};
      mockNext = jest.fn();
    });

    it('should remove <script> tags from string values while preserving surrounding text', () => {
      mockReq.body = { name: '<script>alert("xss")</script>John' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.body.name).toBe('John');
      expect(mockNext).toHaveBeenCalled();
    });

    it('should remove script tags with content inside', () => {
      mockReq.body = { content: 'Hello <script>evil code</script>World' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.body.content).toBe('Hello World');
    });

    it('should remove javascript: protocol but keep the rest of the string', () => {
      mockReq.query = { url: 'javascript:alert(1)' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.query.url).toBe('alert(1)');
    });

    it('should remove javascript: protocol case-insensitively', () => {
      mockReq.query = { url: 'JavaScript:alert(1)' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.query.url).toBe('alert(1)');
    });

    it('should remove on*= event handlers', () => {
      mockReq.body = { text: 'onclick=alert(1)' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.body.text).toBe('alert(1)');
    });

    it('should remove various event handlers', () => {
      mockReq.body = { html: 'onload=evil()' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.body.html).toBe('evil()');
    });

    it('should completely remove content inside script tags from body', () => {
      mockReq.body = { name: '<script>attack</script>' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.body.name).toBe('');
    });

    it('should sanitize req.query values', () => {
      mockReq.query = { search: '<script>hack</script>query' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.query.search).toBe('query');
    });

    it('should sanitize req.params values', () => {
      mockReq.params = { id: '<script>exploit</script>123' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.params.id).toBe('123');
    });

    it('should skip __proto__ key', () => {
      const malicious = { __proto__: { admin: true } };
      malicious.name = 'test';
      mockReq.body = malicious;

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.body.name).toBe('test');
    });

    it('should skip constructor key', () => {
      mockReq.body = { constructor: 'should be skipped', name: 'valid' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.body.name).toBe('valid');
    });

    it('should skip prototype key', () => {
      mockReq.body = { prototype: 'should be skipped', name: 'valid' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.body.name).toBe('valid');
    });

    it('should handle non-string values without modification', () => {
      mockReq.body = {
        num: 123,
        bool: true,
        arr: [1, 2, 3],
        obj: { nested: 'value' },
        nil: null
      };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.body.num).toBe(123);
      expect(mockReq.body.bool).toBe(true);
      expect(mockReq.body.arr).toEqual([1, 2, 3]);
      expect(mockReq.body.obj).toEqual({ nested: 'value' });
      expect(mockReq.body.nil).toBeNull();
    });

    it('should handle null body without throwing', () => {
      mockReq.body = null;

      expect(() => inputSanitizer(mockReq, mockRes, mockNext)).not.toThrow();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should handle undefined body without throwing', () => {
      mockReq.body = undefined;

      expect(() => inputSanitizer(mockReq, mockRes, mockNext)).not.toThrow();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should handle null query without throwing', () => {
      mockReq.query = null;

      expect(() => inputSanitizer(mockReq, mockRes, mockNext)).not.toThrow();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should handle null params without throwing', () => {
      mockReq.params = null;

      expect(() => inputSanitizer(mockReq, mockRes, mockNext)).not.toThrow();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should handle empty body gracefully', () => {
      mockReq.body = {};

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should trim string values after sanitization', () => {
      mockReq.body = { name: '  <script>attack</script>  ' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.body.name).toBe('');
    });

    it('should combine multiple sanitizations on one string', () => {
      mockReq.body = {
        payload: '<script>document.location="javascript:evil"</script> onclick=hack()'
      };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.body.payload).not.toContain('<script>');
      expect(mockReq.body.payload).not.toContain('javascript:');
      expect(mockReq.body.payload).not.toContain('onclick=');
    });

    it('should call next() after sanitization', () => {
      mockReq.body = { name: '<script>x</script>test' };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it('should not modify non-string fields inside sanitizeObject', () => {
      mockReq.body = { count: 42, active: true, tags: ['a', 'b'] };

      inputSanitizer(mockReq, mockRes, mockNext);

      expect(mockReq.body.count).toBe(42);
      expect(mockReq.body.active).toBe(true);
      expect(mockReq.body.tags).toEqual(['a', 'b']);
    });
  });
});
