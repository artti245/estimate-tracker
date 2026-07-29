import { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { DecodedIdToken } from 'firebase-admin/auth';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { eq } from 'drizzle-orm';

export type Role = 'owner' | 'foreman' | 'pending';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: typeof users.$inferSelect;
}

/**
 * Роль первого администратора задаётся через окружение: аккаунт с этим email
 * при первом входе получает роль owner. Всем остальным новым аккаунтам
 * выдаётся 'pending' — вход возможен, но доступа к данным нет,
 * пока владелец не назначит роль явно.
 */
const bootstrapOwnerEmail = process.env.BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();

const resolveInitialRole = (decodedToken: DecodedIdToken): Role => {
  const email = decodedToken.email?.trim().toLowerCase();
  if (bootstrapOwnerEmail && email && email === bootstrapOwnerEmail) {
    return 'owner';
  }
  return 'pending';
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<any> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = decodedToken;

    const dbUsers = await db.select().from(users).where(eq(users.uid, decodedToken.uid));
    if (dbUsers.length > 0) {
      req.dbUser = dbUsers[0];
    } else {
      const newUser = await db.insert(users).values({
        uid: decodedToken.uid,
        username: decodedToken.name || decodedToken.email || 'Unknown',
        role: resolveInitialRole(decodedToken),
        objectIds: [],
      }).returning();
      req.dbUser = newUser[0];
    }

    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

/**
 * Ограничивает доступ к маршруту списком ролей.
 * Применяется после requireAuth: полагается на req.dbUser.
 */
export const requireRole = (...roles: Role[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): any => {
    const role = req.dbUser?.role as Role | undefined;
    if (!role || !roles.includes(role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role' });
    }
    next();
  };
};
