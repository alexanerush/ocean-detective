import { describe, it, expect, vi, beforeEach } from 'vitest';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { UniqueConstraintError } from 'sequelize';

const mocks = vi.hoisted(() => {
  process.env.JWT_SECRET =
    'unit-test-only-secret-not-for-production-123456789';

  return {
    create: vi.fn(),
    findOne: vi.fn(),
    findByPk: vi.fn()
  };
});

vi.mock('../../src/db/models', () => ({
  User: mocks
}));

import {
  credentials,
  register,
  login,
  token,
  currentUser,
  cookieOptions
} from '../../src/services/auth';

const valid = {
  email: 'researcher@example.com',
  password: 'StrongPassword123!'
};

function userRow(hash = '') {
  const values: Record<string, unknown> = {
    user_id: 42,
    email: valid.email,
    password_hash: hash
  };

  return {
    get: (key: string) => values[key]
  };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('Credential validation', () => {
  it('accepts valid credentials', () => {
    expect(credentials(valid)).toEqual(valid);
  });

  it('normalizes email without modifying password', () => {
    expect(credentials({
      email: '  RESEARCHER@EXAMPLE.COM  ',
      password: valid.password
    })).toEqual(valid);
  });

  it.each([
    null,
    undefined,
    {},
    { email: 123, password: valid.password },
    { email: valid.email, password: 123 },
    { email: 'invalid-email', password: valid.password },
    { email: valid.email, password: 'short' },
    { email: valid.email, password: 'a'.repeat(129) },
    { email: 'a'.repeat(250) + '@example.com',
      password: valid.password }
  ])('rejects invalid credentials: %j', body => {
    expect(() => credentials(body)).toThrow();
  });

  it.each([12, 128])(
    'accepts password length %i',
    length => {
      expect(credentials({
        email: valid.email,
        password: 'a'.repeat(length)
      }).password).toHaveLength(length);
    }
  );
});

describe('Registration', () => {
  it('stores a real Argon2id hash and returns a safe profile', async () => {
    mocks.create.mockResolvedValue(userRow());

    const result = await register(valid);

    expect(result).toEqual({
      id: '42',
      email: valid.email
    });

    const saved = mocks.create.mock.calls[0][0];

    expect(saved.email).toBe(valid.email);
    expect(saved.password_hash).not.toBe(valid.password);
    expect(saved.password_hash).toMatch(/^\$argon2id\$/);

    expect(
      await argon2.verify(saved.password_hash, valid.password)
    ).toBe(true);

    expect(result).not.toHaveProperty('password_hash');
  });

  it('rejects duplicate email addresses', async () => {
    mocks.create.mockRejectedValue(
      new UniqueConstraintError({ errors: [] })
    );

    await expect(register(valid)).rejects.toMatchObject({
      status: 409,
      code: 'EMAIL_EXISTS'
    });
  });

  it('propagates unexpected database failures', async () => {
    mocks.create.mockRejectedValue(
      new Error('Database unavailable')
    );

    await expect(register(valid)).rejects.toThrow(
      'Database unavailable'
    );
  });

  it('rejects invalid input before database access', async () => {
    await expect(register({})).rejects.toMatchObject({
      status: 400
    });

    expect(mocks.create).not.toHaveBeenCalled();
  });
});

describe('Login', () => {
  it('authenticates using a real Argon2id password hash', async () => {
    const hash = await argon2.hash(valid.password);

    mocks.findOne.mockResolvedValue(userRow(hash));

    await expect(login(valid)).resolves.toEqual({
      id: '42',
      email: valid.email
    });
  });

  it('rejects an unknown user', async () => {
    mocks.findOne.mockResolvedValue(null);

    await expect(login(valid)).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS'
    });
  });

  it('rejects an incorrect password', async () => {
    const hash = await argon2.hash('DifferentPassword123');

    mocks.findOne.mockResolvedValue(userRow(hash));

    await expect(login(valid)).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS'
    });
  });
});

describe('JWT sessions', () => {
  it('creates a signed token with expected claims', () => {
    const decoded = jwt.verify(
      token('42'),
      process.env.JWT_SECRET!,
      {
        algorithms: ['HS256'],
        issuer: 'ocean-detective',
        audience: 'ocean-detective-web'
      }
    ) as jwt.JwtPayload;

    expect(decoded.sub).toBe('42');
    expect(decoded.exp! - decoded.iat!).toBe(3600);
  });

  it('returns the authenticated user', async () => {
    mocks.findByPk.mockResolvedValue(userRow());

    await expect(currentUser(token('42'))).resolves.toEqual({
      id: '42',
      email: valid.email
    });

    expect(mocks.findByPk).toHaveBeenCalledWith('42');
  });

  it.each([undefined, null, 123])(
    'rejects missing or invalid session value: %j',
    async value => {
      await expect(currentUser(value)).rejects.toMatchObject({
        status: 401
      });
    }
  );

  it('rejects malformed tokens', async () => {
    await expect(
      currentUser('invalid-token')
    ).rejects.toMatchObject({ status: 401 });
  });

  it('rejects expired tokens', async () => {
    const expired = jwt.sign(
      {},
      process.env.JWT_SECRET!,
      {
        subject: '42',
        algorithm: 'HS256',
        expiresIn: -1,
        issuer: 'ocean-detective',
        audience: 'ocean-detective-web'
      }
    );

    await expect(currentUser(expired)).rejects.toMatchObject({
      status: 401
    });
  });

  it('rejects tokens signed with another secret', async () => {
    const invalid = jwt.sign(
      {},
      'another-unit-test-secret',
      {
        subject: '42',
        issuer: 'ocean-detective',
        audience: 'ocean-detective-web'
      }
    );

    await expect(currentUser(invalid)).rejects.toMatchObject({
      status: 401
    });
  });

  it('rejects invalid user identifiers', async () => {
    await expect(
      currentUser(token('invalid-id'))
    ).rejects.toMatchObject({ status: 401 });
  });

  it('rejects sessions belonging to deleted users', async () => {
    mocks.findByPk.mockResolvedValue(null);

    await expect(
      currentUser(token('42'))
    ).rejects.toMatchObject({ status: 401 });
  });

  it('configures HTTP-only session cookies', () => {
    expect(cookieOptions.httpOnly).toBe(true);
    expect(cookieOptions.sameSite).toBe('lax');
    expect(cookieOptions.path).toBe('/api');
  });
});
