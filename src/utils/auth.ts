import type { AppUserRole, RoleDefinition } from '../types';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

const PBKDF2_ITERATIONS = 100_000;

async function deriveHashBase64(password: string, saltBytes: Uint8Array): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToBase64(new Uint8Array(derived));
}

export async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const hash = await deriveHashBase64(password, saltBytes);
  return {
    hash,
    salt: bytesToBase64(saltBytes),
  };
}

export async function verifyPassword(
  password: string,
  expectedHash: string,
  saltBase64: string
): Promise<boolean> {
  if (!expectedHash || !saltBase64) return false;
  try {
    const saltBytes = base64ToBytes(saltBase64);
    const derived = await deriveHashBase64(password, saltBytes);
    return constantTimeEqual(derived, expectedHash);
  } catch {
    return false;
  }
}

export function portalRoleForRole(role: RoleDefinition | undefined): AppUserRole {
  if (!role) return 'staff';
  if (role.portalRole) return role.portalRole;
  if (role.id === 'role-admin') return 'admin';
  if (role.id === 'role-student') return 'student';
  return 'staff';
}

export function portalRoleForRoleId(roles: RoleDefinition[], roleId: string): AppUserRole {
  const found = roles.find((r) => r.id === roleId);
  return portalRoleForRole(found);
}
