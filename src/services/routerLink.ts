import type { User } from 'firebase/auth';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { db, firebaseAppConfig } from '../firebase';
import { apiUrl } from './apiClient';
import type { MikroTikRouter } from '../types/mukleinifi';

export interface RouterLinkStatus {
  linked: boolean;
  linkedAt: string | null;
}

function createRouterToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
}

export async function createRouterSetupCommand(
  user: User | null,
  router: MikroTikRouter,
): Promise<string> {
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified account before creating a secure MikroTik setup link.');
  }

  const tenantSnapshot = await getDoc(doc(db, 'tenants', router.tenantId));
  const tenantOwnerUid = tenantSnapshot.data()?.ownerUid;
  if (!tenantSnapshot.exists() || typeof tenantOwnerUid !== 'string') {
    throw new Error('The router tenant is not available in Firestore. Sync the tenant workspace and try again.');
  }

  const tokenRef = doc(db, 'tenants', router.tenantId, 'routerLinkTokens', router.id);
  const tokenSnapshot = await getDoc(tokenRef);
  const existing = tokenSnapshot.exists() ? tokenSnapshot.data() : null;
  const token = existing?.active === true && typeof existing.token === 'string'
    ? existing.token
    : createRouterToken();
  const now = serverTimestamp();
  const tokenData = {
    routerId: router.id,
    tenantId: router.tenantId,
    ownerUid: tenantOwnerUid,
    token,
    active: true,
    updatedAt: now,
  };

  if (tokenSnapshot.exists()) {
    await setDoc(tokenRef, tokenData, { merge: true });
  } else {
    await setDoc(tokenRef, { ...tokenData, createdAt: now });
  }

  const baseTarget = apiUrl('/api/v1/routers/bootstrap.rsc');
  const installerUrl = baseTarget.startsWith('http')
    ? new URL(baseTarget)
    : new URL(baseTarget, window.location.origin);
  installerUrl.searchParams.set('routerId', router.id);
  installerUrl.searchParams.set('tenantId', router.tenantId);
  installerUrl.searchParams.set('ownerUid', tenantOwnerUid);
  installerUrl.searchParams.set('token', token);
  installerUrl.searchParams.set('projectId', firebaseAppConfig.projectId);
  installerUrl.searchParams.set('databaseId', firebaseAppConfig.firestoreDatabaseId);

  return `/tool fetch url="${installerUrl.toString()}" dst-path="mukleinifi-link.rsc" check-certificate=yes; /import file-name="mukleinifi-link.rsc"; /file remove [find where name="mukleinifi-link.rsc"]`;
}

export async function getRouterLinkStatus(user: User | null, tenantId: string, routerId: string): Promise<RouterLinkStatus> {
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified account to check MikroTik link status.');
  }

  const snapshot = await getDoc(doc(db, 'tenants', tenantId, 'routerLinks', routerId));
  if (!snapshot.exists()) return { linked: false, linkedAt: null };

  const data = snapshot.data();
  const linkedAt = data.linkedAt instanceof Timestamp ? data.linkedAt.toDate().toISOString() : null;
  return { linked: data.linked === true, linkedAt };
}

export async function revokeRouterSetupLink(user: User | null, tenantId: string, routerId: string): Promise<void> {
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified account to revoke a MikroTik link.');
  }

  await updateDoc(doc(db, 'tenants', tenantId, 'routerLinkTokens', routerId), {
    active: false,
    updatedAt: serverTimestamp(),
  });
  await deleteDoc(doc(db, 'tenants', tenantId, 'routerLinks', routerId));
}
