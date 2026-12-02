import dotenv from 'dotenv';
import argon2 from 'argon2';
import { PrismaClient, Role, AccountStatus } from '@prisma/client';

dotenv.config();

const prisma = new PrismaClient();

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizePhone(phone: string): string {
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  return hasPlus ? `+${digits}` : `+${digits}`;
}

async function seedAdmin() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Development admin seed must NEVER be run in production.');
  }

  const email = process.env.DEV_ADMIN_EMAIL?.trim();
  const password = process.env.DEV_ADMIN_PASSWORD;
  const phone = process.env.DEV_ADMIN_PHONE?.trim() || '+15550000001';

  if (!email || !password) {
    console.log(
      '[seed] Skipping admin seed: set DEV_ADMIN_EMAIL and DEV_ADMIN_PASSWORD in .env to create a development-only admin user.'
    );
    return;
  }

  if (password.length < 12) {
    throw new Error('DEV_ADMIN_PASSWORD must be at least 12 characters long.');
  }

  const normalizedEmail = normalizeEmail(email);
  const normalizedPhone = normalizePhone(phone);

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  const existing = await prisma.user.findUnique({
    where: { normalizedEmail },
  });

  if (existing) {
    console.log(`[seed] Development admin already exists (${normalizedEmail}).`);
    return;
  }

  await prisma.user.create({
    data: {
      fullName: 'MediSmart System Administrator',
      email,
      normalizedEmail,
      phone,
      normalizedPhone,
      passwordHash,
      role: Role.ADMIN,
      emailVerified: true,
      phoneVerified: true,
      accountStatus: AccountStatus.ACTIVE,
      termsAcceptedAt: new Date(),
    },
  });

  await prisma.auditLog.create({
    data: {
      action: 'DEV_ADMIN_SEEDED',
      metadata: {
        normalizedEmail,
        environment: process.env.NODE_ENV || 'development',
      },
    },
  });

  console.log(`[seed] Development-only ADMIN seeded for ${normalizedEmail}.`);
}

seedAdmin()
  .catch((err) => {
    console.error('[seed] Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
