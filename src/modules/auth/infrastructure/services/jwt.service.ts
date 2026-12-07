import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from 'src/common/constants/role.enum';
import { assertAllowedAdmin } from 'src/config/admin-access';

// Token payloads and result types
export type AuthTokenType =
  | 'access'
  | 'refresh'
  | 'emailVerification'
  | 'passwordReset';

export interface AccessTokenPayload {
  sub?: string;
  email: string;
  iat: number;
  exp: number;
  role?: string;
  tokenType: 'access';
}

export interface RefreshTokenPayload {
  sub?: string;
  iat: number;
  exp: number;
  tokenType: 'refresh';
}

export interface EmailVerificationTokenPayload {
  email: string;
  iat: number;
  exp: number;
  tokenType: 'emailVerification';
}

export interface PasswordResetTokenPayload {
  email: string;
  iat: number;
  exp: number;
  tokenType: 'passwordReset';
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  refreshMaxAgeSeconds: number;
}

export interface UserTokenInfo {
  id: string;
  email: string;
  role?: string | null;
  isEmailVerified?: boolean;
}

export type AuthTokenPayload =
  | AccessTokenPayload
  | RefreshTokenPayload
  | EmailVerificationTokenPayload
  | PasswordResetTokenPayload;

type AuthTokenInput =
  | Omit<AccessTokenPayload, 'iat' | 'exp'>
  | Omit<RefreshTokenPayload, 'iat' | 'exp'>
  | Omit<EmailVerificationTokenPayload, 'iat' | 'exp'>
  | Omit<PasswordResetTokenPayload, 'iat' | 'exp'>;

const REFRESH_TOKEN_TTL = {
  transient: '12h',
  persistent: '7d',
} as const;

@Injectable()
export class TokenService {
  private readonly secret = process.env.JWT_SECRET!;
  private readonly defaultExpiresIn = '1h';
  private readonly jwtService: JwtService;

  constructor() {
    this.jwtService = new JwtService({ secret: this.secret });
  }

  async signToken(
    payload: AuthTokenInput,
    options?: { expiresIn?: string },
  ): Promise<string> {
    const iat = Math.floor(Date.now() / 1000);
    const exp =
      iat + this.parseExpiresIn(options?.expiresIn || this.defaultExpiresIn);
    return await this.jwtService.signAsync({ ...payload, iat, exp });
  }

  async issueEmailVerificationToken(email: string): Promise<string> {
    return await this.signToken(
      { email, tokenType: 'emailVerification' },
      { expiresIn: '24h' },
    );
  }

  async issuePasswordResetToken(email: string): Promise<string> {
    return await this.signToken(
      { email, tokenType: 'passwordReset' },
      { expiresIn: '30m' },
    );
  }

  async issueTokens(
    user: UserTokenInfo,
    options: { rememberMe?: boolean } = {},
  ): Promise<TokenPair> {
    if (user.role === Role.Admin) {
      assertAllowedAdmin(user);
    }

    const refreshExpiresIn = options.rememberMe
      ? REFRESH_TOKEN_TTL.persistent
      : REFRESH_TOKEN_TTL.transient;
    const accessToken = await this.signToken(
      {
        sub: user.id,
        email: user.email,
        role: user.role ?? undefined,
        tokenType: 'access',
      },
      { expiresIn: '15m' },
    );
    const refreshToken = await this.signToken(
      { sub: user.id, tokenType: 'refresh' },
      { expiresIn: refreshExpiresIn },
    );
    return {
      accessToken,
      refreshToken,
      refreshMaxAgeSeconds: this.parseExpiresIn(refreshExpiresIn),
    };
  }

  async verifyToken(token: string): Promise<AuthTokenPayload | null> {
    try {
      const decoded =
        await this.jwtService.verifyAsync<AuthTokenPayload>(token);
      return decoded;
    } catch {
      return null;
    }
  }

  decodeToken(token: string): AuthTokenPayload | null {
    try {
      const decoded = this.jwtService.decode<AuthTokenPayload>(token);
      if (decoded && typeof decoded === 'object') {
        return decoded;
      }
      return null;
    } catch {
      return null;
    }
  }

  // Helper to parse '1h', '15m', etc. to seconds
  private parseExpiresIn(expiresIn: string): number {
    const match = /^(\d+)([smhd])$/.exec(expiresIn);
    if (!match) return 3600; // default 1h
    const value = parseInt(match[1], 10);
    switch (match[2]) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 60 * 60;
      case 'd':
        return value * 60 * 60 * 24;
      default:
        return 3600;
    }
  }
}
