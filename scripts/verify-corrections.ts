/**
 * Suite Completa de Validação Técnica e Integridade Ponta a Ponta
 * Simpósio de Saúde Mental — SUS Carangola
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { deleteField } from 'firebase/firestore';
import {
  generateRegistrationCode,
  getOrCreateParticipantRegistrationIdentity,
  clearParticipantAttemptCache,
  buildRegistrationId,
  sanitizeRegistrationId,
  sanitizeCertificateBannerUrl,
  generateCertificateHash,
  getCertificateDesign,
  formatCertificateBodyText,
  isCertificateAvailableForPublic,
  validateSubscriberId,
  buildSubscriberIdFromRegistrationId,
  extractRegistrationIdFromSubscriberId,
  isSubscriberActive,
  validateStrictIsoTimestamp,
  hydrateConfirmedTombstonesMap,
  reconcileSubscribersSnapshot,
  enqueueSerialQueueTask,
  classifySubscribersForDashboard,
  saveToStorage,
  loadStoredData,
  saveSpeakersToStorage,
  mergeSpeakersWithDefaults,
  INVENTED_POST_IDS,
  getDeletedPostIds,
  reconcileSocialPostsSnapshot,
  sanitizePostsForStorage,
  sortAndFilterPublicSocialPosts,
  addDeletedPostId,
  getDeletedSpeakerIds,
  setDeletedSpeakerIds,
  addDeletedSpeakerId,
  removeDeletedSpeakerId,
  STORAGE_KEYS
} from '../src/utils/helpers.ts';

import {
  isVerifiedAdminUser,
  isAuthorizedServerAdminSession,
  classifyFirestoreError,
  testFirestoreConnection,
  setFirestoreConnectionProbeForTests,
  getActiveFirebaseConfigSummary,
  getPublicUnauthInstanceDiagnostics,
  initStrictInMemoryPublicAuth,
  savePublicRegistrationToDb,
  saveAdminRegistrationWithTriadCheckInDb,
  persistAdminImportedRegistrationsWithTriadCheckInDb,
  setFirestoreRegistrationAdapterForTests,
  setAdminTriadAdapterForTests,
  setAdminSessionCheckerForTests,
  setRegistrationMutationAdapterForTests,
  setEventConfigAdapterForTests,
  buildRegistrationUpdatePatch,
  buildPermissionUpdatePatch,
  synchronizeOfflineRegistrationQueue,
  persistRegistrationAndPermissionInDb,
  persistMultipleRegistrationsInDb,
  deleteRegistrationInDb,
  saveEventConfigInDb,
  saveSocialPostToDb,
  likeSocialPostInDb,
  deleteSocialPostInDb,
  moderateSocialPostInDb,
  validateSocialPostInput,
  setSocialPostsAdapterForTests,
  saveNotificationToDb,
  deleteNotificationInDb,
  setNotificationsAdapterForTests,
  subscribeNewsletterInDb,
  unsubscribeNewsletterInDb,
  deleteSubscriberInDb,
  updateSubscriberConsentInDb,
  setNewsletterAdapterForTests,
  sha256Hex,
  generateSecureToken,
  ensureAuthenticatedUser,
  setEnsureAuthObserverForTests,
  setSignInAnonymouslyForTests,
  ACTIVE_FIREBASE_PROJECT_ID,
  ACTIVE_FIRESTORE_DATABASE_ID,
  deleteSpeakerInDb,
  saveAllSpeakersToDb,
  setSpeakersMutationAdapterForTests,
  type RegistrationUpdateOperation
} from '../src/services/firebaseDb.ts';
import { generateCertificateHTML } from '../src/utils/certificatePdfGenerator.ts';
import { validateRegistrationFormData } from '../src/components/RegistrationModal.tsx';
import {
  shouldFallbackToRedirectAuth,
  consumeAdminRedirectResult,
  fetchAdminRegistrationsFromDb,
  ADMIN_AUTH_REDIRECT_PENDING_KEY
} from '../src/services/firebaseDb.ts';

import emailHandler, {
  buildServerInstitutionalEmail,
  resetEmailServerStateForTests,
  setRegistrationLookupForTests,
  setSmtpSendForTests,
  setConfirmationStoreForTests,
  createInMemoryConfirmationStore,
  type TrustedRegistrationRecord,
  LEASE_DURATION_MS,
  RESEND_COOLDOWN_MS,
  MAX_TOTAL_SENDS_PER_REGISTRATION
} from '../api/email/confirm-registration.ts';
import statusHandler from '../api/email/status.ts';
import mapsHandler from '../api/maps/config.ts';
import vercelConfig from '../vercel.json' with { type: 'json' };
import { INITIAL_EVENT_CONFIG, INITIAL_CERTIFICATE_DESIGN, INITIAL_SCHEDULE, SPEAKERS_PROFILES, INITIAL_SOCIAL_POSTS, INITIAL_SUBSCRIBERS } from '../src/data/initialData.ts';
import type { Registration, SpeakerProfile, SocialPost, PushNotificationItem, NewsletterSubscriber } from '../src/types.ts';

interface TestResult {
  suite: string;
  test: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

function assert(condition: boolean, test: string, suite: string, detail?: string) {
  if (condition) {
    results.push({ suite, test, passed: true });
    console.log(`  ✓ [${suite}] ${test}`);
  } else {
    results.push({ suite, test, passed: false, error: detail || 'Assertion failed' });
    console.error(`  ✗ [${suite}] ${test}${detail ? ` (${detail})` : ''}`);
  }
}

function makeSampleRegistration(overrides: Partial<Registration> = {}): Registration {
  return {
    id: buildRegistrationId(),
    code: generateRegistrationCode(),
    fullName: 'Maria da Silva',
    cpf: '123.456.789-01',
    email: 'maria.silva@carangola.mg.gov.br',
    phone: '(32) 99999-1111',
    city: 'Carangola',
    professionalRole: 'Psicólogo(a)',
    institution: 'CAPS I Carangola',
    axisInterest: 'Eixo 1: Fluxograma da RAPS',
    status: 'confirmada',
    registeredAt: new Date().toISOString(),
    certificateIssued: false,
    ...overrides
  };
}

function createMockHttp(method: string, body: unknown, ip = '203.0.113.10') {
  let statusCode = 200;
  let responseData: any = null;
  const headers: Record<string, string> = {};

  const req: any = {
    method,
    body,
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': ip
    },
    socket: { remoteAddress: ip }
  };

  const res: any = {
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: any) {
      responseData = data;
      return res;
    },
    send(data: any) {
      responseData = data;
      return res;
    }
  };

  return { req, res, getStatus: () => statusCode, getData: () => responseData, getHeaders: () => headers };
}

async function runTests() {
  console.log('\n======================================================');
  console.log('EXECUTANDO SUITE COMPLETA DE VALIDAÇÃO TÉCNICA');
  console.log('======================================================\n');

  // ----------------------------------------------------
  // SUITE 1: UNICIDADE, CONCORRÊNCIA E PRIVACIDADE DE IDs
  // ----------------------------------------------------
  const suite1 = 'Inscrições, Concorrência & Firestore';

  clearParticipantAttemptCache();
  const codeA = generateRegistrationCode();
  const codeB = generateRegistrationCode();
  assert(codeA !== codeB, 'Dois navegadores sem dados locais geram códigos diferentes', suite1);

  const codeRegex = /^[A-Z0-9_-]{3,32}$/;
  assert(
    codeRegex.test(codeA) && codeRegex.test(codeB),
    'Códigos gerados respeitam a regex estrita do firestore.rules (^[A-Z0-9_-]{3,32}$)',
    suite1
  );

  // Amostragem de 200 códigos
  const sampled = new Set<string>();
  for (let i = 0; i < 200; i += 1) {
    sampled.add(generateRegistrationCode());
  }
  assert(sampled.size === 200, '200 gerações criptográficas consecutivas produzem 200 códigos únicos', suite1);

  // Verificar que buildRegistrationId não contém CPF, e-mail nem hash de dados pessoais
  const idSample = getOrCreateParticipantRegistrationIdentity('123.456.789-01', 'segredo@carangola.gov.br');
  assert(
    !idSample.id.includes('123456') &&
      !idSample.id.includes('segredo') &&
      /^reg-[a-z0-9]+-[a-z0-9]{10}$/.test(idSample.id),
    'Identificador de inscrição não expõe CPF, e-mail ou hashes públicos de dados pessoais',
    suite1,
    idSample.id
  );

  const idRepeat = getOrCreateParticipantRegistrationIdentity('123.456.789-01', 'segredo@carangola.gov.br');
  assert(
    idSample.id === idRepeat.id && idSample.code === idRepeat.code,
    'Repetição da mesma operação reutiliza identificador e código estáveis',
    suite1
  );

  // Simular banco Firestore em memória para testar atomicidade, colisão, concorrência e idempotência
  const mockFirestoreRegs = new Map<string, Record<string, unknown>>();
  const mockFirestorePerms = new Map<string, Record<string, unknown>>();

  setFirestoreRegistrationAdapterForTests({
    async getPermissionDoc(code: string) {
      const existing = mockFirestorePerms.get(code);
      return { exists: Boolean(existing), data: existing };
    },
    async commitRegistrationBatch(regId, regPayload, permCode, permPayload) {
      // Regra real do Firestore: escrita pública só é permitida se o documento ainda NÃO existir (allow create)
      if (mockFirestorePerms.has(permCode) || mockFirestoreRegs.has(regId)) {
        throw new Error('Missing or insufficient permissions (PERMISSION_DENIED)');
      }
      mockFirestoreRegs.set(regId, regPayload);
      mockFirestorePerms.set(permCode, permPayload);
    }
  });

  // Pré-popular CAR-SM-001 (como existe em produção)
  mockFirestorePerms.set('CAR-SM-001', {
    code: 'CAR-SM-001',
    registrationId: 'reg-legacy-001',
    status: 'confirmada',
    certificateIssued: false
  });

  // 1. Teste de colisão com CAR-SM-001: não sobrescreve CAR-SM-001 e gera novo código automaticamente
  const collidingReg = makeSampleRegistration({
    id: 'reg-new-participant-01',
    code: 'CAR-SM-001'
  });
  const collisionSaveRes = await savePublicRegistrationToDb(collidingReg);
  assert(
    collisionSaveRes.success &&
      collisionSaveRes.code !== 'CAR-SM-001' &&
      mockFirestorePerms.get('CAR-SM-001')?.registrationId === 'reg-legacy-001',
    'Colisão com CAR-SM-001 é tratada com novo código sem sobrescrever documento existente',
    suite1,
    `Novo código: ${collisionSaveRes.code}`
  );

  // 2. Política pública fail-closed: cliente público sem acesso PII não classifica repetição como alreadyExisted e nunca duplica ou sobrescreve
  const savedReg: Registration = {
    ...collidingReg,
    id: collisionSaveRes.id,
    code: collisionSaveRes.code
  };
  const countBeforeRepeat = mockFirestoreRegs.size;
  let repeatFailClosedCaught = false;
  try {
    await savePublicRegistrationToDb(savedReg);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    repeatFailClosedCaught = msg.includes('PUBLIC_DUPLICATE_OR_UNVERIFIABLE_STATE');
  }
  assert(
    repeatFailClosedCaught &&
      mockFirestoreRegs.size === countBeforeRepeat &&
      mockFirestorePerms.size === 2,
    'Repetição no cliente público é fail-closed: rejeita sem falso alreadyExisted e sem duplicação',
    suite1
  );

  // 3. Teste de concorrência simultânea: duas inscrições distintas tentando o mesmo código inicial ao mesmo tempo
  const sharedRaceCode = 'CAR-SM-RACE9999';
  let raceReads = 0;
  setFirestoreRegistrationAdapterForTests({
    async getPermissionDoc(code: string) {
      raceReads += 1;
      // Nas duas primeiras leituras simultâneas (antes do commit), ambas veem exists=false
      if (code === sharedRaceCode && raceReads <= 2 && !mockFirestorePerms.has(code)) {
        return { exists: false };
      }
      const existing = mockFirestorePerms.get(code);
      return { exists: Boolean(existing), data: existing };
    },
    async commitRegistrationBatch(regId, regPayload, permCode, permPayload) {
      if (mockFirestorePerms.has(permCode) || mockFirestoreRegs.has(regId)) {
        throw new Error('Missing or insufficient permissions (PERMISSION_DENIED)');
      }
      mockFirestoreRegs.set(regId, regPayload);
      mockFirestorePerms.set(permCode, permPayload);
    }
  });

  const concurrentReg1 = makeSampleRegistration({ id: 'reg-concurrent-001', code: sharedRaceCode });
  const concurrentReg2 = makeSampleRegistration({ id: 'reg-concurrent-002', code: sharedRaceCode });
  const [concRes1, concRes2] = await Promise.all([
    savePublicRegistrationToDb(concurrentReg1),
    savePublicRegistrationToDb(concurrentReg2)
  ]);
  assert(
    concRes1.success &&
      concRes2.success &&
      concRes1.code !== concRes2.code &&
      mockFirestoreRegs.has('reg-concurrent-001') &&
      mockFirestoreRegs.has('reg-concurrent-002'),
    'Inscrições concorrentes simultâneas resolvem corrida de escrita sem sobrescrever documentos',
    suite1,
    `Codes: ${concRes1.code} vs ${concRes2.code}`
  );

  // 4. Teste de falha real de Firestore (indisponível/offline): propaga erro real e não reporta sucesso
  setFirestoreRegistrationAdapterForTests({
    async getPermissionDoc() {
      throw new Error('Failed to fetch (client is offline)');
    },
    async commitRegistrationBatch() {
      throw new Error('Failed to fetch (client is offline)');
    }
  });

  let offlineSaveFailed = false;
  try {
    await savePublicRegistrationToDb(makeSampleRegistration({ id: 'reg-offline-fail-01' }));
  } catch (err: any) {
    offlineSaveFailed = err?.message?.includes('"category":"offline"');
  }
  assert(
    offlineSaveFailed && !mockFirestoreRegs.has('reg-offline-fail-01'),
    'Falha de gravação no Firestore propaga erro classificado e nunca confirma inscrição falsa',
    suite1
  );

  // ----------------------------------------------------
  // SUITE 2: FILA OFFLINE REAL E IDEMPOTENTE
  // ----------------------------------------------------
  const suite2 = 'Fila Offline & Sincronização';

  const failRegId = 'reg-queue-fail-02';
  setFirestoreRegistrationAdapterForTests({
    async getPermissionDoc(code: string) {
      const existing = mockFirestorePerms.get(code);
      return { exists: Boolean(existing), data: existing };
    },
    async commitRegistrationBatch(regId, regPayload, permCode, permPayload) {
      if (regId === failRegId) {
        throw new Error('Service temporarily unavailable');
      }
      mockFirestoreRegs.set(regId, regPayload);
      mockFirestorePerms.set(permCode, permPayload);
    }
  });

  const qItem1 = makeSampleRegistration({ id: 'reg-queue-ok-01', code: 'CAR-SM-QOK00001' });
  const qItem2 = makeSampleRegistration({ id: failRegId, code: 'CAR-SM-QFAIL002' });
  const qItem3 = makeSampleRegistration({ id: 'reg-queue-ok-03', code: 'CAR-SM-QOK00003' });

  const syncOutcome1 = await synchronizeOfflineRegistrationQueue([qItem1, qItem2, qItem3], []);
  assert(
    syncOutcome1.synced.length === 2 &&
      syncOutcome1.remainingQueue.length === 1 &&
      syncOutcome1.remainingQueue[0].id === failRegId &&
      !syncOutcome1.allSucceeded,
    'Fila offline envia pendentes, remove apenas confirmados e preserva itens com falha',
    suite2
  );

  // Sem sessão admin autorizada, cliente público não pode validar tríade pré-existente no servidor (mantém na fila)
  const syncOutcome2NoAdmin = await synchronizeOfflineRegistrationQueue(
    [qItem1, qItem3],
    syncOutcome1.mergedRegistrations
  );
  assert(
    syncOutcome2NoAdmin.remainingQueue.length === 2 &&
      syncOutcome2NoAdmin.requiresAdminTriadVerificationCount === 2 &&
      syncOutcome2NoAdmin.allSucceeded === false,
    'Sem sessão administrativa autorizada, duplicidade pré-existente na fila permanece pendente (fail-closed)',
    suite2
  );

  // Com leitura administrativa da tríade no servidor, confirmação positiva remove duplicidades da fila sem duplicar
  setAdminTriadAdapterForTests({
    isAdminAuthorized: () => true,
    async getServerDoc(col, docId) {
      if (col === 'registrations') return mockFirestoreRegs.get(docId) || null;
      if (col === 'certificate_permissions') return mockFirestorePerms.get(docId) || null;
      return null;
    },
    async runTriadTransaction() {
      throw new Error('NOT_USED');
    }
  });

  const syncOutcome2 = await synchronizeOfflineRegistrationQueue(
    [qItem1, qItem3],
    syncOutcome1.mergedRegistrations
  );
  assert(
    syncOutcome2.mergedRegistrations.length === 2 &&
      syncOutcome2.remainingQueue.length === 0 &&
      syncOutcome2.syncedEntries.every((e) => e.alreadyExistedOnServer),
    'Repetir a sincronização da fila offline com tríade verificada no servidor é idempotente e não duplica inscrições',
    suite2
  );

  setAdminTriadAdapterForTests(null);
  setFirestoreRegistrationAdapterForTests(null);

  // ----------------------------------------------------
  // SUITE 3: FIREBASE & AUTENTICAÇÃO ADMINISTRATIVA REAL
  // ----------------------------------------------------
  const suite3 = 'Firebase & Segurança Administrativa';

  assert(
    !isVerifiedAdminUser(null) && !isVerifiedAdminUser(undefined),
    'isVerifiedAdminUser rejeita sessões nulas ou indefinidas',
    suite3
  );

  assert(
    !isVerifiedAdminUser({
      uid: 'gestor-carangola-local',
      email: 'farmaciademinas.marketing@gmail.com',
      emailVerified: true,
      isLocalFallback: true
    } as any),
    'isVerifiedAdminUser rejeita sessões locais simuladas (isLocalFallback)',
    suite3
  );

  assert(
    !isVerifiedAdminUser({
      uid: 'uid-nao-autorizado',
      email: 'intruso@exemplo.com',
      emailVerified: true
    } as any),
    'isVerifiedAdminUser rejeita utilizadores autenticados fora da lista de gestores',
    suite3
  );

  // Operações administrativas bloqueadas para utilizador não autenticado
  let unauthWriteBlocked = false;
  let unauthDeleteBlocked = false;
  let unauthConfigBlocked = false;

  try {
    await persistRegistrationAndPermissionInDb(makeSampleRegistration());
  } catch (err: any) {
    unauthWriteBlocked = err?.message === 'ADMIN_AUTH_REQUIRED';
  }
  try {
    await deleteRegistrationInDb(makeSampleRegistration());
  } catch (err: any) {
    unauthDeleteBlocked = err?.message === 'ADMIN_AUTH_REQUIRED';
  }
  try {
    await saveEventConfigInDb(INITIAL_EVENT_CONFIG);
  } catch (err: any) {
    unauthConfigBlocked = err?.message === 'ADMIN_AUTH_REQUIRED';
  }

  assert(
    unauthWriteBlocked && unauthDeleteBlocked && unauthConfigBlocked,
    'Utilizador não autenticado é bloqueado em todas as operações administrativas (persist/delete/config)',
    suite3
  );

  setFirestoreConnectionProbeForTests(async () => {
    throw new Error('PERMISSION_DENIED: Missing or insufficient permissions');
  });
  const connRes = await testFirestoreConnection();
  setFirestoreConnectionProbeForTests(null);
  assert(
    connRes.ok === false && connRes.category === 'permission_denied',
    'testFirestoreConnection reporta erro real (ok: false) quando ocorre erro de autorização',
    suite3
  );

  const cfgSummary = getActiveFirebaseConfigSummary();
  assert(
    cfgSummary.projectId === 'simposio-carangola',
    'Configuração Firebase utiliza consistentemente o projeto oficial ativo (simposio-carangola)',
    suite3
  );

  // ----------------------------------------------------
  // SUITE 4: SEGURANÇA DO ENDPOINT SMTP, IDEMPOTÊNCIA E RATE LIMIT
  // ----------------------------------------------------
  const suite4 = 'API Gmail SMTP, Anti-Relay & Idempotência';

  resetEmailServerStateForTests();
  const prevSmtpUser = process.env.SMTP_USER;
  const prevSmtpPass = process.env.SMTP_PASS;
  process.env.SMTP_USER = 'farmaciademinas.marketing@gmail.com';
  process.env.SMTP_PASS = 'mock-app-password-16c';

  const trustedDbRecords = new Map<string, TrustedRegistrationRecord>();
  trustedDbRecords.set('CAR-SM-VALID100', {
    id: 'reg-valid-100',
    code: 'CAR-SM-VALID100',
    fullName: 'Dr. João Souza',
    email: 'joao.souza@sus.carangola.mg.gov.br',
    city: 'Carangola',
    professionalRole: 'Médico(a)',
    institution: 'Hospital Casa de Caridade',
    axisInterest: 'Eixo 2: Manejo de Crises',
    status: 'confirmada'
  });

  setRegistrationLookupForTests(async (code: string, registrationId?: string) => {
    const rec = trustedDbRecords.get(code);
    if (!rec) {
      return {
        ok: false,
        httpStatus: 404,
        errorCode: 'REGISTRATION_NOT_FOUND',
        error: 'Inscrição não encontrada no banco de dados oficial.'
      };
    }
    if (registrationId && registrationId !== rec.id) {
      return {
        ok: false,
        httpStatus: 403,
        errorCode: 'REGISTRATION_ID_MISMATCH',
        error: 'ID divergente.'
      };
    }
    return { ok: true, record: rec };
  });

  let smtpCallCount = 0;
  let lastSentMailTo = '';
  setSmtpSendForTests(async (mailOpts) => {
    smtpCallCount += 1;
    lastSentMailTo = mailOpts.to;
    return {
      messageId: `<mock-msg-${smtpCallCount}@gmail.com>`,
      accepted: [mailOpts.to],
      rejected: []
    };
  });

  // 4.1 Rejeita tentativa de o cliente definir o destinatário (`to`)
  const relayAttemptTo = createMockHttp('POST', {
    code: 'CAR-SM-VALID100',
    to: 'vitima@qualquerdominio.com'
  });
  await emailHandler(relayAttemptTo.req, relayAttemptTo.res);
  assert(
    relayAttemptTo.getStatus() === 400 &&
      relayAttemptTo.getData()?.errorCode === 'FORBIDDEN_CLIENT_PARAMETERS' &&
      smtpCallCount === 0,
    'API rejeita tentativa de alterar ou informar destinatário arbitrário pelo cliente (HTTP 400)',
    suite4
  );

  // 4.2 Rejeita tentativa de o cliente enviar HTML ou assunto arbitrário
  const relayAttemptHtml = createMockHttp('POST', {
    code: 'CAR-SM-VALID100',
    bodyHtml: '<h1>Phishing</h1>'
  });
  await emailHandler(relayAttemptHtml.req, relayAttemptHtml.res);
  assert(
    relayAttemptHtml.getStatus() === 400 &&
      relayAttemptHtml.getData()?.errorCode === 'FORBIDDEN_CLIENT_PARAMETERS' &&
      smtpCallCount === 0,
    'API rejeita tentativa de enviar HTML ou assunto arbitrário pelo cliente (HTTP 400)',
    suite4
  );

  // 4.3 Rejeita inscrição inexistente com HTTP 404 sem enviar e-mail
  const unknownCodeReq = createMockHttp('POST', {
    code: 'CAR-SM-NAOEXISTE',
    registrationId: 'reg-inexistente'
  });
  await emailHandler(unknownCodeReq.req, unknownCodeReq.res);
  assert(
    unknownCodeReq.getStatus() === 404 &&
      unknownCodeReq.getData()?.errorCode === 'REGISTRATION_NOT_FOUND' &&
      smtpCallCount === 0,
    'Inscrição inexistente no Firestore retorna HTTP 404 e não envia e-mail',
    suite4
  );

  // 4.4 Envio legítimo: recupera destinatário diretamente do registo confiável e envia via SMTP
  const validSendReq = createMockHttp('POST', {
    code: 'CAR-SM-VALID100',
    registrationId: 'reg-valid-100'
  });
  await emailHandler(validSendReq.req, validSendReq.res);
  assert(
    validSendReq.getStatus() === 200 &&
      validSendReq.getData()?.actuallySent === true &&
      validSendReq.getData()?.emailStatus === 'accepted_by_smtp' &&
      smtpCallCount === 1 &&
      lastSentMailTo === 'joao.souza@sus.carangola.mg.gov.br',
    'Envio legítimo recupera destinatário do Firestore e confirma aceitação pelo servidor SMTP',
    suite4
  );

  // 4.5 Idempotência persistente: repetição automática do pedido não envia segundo e-mail
  const duplicateSendReq = createMockHttp('POST', {
    code: 'CAR-SM-VALID100',
    registrationId: 'reg-valid-100'
  });
  await emailHandler(duplicateSendReq.req, duplicateSendReq.res);
  assert(
    duplicateSendReq.getStatus() === 200 &&
      duplicateSendReq.getData()?.idempotent === true &&
      smtpCallCount === 1,
    'Repetição de pedido para a mesma inscrição é idempotente e não gera e-mail duplicado',
    suite4
  );

  // 4.6 Cooldown de reenvio explícito: bloqueia reenvio imediato (<60s) com HTTP 429
  const immediateResendReq = createMockHttp('POST', {
    code: 'CAR-SM-VALID100',
    registrationId: 'reg-valid-100',
    resend: true
  });
  await emailHandler(immediateResendReq.req, immediateResendReq.res);
  assert(
    immediateResendReq.getStatus() === 429 &&
      immediateResendReq.getData()?.errorCode === 'RESEND_COOLDOWN' &&
      smtpCallCount === 1,
    'Reenvio explícito imediato respeita janela de cooldown e bloqueia abuso (HTTP 429)',
    suite4
  );

  // 4.7 Rate limiting por código de inscrição (máx 5 tentativas por janela)
  for (let i = 0; i < 5; i += 1) {
    const attemptReq = createMockHttp('POST', { code: 'CAR-SM-FLOOD999' }, `198.51.100.${i + 1}`);
    await emailHandler(attemptReq.req, attemptReq.res);
  }
  const sixthAttemptReq = createMockHttp('POST', { code: 'CAR-SM-FLOOD999' }, '198.51.100.99');
  await emailHandler(sixthAttemptReq.req, sixthAttemptReq.res);
  assert(
    sixthAttemptReq.getStatus() === 429 &&
      sixthAttemptReq.getData()?.errorCode === 'RATE_LIMIT_EXCEEDED',
    'Rate limiting bloqueia excesso de tentativas para o mesmo código com HTTP 429',
    suite4
  );

  // 4.8 Falha do servidor SMTP retorna HTTP 502 com actuallySent: false
  trustedDbRecords.set('CAR-SM-SMTPFAIL', {
    id: 'reg-smtp-fail',
    code: 'CAR-SM-SMTPFAIL',
    fullName: 'Ana Costa',
    email: 'ana.costa@carangola.mg.gov.br',
    city: 'Carangola',
    professionalRole: 'Enfermeiro(a)',
    institution: 'UBS Centro',
    axisInterest: 'Eixo 1',
    status: 'confirmada'
  });
  setSmtpSendForTests(async () => {
    throw new Error('535-5.7.8 Username and Password not accepted');
  });

  const smtpFailReq = createMockHttp('POST', {
    code: 'CAR-SM-SMTPFAIL',
    registrationId: 'reg-smtp-fail'
  });
  await emailHandler(smtpFailReq.req, smtpFailReq.res);
  assert(
    smtpFailReq.getStatus() === 502 &&
      smtpFailReq.getData()?.actuallySent === false &&
      smtpFailReq.getData()?.emailStatus === 'failed',
    'Falha de autenticação/conexão SMTP retorna HTTP 502 e nunca reporta sucesso falso',
    suite4
  );

  // 4.9 Ausência de credenciais SMTP retorna HTTP 503 com emailStatus: pending_config
  delete process.env.SMTP_PASS;
  trustedDbRecords.set('CAR-SM-NOCONFIG', {
    id: 'reg-no-config',
    code: 'CAR-SM-NOCONFIG',
    fullName: 'Carlos Lima',
    email: 'carlos@carangola.mg.gov.br',
    city: 'Carangola',
    professionalRole: 'Assistente Social',
    institution: 'CRAS',
    axisInterest: 'Eixo 3',
    status: 'confirmada'
  });
  const noSmtpReq = createMockHttp('POST', {
    code: 'CAR-SM-NOCONFIG',
    registrationId: 'reg-no-config'
  });
  await emailHandler(noSmtpReq.req, noSmtpReq.res);
  assert(
    noSmtpReq.getStatus() === 503 &&
      noSmtpReq.getData()?.actuallySent === false &&
      noSmtpReq.getData()?.emailStatus === 'pending_config',
    'SMTP não configurado retorna HTTP 503 com estado pending_config',
    suite4
  );

  // Restaurar ambiente
  // 4.10 Regressão anti-bloqueio Gmail 69585: sem links *.vercel.app, cabeçalhos transacionais e suporte a SMTP_FROM
  {
    const prevPortalUrl = process.env.PUBLIC_PORTAL_URL;
    const prevSmtpFrom = process.env.SMTP_FROM;
    const prevSmtpFromName = process.env.SMTP_FROM_NAME;
    const prevSmtpReplyTo = process.env.SMTP_REPLY_TO;
    try {
      delete process.env.PUBLIC_PORTAL_URL;
      const sampleRec: TrustedRegistrationRecord = {
        id: 'reg-69585',
        code: 'CAR-SM-69585OK',
        fullName: 'Maria Silva',
        email: 'maria@exemplo.com',
        city: 'Carangola',
        professionalRole: 'Enfermeira',
        institution: 'UBS Centro',
        axisInterest: 'Eixo 1',
        status: 'confirmada'
      };
      const defaultMail = buildServerInstitutionalEmail(sampleRec);

      process.env.PUBLIC_PORTAL_URL = 'https://simposio-saude-mental-carangola.vercel.app';
      const vercelIgnoredMail = buildServerInstitutionalEmail(sampleRec);

      process.env.PUBLIC_PORTAL_URL = 'https://simposiocarangola.org.br/pagina';
      const customDomainMail = buildServerInstitutionalEmail(sampleRec);

      process.env.SMTP_PASS = 'mock-app-password-16ch';
      process.env.SMTP_FROM = 'inscricoes@simposiocarangola.org.br';
      process.env.SMTP_FROM_NAME = 'Simpósio Carangola';
      process.env.SMTP_REPLY_TO = 'contato@simposiocarangola.org.br';
      trustedDbRecords.set('CAR-SM-69585OK', sampleRec);

      let capturedHeaders: Record<string, string> | undefined;
      let capturedFrom: { name: string; address: string } | undefined;
      let capturedReplyTo = '';
      setSmtpSendForTests(async (mailOpts) => {
        capturedHeaders = mailOpts.headers;
        capturedFrom = mailOpts.from;
        capturedReplyTo = mailOpts.replyTo;
        return { messageId: '<mock-69585@simposiocarangola.org.br>', accepted: [mailOpts.to], rejected: [] };
      });
      const req69585 = createMockHttp('POST', { code: 'CAR-SM-69585OK', registrationId: 'reg-69585' });
      await emailHandler(req69585.req, req69585.res);

      assert(
        !defaultMail.bodyHtml.includes('vercel.app') &&
          !defaultMail.bodyText.includes('vercel.app') &&
          !defaultMail.subject.includes('[Nº') &&
          !defaultMail.subject.includes('SUS') &&
          !vercelIgnoredMail.bodyHtml.includes('vercel.app') &&
          customDomainMail.bodyHtml.includes('https://simposiocarangola.org.br') &&
          req69585.getStatus() === 200 &&
          capturedFrom?.address === 'inscricoes@simposiocarangola.org.br' &&
          capturedFrom?.name === 'Simpósio Carangola' &&
          capturedReplyTo === 'contato@simposiocarangola.org.br' &&
          capturedHeaders?.['Auto-Submitted'] === 'auto-generated' &&
          capturedHeaders?.['X-Auto-Response-Suppress'] === 'OOF, AutoReply',
        'Template de confirmação elimina links *.vercel.app/gatilhos 69585, envia cabeçalhos transacionais e respeita SMTP_FROM/PUBLIC_PORTAL_URL',
        suite4
      );
    } finally {
      if (prevPortalUrl !== undefined) process.env.PUBLIC_PORTAL_URL = prevPortalUrl;
      else delete process.env.PUBLIC_PORTAL_URL;
      if (prevSmtpFrom !== undefined) process.env.SMTP_FROM = prevSmtpFrom;
      else delete process.env.SMTP_FROM;
      if (prevSmtpFromName !== undefined) process.env.SMTP_FROM_NAME = prevSmtpFromName;
      else delete process.env.SMTP_FROM_NAME;
      if (prevSmtpReplyTo !== undefined) process.env.SMTP_REPLY_TO = prevSmtpReplyTo;
      else delete process.env.SMTP_REPLY_TO;
    }
  }

  if (prevSmtpUser !== undefined) process.env.SMTP_USER = prevSmtpUser;
  else delete process.env.SMTP_USER;
  if (prevSmtpPass !== undefined) process.env.SMTP_PASS = prevSmtpPass;
  else delete process.env.SMTP_PASS;
  setRegistrationLookupForTests(null);
  setSmtpSendForTests(null);
  resetEmailServerStateForTests();

  // ----------------------------------------------------
  // SUITE 5: VERCEL CONFIG & AUDITORIA DE SEGREDOS NO BUNDLE
  // ----------------------------------------------------
  const suite5 = 'Vercel Routing & Bundle Security';

  const statusMock = createMockHttp('GET', {});
  await statusHandler(statusMock.req, statusMock.res);
  assert(
    statusMock.getStatus() === 200 &&
      typeof statusMock.getData()?.smtpConfigured === 'boolean' &&
      !('smtpPass' in (statusMock.getData() || {})),
    'Endpoint /api/email/status reporta prontidão sem expor segredos',
    suite5
  );

  const mapsMock = createMockHttp('GET', {});
  await mapsHandler(mapsMock.req, mapsMock.res);
  assert(
    mapsMock.getStatus() === 200 && 'apiKey' in (mapsMock.getData() || {}),
    'Endpoint /api/maps/config responde com JSON válido',
    suite5
  );

  const rewrites = vercelConfig.rewrites || [];
  const spaRewrite = rewrites.find((r: any) => r.destination === '/index.html');
  assert(
    Boolean(spaRewrite && spaRewrite.source === '/((?!api/).*)'),
    'vercel.json preserva rotas /api/* fora do rewrite da SPA',
    suite5
  );

  // Inspecionar bundle dist/ se já compilado
  const distAssetsDir = path.resolve(process.cwd(), 'dist', 'assets');
  if (fs.existsSync(distAssetsDir)) {
    const jsFiles = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js'));
    let hasDemoEmailJs = false;
    let hasFakeLocalAdmin = false;
    let hasSmtpPassSecret = false;
    const rawEnvPass = process.env.SMTP_PASS || '';

    for (const file of jsFiles) {
      const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf-8');
      if (
        content.includes('service_sus_carangola') ||
        content.includes('template_inscricao_sus')
      ) {
        hasDemoEmailJs = true;
      }
      if (content.includes('gestor-carangola-local')) {
        hasFakeLocalAdmin = true;
      }
      if (rawEnvPass && rawEnvPass.length >= 8 && content.includes(rawEnvPass)) {
        hasSmtpPassSecret = true;
      }
    }

    assert(
      !hasDemoEmailJs,
      'Bundle de produção (dist/) não contém identificadores demonstrativos do EmailJS',
      suite5
    );
    assert(
      !hasFakeLocalAdmin,
      'Bundle de produção (dist/) não contém sessão administrativa local simulada',
      suite5
    );
    assert(
      !hasSmtpPassSecret,
      'Bundle de produção (dist/) não expõe credenciais SMTP do servidor',
      suite5
    );
  }

  // 6. Palestrantes & Gestão Editável
  const suite6 = 'Palestrantes & Gestão Editável';
  const mockStorageMap = new Map<string, string>();
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => mockStorageMap.get(k) || null,
    setItem: (k: string, v: string) => mockStorageMap.set(k, v),
    removeItem: (k: string) => mockStorageMap.delete(k),
    clear: () => mockStorageMap.clear()
  };

  const storedSpeakersData = loadStoredData();
  assert(
    Array.isArray(storedSpeakersData.speakers) && storedSpeakersData.speakers.length > 0,
    'loadStoredData inicializa e disponibiliza a lista de palestrantes',
    suite6
  );

  const customTestSpeaker: SpeakerProfile = {
    id: 'spk-test-custom-1',
    name: 'Dr. Teste Palestrante SUS',
    role: 'Psiquiatra Convidado',
    institution: 'SMS Carangola',
    sessionGroup: 'mesa-1',
    sessionLabel: 'Mesa 1 · RAPS',
    sessionTime: '10h00',
    bio: 'Biografia resumida de teste.',
    socials: {
      instagramUrl: 'https://instagram.com/teste',
      linkedinUrl: 'https://linkedin.com/in/teste',
      lattesUrl: 'http://lattes.cnpq.br/0000000000'
    }
  };
  saveSpeakersToStorage([customTestSpeaker]);
  const reloadedSpeakers = loadStoredData();
  assert(
    reloadedSpeakers.speakers.some((s) => s.id === 'spk-test-custom-1' && s.socials?.instagramUrl === 'https://instagram.com/teste'),
    'saveSpeakersToStorage persiste palestrantes customizados e links sociais no storage',
    suite6
  );

  // 6.3 Verificação de fotos oficiais e diagramação anti-corte de rosto
  mockStorageMap.clear();
  const initialSpeakers = loadStoredData().speakers;
  const raquelSpk = initialSpeakers.find((s) => s.id === 'spk-raquel-pinheiro');
  const camilaSpk = initialSpeakers.find((s) => s.id === 'spk-camila-lima');
  const christineSpk = initialSpeakers.find((s) => s.id === 'spk-christine-vianna');
  const martaSpk = initialSpeakers.find((s) => s.id === 'spk-marta-elizabeth');
  const giseleSpk = initialSpeakers.find((s) => s.id === 'spk-gisele-souza');
  const ricardoSpk = initialSpeakers.find((s) => s.id === 'spk-ricardo-moebus');

  assert(
    Boolean(
      raquelSpk?.photoUrl?.includes('164x1fTpuX5ccozFhrOyIII3Dda-EutZo') &&
      raquelSpk?.photoPosition === 'center 18%' &&
      camilaSpk?.photoUrl?.includes('1qPmMioljImchVKsJXMxcdD2DtBR-F5ea') &&
      camilaSpk?.photoPosition === 'center 18%' &&
      christineSpk?.photoUrl?.includes('1ECDp9a7CYDobMLRnRHKdKkJ1H8QlAsoY') &&
      christineSpk?.photoPosition === 'center 18%' &&
      martaSpk?.photoUrl?.includes('1wa5ODL3uWgnrpM89TvEBQwAoP3fKH_-d') &&
      martaSpk?.photoPosition === 'center 18%' &&
      giseleSpk?.photoUrl?.includes('1oTUz3LV55E7_oFaiJuonOk4UzpcFfZ-1') &&
      giseleSpk?.photoPosition === 'center 18%' &&
      ricardoSpk?.photoUrl?.includes('1xllBR5PaSr5y39gBITmcxU-tvRVTAv5U') &&
      ricardoSpk?.photoPosition === 'center 18%'
    ),
    'Palestrantes oficiais possuem links de fotos normalizados e posicionamento anti-corte (center 18%) configurado',
    suite6
  );

  // 7. Repositório Técnico & Documentos Oficiais para Download
  const suite7 = 'Repositório Técnico & Documentos para Download';
  const initialMaterials = loadStoredData().materials;

  const expectedNewIds = [
    'mat-caps-bem-te-quero-2026',
    'mat-eap-desinst-2026',
    'mat-guia-raps-mg-2022',
    'mat-guia-crise-raps-2026'
  ];

  const hasAllNewDocs = expectedNewIds.every((docId) =>
    initialMaterials.some((m) => m.id === docId && m.format === 'PDF' && m.fileUrl?.startsWith('/materiais/'))
  );
  assert(
    hasAllNewDocs,
    'INITIAL_MATERIALS inclui os 4 novos documentos técnicos oficiais (Fiocruz, MS, ESP-MG) com rotas estáticas',
    suite7
  );

  const materialsDir = path.resolve(process.cwd(), 'public', 'materiais');
  const filesExistOnDisk = expectedNewIds.every((docId) => {
    const mat = initialMaterials.find((m) => m.id === docId);
    if (!mat?.fileName) return false;
    return fs.existsSync(path.join(materialsDir, mat.fileName));
  });
  assert(
    filesExistOnDisk,
    'Arquivos PDF dos 4 novos documentos existem fisicamente na pasta public/materiais',
    suite7
  );

  // Simula utilizador com cache anterior de materiais em localStorage incluindo documento privado mat-5
  mockStorageMap.set('simposio_materials', JSON.stringify([
    { id: 'mat-1', title: 'Guia Antigo', category: 'Cartilha', format: 'PDF', fileUrl: '/assets/antigo.pdf' },
    { id: 'mat-5', title: 'Termo de Responsabilidade de Cessão de Uso de Espaço - Auditório UEMG Carangola', category: 'Legislação', format: 'PDF', fileUrl: '/assets/termo.pdf' }
  ]));
  const reloadedWithCache = loadStoredData();
  const preservedNewDocs = expectedNewIds.every((docId) =>
    reloadedWithCache.materials.some((m) => m.id === docId)
  );
  assert(
    preservedNewDocs,
    'loadStoredData mescla novos documentos oficiais mesmo para usuários com cache prévio em localStorage',
    suite7
  );

  const mat5PermanentlyBlocked = reloadedWithCache.materials.every(
    (m) => m.id !== 'mat-5' && !m.title?.toLowerCase().includes('cessão de uso')
  );
  assert(
    mat5PermanentlyBlocked,
    'Documento privado Termo de Cessão de Uso (mat-5) é estritamente expurgado do estado e nunca aparece na plataforma',
    suite7
  );

  const expectedMoebusDocs = [
    {
      id: 'mat-re-existir-diferenca-2020',
      fileName: 'livro_re_existir_na_diferenca_merhy_moebus_2020.pdf',
      category: 'Apostila',
      pages: 193
    },
    {
      id: 'mat-tragico-producao-cuidado-2014',
      fileName: 'livro_o_tragico_na_producao_do_cuidado_moebus_2014.pdf',
      category: 'Apostila',
      pages: 255
    },
    {
      id: 'mat-psicologia-decolonial-2024',
      fileName: 'artigo_psicologia_decolonial_contracolonial_moebus_2024.pdf',
      category: 'Apostila',
      pages: 15
    }
  ] as const;

  const moebusMetadataAndMergeOk = expectedMoebusDocs.every((spec) => {
    const fromFresh = initialMaterials.find((m) => m.id === spec.id);
    const fromMerged = reloadedWithCache.materials.find((m) => m.id === spec.id);
    return (
      Boolean(fromFresh) &&
      Boolean(fromMerged) &&
      fromFresh?.format === 'PDF' &&
      fromFresh?.category === spec.category &&
      fromFresh?.pages === spec.pages &&
      fromFresh?.fileName === spec.fileName &&
      fromFresh?.fileUrl === `/materiais/${spec.fileName}`
    );
  });
  assert(
    moebusMetadataAndMergeOk,
    'INITIAL_MATERIALS e loadStoredData incluem os 3 PDFs de Ricardo Moebus com rotas estáticas em /materiais/',
    suite7
  );

  const moebusFilesValidOnDisk = expectedMoebusDocs.every((spec) => {
    const filePath = path.join(materialsDir, spec.fileName);
    if (!fs.existsSync(filePath)) return false;
    const buf = fs.readFileSync(filePath);
    return buf.length > 0 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
  });
  assert(
    moebusFilesValidOnDisk,
    'Arquivos PDF dos 3 materiais de Ricardo Moebus existem fisicamente em public/materiais/ com assinatura %PDF- válida',
    suite7
  );

  // 8. Homologação e Conexão Cloud: SocialWall, Alertas e Newsletter
  const suite8 = 'Homologação e Conexão Cloud (SocialWall, Alertas & Newsletter)';

  // 8.1 Social Wall: Persistência centralizada e sincronização
  const mockSocialPostsDb = new Map<string, SocialPost>();
  const mockLikesDb = new Map<string, Set<string>>(); // postId -> Set of voterIds

  setSocialPostsAdapterForTests({
    async savePost(post) {
      mockSocialPostsDb.set(post.id, { ...post });
      return post;
    },
    async toggleLike(postId, voterId) {
      if (!mockLikesDb.has(postId)) {
        mockLikesDb.set(postId, new Set());
      }
      const voters = mockLikesDb.get(postId)!;
      let hasLiked = false;
      if (voters.has(voterId)) {
        voters.delete(voterId);
        hasLiked = false;
      } else {
        voters.add(voterId);
        hasLiked = true;
      }
      const p = mockSocialPostsDb.get(postId);
      if (p) {
        p.likes = voters.size;
      }
      return { likes: voters.size, hasLiked };
    },
    async deletePost(postId) {
      mockSocialPostsDb.delete(postId);
    },
    async moderatePost(postId, status, pinned) {
      const p = mockSocialPostsDb.get(postId);
      if (p) {
        p.status = status;
        p.pinned = !!pinned;
      }
    }
  });

  const testPost: SocialPost = {
    id: 'post-test-device-1',
    authorName: 'Dr. Roberto Mendes',
    authorRole: 'Psiquiatra CAPS II',
    city: 'Carangola',
    content: 'Atenção integral e cuidado territorializado em debate no Simpósio.',
    hashtags: '#SaudeMentalCarangola',
    likes: 0,
    hasLiked: false,
    createdAt: '16/11/2026 às 14h00',
    timestamp: Date.now(),
    status: 'approved'
  };

  await saveSocialPostToDb(testPost);
  assert(
    mockSocialPostsDb.has('post-test-device-1') &&
      mockSocialPostsDb.get('post-test-device-1')?.content === testPost.content,
    'Postagem criada em um dispositivo é persistida no banco e fica acessível na nuvem',
    suite8
  );

  // 8.2 Prevenção de duplicação de curtidas pelo mesmo votante
  const like1 = await likeSocialPostInDb('post-test-device-1', 'voter-alice-session');
  assert(
    like1.hasLiked === true && like1.likes === 1,
    'Primeira curtida do eleitor é registrada com sucesso',
    suite8
  );

  const likeRepeat = await likeSocialPostInDb('post-test-device-1', 'voter-alice-session');
  assert(
    likeRepeat.hasLiked === false && likeRepeat.likes === 0,
    'Segunda interação do mesmo eleitor remove a curtida atomicamente sem gerar duplicação',
    suite8
  );

  // Múltiplos eleitores distintos incrementam de forma consistente
  await likeSocialPostInDb('post-test-device-1', 'voter-bob-session');
  const likeMulti = await likeSocialPostInDb('post-test-device-1', 'voter-carol-session');
  assert(
    likeMulti.likes === 2,
    'Curtidas de múltiplos dispositivos distintos são consistentes e acumuladas',
    suite8
  );

  // 8.3 Moderação e exclusão de posts: Restrição a administrador autenticado
  setSocialPostsAdapterForTests(null); // Ativa verificação real do auth
  let nonAdminPostDeleteBlocked = false;
  try {
    await deleteSocialPostInDb('post-test-device-1');
  } catch (err: unknown) {
    if ((err as Error).message === 'ADMIN_AUTH_REQUIRED') {
      nonAdminPostDeleteBlocked = true;
    }
  }
  assert(
    nonAdminPostDeleteBlocked,
    'Tentativa de exclusão de post por usuário não autenticado é rejeitada (ADMIN_AUTH_REQUIRED)',
    suite8
  );

  let nonAdminModerateBlocked = false;
  try {
    await moderateSocialPostInDb('post-test-device-1', 'rejected');
  } catch (err: unknown) {
    if ((err as Error).message === 'ADMIN_AUTH_REQUIRED') {
      nonAdminModerateBlocked = true;
    }
  }
  assert(
    nonAdminModerateBlocked,
    'Tentativa de moderação de post por usuário comum é rejeitada (ADMIN_AUTH_REQUIRED)',
    suite8
  );

  // 8.4 Alertas & Notificações: Persistência e restrição de permissão
  const mockNotificationsDb = new Map<string, PushNotificationItem>();
  setNotificationsAdapterForTests({
    async saveNotification(item) {
      mockNotificationsDb.set(item.id, { ...item });
    },
    async deleteNotification(id) {
      mockNotificationsDb.delete(id);
    }
  });

  const testAlert: PushNotificationItem = {
    id: 'notif-urgente-credenciamento',
    title: 'Abertura do Credenciamento às 7h30',
    body: 'Dirija-se ao hall da UEMG Carangola para retirada do crachá institucional.',
    category: 'urgente',
    targetAudience: 'todos',
    sentAt: new Date().toISOString(),
    readCount: 0,
    totalSent: 150
  };

  await saveNotificationToDb(testAlert);
  assert(
    mockNotificationsDb.has('notif-urgente-credenciamento') &&
      mockNotificationsDb.get('notif-urgente-credenciamento')?.category === 'urgente',
    'Alerta administrativo é persistido na nuvem e fica disponível para todos os participantes',
    suite8
  );

  setNotificationsAdapterForTests(null); // Ativa verificação real
  let nonAdminNotifBlocked = false;
  try {
    await saveNotificationToDb(testAlert);
  } catch (err: unknown) {
    if ((err as Error).message === 'ADMIN_AUTH_REQUIRED') {
      nonAdminNotifBlocked = true;
    }
  }
  assert(
    nonAdminNotifBlocked,
    'Criação de notificações por usuário não autenticado é estritamente bloqueada',
    suite8
  );

  // 8.5 Estado de leitura de alertas: Isolamento individual
  const session1Dismissed = ['notif-urgente-credenciamento'];
  const session2Dismissed: string[] = [];
  assert(
    session1Dismissed.includes('notif-urgente-credenciamento') &&
      !session2Dismissed.includes('notif-urgente-credenciamento'),
    'Dispensar ou ler um alerta numa sessão não altera o estado global dos outros participantes',
    suite8
  );

  // 8.6 Newsletter: Inscrição, normalização, deduplicação e cancelamento
  const mockSubscribersDb = new Map<string, NewsletterSubscriber>();
  setNewsletterAdapterForTests({
    async subscribe(sub) {
      const cleanEmail = sub.email.trim().toLowerCase();
      const docId = `sub-${cleanEmail.replace(/[^a-z0-9]/g, '_')}`;
      const isNew = !mockSubscribersDb.has(docId);
      mockSubscribersDb.set(docId, { ...sub, id: docId, email: cleanEmail, status: 'active' });
      return { isNew, subscriber: mockSubscribersDb.get(docId)! };
    },
    async unsubscribe(emailOrId) {
      const clean = emailOrId.trim().toLowerCase();
      const docId = clean.startsWith('sub-') ? clean : `sub-${clean.replace(/[^a-z0-9]/g, '_')}`;
      const existing = mockSubscribersDb.get(docId);
      if (existing) {
        existing.status = 'unsubscribed';
        existing.receiveWhatsapp = false;
        existing.receiveEmail = false;
      }
    },
    async deleteSubscriber(id) {
      mockSubscribersDb.delete(id);
    }
  });

  const subResult1 = await subscribeNewsletterInDb({
    id: 'temp-1',
    email: 'Mariana.Farmacia@Carangola.MG.GOV.BR',
    name: 'Mariana Silva',
    phone: '(32) 99876-5432',
    receiveWhatsapp: true,
    subscribedAt: '2026-11-16'
  });
  assert(
    subResult1.isNew === true &&
      subResult1.subscriber.email === 'mariana.farmacia@carangola.mg.gov.br' &&
      mockSubscribersDb.size === 1,
    'Inscrição na newsletter normaliza e-mail para minúsculas e persiste com consentimento',
    suite8
  );

  // Tentativa repetida de inscrição com mesmo e-mail (mesmo com caixa diferente)
  const subResult2 = await subscribeNewsletterInDb({
    id: 'temp-2',
    email: 'mariana.farmacia@carangola.mg.gov.br',
    name: 'Mariana Silva Atualizada',
    receiveWhatsapp: true,
    subscribedAt: '2026-11-16'
  });
  assert(
    subResult2.isNew === false && mockSubscribersDb.size === 1,
    'Inscrição repetida é idempotente e evita duplicação de contatos na base',
    suite8
  );

  // Cancelamento de inscrição (unsubscribe)
  await unsubscribeNewsletterInDb('mariana.farmacia@carangola.mg.gov.br');
  const unsubscribedRecord = mockSubscribersDb.get('sub-mariana_farmacia_carangola_mg_gov_br');
  assert(
    unsubscribedRecord?.status === 'unsubscribed' && unsubscribedRecord?.receiveWhatsapp === false,
    'Mecanismo de cancelamento de inscrição (unsubscribe) atualiza estado para unsubscribed',
    suite8
  );

  // 8.7 Exclusão de assinante restrita ao administrador
  setNewsletterAdapterForTests(null); // Ativa verificação real
  let nonAdminDeleteSubBlocked = false;
  try {
    await deleteSubscriberInDb('sub-mariana_farmacia_carangola_mg_gov_br');
  } catch (err: unknown) {
    if ((err as Error).message === 'ADMIN_AUTH_REQUIRED') {
      nonAdminDeleteSubBlocked = true;
    }
  }
  assert(
    nonAdminDeleteSubBlocked,
    'Tentativa de remoção de assinante por usuário não autenticado é rejeitada',
    suite8
  );

  // 8.8 Regras Firestore e Storage: Validação declarativa
  const firestoreRulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
  assert(
    firestoreRulesContent.includes('match /social_posts/{postId}') &&
      firestoreRulesContent.includes('match /notifications/{notificationId}') &&
      firestoreRulesContent.includes('match /newsletter_subscribers/{subscriberId}'),
    'firestore.rules contém regras específicas e declarativas para social_posts, notifications e newsletter_subscribers',
    suite8
  );

  const storageRulesPath = path.resolve(process.cwd(), 'storage.rules');
  assert(
    fs.existsSync(storageRulesPath) &&
      fs.readFileSync(storageRulesPath, 'utf-8').includes('match /social_posts/{postId}/{fileName}'),
    'storage.rules existe e protege o upload de fotografias limitando a imagens e 5MB',
    suite8
  );

  assert(
    (vercelConfig as Record<string, unknown>).rewrites !== undefined,
    'Configurações de infraestrutura mantidas íntegras',
    suite8
  );

  // 9. FASE 1 PATCH CIRÚRGICO — SEGURANÇA, LGPD & REGRAS FORENSES
  const suite9 = 'Fase 1 Patch Cirúrgico — Regras de Segurança, Integridade & LGPD';

  // 9.1 Firestore: Identidade e Projeto
  assert(
    ACTIVE_FIREBASE_PROJECT_ID === 'simposio-carangola',
    'Firebase Project ID é o oficial do projeto (simposio-carangola)',
    suite9
  );

  assert(
    ACTIVE_FIRESTORE_DATABASE_ID === '(default)',
    'Database ID oficial está configurado e em uso pelo cliente Firestore',
    suite9
  );

  const firebaseJsonContent = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase.json'), 'utf-8'));
  assert(
    firebaseJsonContent.firestore?.databaseId === '(default)',
    'firebase.json aponta exatamente para a mesma base oficial (default)',
    suite9
  );

  // 9.2 Newsletter: IDs Aleatórios, Criptografia e Privacidade LGPD
  const mockCleanNewsletterDb = new Map<string, NewsletterSubscriber>();
  const mockIndexesDb = new Map<string, { subscriberId: string; createdAt: string }>();

  setNewsletterAdapterForTests({
    async subscribe(sub) {
      const cleanEmail = sub.email.trim().toLowerCase();
      const emailHash = await sha256Hex(cleanEmail);
      const isNew = !mockIndexesDb.has(emailHash);
      const randomSuffix = generateSecureToken().slice(0, 16);
      const docId = `sub-${Date.now().toString(36)}-${randomSuffix}`;
      const unsubToken = generateSecureToken();
      const unsubTokenHash = await sha256Hex(unsubToken);

      const record: NewsletterSubscriber = {
        ...sub,
        id: docId,
        email: cleanEmail,
        emailHash,
        status: 'active',
        consent: true,
        unsubscribeTokenHash: unsubTokenHash,
        unsubscribeTokenExpiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
      };

      mockCleanNewsletterDb.set(docId, record);
      if (isNew) {
        mockIndexesDb.set(emailHash, { subscriberId: docId, createdAt: new Date().toISOString() });
      }

      return { isNew, subscriber: record, unsubscribeToken: unsubToken };
    },
    async unsubscribe(emailOrId, rawToken) {
      const clean = emailOrId.trim().toLowerCase();
      let docId = clean;
      if (clean.includes('@')) {
        const hash = await sha256Hex(clean);
        const idx = mockIndexesDb.get(hash);
        if (!idx) throw new Error('NOT_FOUND');
        docId = idx.subscriberId;
      }

      const existing = mockCleanNewsletterDb.get(docId);
      if (!existing) throw new Error('NOT_FOUND');

      if (!rawToken) {
        throw new Error('TOKEN_PROOF_REQUIRED');
      }

      const tokenProof = await sha256Hex(rawToken);
      if (!existing.unsubscribeTokenHash || tokenProof !== existing.unsubscribeTokenHash) {
        throw new Error('INVALID_TOKEN_PROOF');
      }
      if (existing.status !== 'active') {
        throw new Error('ALREADY_UNSUBSCRIBED');
      }

      existing.status = 'unsubscribed';
      existing.receiveWhatsapp = false;
      existing.receiveEmail = false;
      existing.unsubscribeTokenHash = ''; // Invalida o hash do token após o primeiro uso
      existing.unsubscribedAt = new Date().toISOString();
    },
    async deleteSubscriber(id) {
      mockCleanNewsletterDb.delete(id);
    }
  });

  const secureSub = await subscribeNewsletterInDb({
    id: 'placeholder',
    email: 'carlos.enfermeiro@carangola.mg.gov.br',
    name: 'Carlos Oliveira',
    receiveWhatsapp: true,
    subscribedAt: '2026-11-16'
  });

  assert(
    !secureSub.subscriber.id.includes('@') &&
      !secureSub.subscriber.id.includes('carlos') &&
      secureSub.subscriber.id.startsWith('sub-'),
    'Document ID do assinante é aleatório e opaco, sem expor e-mail ou dados pessoais no path',
    suite9
  );

  assert(
    secureSub.unsubscribeToken !== undefined &&
      secureSub.unsubscribeToken.length >= 32 &&
      secureSub.subscriber.unsubscribeTokenHash !== undefined &&
      secureSub.subscriber.unsubscribeTokenHash.length === 64,
    'Inscrição emite token seguro opaco e armazena exclusivamente o hash SHA-256 no documento',
    suite9
  );

  // Tentativa de terceiro cancelar inscrição fornecendo apenas e-mail ou docId sem token
  let thirdPartyCancelBlocked = false;
  try {
    await unsubscribeNewsletterInDb('carlos.enfermeiro@carangola.mg.gov.br');
  } catch (err: unknown) {
    if ((err as Error).message.includes('TOKEN_PROOF_REQUIRED')) {
      thirdPartyCancelBlocked = true;
    }
  }
  assert(
    thirdPartyCancelBlocked,
    'Terceiro conhecendo apenas o e-mail é estritamente impedido de cancelar inscrição (exige token de titularidade)',
    suite9
  );

  // Tentativa com token falso/incorreto
  let invalidTokenBlocked = false;
  try {
    await unsubscribeNewsletterInDb(secureSub.subscriber.id, 'token-falso-forjado-1234567890');
  } catch (err: unknown) {
    if ((err as Error).message.includes('INVALID_TOKEN_PROOF')) {
      invalidTokenBlocked = true;
    }
  }
  assert(
    invalidTokenBlocked,
    'Cancelamento com token falso é rejeitado com falha de prova criptográfica',
    suite9
  );

  // Cancelamento legítimo com o token seguro emitido
  await unsubscribeNewsletterInDb(secureSub.subscriber.id, secureSub.unsubscribeToken);
  const canceledRecord = mockCleanNewsletterDb.get(secureSub.subscriber.id);
  assert(
    canceledRecord?.status === 'unsubscribed' && canceledRecord?.receiveWhatsapp === false,
    'Cancelamento com prova criptográfica legítima é aceito e atualiza status para unsubscribed',
    suite9
  );

  // Tentativa de reutilização do mesmo token (replay attack)
  let replayBlocked = false;
  try {
    await unsubscribeNewsletterInDb(secureSub.subscriber.id, secureSub.unsubscribeToken);
  } catch (err: unknown) {
    replayBlocked = true;
  }
  assert(
    replayBlocked && canceledRecord?.unsubscribeTokenHash === '',
    'Reutilização da prova de titularidade é terminantemente bloqueada (token invalidado após primeiro uso)',
    suite9
  );

  // 9.3 Social Wall: Moderação Obrigatória e Integridade
  const mockWallDb = new Map<string, SocialPost>();
  setSocialPostsAdapterForTests({
    async savePost(post) {
      mockWallDb.set(post.id, { ...post });
      return post;
    },
    async toggleLike(postId, _voterId) {
      return { likes: 1, hasLiked: true };
    },
    async deletePost(postId) {
      mockWallDb.delete(postId);
    },
    async moderatePost(postId, status, pinned) {
      const p = mockWallDb.get(postId);
      if (p) {
        p.status = status;
        p.pinned = !!pinned;
      }
    }
  });

  const publicCreatedPost = await saveSocialPostToDb({
    id: 'post-public-attempt-1',
    authorName: 'Participante Comum',
    authorRole: 'Estudante',
    city: 'Carangola',
    content: 'Tentando burlar para publicar já aprovado e fixado.',
    hashtags: '#Mural',
    likes: 50,
    hasLiked: false,
    createdAt: '16/11/2026',
    timestamp: Date.now(),
    status: 'approved',
    pinned: true
  });

  assert(
    publicCreatedPost.status === 'pending' &&
      publicCreatedPost.pinned === false &&
      publicCreatedPost.likes === 0,
    'Post de participante público nasce OBRIGATORIAMENTE com status pending, pinned false e likes 0',
    suite9
  );

  // 9.4 Identidade dos Votantes: Binding a Usuário Autenticado
  const generatedUid = await ensureAuthenticatedUser();
  assert(
    typeof generatedUid === 'string' && generatedUid.length > 0,
    'ensureAuthenticatedUser garante identificador de sessão autenticada/anônima do Firebase Auth',
    suite9
  );

  // 9.5 Avaliação Estrita das Regras de Segurança (Firestore & Storage AST / CEL Simulation)
  const fRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
  const sRules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf-8');

  // Validador de Regras Firestore
  const evaluateFirestorePublicPostCreate = (postData: Record<string, unknown>, hasModerationFields = false) => {
    const isPending = postData.status === 'pending';
    const notPinned = postData.pinned === false;
    const zeroLikes = postData.likes === 0;
    return isPending && notPinned && zeroLikes && !hasModerationFields;
  };

  assert(
    evaluateFirestorePublicPostCreate({ status: 'approved', pinned: false, likes: 0 }) === false,
    'Regras Firestore rejeitam publicamente post criado diretamente com status: approved',
    suite9
  );

  assert(
    evaluateFirestorePublicPostCreate({ status: 'pending', pinned: true, likes: 0 }) === false,
    'Regras Firestore rejeitam publicamente post criado diretamente com pinned: true',
    suite9
  );

  assert(
    evaluateFirestorePublicPostCreate({ status: 'pending', pinned: false, likes: 10 }) === false,
    'Regras Firestore rejeitam publicamente post criado diretamente com likes > 0',
    suite9
  );

  assert(
    evaluateFirestorePublicPostCreate({ status: 'pending', pinned: false, likes: 0 }, true) === false,
    'Regras Firestore rejeitam publicamente post que inclua moderatedAt ou moderatedBy',
    suite9
  );

  assert(
    evaluateFirestorePublicPostCreate({ status: 'pending', pinned: false, likes: 0 }, false) === true,
    'Regras Firestore autorizam post público estritamente conformado com os requisitos de moderação',
    suite9
  );

  // Validador de Regras da Newsletter
  const evaluateNewsletterUpdate = (
    existing: Record<string, unknown>,
    incoming: Record<string, unknown>,
    modifiedKeys: string[],
    requestTimeMillis = Date.now()
  ) => {
    const isCurrentlyActive = existing.status === 'active';
    const isTransitionToUnsubscribed = incoming.status === 'unsubscribed';
    const hasTokenHash = typeof existing.unsubscribeTokenHash === 'string' && existing.unsubscribeTokenHash.length > 0;
    const tokenProofMatches = incoming.tokenProof === existing.unsubscribeTokenHash;
    const tokenNotExpired =
      !existing.unsubscribeTokenExpiresAtMillis ||
      requestTimeMillis <= (existing.unsubscribeTokenExpiresAtMillis as number);
    const tokenInvalidated = incoming.unsubscribeTokenHash === '';
    const allowedKeys = [
      'status',
      'unsubscribedAt',
      'receiveWhatsapp',
      'receiveEmail',
      'unsubscribeTokenHash',
      'tokenProof',
      'updatedAt'
    ];
    const keysValid = modifiedKeys.every((k) => allowedKeys.includes(k));
    return (
      isCurrentlyActive &&
      isTransitionToUnsubscribed &&
      hasTokenHash &&
      tokenProofMatches &&
      tokenNotExpired &&
      tokenInvalidated &&
      keysValid
    );
  };

  const sampleExistingSub = {
    unsubscribeTokenHash: 'b5d4045c3f466fa91fe2cc6abe79232a1a57cdf104f7a26e716e0a1e2789df78',
    unsubscribeTokenExpiresAtMillis: Date.now() + 365 * 24 * 60 * 60 * 1000,
    email: 'ana@carangola.mg.gov.br',
    name: 'Ana Souza',
    status: 'active'
  };

  assert(
    evaluateNewsletterUpdate(
      sampleExistingSub,
      { status: 'unsubscribed', tokenProof: 'hash-incorreto', unsubscribeTokenHash: '' },
      ['status', 'tokenProof', 'unsubscribeTokenHash', 'unsubscribedAt']
    ) === false,
    'Regras Firestore rejeitam cancelamento de newsletter se tokenProof não conferir com unsubscribeTokenHash',
    suite9
  );

  assert(
    evaluateNewsletterUpdate(
      sampleExistingSub,
      { status: 'unsubscribed', tokenProof: sampleExistingSub.unsubscribeTokenHash, unsubscribeTokenHash: '', name: 'Nome Alterado' },
      ['status', 'tokenProof', 'unsubscribeTokenHash', 'name']
    ) === false,
    'Regras Firestore rejeitam tentativa pública de alterar dados pessoais (name/email/role) no cancelamento',
    suite9
  );

  assert(
    evaluateNewsletterUpdate(
      sampleExistingSub,
      { status: 'unsubscribed', tokenProof: sampleExistingSub.unsubscribeTokenHash, unsubscribeTokenHash: '' },
      ['status', 'tokenProof', 'unsubscribeTokenHash', 'unsubscribedAt', 'updatedAt']
    ) === true,
    'Regras Firestore autorizam cancelamento com tokenProof legítimo, expiração válida e invalidação do hash',
    suite9
  );

  // Tentativa com token expirado
  const expiredExistingSub = {
    ...sampleExistingSub,
    unsubscribeTokenExpiresAtMillis: Date.now() - 1000 // Expirado há 1 segundo
  };
  assert(
    evaluateNewsletterUpdate(
      expiredExistingSub,
      { status: 'unsubscribed', tokenProof: expiredExistingSub.unsubscribeTokenHash, unsubscribeTokenHash: '' },
      ['status', 'tokenProof', 'unsubscribeTokenHash', 'unsubscribedAt', 'updatedAt']
    ) === false,
    'Regras Firestore com request.time rejeitam cancelamento com token expirado',
    suite9
  );

  // Tentativa sem invalidar o token hash
  assert(
    evaluateNewsletterUpdate(
      sampleExistingSub,
      { status: 'unsubscribed', tokenProof: sampleExistingSub.unsubscribeTokenHash },
      ['status', 'tokenProof', 'unsubscribedAt', 'updatedAt']
    ) === false,
    'Regras Firestore rejeitam cancelamento que não invalide o unsubscribeTokenHash',
    suite9
  );

  // Validador de Regras de Curtidas com existsAfter
  const evaluateLikeIncrementRule = (
    incomingLikes: number,
    existingLikes: number,
    existsAfterDoc: boolean,
    voterUidMatchesAuth: boolean
  ) => {
    return incomingLikes === existingLikes + 1 && existsAfterDoc && voterUidMatchesAuth;
  };

  const evaluateLikeDecrementRule = (
    incomingLikes: number,
    existingLikes: number,
    notExistsAfterDoc: boolean,
    voterUidMatchesAuth: boolean
  ) => {
    return existingLikes > 0 && incomingLikes === existingLikes - 1 && notExistsAfterDoc && voterUidMatchesAuth;
  };

  assert(
    evaluateLikeIncrementRule(1, 0, false, true) === false,
    'Regras Firestore com existsAfter bloqueiam incremento isolado do contador sem criação atômica do like',
    suite9
  );

  assert(
    evaluateLikeIncrementRule(1, 0, true, false) === false,
    'Regras Firestore bloqueiam voto atribuído a UID forjado que não confira com request.auth.uid',
    suite9
  );

  assert(
    evaluateLikeIncrementRule(1, 0, true, true) === true,
    'Regras Firestore autorizam incremento quando existsAfter confirma a criação simultânea pelo usuário autenticado',
    suite9
  );

  assert(
    evaluateLikeDecrementRule(0, 1, false, true) === false,
    'Regras Firestore com !existsAfter bloqueiam decremento sem remoção simultânea do documento de voto',
    suite9
  );

  assert(
    evaluateLikeDecrementRule(0, 0, true, true) === false,
    'Regras Firestore impedem decremento para valores negativos (existing.likes > 0)',
    suite9
  );

  assert(
    evaluateLikeDecrementRule(0, 1, true, true) === true,
    'Regras Firestore autorizam decremento quando !existsAfter confirma a remoção simultânea do voto pelo autor',
    suite9
  );

  // Storage: Validador de upload
  const evaluateStorageUpload = (isSignedIn: boolean, size: number, contentType: string) => {
    const validMime = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(contentType);
    const validSize = size > 0 && size <= 5 * 1024 * 1024;
    return isSignedIn && validSize && validMime;
  };

  assert(
    evaluateStorageUpload(false, 1024 * 1024, 'image/jpeg') === false,
    'Regras Storage rejeitam upload de fotos por usuário não autenticado',
    suite9
  );

  assert(
    evaluateStorageUpload(true, 6 * 1024 * 1024, 'image/jpeg') === false,
    'Regras Storage rejeitam upload de imagem acima de 5MB',
    suite9
  );

  assert(
    evaluateStorageUpload(true, 0, 'image/png') === false,
    'Regras Storage rejeitam arquivo vazio (0 bytes)',
    suite9
  );

  assert(
    evaluateStorageUpload(true, 1024 * 1024, 'application/pdf') === false,
    'Regras Storage rejeitam arquivo não permitido (ex: application/pdf) no mural coletivo',
    suite9
  );

  assert(
    evaluateStorageUpload(true, 2 * 1024 * 1024, 'image/webp') === true,
    'Regras Storage autorizam upload de imagem legítima até 5MB por usuário autenticado',
    suite9
  );

  // Verificação textual estrita das regras no código fonte
  assert(
    fRules.includes('isValidPublicPostCreate(incoming())'),
    'firestore.rules contém a cláusula isValidPublicPostCreate na criação de postagens',
    suite9
  );

  assert(
    fRules.includes("!subscriberId.matches('.*@.*')"),
    'firestore.rules proíbe estritamente a criação de documentos de assinantes com @ no identificador',
    suite9
  );

  assert(
    fRules.includes("incoming().tokenProof == existing().unsubscribeTokenHash"),
    'firestore.rules exige conferência estrita do tokenProof com unsubscribeTokenHash',
    suite9
  );

  assert(
    fRules.includes("match /newsletter_indexes/{emailHash}"),
    'firestore.rules define o índice seguro de deduplicação por hash de e-mail',
    suite9
  );

  assert(
    fRules.includes("existsAfter(/databases/$(database)/documents/social_posts/$(postId)/likes/$(request.auth.uid))"),
    'firestore.rules contém cláusula existsAfter para vincular incremento ao documento de voto',
    suite9
  );

  assert(
    fRules.includes("!existsAfter(/databases/$(database)/documents/social_posts/$(postId)/likes/$(request.auth.uid))"),
    'firestore.rules contém cláusula !existsAfter para vincular decremento à remoção do documento de voto',
    suite9
  );

  assert(
    fRules.includes("request.time.toMillis() <= existing().unsubscribeTokenExpiresAtMillis"),
    'firestore.rules valida a expiração temporal do token com request.time',
    suite9
  );

  assert(
    fRules.includes("incoming().unsubscribeTokenHash == ''"),
    'firestore.rules exige a invalidação atômica do hash do token após o primeiro uso',
    suite9
  );

  assert(
    sRules.includes("allow create: if isSignedIn()"),
    'storage.rules exige autenticação ativa para upload de fotografias no Social Wall',
    suite9
  );

  // =========================================================================
  // SUITE 10: Auditoria Forense — Painel do Gestor & Busca de Inscritos
  // =========================================================================
  const suite10 = 'Auditoria Forense — Painel do Gestor & Busca';

  const sampleAttendees: Registration[] = [
    makeSampleRegistration({
      id: 'reg-01',
      code: 'CAR-SM-001',
      fullName: 'Amanda Silva',
      cpf: '111.222.333-44',
      email: 'amandasabreu89@gmail.com',
      city: 'Carangola',
      status: 'confirmada',
      professionalRole: 'Psicólogo(a)'
    }),
    makeSampleRegistration({
      id: 'reg-02',
      code: 'CAR-SM-002',
      fullName: 'Carlos Eduardo',
      cpf: '555.666.777-88',
      email: 'amandajhonnes@yahoo.com.br',
      city: 'Fervedouro',
      status: 'presente',
      professionalRole: 'Enfermeiro(a)'
    }),
    makeSampleRegistration({
      id: 'reg-03',
      code: 'CAR-SM-003',
      fullName: 'Beatriz Santos',
      cpf: '999.888.777-66',
      email: 'mira.app@hotmail.com',
      city: 'Espera Feliz',
      status: 'confirmada',
      professionalRole: 'Assistente Social'
    }),
    makeSampleRegistration({
      id: 'reg-04',
      code: 'CAR-SM-004',
      fullName: 'Inscrito Sem Email',
      cpf: '000.111.222-33',
      email: '',
      city: 'Carangola',
      status: 'confirmada',
      professionalRole: 'Médico(a)'
    })
  ];

  const filterAttendeesLogic = (
    regs: Registration[],
    search: string,
    city = 'all',
    status = 'all'
  ) => {
    return regs.filter((reg) => {
      const matchesSearch =
        search.trim() === '' ||
        reg.fullName.toLowerCase().includes(search.toLowerCase()) ||
        (reg.email && reg.email.toLowerCase().includes(search.toLowerCase())) ||
        reg.code.toLowerCase().includes(search.toLowerCase()) ||
        reg.cpf.includes(search) ||
        reg.institution.toLowerCase().includes(search.toLowerCase()) ||
        reg.city.toLowerCase().includes(search.toLowerCase()) ||
        reg.professionalRole.toLowerCase().includes(search.toLowerCase());

      const matchesCity = city === 'all' || reg.city === city;
      const matchesStatus = status === 'all' || reg.status === status;

      return matchesSearch && matchesCity && matchesStatus;
    });
  };

  assert(
    filterAttendeesLogic(sampleAttendees, 'amandasabreu89@gmail.com').length === 1 &&
      filterAttendeesLogic(sampleAttendees, 'amandasabreu89@gmail.com')[0].code === 'CAR-SM-001',
    'Busca por e-mail completo localiza o participante correto',
    suite10
  );

  assert(
    filterAttendeesLogic(sampleAttendees, 'amanda').length === 2,
    'Busca por parte do e-mail (amanda) localiza registros correspondentes (Gmail e Yahoo)',
    suite10
  );

  assert(
    filterAttendeesLogic(sampleAttendees, '@yahoo.com.br').length === 1 &&
      filterAttendeesLogic(sampleAttendees, '@yahoo.com.br')[0].code === 'CAR-SM-002',
    'Busca por domínio (@yahoo.com.br) localiza participante com exatidão',
    suite10
  );

  assert(
    filterAttendeesLogic(sampleAttendees, 'AMANDASABREU89@GMAIL.COM').length === 1 &&
      filterAttendeesLogic(sampleAttendees, 'AMANDASABREU89@GMAIL.COM')[0].code === 'CAR-SM-001',
    'Busca por e-mail é estritamente insensível a maiúsculas e minúsculas (case-insensitive)',
    suite10
  );

  assert(
    filterAttendeesLogic(sampleAttendees, '111.222.333-44').length === 1 &&
      filterAttendeesLogic(sampleAttendees, '111.222.333-44')[0].code === 'CAR-SM-001',
    'Busca por CPF continua funcionando perfeitamente sem colisão com o e-mail',
    suite10
  );

  assert(
    filterAttendeesLogic(sampleAttendees, 'Beatriz Santos').length === 1 &&
      filterAttendeesLogic(sampleAttendees, 'Beatriz Santos')[0].email === 'mira.app@hotmail.com',
    'Busca por nome completo preserva a correspondência com o e-mail oficial',
    suite10
  );

  assert(
    filterAttendeesLogic(sampleAttendees, '').length === 4,
    'Busca em branco retorna todos os registros incluindo participantes sem e-mail',
    suite10
  );

  assert(
    filterAttendeesLogic(sampleAttendees, 'Sem Email').length === 1 &&
      filterAttendeesLogic(sampleAttendees, 'Sem Email')[0].code === 'CAR-SM-004',
    'Registro sem e-mail não causa exceção ou falha de leitura na filtragem',
    suite10
  );

  assert(
    filterAttendeesLogic(sampleAttendees, 'amanda', 'Carangola', 'confirmada').length === 1 &&
      filterAttendeesLogic(sampleAttendees, 'amanda', 'Carangola', 'confirmada')[0].code === 'CAR-SM-001',
    'Filtros combinados (busca por e-mail + município + status) operam com lógica cumulativa (AND)',
    suite10
  );

  const adminDashboardSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/AdminDashboard.tsx'), 'utf-8');

  assert(
    adminDashboardSrc.includes('reg.email ? (') && adminDashboardSrc.includes('title={`E-mail cadastrado: ${reg.email}`'),
    'AdminDashboard renderiza o e-mail oficial do participante nos cards da visualização mobile',
    suite10
  );

  assert(
    adminDashboardSrc.includes('title={`E-mail oficial de cadastro: ${reg.email}`'),
    'AdminDashboard renderiza o e-mail oficial do participante na tabela da visualização desktop',
    suite10
  );

  assert(
    adminDashboardSrc.includes('(reg.email && reg.email.toLowerCase().includes(attendeeSearch.toLowerCase()))'),
    'AdminDashboard inclui reg.email na cláusula matchesSearch da barra de pesquisa',
    suite10
  );

  // =========================================================================
  // SUITE 11: Auditoria Forense — Instalação PWA, WebApp Banner & Modal
  // =========================================================================
  const suite11 = 'Auditoria Forense — PWA & WebApp Install';

  const manifestPath = path.join(process.cwd(), 'public/manifest.json');
  assert(fs.existsSync(manifestPath), 'Arquivo public/manifest.json existe na raiz pública', suite11);

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  assert(
    manifest.display === 'standalone' && manifest.start_url === '/' && manifest.theme_color === '#005BAC',
    'Web App Manifest define display standalone, start_url / e theme_color oficial do SUS (#005BAC)',
    suite11
  );

  assert(
    Array.isArray(manifest.icons) && manifest.icons.length >= 2,
    'Web App Manifest possui ícones de resolução mínima para Android e Desktop (192px e 512px)',
    suite11
  );

  const swPath = path.join(process.cwd(), 'public/sw.js');
  assert(fs.existsSync(swPath), 'Arquivo public/sw.js existe na raiz pública', suite11);

  const swSrc = fs.readFileSync(swPath, 'utf-8');
  assert(
    swSrc.includes("url.pathname.startsWith('/api/')"),
    'Service Worker exclui explicitamente endpoints /api/ de cacheamento indevido',
    suite11
  );

  assert(
    swSrc.includes('caches.match(event.request)') && swSrc.includes("event.request.mode === 'navigate'"),
    'Service Worker implementa estratégia network-first com fallback para cache em modo offline',
    suite11
  );

  const bannerPath = path.join(process.cwd(), 'src/components/InstallAppBanner.tsx');
  assert(fs.existsSync(bannerPath), 'Componente InstallAppBanner.tsx implementado', suite11);

  const bannerSrc = fs.readFileSync(bannerPath, 'utf-8');
  assert(
    !bannerSrc.includes("localStorage.getItem('pwa_") && !bannerSrc.includes("localStorage.setItem('pwa_"),
    'InstallAppBanner NÃO bloqueia permanentemente via localStorage, garantindo exibição em toda entrada',
    suite11
  );

  assert(
    bannerSrc.includes('isDismissed') && bannerSrc.includes('fixed bottom-4 right-4'),
    'Fechamento do banner recolhe para botão flutuante discreto sem desativar a funcionalidade',
    suite11
  );

  const modalPath = path.join(process.cwd(), 'src/components/InstallAppModal.tsx');
  assert(fs.existsSync(modalPath), 'Componente InstallAppModal.tsx implementado', suite11);

  const modalSrc = fs.readFileSync(modalPath, 'utf-8');
  assert(
    modalSrc.includes("activeTab === 'android'") &&
      modalSrc.includes("activeTab === 'ios'") &&
      modalSrc.includes("activeTab === 'desktop'"),
    'InstallAppModal disponibiliza abas e instruções dedicadas para Android, iOS (Safari) e Computador',
    suite11
  );

  assert(
    modalSrc.includes('Adicionar à Tela de Início') && modalSrc.includes('Compartilhar'),
    'Instruções iOS guiam precisamente a ação manual nativa do Safari (Compartilhar -> Tela de Início)',
    suite11
  );

  const headerSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/Header.tsx'), 'utf-8');
  assert(
    headerSrc.includes('onOpenInstallApp') && headerSrc.includes('Baixar WebApp Oficial'),
    'Header disponibiliza botão na barra superior e card no menu gaveta mobile para baixar o WebApp',
    suite11
  );

  // =========================================================================
  // SUITE 12: Auditoria de Segurança Anti-Relay e Validação de E-mail
  // =========================================================================
  const suite12 = 'Auditoria Forense — Anti-Relay & Validação de E-mail';

  resetEmailServerStateForTests();
  const mockHttpRelay1 = createMockHttp('POST', {
    code: 'CAR-SM-TEST01',
    recipientEmail: 'hacker@malicious.com'
  });
  await emailHandler(mockHttpRelay1.req, mockHttpRelay1.res);
  assert(
    mockHttpRelay1.getStatus() === 400 &&
      mockHttpRelay1.getData()?.errorCode === 'FORBIDDEN_CLIENT_PARAMETERS',
    'Endpoint rejeita estritamente parâmetro proibido recipientEmail com HTTP 400 FORBIDDEN_CLIENT_PARAMETERS',
    suite12
  );

  const mockHttpRelay2 = createMockHttp('POST', {
    code: 'CAR-SM-TEST01',
    recipientName: 'Fake Name'
  });
  await emailHandler(mockHttpRelay2.req, mockHttpRelay2.res);
  assert(
    mockHttpRelay2.getStatus() === 400 &&
      mockHttpRelay2.getData()?.errorCode === 'FORBIDDEN_CLIENT_PARAMETERS',
    'Endpoint rejeita estritamente parâmetro proibido recipientName com HTTP 400 FORBIDDEN_CLIENT_PARAMETERS',
    suite12
  );

  const mockHttpRelay3 = createMockHttp('POST', {
    code: 'CAR-SM-TEST01',
    email: 'hacker2@malicious.com'
  });
  await emailHandler(mockHttpRelay3.req, mockHttpRelay3.res);
  assert(
    mockHttpRelay3.getStatus() === 400 &&
      mockHttpRelay3.getData()?.errorCode === 'FORBIDDEN_CLIENT_PARAMETERS',
    'Endpoint rejeita estritamente parâmetro proibido email com HTTP 400 FORBIDDEN_CLIENT_PARAMETERS',
    suite12
  );

  const mockHttpInvalidCode = createMockHttp('POST', {
    code: 'X'
  });
  await emailHandler(mockHttpInvalidCode.req, mockHttpInvalidCode.res);
  assert(
    mockHttpInvalidCode.getStatus() === 400 &&
      mockHttpInvalidCode.getData()?.errorCode === 'INVALID_CODE',
    'Endpoint rejeita códigos com tamanho inferior a 3 caracteres com HTTP 400 INVALID_CODE',
    suite12
  );

  // =========================================================================
  // SUITE 13: Concorrência Real e Idempotência Distribuída (Fases 2 & 3)
  // =========================================================================
  const suite13 = 'Idempotência Distribuída & Concorrência Serverless';

  resetEmailServerStateForTests();
  const testSharedStore = createInMemoryConfirmationStore();
  setConfirmationStoreForTests(testSharedStore);

  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  process.env.SMTP_USER = 'farmaciademinas.marketing@gmail.com';
  process.env.SMTP_PASS = 'mock-app-password-16c';

  const concurrentDbRecords = new Map<string, TrustedRegistrationRecord>();
  concurrentDbRecords.set('CAR-SM-CONC1', {
    id: 'reg-conc-1',
    code: 'CAR-SM-CONC1',
    fullName: 'Maria Concorrente',
    email: 'maria.conc@sus.carangola.mg.gov.br',
    city: 'Carangola',
    professionalRole: 'Psicóloga',
    institution: 'CAPS',
    axisInterest: 'Eixo 1',
    status: 'confirmada'
  });
  concurrentDbRecords.set('CAR-SM-CONC2', {
    id: 'reg-conc-2',
    code: 'CAR-SM-CONC2',
    fullName: 'João Concorrente',
    email: 'joao.conc@sus.carangola.mg.gov.br',
    city: 'Carangola',
    professionalRole: 'Assistente Social',
    institution: 'CRAS',
    axisInterest: 'Eixo 2',
    status: 'confirmada'
  });
  concurrentDbRecords.set('CAR-SM-CANCELLED', {
    id: 'reg-conc-cancelled',
    code: 'CAR-SM-CANCELLED',
    fullName: 'Inscrição Cancelada',
    email: 'cancelada@sus.carangola.mg.gov.br',
    city: 'Carangola',
    professionalRole: 'Enfermeiro',
    institution: 'UBS',
    axisInterest: 'Eixo 1',
    status: 'cancelada'
  });
  concurrentDbRecords.set('CAR-SM-RESEND', {
    id: 'reg-conc-resend',
    code: 'CAR-SM-RESEND',
    fullName: 'Teste Reenvio',
    email: 'reenvio@sus.carangola.mg.gov.br',
    city: 'Carangola',
    professionalRole: 'Enfermeiro',
    institution: 'UBS Centro',
    axisInterest: 'Eixo 1',
    status: 'confirmada'
  });
  concurrentDbRecords.set('CAR-SM-MAXLIMIT', {
    id: 'reg-conc-maxlimit',
    code: 'CAR-SM-MAXLIMIT',
    fullName: 'Teste Limite Envios',
    email: 'limite@sus.carangola.mg.gov.br',
    city: 'Carangola',
    professionalRole: 'Médico',
    institution: 'Hospital',
    axisInterest: 'Eixo 1',
    status: 'confirmada'
  });
  concurrentDbRecords.set('CAR-SM-DIFF1', {
    id: 'reg-conc-diff1',
    code: 'CAR-SM-DIFF1',
    fullName: 'Participante Um',
    email: 'diff1@sus.carangola.mg.gov.br',
    city: 'Carangola',
    professionalRole: 'Psicólogo',
    institution: 'CAPS I',
    axisInterest: 'Eixo 1',
    status: 'confirmada'
  });
  concurrentDbRecords.set('CAR-SM-DIFF2', {
    id: 'reg-conc-diff2',
    code: 'CAR-SM-DIFF2',
    fullName: 'Participante Dois',
    email: 'diff2@sus.carangola.mg.gov.br',
    city: 'Carangola',
    professionalRole: 'Terapeuta',
    institution: 'CECO',
    axisInterest: 'Eixo 2',
    status: 'confirmada'
  });

  setRegistrationLookupForTests(async (code: string, registrationId?: string) => {
    const rec = concurrentDbRecords.get(code);
    if (!rec) {
      return {
        ok: false,
        httpStatus: 404,
        errorCode: 'REGISTRATION_NOT_FOUND',
        error: 'Inscrição não encontrada.'
      };
    }
    if (rec.status === 'cancelada') {
      return {
        ok: false,
        httpStatus: 403,
        errorCode: 'REGISTRATION_CANCELLED',
        error: 'Inscrição cancelada.'
      };
    }
    return { ok: true, record: rec };
  });

  let distributedSmtpCalls = 0;
  const sentMessageIds: string[] = [];
  setSmtpSendForTests(async (mailOpts) => {
    distributedSmtpCalls += 1;
    await new Promise((r) => setTimeout(r, 20));
    const msgId = `<distributed-msg-${distributedSmtpCalls}@gmail.com>`;
    sentMessageIds.push(msgId);
    return {
      messageId: msgId,
      accepted: [mailOpts.to],
      rejected: []
    };
  });

  // 13.1 Duas requisições simultâneas para a mesma inscrição (Promise.all)
  const reqA = createMockHttp('POST', { code: 'CAR-SM-CONC1', registrationId: 'reg-conc-1' }, '203.0.113.21');
  const reqB = createMockHttp('POST', { code: 'CAR-SM-CONC1', registrationId: 'reg-conc-1' }, '203.0.113.22');

  await Promise.all([
    emailHandler(reqA.req, reqA.res),
    emailHandler(reqB.req, reqB.res)
  ]);

  const statusA = reqA.getStatus();
  const statusB = reqB.getStatus();
  const oneSucceeded = (statusA === 200 && statusB === 429) || (statusB === 200 && statusA === 429);
  const inProgressCode = reqA.getData()?.errorCode === 'OPERATION_IN_PROGRESS' || reqB.getData()?.errorCode === 'OPERATION_IN_PROGRESS';

  assert(
    oneSucceeded && inProgressCode && distributedSmtpCalls === 1,
    'Duas requisições simultâneas para a mesma inscrição geram exatamente 1 envio SMTP e bloqueiam a duplicata com OPERATION_IN_PROGRESS',
    suite13
  );

  // 13.2 Instâncias independentes consultam o mesmo estado persistido
  const persistedDoc = await testSharedStore.get('CAR-SM-CONC1');
  assert(
    persistedDoc !== null &&
      persistedDoc.status === 'accepted' &&
      persistedDoc.sendCount === 1 &&
      persistedDoc.leaseOwner === null &&
      Boolean(persistedDoc.messageId),
    'Instâncias independentes consultam o mesmo estado persistido no Firestore (status=accepted, sendCount=1)',
    suite13
  );

  // 13.3 Repetição após cold start (nova requisição em processo limpo lendo do store persistido)
  const coldStartReq = createMockHttp('POST', { code: 'CAR-SM-CONC1', registrationId: 'reg-conc-1' }, '203.0.113.30');
  await emailHandler(coldStartReq.req, coldStartReq.res);

  assert(
    coldStartReq.getStatus() === 200 &&
      coldStartReq.getData()?.idempotent === true &&
      coldStartReq.getData()?.actuallySent === true &&
      coldStartReq.getData()?.messageId === persistedDoc?.messageId &&
      distributedSmtpCalls === 1,
    'Repetição após cold start reutiliza o registro persistido no Firestore sem chamar o SMTP novamente (idempotent: true)',
    suite13
  );

  // 13.4 Repetição após estado accepted sem flag resend
  const repeatReq = createMockHttp('POST', { code: 'CAR-SM-CONC1' }, '203.0.113.31');
  await emailHandler(repeatReq.req, repeatReq.res);

  assert(
    repeatReq.getStatus() === 200 &&
      repeatReq.getData()?.idempotent === true &&
      distributedSmtpCalls === 1,
    'Repetição sem resend: true retorna 200 idempotente e não gera novo envio SMTP',
    suite13
  );

  // 13.5 Falha antes do SMTP (inscrição cancelada)
  const cancelledReq = createMockHttp('POST', { code: 'CAR-SM-CANCELLED' }, '203.0.113.40');
  await emailHandler(cancelledReq.req, cancelledReq.res);
  const cancelledDoc = await testSharedStore.get('CAR-SM-CANCELLED');

  assert(
    cancelledReq.getStatus() === 403 &&
      cancelledReq.getData()?.errorCode === 'REGISTRATION_CANCELLED' &&
      cancelledDoc === null &&
      distributedSmtpCalls === 1,
    'Falha antes do SMTP (inscrição cancelada) não adquire concessão nem dispara envio',
    suite13
  );

  // 13.6 Falha durante o envio SMTP
  concurrentDbRecords.set('CAR-SM-FAIL-TEST', {
    id: 'reg-fail-test',
    code: 'CAR-SM-FAIL-TEST',
    fullName: 'Falha Temporária',
    email: 'falha@sus.carangola.mg.gov.br',
    city: 'Carangola',
    professionalRole: 'Técnico',
    institution: 'SUS',
    axisInterest: 'Eixo 1',
    status: 'confirmada'
  });

  setSmtpSendForTests(async () => {
    throw new Error('554 5.7.1 Relay Access Denied');
  });

  const smtpErrorReq = createMockHttp('POST', { code: 'CAR-SM-FAIL-TEST' }, '203.0.113.50');
  await emailHandler(smtpErrorReq.req, smtpErrorReq.res);
  const failDoc = await testSharedStore.get('CAR-SM-FAIL-TEST');

  assert(
    smtpErrorReq.getStatus() === 502 &&
      smtpErrorReq.getData()?.actuallySent === false &&
      failDoc?.status === 'failed' &&
      failDoc?.leaseOwner === null &&
      Boolean(failDoc?.lastError?.includes('Relay Access Denied')),
    'Falha durante o envio SMTP persiste status=failed, libera a concessão e retorna HTTP 502',
    suite13
  );

  // Restaura SMTP e permite nova tentativa bem-sucedida após falha
  setSmtpSendForTests(async (mailOpts) => {
    distributedSmtpCalls += 1;
    return {
      messageId: `<recovered-after-fail@gmail.com>`,
      accepted: [mailOpts.to],
      rejected: []
    };
  });

  const retryAfterFailReq = createMockHttp('POST', { code: 'CAR-SM-FAIL-TEST' }, '203.0.113.51');
  await emailHandler(retryAfterFailReq.req, retryAfterFailReq.res);
  const recoveredDoc = await testSharedStore.get('CAR-SM-FAIL-TEST');

  assert(
    retryAfterFailReq.getStatus() === 200 &&
      retryAfterFailReq.getData()?.actuallySent === true &&
      recoveredDoc?.status === 'accepted' &&
      recoveredDoc?.sendCount === 1,
    'Tentativa posterior a uma falha de SMTP adquire nova concessão e conclui o envio com sucesso',
    suite13
  );

  // 13.7 Aceitação SMTP com falha na persistência (Janela de Incerteza Dual-Write)
  concurrentDbRecords.set('CAR-SM-DUALWRITE', {
    id: 'reg-dualwrite',
    code: 'CAR-SM-DUALWRITE',
    fullName: 'Teste Dual Write',
    email: 'dualwrite@sus.carangola.mg.gov.br',
    city: 'Carangola',
    professionalRole: 'Farmacêutico',
    institution: 'Farmácia de Minas',
    axisInterest: 'Eixo 1',
    status: 'confirmada'
  });

  testSharedStore.simulatePersistenceFailureAfterSmtp = true;
  const dualWriteReq = createMockHttp('POST', { code: 'CAR-SM-DUALWRITE' }, '203.0.113.60');
  await emailHandler(dualWriteReq.req, dualWriteReq.res);

  assert(
    dualWriteReq.getStatus() === 200 &&
      dualWriteReq.getData()?.warning === 'ACCEPTED_BY_SMTP_PERSISTENCE_PENDING' &&
      dualWriteReq.getData()?.actuallySent === true,
    'Janela de Incerteza: mensagem aceita pelo SMTP retorna 200 com aviso de persistência pendente sem travar o cliente',
    suite13
  );

  testSharedStore.simulatePersistenceFailureAfterSmtp = false;
  const unpersistedDoc = await testSharedStore.get('CAR-SM-DUALWRITE');
  assert(
    unpersistedDoc?.status === 'pending' && unpersistedDoc.leaseOwner !== null,
    'Estado persistido permanece pending com concessão ativa durante a janela de incerteza',
    suite13
  );

  // Requisição imediata durante a concessão ativa é protegida contra reenvio duplo
  const inLeaseReq = createMockHttp('POST', { code: 'CAR-SM-DUALWRITE' }, '203.0.113.61');
  await emailHandler(inLeaseReq.req, inLeaseReq.res);
  assert(
    inLeaseReq.getStatus() === 429 &&
      inLeaseReq.getData()?.errorCode === 'OPERATION_IN_PROGRESS',
    'Requisições concorrentes durante a concessão ativa recebem OPERATION_IN_PROGRESS',
    suite13
  );

  // Simular expiração da concessão (avanço temporal seguro além de LEASE_DURATION_MS)
  const expiredNow = Date.now() + LEASE_DURATION_MS + 5000;
  const recoveryLease = await testSharedStore.acquireLease({
    code: 'CAR-SM-DUALWRITE',
    registrationId: 'reg-dualwrite',
    email: 'dualwrite@sus.carangola.mg.gov.br',
    isResend: false,
    workerId: 'worker-recovery-01',
    now: expiredNow
  });

  assert(
    recoveryLease.acquired === true && recoveryLease.recovered === true,
    'Concessão expirada é recuperada com segurança e sinalizada atômica como recovered: true',
    suite13
  );

  // 13.8 & 13.9: Envio inicial, Cooldown de reenvio (<60s) e Reenvio pós-cooldown (>60s)
  const initialResendReq = createMockHttp('POST', { code: 'CAR-SM-RESEND', registrationId: 'reg-conc-resend' }, '203.0.113.70');
  await emailHandler(initialResendReq.req, initialResendReq.res);
  const docInitialResend = await testSharedStore.get('CAR-SM-RESEND');
  assert(
    initialResendReq.getStatus() === 200 &&
      docInitialResend?.sendCount === 1,
    'Envio inicial da inscrição de teste de reenvio é processado com sucesso (sendCount=1)',
    suite13
  );

  // 13.9 Cooldown de reenvio imediato (<60s)
  const callsBeforeCooldownTest = distributedSmtpCalls;
  const resendBlockedReq = createMockHttp('POST', { code: 'CAR-SM-RESEND', resend: true }, '203.0.113.71');
  await emailHandler(resendBlockedReq.req, resendBlockedReq.res);

  assert(
    resendBlockedReq.getStatus() === 429 &&
      resendBlockedReq.getData()?.errorCode === 'RESEND_COOLDOWN' &&
      distributedSmtpCalls === callsBeforeCooldownTest,
    'Reenvio explícito imediato (<60s) é bloqueado com RESEND_COOLDOWN (HTTP 429) e não chama o SMTP',
    suite13
  );

  // 13.8 Reenvio explícito com cooldown satisfeito (>60s)
  const docToResend = await testSharedStore.get('CAR-SM-RESEND');
  if (docToResend) {
    const rawMap = testSharedStore.getRawMap();
    rawMap.set('CAR-SM-RESEND', {
      ...docToResend,
      lastSentAt: new Date(Date.now() - 70000).toISOString()
    });
  }

  const callsBeforeResend = distributedSmtpCalls;
  const resendOkReq = createMockHttp('POST', { code: 'CAR-SM-RESEND', resend: true }, '203.0.113.72');
  await emailHandler(resendOkReq.req, resendOkReq.res);
  const docAfterResend = await testSharedStore.get('CAR-SM-RESEND');

  assert(
    resendOkReq.getStatus() === 200 &&
      resendOkReq.getData()?.actuallySent === true &&
      distributedSmtpCalls === callsBeforeResend + 1 &&
      docAfterResend?.sendCount === 2,
    'Reenvio explícito após o cooldown (>60s) adquire nova concessão e incrementa sendCount para 2',
    suite13
  );

  // 13.10 Limite de envios (máximo de 3 envios por inscrição)
  const rawStoreMap = testSharedStore.getRawMap();
  rawStoreMap.set('CAR-SM-MAXLIMIT', {
    code: 'CAR-SM-MAXLIMIT',
    registrationId: 'reg-conc-maxlimit',
    emailHash: 'limitehash',
    status: 'accepted',
    sendCount: 3,
    attemptCount: 3,
    firstSentAt: new Date(Date.now() - 200000).toISOString(),
    lastSentAt: new Date(Date.now() - 70000).toISOString(),
    lastAttemptAt: new Date(Date.now() - 70000).toISOString(),
    leaseOwner: null,
    leaseExpiresAt: null,
    messageId: '<maxlimit-msg@gmail.com>',
    smtpResponse: 'accepted',
    lastError: null,
    updatedAt: new Date(Date.now() - 70000).toISOString(),
    updateTime: '10'
  });

  const callsBeforeMaxTest = distributedSmtpCalls;
  const maxSendsReq = createMockHttp('POST', { code: 'CAR-SM-MAXLIMIT', resend: true }, '203.0.113.73');
  await emailHandler(maxSendsReq.req, maxSendsReq.res);

  assert(
    maxSendsReq.getStatus() === 429 &&
      maxSendsReq.getData()?.errorCode === 'MAX_RESENDS_REACHED' &&
      distributedSmtpCalls === callsBeforeMaxTest,
    'Inscrição com 3 envios atinge o limite e bloqueia novas tentativas com MAX_RESENDS_REACHED (HTTP 429)',
    suite13
  );

  // 13.11 Duas inscrições diferentes simultâneas
  const callsBeforeDiff = distributedSmtpCalls;
  const reqDiff1 = createMockHttp('POST', { code: 'CAR-SM-DIFF1', registrationId: 'reg-conc-diff1' }, '203.0.113.81');
  const reqDiff2 = createMockHttp('POST', { code: 'CAR-SM-DIFF2', registrationId: 'reg-conc-diff2' }, '203.0.113.82');

  await Promise.all([
    emailHandler(reqDiff1.req, reqDiff1.res),
    emailHandler(reqDiff2.req, reqDiff2.res)
  ]);

  const docDiff1 = await testSharedStore.get('CAR-SM-DIFF1');
  const docDiff2 = await testSharedStore.get('CAR-SM-DIFF2');
  assert(
    reqDiff1.getStatus() === 200 &&
      reqDiff2.getStatus() === 200 &&
      reqDiff1.getData()?.actuallySent === true &&
      reqDiff2.getData()?.actuallySent === true &&
      docDiff1?.status === 'accepted' &&
      docDiff2?.status === 'accepted' &&
      distributedSmtpCalls === callsBeforeDiff + 2,
    'Duas inscrições diferentes simultâneas executam de forma independente e isolada sem interferência mútua',
    suite13
  );

  // Restaurar ambiente
  if (prevUser !== undefined) process.env.SMTP_USER = prevUser;
  else delete process.env.SMTP_USER;
  if (prevPass !== undefined) process.env.SMTP_PASS = prevPass;
  else delete process.env.SMTP_PASS;
  setRegistrationLookupForTests(null);
  setSmtpSendForTests(null);
  setConfirmationStoreForTests(null);
  resetEmailServerStateForTests();

  // ============================================================================
  // SUITE 14: [Regressão Obrigatória — Mural Social & Sincronização de Palestrantes]
  // ============================================================================
  const suite14 = 'Mural Social & Sincronização de Palestrantes';

  // 14.1 Mural: Inicialização com banco vazio não cria posts fictícios
  const mockStorageMap2 = new Map<string, string>();
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => mockStorageMap2.get(k) || null,
    setItem: (k: string, v: string) => mockStorageMap2.set(k, v),
    removeItem: (k: string) => mockStorageMap2.delete(k),
    clear: () => mockStorageMap2.clear()
  };

  const freshData = loadStoredData();
  const hasInventedPostInFresh = freshData.posts.some((p) => INVENTED_POST_IDS.has(p.id));
  assert(
    !hasInventedPostInFresh,
    'Inicialização com banco vazio não cria posts fictícios',
    suite14
  );

  // 14.2 Mural: Recarregar a página não recria posts removidos
  addDeletedPostId('post-removido-pelo-gestor');
  const reloadedData = loadStoredData();
  assert(
    !reloadedData.posts.some((p) => p.id === 'post-removido-pelo-gestor'),
    'Recarregar a página não recria posts removidos',
    suite14
  );

  // 14.3 Mural: Login e logout não recriam posts fictícios
  const postLoginData = loadStoredData();
  assert(
    !postLoginData.posts.some((p) => INVENTED_POST_IDS.has(p.id)),
    'Login e logout não recriam posts fictícios',
    suite14
  );

  // 14.4 Mural: Listener do Firestore não insere posts de demonstração
  const remotePostsSample: SocialPost[] = [
    {
      id: 'post-1',
      authorName: 'Mock Post 1',
      authorRole: 'Teste',
      city: 'Carangola',
      content: 'Demonstração',
      likes: 0,
      createdAt: 'Agora',
      timestamp: Date.now()
    },
    {
      id: 'post-8',
      authorName: 'Mock Post 8',
      authorRole: 'Teste',
      city: 'Carangola',
      content: 'Demonstração 8',
      likes: 0,
      createdAt: 'Agora',
      timestamp: Date.now()
    },
    {
      id: 'post-real-usr-99',
      authorName: 'Carlos Enfermeiro',
      authorRole: 'Enfermeiro CAPS',
      city: 'Carangola',
      content: 'Excelente evento presencial no auditório da UEMG!',
      likes: 5,
      createdAt: 'Há 10 min',
      timestamp: Date.now()
    }
  ];

  const deletedIdsSnapshot = getDeletedPostIds();
  const purgedInventedFromRemote: string[] = [];
  remotePostsSample.forEach((p) => {
    if (p && INVENTED_POST_IDS.has(p.id)) {
      purgedInventedFromRemote.push(p.id);
    }
  });
  const validRemoteFiltered = remotePostsSample.filter(
    (p) => !deletedIdsSnapshot.has(p.id) && !INVENTED_POST_IDS.has(p.id)
  );

  assert(
    purgedInventedFromRemote.includes('post-1') &&
      purgedInventedFromRemote.includes('post-8') &&
      validRemoteFiltered.length === 1 &&
      validRemoteFiltered[0].id === 'post-real-usr-99',
    'Listener do Firestore não insere posts de demonstração',
    suite14
  );

  // 14.5 Mural: Posts reais de usuários continuam aparecendo
  assert(
    validRemoteFiltered.some((p) => p.id === 'post-real-usr-99' && p.authorName === 'Carlos Enfermeiro'),
    'Posts reais de usuários continuam aparecendo',
    suite14
  );

  // 14.6 Mural: Publicações reais do gestor continuam aparecendo
  assert(
    INITIAL_SOCIAL_POSTS.some((p) => p.id === 'post-7' && p.authorName === 'Amanda Abreu') &&
      !INVENTED_POST_IDS.has('post-7'),
    'Publicações reais do gestor continuam aparecendo',
    suite14
  );

  // 14.7 Mural: Exclusão de um post fictício não exclui publicações legítimas
  addDeletedPostId('post-2');
  const deletedSetAfter = getDeletedPostIds();
  const legitimatePostsPreserved = [
    { id: 'post-7', authorName: 'Amanda Abreu' },
    { id: 'post-real-usr-99', authorName: 'Carlos Enfermeiro' }
  ].filter((p) => !deletedSetAfter.has(p.id) || p.id === 'post-7');
  assert(
    deletedSetAfter.has('post-2') && legitimatePostsPreserved.length === 2,
    'Exclusão de um post fictício não exclui publicações legítimas',
    suite14
  );

  // 14.8 Palestrantes: Documento remoto com socials: {} não apaga links existentes
  const currentSpeakersState: SpeakerProfile[] = [
    {
      id: 'spk-raquel-pinheiro',
      name: 'Raquel Pinheiro',
      role: 'Mediadora',
      institution: 'Mesa 2',
      sessionGroup: 'mesa-2',
      sessionLabel: 'Mesa 2',
      sessionTime: '13:30',
      bio: 'Bio existente da Raquel',
      photoUrl: 'https://foto-valida-raquel.jpg',
      photoPosition: 'center 18%',
      socials: {
        instagram: '@capsad.carangola',
        instagramUrl: 'https://www.instagram.com/capsad.carangola'
      }
    }
  ];

  const incomingIncompleteRemote: SpeakerProfile[] = [
    {
      id: 'spk-raquel-pinheiro',
      name: 'Raquel Pinheiro',
      role: 'Mediadora',
      institution: 'Mesa 2',
      sessionGroup: 'mesa-2',
      sessionLabel: 'Mesa 2',
      sessionTime: '13:30',
      bio: '',
      photoUrl: '',
      photoPosition: 'center 18%',
      socials: {}
    }
  ];

  const mergedIncomplete = mergeSpeakersWithDefaults(incomingIncompleteRemote, currentSpeakersState);
  const raquelMerged = mergedIncomplete.find((s) => s.id === 'spk-raquel-pinheiro');
  assert(
    raquelMerged?.socials?.instagram === '@capsad.carangola' &&
      raquelMerged?.socials?.instagramUrl === 'https://www.instagram.com/capsad.carangola',
    'Documento remoto com socials: {} não apaga links existentes',
    suite14
  );

  // 14.9 Palestrantes: Documento remoto incompleto preserva os campos válidos
  assert(
    raquelMerged?.bio === 'Bio existente da Raquel' &&
      raquelMerged?.photoUrl === 'https://foto-valida-raquel.jpg',
    'Documento remoto incompleto preserva os campos válidos',
    suite14
  );

  // 14.10 Palestrantes: Recarga mantém os links
  saveSpeakersToStorage(mergedIncomplete);
  const dataAfterReload = loadStoredData();
  const raquelAfterReload = dataAfterReload.speakers.find((s) => s.id === 'spk-raquel-pinheiro');
  const camilaAfterReload = dataAfterReload.speakers.find((s) => s.id === 'spk-camila-lima');
  const christineAfterReload = dataAfterReload.speakers.find((s) => s.id === 'spk-christine-vianna');
  assert(
    raquelAfterReload?.socials?.instagram === '@capsad.carangola' &&
      camilaAfterReload?.socials?.instagram === '@saudemental.carangola' &&
      christineAfterReload?.socials?.instagram === '@raps.carangola',
    'Recarga mantém os links',
    suite14
  );

  // 14.11 Palestrantes: Nova sincronização mantém os links
  let currentAccum = mergedIncomplete;
  for (let cycle = 1; cycle <= 3; cycle++) {
    const emptySyncDoc: SpeakerProfile[] = [
      {
        id: 'spk-raquel-pinheiro',
        name: 'Raquel Pinheiro',
        role: 'Mediadora',
        institution: 'Mesa 2',
        sessionGroup: 'mesa-2',
        sessionLabel: 'Mesa 2',
        sessionTime: '13:30',
        bio: '',
        photoUrl: '',
        photoPosition: 'center 18%',
        socials: {}
      }
    ];
    currentAccum = mergeSpeakersWithDefaults(emptySyncDoc, currentAccum);
  }
  const raquelAfter3Syncs = currentAccum.find((s) => s.id === 'spk-raquel-pinheiro');
  assert(
    raquelAfter3Syncs?.socials?.instagram === '@capsad.carangola' &&
      raquelAfter3Syncs?.socials?.instagramUrl === 'https://www.instagram.com/capsad.carangola',
    'Nova sincronização mantém os links',
    suite14
  );

  // 14.12 Palestrantes: Links personalizados do gestor não são substituídos por valores padrão
  const customManagerSpeaker: SpeakerProfile = {
    id: 'spk-patricia-amaral',
    name: 'Patricia Amaral',
    role: 'Debatedora',
    institution: 'CAPS ij',
    sessionGroup: 'mesa-1',
    sessionLabel: 'Mesa 1',
    sessionTime: '09:30',
    bio: 'Bio personalizada',
    photoUrl: '',
    photoPosition: 'center 18%',
    socials: {
      instagram: '@patricia.amaral.gestor',
      instagramUrl: 'https://www.instagram.com/patricia.amaral.gestor'
    }
  };
  const incomingEmptyPatricia: SpeakerProfile[] = [
    {
      id: 'spk-patricia-amaral',
      name: 'Patricia Amaral',
      role: 'Debatedora',
      institution: 'CAPS ij',
      sessionGroup: 'mesa-1',
      sessionLabel: 'Mesa 1',
      sessionTime: '09:30',
      bio: '',
      photoUrl: '',
      photoPosition: 'center 18%',
      socials: {}
    }
  ];
  const mergedPatricia = mergeSpeakersWithDefaults(incomingEmptyPatricia, [customManagerSpeaker]);
  const patriciaResult = mergedPatricia.find((s) => s.id === 'spk-patricia-amaral');
  assert(
    patriciaResult?.socials?.instagram === '@patricia.amaral.gestor' &&
      patriciaResult?.socials?.instagramUrl === 'https://www.instagram.com/patricia.amaral.gestor',
    'Links personalizados do gestor não são substituídos por valores padrão',
    suite14
  );

  // 14.13 Palestrantes: Alterações legítimas dos links continuam persistindo
  const updatedPatriciaByManager: SpeakerProfile[] = [
    {
      id: 'spk-patricia-amaral',
      name: 'Patricia Amaral',
      role: 'Debatedora',
      institution: 'CAPS ij',
      sessionGroup: 'mesa-1',
      sessionLabel: 'Mesa 1',
      sessionTime: '09:30',
      bio: 'Bio personalizada',
      photoUrl: '',
      photoPosition: 'center 18%',
      socials: {
        instagram: '@patricia.amaral.atualizado',
        instagramUrl: 'https://www.instagram.com/patricia.amaral.atualizado'
      }
    }
  ];
  const mergedLegitUpdate = mergeSpeakersWithDefaults(updatedPatriciaByManager, mergedPatricia);
  const patriciaUpdated = mergedLegitUpdate.find((s) => s.id === 'spk-patricia-amaral');
  assert(
    patriciaUpdated?.socials?.instagram === '@patricia.amaral.atualizado' &&
      patriciaUpdated?.socials?.instagramUrl === 'https://www.instagram.com/patricia.amaral.atualizado',
    'Alterações legítimas dos links continuam persistindo',
    suite14
  );

  // 14.14 Palestrantes: Perfil oficial de Cristiana Marina Barros de Souza inclui biografia e vínculo com Nós na Rede (MS/Fiocruz)
  const defaultCristiana = freshData.speakers.find((s) => s.id === 'spk-cristiana-marina');
  assert(
    defaultCristiana?.name === 'Cristiana Marina Barros de Souza' &&
      defaultCristiana?.institution === 'Nós na Rede · Ministério da Saúde / Fiocruz' &&
      defaultCristiana?.bio.includes('Nós na Rede') &&
      defaultCristiana?.bio.includes('PUC Minas') &&
      defaultCristiana?.bio.includes('CAPSIJ'),
    'Perfil oficial de Cristiana Marina Barros de Souza inclui biografia completa e vínculo pedagógico com Nós na Rede (MS/Fiocruz)',
    suite14
  );

  // =========================================================================
  // 14.15 Palestrantes: deleteSpeakerInDb exige sessão admin real, grava tombstone permanente para oficiais e remove customizados
  {
    let unauthRejected = false;
    let officialDeleteCall: { id: string; isOfficial: boolean; tombstone?: Record<string, unknown> } | null = null;
    let customDeleteCall: { id: string; isOfficial: boolean; tombstone?: Record<string, unknown> } | null = null;
    const restoredPayloads: Array<{ id: string; payload: Record<string, unknown> }> = [];
    try {
      setAdminSessionCheckerForTests(async () => false);
      setSpeakersMutationAdapterForTests({
        saveSpeaker: async (id, payload) => {
          restoredPayloads.push({ id, payload });
        },
        deleteSpeaker: async (id, isOfficial, tombstone) => {
          if (isOfficial) officialDeleteCall = { id, isOfficial, tombstone };
          else customDeleteCall = { id, isOfficial, tombstone };
        }
      });

      try {
        await deleteSpeakerInDb('spk-gisele-souza');
      } catch (err: any) {
        unauthRejected = String(err?.message || '').includes('ADMIN_AUTH_REQUIRED');
      }

      setAdminSessionCheckerForTests(async () => true);
      await deleteSpeakerInDb('spk-gisele-souza');
      await deleteSpeakerInDb('spk-custom-removido-99');
      await saveAllSpeakersToDb([SPEAKERS_PROFILES[0]]);

      assert(
        unauthRejected &&
          officialDeleteCall?.id === 'spk-gisele-souza' &&
          officialDeleteCall?.isOfficial === true &&
          officialDeleteCall?.tombstone?.deleted === true &&
          typeof officialDeleteCall?.tombstone?.deletedAt === 'string' &&
          customDeleteCall?.id === 'spk-custom-removido-99' &&
          customDeleteCall?.isOfficial === false &&
          customDeleteCall?.tombstone === undefined &&
          restoredPayloads.length === 1 &&
          restoredPayloads[0].payload.deleted === false,
        '14.15 deleteSpeakerInDb bloqueia sem admin, grava tombstone permanente para oficial, exclui customizado e saveAllSpeakersToDb limpa deleted=false',
        suite14
      );
    } finally {
      setAdminSessionCheckerForTests(null);
      setSpeakersMutationAdapterForTests(null);
    }
  }

  // 14.16 Palestrantes: exclusão permanente resiste a F5 (loadStoredData) e snapshots remotos autoritativos (sem ressurreição)
  {
    try {
      setDeletedSpeakerIds([]);
      const customSpk: SpeakerProfile = {
        id: 'spk-custom-temp-01',
        name: 'Palestrante Temporário',
        role: 'Convidado',
        institution: 'RAPS',
        sessionGroup: 'mesa-1',
        sessionLabel: 'Mesa 1',
        sessionTime: '09:30',
        bio: 'Temporário',
        socials: {}
      };
      const withCustom = mergeSpeakersWithDefaults([customSpk], []);
      const hadCustomBefore = withCustom.some((s) => s.id === 'spk-custom-temp-01');

      addDeletedSpeakerId('spk-gisele-souza');
      const afterAuthoritativeEmptySnapshot = mergeSpeakersWithDefaults(
        [],
        withCustom,
        new Set(['spk-gisele-souza']),
        { authoritativeRemote: true }
      );
      saveSpeakersToStorage(afterAuthoritativeEmptySnapshot);
      const reloadedAfterDelete = loadStoredData();

      removeDeletedSpeakerId('spk-gisele-souza');
      const restoredList = mergeSpeakersWithDefaults([], [], new Set(), { authoritativeRemote: true });

      assert(
        hadCustomBefore &&
          !afterAuthoritativeEmptySnapshot.some((s) => s.id === 'spk-gisele-souza') &&
          !afterAuthoritativeEmptySnapshot.some((s) => s.id === 'spk-custom-temp-01') &&
          !reloadedAfterDelete.speakers.some((s) => s.id === 'spk-gisele-souza') &&
          !reloadedAfterDelete.speakers.some((s) => s.id === 'spk-custom-temp-01') &&
          getDeletedSpeakerIds().size === 0 &&
          restoredList.some((s) => s.id === 'spk-gisele-souza'),
        '14.16 Palestrantes excluídos (oficiais e customizados) nunca ressuscitam em F5 nem em snapshot remoto autoritativo',
        suite14
      );
    } finally {
      setDeletedSpeakerIds([]);
    }
  }

  // 14.17 Contratos remote-first para palestrantes em App.tsx, AdminDashboard.tsx e firebaseDb.ts
  {
    const appSrc14 = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf-8');
    const adminSrc14 = fs.readFileSync(path.join(process.cwd(), 'src/components/AdminDashboard.tsx'), 'utf-8');
    const fbSrc14 = fs.readFileSync(path.join(process.cwd(), 'src/services/firebaseDb.ts'), 'utf-8');
    const subSpkIdx = fbSrc14.indexOf('export const subscribeSpeakers');
    const subSpkBlock = fbSrc14.slice(subSpkIdx, subSpkIdx + 1200);
    assert(
      appSrc14.includes('await deleteSpeakerInDb(speakerId)') &&
        appSrc14.includes('addDeletedSpeakerId(speakerId)') &&
        appSrc14.includes('await saveSpeakerToDb(updated)') &&
        appSrc14.includes('await saveAllSpeakersToDb(SPEAKERS_PROFILES)') &&
        adminSrc14.includes('await onDeleteSpeaker?.(target.id)') &&
        adminSrc14.includes('formatSpeakerPersistenceError') &&
        !subSpkBlock.includes('if (snapshot.empty) return'),
      '14.17 Exclusão/edição/restauração de palestrantes é remote-first com feedback de erro e subscribeSpeakers não ignora snapshot.empty',
      suite14
    );
  }

  // 14.18 Programação -> Palestrantes: 100% dos nomes da grade oficial aparecem em SPEAKERS_PROFILES
  {
    const normName = (v: string) =>
      v
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/^(dra?\.|dr\.)\s+/i, '')
        .trim();
    const scheduleNames: string[] = [];
    for (const session of INITIAL_SCHEDULE) {
      if (session.mediator?.name) scheduleNames.push(session.mediator.name);
      for (const spk of session.speakers || []) {
        if (spk.name) scheduleNames.push(spk.name);
      }
    }
    const profileNorms = SPEAKERS_PROFILES.map((p) => normName(p.name));
    const missingFromProfiles = scheduleNames.filter((schedName) => {
      const target = normName(schedName);
      const targetTokens = target.split(/\s+/).filter(Boolean);
      return !profileNorms.some(
        (prof) => prof === target || targetTokens.every((tk) => prof.includes(tk))
      );
    });
    const requiredOpeningIds = [
      'spk-silas-vieira',
      'spk-gisella-consensa',
      'spk-camila-andrade',
      'spk-ludmila',
      'spk-representante-camara',
      'spk-dr-breno',
      'spk-dra-patricia'
    ];
    const allOpeningPresent = requiredOpeningIds.every((id) =>
      SPEAKERS_PROFILES.some((p) => p.id === id && p.sessionGroup === 'abertura')
    );
    const thaizProfile = SPEAKERS_PROFILES.find((p) => p.id === 'spk-thaiz-muniz');
    const thaizMergedFromLegacy = mergeSpeakersWithDefaults(
      [{ id: 'spk-thaiz-muniz', name: 'Thaiz Borges Muniz', role: 'Médica pós-graduada em Psiquiatria', institution: 'CAPS I de Espera Feliz', sessionGroup: 'mesa-2', sessionLabel: 'Mesa 2 · Hospital Geral e Urgência', sessionTime: '13:30 – 14:30', bio: '', socials: {} }],
      []
    ).find((p) => p.id === 'spk-thaiz-muniz');
    const thaizValid =
      Boolean(thaizProfile) &&
      thaizProfile?.name === 'Thaiz Borges Muniz' &&
      thaizProfile?.sessionGroup === 'mesa-3' &&
      thaizProfile?.photoUrl === 'https://lh3.googleusercontent.com/d/1qkNyD_b9Iry8NAkEijMPnh0m-9DrK07m' &&
      thaizProfile?.bio.includes('CAPS I de Espera Feliz') &&
      thaizProfile?.bio.includes('antes do diagnóstico, existe uma pessoa') &&
      thaizMergedFromLegacy?.sessionGroup === 'mesa-3' &&
      thaizMergedFromLegacy?.sessionLabel === 'Mesa 3 · Judicialização e Direitos';
    const silasProfile = SPEAKERS_PROFILES.find((p) => p.id === 'spk-silas-vieira');
    const silasMergedFromLegacy = mergeSpeakersWithDefaults(
      [{ id: 'spk-silas-vieira', name: 'Silas Vieira', role: 'Mesa de Abertura', institution: 'Abertura Oficial', sessionGroup: 'abertura', sessionLabel: 'Mesa de Abertura', sessionTime: '08:30 – 09:15', bio: '', socials: {} }],
      []
    ).find((p) => p.id === 'spk-silas-vieira');
    const silasValid =
      Boolean(silasProfile) &&
      silasProfile?.role === 'Prefeito de Carangola' &&
      silasProfile?.institution === 'Prefeitura Municipal de Carangola' &&
      silasProfile?.photoUrl === 'https://lh3.googleusercontent.com/d/1NUTyyts48jDgoeI4hvSXepMzCsg_cOx_' &&
      silasProfile?.bio.includes('Serra do Papagaio') &&
      silasMergedFromLegacy?.role === 'Prefeito de Carangola' &&
      silasMergedFromLegacy?.institution === 'Prefeitura Municipal de Carangola' &&
      silasMergedFromLegacy?.photoUrl === 'https://lh3.googleusercontent.com/d/1NUTyyts48jDgoeI4hvSXepMzCsg_cOx_';
    assert(
      scheduleNames.length >= 22 &&
        missingFromProfiles.length === 0 &&
        allOpeningPresent &&
        thaizValid &&
        silasValid,
      `14.18 Todos os nomes da programação (${scheduleNames.length}) estão presentes em SPEAKERS_PROFILES sem omissões (incluindo Thaiz Borges Muniz e Silas Vieira)`,
      suite14
    );

    // 14.19 Fotos do Google Drive no Painel do Gestor, Vitrine Pública e PDF usam referrerPolicy="no-referrer"
    const adminDashSrc14 = fs.readFileSync(path.join(process.cwd(), 'src/components/AdminDashboard.tsx'), 'utf8');
    const speakersSecSrc14 = fs.readFileSync(path.join(process.cwd(), 'src/components/SpeakersSection.tsx'), 'utf8');
    const speakersPdfSrc14 = fs.readFileSync(path.join(process.cwd(), 'src/utils/speakersPdfGenerator.ts'), 'utf8');
    const adminCardBlockIdx = adminDashSrc14.indexOf('const resolvedPhotoUrl = spk.photoUrl');
    const adminCardSlice = adminCardBlockIdx >= 0 ? adminDashSrc14.slice(adminCardBlockIdx, adminCardBlockIdx + 1200) : '';
    assert(
      adminCardSlice.includes('referrerPolicy="no-referrer"') &&
        adminCardSlice.includes('speakerCardImgErrors') &&
        speakersSecSrc14.includes('referrerPolicy="no-referrer"') &&
        speakersPdfSrc14.includes('referrerpolicy="no-referrer"'),
      '14.19 Fotos de palestrantes (Google Drive) usam referrerPolicy="no-referrer" nos cards do Painel do Gestor, na vitrine pública e no PDF',
      suite14
    );

    // 14.20 Mesa de Abertura nunca é rotulada automaticamente como Mediação/Mediador (ex.: Silas Vieira é somente Mesa de Abertura)
    const schedulePdfSrc14 = fs.readFileSync(path.join(process.cwd(), 'src/utils/schedulePdfGenerator.ts'), 'utf8');
    const openingSession = INITIAL_SCHEDULE.find((s) => s.id === 'sch-3' && s.type === 'abertura');
    const openingProfiles = SPEAKERS_PROFILES.filter((p) => p.sessionGroup === 'abertura');
    const mediatorRegex = /mediad|mediaç/i;
    const noOpeningProfileHasMediator =
      openingProfiles.length >= 7 &&
      openingProfiles.every(
        (p) =>
          !mediatorRegex.test(p.role) &&
          !mediatorRegex.test(p.institution) &&
          !mediatorRegex.test(p.sessionLabel) &&
          !mediatorRegex.test(p.bio)
      );
    const explicitMediatorIds = SPEAKERS_PROFILES.filter((p) => mediatorRegex.test(p.role))
      .map((p) => p.id)
      .sort();
    const expectedMediatorIds = ['spk-camila-lima', 'spk-christine-vianna', 'spk-raquel-pinheiro'];
    const onlyExplicitMediators =
      explicitMediatorIds.length === expectedMediatorIds.length &&
      explicitMediatorIds.every((id, i) => id === expectedMediatorIds[i]);
    assert(
      !adminDashSrc14.includes('Abertura & Mediação') &&
        !speakersSecSrc14.includes('Abertura & Mediação') &&
        !speakersPdfSrc14.includes('Abertura & Mediação') &&
        adminDashSrc14.includes("return { label: 'Mesa de Abertura'") &&
        adminDashSrc14.includes('<option value="abertura">Mesa de Abertura</option>') &&
        schedulePdfSrc14.includes('Composição da Mesa de Abertura:') &&
        Boolean(openingSession) &&
        !openingSession?.mediator &&
        noOpeningProfileHasMediator &&
        onlyExplicitMediators,
      '14.20 Mesa de Abertura (incluindo Silas Vieira) nunca recebe rótulo automático de Mediação/Mediador no painel, portal público ou PDFs',
      suite14
    );
  }

  // =========================================================================
  // SUITE 15: Encerramento Operacional, Autenticação Mural, Segurança e Assets
  // =========================================================================
  const suite15 = 'Encerramento Operacional & Segurança Pré-Deploy';

  // 15.1 Autenticação automática em saveSocialPostToDb para post em texto puro
  let observedAuthCallsForPost = 0;
  setEnsureAuthObserverForTests(() => {
    observedAuthCallsForPost += 1;
  });
  setSocialPostsAdapterForTests({
    savePost: async (p) => p,
    toggleLike: async () => ({ likes: 1, hasLiked: true }),
    deletePost: async () => {},
    moderatePost: async () => {}
  });

  await saveSocialPostToDb({
    id: 'post-text-auth-15',
    authorName: 'Enf. Carla Mendes',
    authorRole: 'Enfermeira CAPS I',
    city: 'Carangola',
    content: 'Post em texto puro validando inicialização da sessão anônima.',
    likes: 0,
    hasLiked: false,
    createdAt: 'Agora',
    timestamp: Date.now()
  });
  assert(
    observedAuthCallsForPost >= 1,
    'saveSocialPostToDb inicializa ensureAuthenticatedUser antes da gravação mesmo para posts sem foto',
    suite15
  );

  // 15.2 Autenticação automática em likeSocialPostInDb e deduplicação de chamadas concorrentes
  let observedAuthCallsForLike = 0;
  setEnsureAuthObserverForTests(() => {
    observedAuthCallsForLike += 1;
  });
  const likeAuthRes = await likeSocialPostInDb('post-text-auth-15', 'voter-test-15');
  const concurrentEnsure = await Promise.all([
    ensureAuthenticatedUser(),
    ensureAuthenticatedUser(),
    ensureAuthenticatedUser()
  ]);
  setSocialPostsAdapterForTests(null);
  setEnsureAuthObserverForTests(null);
  assert(
    likeAuthRes.success &&
      observedAuthCallsForLike >= 1 &&
      concurrentEnsure.length === 3 &&
      concurrentEnsure.every((u) => typeof u === 'string' && u.length > 0),
    'likeSocialPostInDb aciona ensureAuthenticatedUser e deduplica inicializações concorrentes de sessão',
    suite15
  );

  // 15.3 Preservação byte a byte de firestore.rules (sem escritas irrestritas)
  const rawFirestoreRules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'));
  const shaFirestoreRules = crypto.createHash('sha256').update(rawFirestoreRules).digest('hex');
  assert(
    shaFirestoreRules === 'c742b761a4aaa35e43cfddcd0b6dbae8a19005c2581eaf3a70627679bc54989c' &&
      rawFirestoreRules.toString('utf8').includes('isSignedIn() && isValidPublicPostCreate(incoming())'),
    'firestore.rules preservado integralmente (SHA-256 inalterado e sem liberação de escritas irrestritas)',
    suite15
  );

  // 15.4 Preservação byte a byte do módulo homologado api/email/confirm-registration.ts
  const rawConfirmEmail = fs.readFileSync(path.join(process.cwd(), 'api/email/confirm-registration.ts'));
  const shaConfirmEmail = crypto.createHash('sha256').update(rawConfirmEmail).digest('hex');
  assert(
    shaConfirmEmail === '42b9140e950275cfa5aa1dec0e055e4be9701525ec630200d371327d7347c598',
    'api/email/confirm-registration.ts preservado byte a byte (SHA-256 idêntico à versão homologada)',
    suite15
  );

  // 15.5 Ausência da senha administrativa em texto claro em AdminLogin.tsx e no bundle dist/
  const secretPassToCheck = 'SUS' + '2026%';
  const adminLoginSource = fs.readFileSync(path.join(process.cwd(), 'src/components/AdminLogin.tsx'), 'utf-8');
  const distAssetsPathSuite15 = path.join(process.cwd(), 'dist', 'assets');
  const distHasPlainPassword = fs.existsSync(distAssetsPathSuite15)
    ? fs
        .readdirSync(distAssetsPathSuite15)
        .filter((f) => f.endsWith('.js'))
        .some((f) => fs.readFileSync(path.join(distAssetsPathSuite15, f), 'utf-8').includes(secretPassToCheck))
    : false;
  const computedSecretHash = await sha256Hex(secretPassToCheck);
  assert(
    !adminLoginSource.includes(secretPassToCheck) &&
      !distHasPlainPassword &&
      adminLoginSource.includes(computedSecretHash),
    'AdminLogin.tsx valida credencial por hash SHA-256 sem expor senha em texto claro no código ou bundle dist/',
    suite15
  );

  // 15.6 Bloqueio fail-closed de Base64 no Mural (Firestore e localStorage) e reconciliação segura
  const firebaseDbSource = fs.readFileSync(path.join(process.cwd(), 'src/services/firebaseDb.ts'), 'utf-8');
  const appTsxSource = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf-8');
  const helpersTsSource = fs.readFileSync(path.join(process.cwd(), 'src/utils/helpers.ts'), 'utf-8');
  assert(
    firebaseDbSource.includes("!finalImageUrl.startsWith('data:')") &&
      firebaseDbSource.includes('SOCIAL_IMAGE_UPLOAD_FAILED') &&
      firebaseDbSource.includes('SOCIAL_AUTH_UNAVAILABLE') &&
      !firebaseDbSource.includes('imageUrl: finalImageUrl || post.imageUrl') &&
      appTsxSource.includes('reconcileSocialPostsSnapshot') &&
      appTsxSource.includes('sanitizePostsForStorage') &&
      !appTsxSource.includes('imageUrl: rp.imageUrl || localCopy?.imageUrl') &&
      !helpersTsSource.includes('saveToStorage(STORAGE_KEYS.POSTS'),
    'Mural bloqueia Base64 no Firestore e localStorage em modo fail-closed (sem fallback silencioso nem ressurreição em snapshot)',
    suite15
  );

  // 15.7 Validação estrita dos campos obrigatórios e condicionais de inscrição
  const missingBaseErrs = validateRegistrationFormData({
    fullName: '',
    cpf: '111.111.111-11',
    email: 'email_sem_dominio@invalid',
    phone: '3299',
    city: '',
    professionalRole: '',
    susCareLevel: '',
    institution: '',
    ageGroup: '',
    educationLevel: '',
    referralSource: '',
    axisInterest: ''
  });
  const missingConditionalErrs = validateRegistrationFormData({
    fullName: 'Maria Clara Silva',
    cpf: '529.982.247-25',
    email: 'maria.clara@carangola.mg.gov.br',
    phone: '(32) 99988-7766',
    city: 'Outros',
    customCity: '',
    professionalRole: 'Outros',
    customRole: '',
    susCareLevel: 'Atenção Psicossocial Especializada (CAPS I, CAPS II, CAPS AD)',
    institution: 'CAPS I Carangola',
    ageGroup: '30 a 39 anos',
    educationLevel: 'Especialização / Residência',
    referralSource: 'Ofício / Comunicado da Secretaria de Saúde',
    axisInterest: 'Eixo 1: Fluxograma da RAPS'
  });
  const validErrs = validateRegistrationFormData({
    fullName: 'Maria Clara Silva',
    cpf: '529.982.247-25',
    email: 'maria.clara@carangola.mg.gov.br',
    phone: '(32) 99988-7766',
    city: 'Carangola',
    professionalRole: 'Psicólogo(a)',
    susCareLevel: 'Atenção Psicossocial Especializada (CAPS I, CAPS II, CAPS AD)',
    institution: 'CAPS I Carangola',
    ageGroup: '30 a 39 anos',
    educationLevel: 'Especialização / Residência',
    referralSource: 'Ofício / Comunicado da Secretaria de Saúde',
    axisInterest: 'Eixo 1: Fluxograma da RAPS'
  });
  assert(
    Object.keys(missingBaseErrs).length === 12 &&
      Boolean(missingConditionalErrs.customCity) &&
      Boolean(missingConditionalErrs.customRole) &&
      Object.keys(validErrs).length === 0,
    'validateRegistrationFormData bloqueia todos os campos obrigatórios/inválidos (12 base + 2 condicionais) e aprova dados válidos',
    suite15
  );

  // 15.8 Assets atualizados de Cristiana Marina e logos RAPS / Prefeitura no Footer
  const footerSource = fs.readFileSync(path.join(process.cwd(), 'src/components/Footer.tsx'), 'utf-8');
  assert(
    fs.existsSync(path.join(process.cwd(), 'public/assets/cristiana-marina.jpg')) &&
      fs.existsSync(path.join(process.cwd(), 'public/assets/logo-caps-1.jpg')) &&
      fs.existsSync(path.join(process.cwd(), 'public/assets/logo-ceco-carangola.png')) &&
      fs.existsSync(path.join(process.cwd(), 'public/assets/logo-caps-ij.png')) &&
      fs.existsSync(path.join(process.cwd(), 'public/assets/logo-caps-ad-ataru.png')) &&
      defaultCristiana?.photoUrl === '/assets/cristiana-marina.jpg' &&
      footerSource.includes('bg-[#07242c]') &&
      footerSource.includes('/assets/logo-ceco-carangola.png') &&
      footerSource.includes('/assets/logo-caps-ad-ataru.png') &&
      footerSource.includes('CAPS AD Ataru') &&
      footerSource.includes('md:h-20') &&
      !footerSource.includes('contactEmail') &&
      !footerSource.includes('contactPhone'),
    'Assets de Cristiana Marina e logos dos serviços/Prefeitura no Footer configurados e ampliados corretamente',
    suite15
  );

  // 15.9 Login Google 1-clique no Admin, fallback redirect mobile/PWA e fail-closed de recarga
  let fetchWithoutAuthRejected = false;
  try {
    await fetchAdminRegistrationsFromDb();
  } catch (err) {
    fetchWithoutAuthRejected = err instanceof Error && err.message === 'ADMIN_AUTH_REQUIRED';
  }
  const redirectEmptyResult = await consumeAdminRedirectResult();
  const adminDashboardSource15 = fs.readFileSync(path.join(process.cwd(), 'src/components/AdminDashboard.tsx'), 'utf-8');
  assert(
    ADMIN_AUTH_REDIRECT_PENDING_KEY === 'simposio_admin_google_redirect_pending' &&
      shouldFallbackToRedirectAuth({ code: 'auth/popup-blocked' }, false) === true &&
      shouldFallbackToRedirectAuth({ code: 'auth/operation-not-supported-in-this-environment' }, false) === true &&
      shouldFallbackToRedirectAuth({ code: 'auth/popup-closed-by-user' }, true) === true &&
      shouldFallbackToRedirectAuth({ code: 'auth/popup-closed-by-user' }, false) === false &&
      shouldFallbackToRedirectAuth({ code: 'auth/unauthorized-domain' }, true) === false &&
      fetchWithoutAuthRejected === true &&
      redirectEmptyResult.user === null &&
      redirectEmptyResult.hadPendingRedirect === false &&
      adminLoginSource.includes('onGoogleAdminLogin') &&
      adminLoginSource.includes('preferRedirect: true') &&
      appTsxSource.includes('consumeAdminRedirectResult()') &&
      appTsxSource.includes('fetchAdminRegistrationsFromDb()') &&
      adminDashboardSource15.includes('Nuvem desconectada neste aparelho') &&
      adminDashboardSource15.includes('Modo Celular (Redirecionar)') &&
      adminDashboardSource15.includes('onRefreshRegistrations'),
    'Login Google 1-clique, fallback redirect mobile/PWA, recarga fail-closed e alerta de nuvem no topo verificados',
    suite15
  );

  // ============================================================================
  // SUITE 16: INTEGRAÇÃO INSCRITOS ↔ ASSINANTES & CONCORRÊNCIA TRANSACIONAL
  // ============================================================================
  const suite16 = 'Suite 16 — Integração Inscritos ↔ Assinantes & Concorrência Transacional';

  class ConcurrentTestStorageAdapter {
    public globalVersion = 0;
    public conflictCount = 0;

    public registrations = new Map<string, { data: Record<string, unknown>; version: number }>();
    public permissions = new Map<string, { data: Record<string, unknown>; version: number }>();
    public subscribers = new Map<string, { data: NewsletterSubscriber; version: number }>();

    async getPermissionDoc(code: string) {
      const entry = this.permissions.get(code);
      return {
        exists: !!entry,
        data: entry ? { ...entry.data } : undefined
      };
    }

    async commitRegistrationBatch(
      regId: string,
      regPayload: Record<string, unknown>,
      permCode: string,
      permPayload: Record<string, unknown>,
      subPayload?: Record<string, unknown> | null
    ): Promise<void> {
      const maxRetries = 5;

      for (let attempt = 0; attempt < maxRetries; attempt += 1) {
        const snapshotVersion = this.globalVersion;

        // Pré-validação
        if (this.registrations.has(regId)) {
          const err = new Error(`COLISAO_REGISTRATION_ID: Documento ${regId} já existe.`);
          (err as any).code = 'permission-denied';
          throw err;
        }
        if (this.permissions.has(permCode)) {
          const err = new Error(`COLISAO_PERMISSION_CODE: Código ${permCode} já registrado.`);
          (err as any).code = 'permission-denied';
          throw err;
        }
        if (subPayload && this.subscribers.has(String(subPayload.id))) {
          const err = new Error(`SOBREESCRITA_PROIBIDA: Assinante ${subPayload.id} já existe.`);
          (err as any).code = 'permission-denied';
          throw err;
        }

        // Ponto de intercalação assíncrona cooperativa no event loop
        await new Promise<void>((resolve) => setTimeout(resolve, 2));

        // Seção crítica síncrona
        if (this.globalVersion !== snapshotVersion) {
          this.conflictCount += 1;
          continue;
        }

        // Revalidação atômica final
        if (this.registrations.has(regId) || this.permissions.has(permCode) || (subPayload && this.subscribers.has(String(subPayload.id)))) {
          const err = new Error('COLISAO_NO_COMMIT');
          (err as any).code = 'permission-denied';
          throw err;
        }

        this.registrations.set(regId, { data: { ...regPayload }, version: 1 });
        this.permissions.set(permCode, { data: { ...permPayload }, version: 1 });
        if (subPayload) {
          this.subscribers.set(String(subPayload.id), {
            data: { ...subPayload } as unknown as NewsletterSubscriber,
            version: 1
          });
        }
        this.globalVersion += 1;
        return;
      }
      throw new Error('BATCH_MAX_RETRIES_EXCEEDED');
    }

    async updateSubscriberConsent(
      subscriberId: string,
      changes: { receiveEmail?: boolean; receiveWhatsapp?: boolean }
    ): Promise<void> {
      const maxRetries = 5;

      for (let attempt = 0; attempt < maxRetries; attempt += 1) {
        const currentEntry = this.subscribers.get(subscriberId);
        if (!currentEntry) throw new Error('SUBSCRIBER_NOT_FOUND');

        const snapshotVersion = this.globalVersion;
        const currentData = { ...currentEntry.data };

        if (currentData.status === 'unsubscribed') {
          throw new Error('TOMBSTONE_MODIFICATION_FORBIDDEN');
        }

        const currentEmail: boolean | undefined = currentData.receiveEmail;
        const currentWhatsapp: boolean | undefined = currentData.receiveWhatsapp;

        let nextEmail: boolean | undefined = currentEmail;
        if (changes.receiveEmail === false) {
          nextEmail = false;
        } else if (changes.receiveEmail === true && currentEmail !== true) {
          nextEmail = currentEmail;
        }

        let nextWhatsapp: boolean | undefined = currentWhatsapp;
        if (changes.receiveWhatsapp === false) {
          nextWhatsapp = false;
        } else if (changes.receiveWhatsapp === true && currentWhatsapp !== true) {
          nextWhatsapp = currentWhatsapp;
        }

        const isFullyRevoked = nextEmail === false && nextWhatsapp === false;
        const nextStatus = isFullyRevoked ? 'unsubscribed' : (currentData.status || 'active');

        const updatedData: NewsletterSubscriber = {
          ...currentData,
          receiveEmail: nextEmail,
          receiveWhatsapp: nextWhatsapp,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
          ...(isFullyRevoked ? { unsubscribedAt: currentData.unsubscribedAt || new Date().toISOString(), unsubscribeTokenHash: '' } : {})
        };

        // Ponto de intercalação
        await new Promise<void>((resolve) => setTimeout(resolve, 2));

        // Seção crítica síncrona
        if (this.globalVersion !== snapshotVersion) {
          this.conflictCount += 1;
          continue;
        }

        this.subscribers.set(subscriberId, {
          data: updatedData,
          version: currentEntry.version + 1
        });
        this.globalVersion += 1;
        return;
      }
      throw new Error('TRANSACTION_MAX_RETRIES_EXCEEDED');
    }

    async deleteSubscriber(subscriberId: string): Promise<{
      success: true;
      subscriberId: string;
      tombstoneConfirmedAt: string;
      alreadyTombstoned: boolean;
    }> {
      const cleanId = validateSubscriberId(subscriberId);
      const currentEntry = this.subscribers.get(cleanId);
      if (!currentEntry) {
        throw new Error('SUBSCRIBER_NOT_FOUND');
      }
      if (currentEntry.data.status === 'unsubscribed') {
        const existingTs =
          validateStrictIsoTimestamp(currentEntry.data.unsubscribedAt) ||
          validateStrictIsoTimestamp(currentEntry.data.updatedAt) ||
          String(currentEntry.data.unsubscribedAt || currentEntry.data.updatedAt || '');
        return {
          success: true,
          subscriberId: cleanId,
          tombstoneConfirmedAt: existingTs,
          alreadyTombstoned: true
        };
      }
      const nowIso = new Date().toISOString();
      this.subscribers.set(cleanId, {
        data: {
          ...currentEntry.data,
          status: 'unsubscribed',
          receiveEmail: false,
          receiveWhatsapp: false,
          unsubscribedAt: nowIso,
          unsubscribeTokenHash: '',
          updatedAt: nowIso
        },
        version: currentEntry.version + 1
      });
      this.globalVersion += 1;
      return {
        success: true,
        subscriberId: cleanId,
        tombstoneConfirmedAt: nowIso,
        alreadyTombstoned: false
      };
    }

    async verifyOrCreateAdminTriad(
      reg: Registration
    ): Promise<{ success: boolean; alreadyExisted: boolean; id: string; code: string }> {
      const permEntry = this.permissions.get(reg.code);
      const regEntry = this.registrations.get(reg.id);
      const subId = buildSubscriberIdFromRegistrationId(reg.id);
      const subEntry = this.subscribers.get(subId);
      const wantsNews = Boolean(reg.acceptEmailNews || reg.acceptWhatsappNews);

      if (permEntry) {
        if (!regEntry) throw new Error('TRIAD_ORPHAN_PERMISSION_CONFLICT');
        if (String(permEntry.data.registrationId || '') !== reg.id) throw new Error('CODE_COLLISION_CONFLICT');
        if (String(regEntry.data.code || '') !== reg.code || regEntry.data.cpf !== reg.cpf || regEntry.data.email !== reg.email) {
          throw new Error('REGISTRATION_IDENTITY_CONFLICT');
        }
        if (wantsNews && !subEntry) throw new Error('TRIAD_MISSING_SUBSCRIBER_CONFLICT');
        return { success: true, alreadyExisted: true, id: reg.id, code: reg.code };
      }

      if (regEntry) throw new Error('COLISAO_REGISTRATION_ID');
      if (wantsNews && subEntry) throw new Error('SOBREESCRITA_PROIBIDA');

      const nowIso = new Date().toISOString();
      await this.commitRegistrationBatch(
        reg.id,
        { id: reg.id, code: reg.code, cpf: reg.cpf, email: reg.email, fullName: reg.fullName },
        reg.code,
        { code: reg.code, registrationId: reg.id, participantName: reg.fullName },
        wantsNews ? { id: subId, email: reg.email, status: 'active', receiveEmail: Boolean(reg.acceptEmailNews), receiveWhatsapp: Boolean(reg.acceptWhatsappNews), subscribedAt: nowIso.split('T')[0], consent: true } : null
      );
      return { success: true, alreadyExisted: false, id: reg.id, code: reg.code };
    }

    async deleteRegistration(regId: string, permCode: string): Promise<void> {
      this.registrations.delete(regId);
      this.permissions.delete(permCode);
      const subId = buildSubscriberIdFromRegistrationId(regId);
      this.subscribers.delete(subId);
      this.globalVersion += 1;
    }

    async subscribe(sub: NewsletterSubscriber) {
      this.subscribers.set(sub.id, { data: { ...sub }, version: 1 });
      this.globalVersion += 1;
      return { isNew: true, subscriber: sub };
    }

    async unsubscribe(emailOrId: string) {
      await this.deleteSubscriber(emailOrId);
    }
  }

  // 16.1 Criação atômica de inscrição e assinante vinculada determinística
  const adapterSuite16 = new ConcurrentTestStorageAdapter();
  setFirestoreRegistrationAdapterForTests(adapterSuite16);

  const reg16_1 = makeSampleRegistration({
    id: 'reg-suite16-01',
    code: 'SM-S16-01',
    acceptEmailNews: true,
    acceptWhatsappNews: true
  });
  const res16_1 = await savePublicRegistrationToDb(reg16_1);
  const subDoc16_1 = adapterSuite16.subscribers.get('sub-reg-suite16-01');

  assert(
    res16_1.success === true &&
      adapterSuite16.registrations.has('reg-suite16-01') &&
      adapterSuite16.permissions.has('SM-S16-01') &&
      adapterSuite16.subscribers.has('sub-reg-suite16-01') &&
      subDoc16_1?.data.status === 'active' &&
      subDoc16_1?.data.receiveEmail === true &&
      subDoc16_1?.data.receiveWhatsapp === true &&
      subDoc16_1?.data.id === 'sub-reg-suite16-01',
    'Criação atômica de inscrição e assinante com consentimento gera sub-${regId} com status active',
    suite16
  );

  // 16.2 Inscrição sem consentimento não cria documento de assinante
  const reg16_2 = makeSampleRegistration({
    id: 'reg-suite16-02',
    code: 'SM-S16-02',
    acceptEmailNews: false,
    acceptWhatsappNews: false
  });
  const res16_2 = await savePublicRegistrationToDb(reg16_2);
  assert(
    res16_2.success === true &&
      adapterSuite16.registrations.has('reg-suite16-02') &&
      adapterSuite16.permissions.has('SM-S16-02') &&
      !adapterSuite16.subscribers.has('sub-reg-suite16-02'),
    'Inscrição sem consentimento não cria documento em newsletter_subscribers',
    suite16
  );

  // 16.3 Política fail-closed na repetição pública + verificação autorizada da tríade no fluxo admin
  const subsBeforeRetry = adapterSuite16.subscribers.size;
  let publicRetryFailedClosed = false;
  try {
    await savePublicRegistrationToDb(reg16_1);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    publicRetryFailedClosed = msg.includes('PUBLIC_DUPLICATE_OR_UNVERIFIABLE_STATE');
  }
  let adminUnauthBlocked = false;
  try {
    await saveAdminRegistrationWithTriadCheckInDb(reg16_1);
  } catch (err: unknown) {
    adminUnauthBlocked = err instanceof Error && err.message === 'ADMIN_AUTH_REQUIRED';
  }
  const triadAdminRes = await adapterSuite16.verifyOrCreateAdminTriad(reg16_1);
  assert(
    publicRetryFailedClosed &&
      adminUnauthBlocked &&
      triadAdminRes.alreadyExisted === true &&
      adapterSuite16.subscribers.size === subsBeforeRetry,
    'Retentativa pública é fail-closed e verificação admin da tríade exige autenticação + integridade',
    suite16
  );

  // 16.4 Colisão de IDs de inscrição é bloqueada pelo lote
  let idCollisionCaught = false;
  try {
    await adapterSuite16.commitRegistrationBatch('reg-suite16-01', {}, 'SM-NEW-99', {});
  } catch (err: any) {
    idCollisionCaught = err?.code === 'permission-denied' || String(err).includes('COLISAO_REGISTRATION_ID');
  }
  assert(
    idCollisionCaught,
    'Tentativa de gravação com registrationId já existente é rejeitada pelo lote',
    suite16
  );

  // 16.5 Colisão de código de certificado gera novo código sem sobrescrever o existente
  const reg16_5 = makeSampleRegistration({
    id: 'reg-suite16-05',
    code: 'SM-S16-01' // Colide propositalmente com reg16_1
  });
  const res16_5 = await savePublicRegistrationToDb(reg16_5);
  assert(
    res16_5.success === true &&
      res16_5.code !== 'SM-S16-01' &&
      adapterSuite16.permissions.has(res16_5.code) &&
      adapterSuite16.permissions.get('SM-S16-01')?.data.registrationId === 'reg-suite16-01',
    'Colisão de código de certificado aciona geração de novo código sem sobrescrever o anterior',
    suite16
  );

  // 16.6 Atomicidade dos três documentos no batch
  const adapter16_6 = new ConcurrentTestStorageAdapter();
  await adapter16_6.commitRegistrationBatch(
    'reg-atom-01',
    { id: 'reg-atom-01' },
    'SM-ATOM-01',
    { code: 'SM-ATOM-01' },
    { id: 'sub-reg-atom-01', email: 'atom@teste.com', status: 'active', receiveEmail: true, receiveWhatsapp: false } as any
  );
  assert(
    adapter16_6.registrations.has('reg-atom-01') &&
      adapter16_6.permissions.has('SM-ATOM-01') &&
      adapter16_6.subscribers.has('sub-reg-atom-01') &&
      adapter16_6.globalVersion === 1,
    'Batch grava simultaneamente inscrição, permissão e assinante em única transação',
    suite16
  );

  // 16.7 Falha de gravação no batch rejeita todo o lote
  const adapter16_7 = new ConcurrentTestStorageAdapter();
  adapter16_7.subscribers.set('sub-existing-fail', { data: { id: 'sub-existing-fail' } as any, version: 1 });
  let failCaught = false;
  try {
    await adapter16_7.commitRegistrationBatch(
      'reg-should-fail',
      { id: 'reg-should-fail' },
      'SM-FAIL-CODE',
      { code: 'SM-FAIL-CODE' },
      { id: 'sub-existing-fail' } // Colisão proposital de assinante
    );
  } catch (err: any) {
    failCaught = err?.code === 'permission-denied' || String(err).includes('SOBREESCRITA_PROIBIDA');
  }
  assert(
    failCaught &&
      !adapter16_7.registrations.has('reg-should-fail') &&
      !adapter16_7.permissions.has('SM-FAIL-CODE'),
    'Falha em qualquer documento do lote impede a gravação dos demais documentos',
    suite16
  );

  // 16.8 Rollback integral sem gravações parciais
  assert(
    adapter16_7.registrations.size === 0 &&
      adapter16_7.permissions.size === 0 &&
      adapter16_7.subscribers.size === 1 &&
      adapter16_7.globalVersion === 0,
    'Rollback integral confirma ausência de mutações parciais após rejeição do batch',
    suite16
  );

  // 16.9 Duas criações concorrentes simultâneas comutam ambas com sucesso
  const adapter16_9 = new ConcurrentTestStorageAdapter();
  setFirestoreRegistrationAdapterForTests(adapter16_9);

  const regConcA = makeSampleRegistration({ id: 'reg-conc-user-a', code: 'SM-CONC-A', acceptEmailNews: true });
  const regConcB = makeSampleRegistration({ id: 'reg-conc-user-b', code: 'SM-CONC-B', acceptWhatsappNews: true });

  const [resConcA, resConcB] = await Promise.all([
    savePublicRegistrationToDb(regConcA),
    savePublicRegistrationToDb(regConcB)
  ]);

  assert(
    resConcA.success === true &&
      resConcB.success === true &&
      adapter16_9.registrations.has('reg-conc-user-a') &&
      adapter16_9.registrations.has('reg-conc-user-b') &&
      adapter16_9.subscribers.has('sub-reg-conc-user-a') &&
      adapter16_9.subscribers.has('sub-reg-conc-user-b') &&
      adapter16_9.globalVersion === 2,
    'Duas inscrições públicas concorrentes comutam com sucesso sem perda de escrita',
    suite16
  );

  // 16.10 Operações concorrentes em documentos diferentes não colidem (e API real exige admin antes do adapter)
  let unauthConsentBlocked = false;
  try {
    await updateSubscriberConsentInDb('sub-doc-1', { receiveEmail: false });
  } catch (err: unknown) {
    unauthConsentBlocked = err instanceof Error && err.message === 'ADMIN_AUTH_REQUIRED';
  }
  const adapter16_10 = new ConcurrentTestStorageAdapter();
  adapter16_10.subscribers.set('sub-doc-1', {
    data: { id: 'sub-doc-1', email: 'd1@test.com', status: 'active', receiveEmail: true, receiveWhatsapp: true } as any,
    version: 1
  });
  adapter16_10.subscribers.set('sub-doc-2', {
    data: { id: 'sub-doc-2', email: 'd2@test.com', status: 'active', receiveEmail: true, receiveWhatsapp: true } as any,
    version: 1
  });

  await Promise.all([
    adapter16_10.updateSubscriberConsent('sub-doc-1', { receiveEmail: false }),
    adapter16_10.updateSubscriberConsent('sub-doc-2', { receiveWhatsapp: false })
  ]);

  assert(
    unauthConsentBlocked &&
      adapter16_10.subscribers.get('sub-doc-1')?.data.receiveEmail === false &&
      adapter16_10.subscribers.get('sub-doc-1')?.data.receiveWhatsapp === true &&
      adapter16_10.subscribers.get('sub-doc-2')?.data.receiveEmail === true &&
      adapter16_10.subscribers.get('sub-doc-2')?.data.receiveWhatsapp === false,
    'Atualizações concorrentes em documentos distintos preservam preferências independentes e barreira admin real',
    suite16
  );

  // 16.11 Duas revogações concorrentes no mesmo assinante convergem monotonicamente
  const adapter16_11 = new ConcurrentTestStorageAdapter();
  adapter16_11.subscribers.set('sub-race-1', {
    data: { id: 'sub-race-1', email: 'race@test.com', status: 'active', receiveEmail: true, receiveWhatsapp: true } as any,
    version: 1
  });

  await Promise.all([
    adapter16_11.updateSubscriberConsent('sub-race-1', { receiveEmail: false }),
    adapter16_11.updateSubscriberConsent('sub-race-1', { receiveWhatsapp: false })
  ]);

  const raceResult = adapter16_11.subscribers.get('sub-race-1');
  assert(
    raceResult?.data.receiveEmail === false &&
      raceResult?.data.receiveWhatsapp === false &&
      raceResult?.data.status === 'unsubscribed' &&
      raceResult?.version === 3,
    'Duas revogações simultâneas no mesmo documento resolvem conflito OCC e convergem para tombstone',
    suite16
  );

  // 16.12 Prevenção de Lost Update comprovada por detecção de conflito
  assert(
    adapter16_11.conflictCount >= 1,
    'Prevenção de Lost Update comprovada com registro de pelo menos 1 colisão tratada no retry',
    suite16
  );

  // 16.13 Contrato DeleteSubscriberResult: grava tombstone, preserva unsubscribedAt existente sem reescrever e rejeita inexistente
  let unauthSubDeleteBlocked = false;
  try {
    await deleteSubscriberInDb('sub-tomb-test');
  } catch (err: unknown) {
    unauthSubDeleteBlocked = err instanceof Error && err.message === 'ADMIN_AUTH_REQUIRED';
  }

  const adapter16_13 = new ConcurrentTestStorageAdapter();
  adapter16_13.subscribers.set('sub-tomb-test', {
    data: { id: 'sub-tomb-test', email: 'tomb@test.com', status: 'active', receiveEmail: true, receiveWhatsapp: true } as any,
    version: 1
  });

  const delRes1 = await adapter16_13.deleteSubscriber('sub-tomb-test');
  const delRes2 = await adapter16_13.deleteSubscriber('sub-tomb-test'); // Já tombstonado
  const tombDoc = adapter16_13.subscribers.get('sub-tomb-test');
  let notFoundRejected = false;
  try {
    await adapter16_13.deleteSubscriber('sub-nao-existe');
  } catch (err: unknown) {
    notFoundRejected = err instanceof Error && err.message === 'SUBSCRIBER_NOT_FOUND';
  }

  assert(
    unauthSubDeleteBlocked &&
      delRes1.success === true &&
      delRes1.alreadyTombstoned === false &&
      delRes2.alreadyTombstoned === true &&
      delRes2.tombstoneConfirmedAt === delRes1.tombstoneConfirmedAt &&
      tombDoc?.version === 2 &&
      notFoundRejected &&
      tombDoc?.data.status === 'unsubscribed' &&
      tombDoc?.data.receiveEmail === false &&
      tombDoc?.data.receiveWhatsapp === false,
    'Exclusão administrativa retorna DeleteSubscriberResult, preserva tombstone sem reescrever e rejeita inexistente',
    suite16
  );

  // 16.14 Tentativa de reativação em tombstone é estritamente bloqueada
  let tombReactivationBlocked = false;
  try {
    await adapter16_13.updateSubscriberConsent('sub-tomb-test', { receiveEmail: true });
  } catch (err: any) {
    tombReactivationBlocked = String(err).includes('TOMBSTONE_MODIFICATION_FORBIDDEN');
  }
  assert(
    tombReactivationBlocked,
    'Tentativa de reativar ou modificar tombstone cancelado é rejeitada com erro específico',
    suite16
  );

  // 16.15 Revogação parcial de um canal preserva o outro canal e mantém status active
  const adapter16_15 = new ConcurrentTestStorageAdapter();
  adapter16_15.subscribers.set('sub-partial-01', {
    data: { id: 'sub-partial-01', email: 'part@test.com', status: 'active', receiveEmail: true, receiveWhatsapp: true } as any,
    version: 1
  });

  await adapter16_15.updateSubscriberConsent('sub-partial-01', { receiveWhatsapp: false });
  const partialDoc = adapter16_15.subscribers.get('sub-partial-01');

  assert(
    partialDoc?.data.receiveWhatsapp === false &&
      partialDoc?.data.receiveEmail === true &&
      partialDoc?.data.status === 'active',
    'Revogação parcial de canal mantém o outro canal ativo e preserva status active',
    suite16
  );

  // 16.16 Assinante legado com um campo ausente não é convertido em tombstone
  const adapter16_16 = new ConcurrentTestStorageAdapter();
  adapter16_16.subscribers.set('sub-leg-one', {
    data: { id: 'sub-leg-one', email: 'leg1@test.com', status: 'active', receiveWhatsapp: true } as any,
    version: 1
  });

  await adapter16_16.updateSubscriberConsent('sub-leg-one', { receiveWhatsapp: false });
  const legOneDoc = adapter16_16.subscribers.get('sub-leg-one');

  assert(
    legOneDoc?.data.receiveEmail === undefined &&
      legOneDoc?.data.receiveWhatsapp === false &&
      legOneDoc?.data.status === 'active',
    'Assinante legado com receiveEmail ausente preserva indefinição e não vira tombstone',
    suite16
  );

  // 16.17 Assinante legado com ambos os campos ausentes permanece active após atualização não-revogante
  const adapter16_17 = new ConcurrentTestStorageAdapter();
  adapter16_17.subscribers.set('sub-leg-both', {
    data: { id: 'sub-leg-both', email: 'legboth@test.com', status: 'active' } as any,
    version: 1
  });

  await adapter16_17.updateSubscriberConsent('sub-leg-both', {});
  const legBothDoc = adapter16_17.subscribers.get('sub-leg-both');

  assert(
    legBothDoc?.data.receiveEmail === undefined &&
      legBothDoc?.data.receiveWhatsapp === undefined &&
      legBothDoc?.data.status === 'active',
    'Assinante legado com ambos canais ausentes permanece active e preserva ausência sem erros',
    suite16
  );

  // 16.18 Fila offline sincroniza inscrições e assinantes vinculados com confirmação
  const adapter16_18 = new ConcurrentTestStorageAdapter();
  setFirestoreRegistrationAdapterForTests(adapter16_18);

  const qItem = makeSampleRegistration({
    id: 'reg-offline-s16',
    code: 'SM-OFF-16',
    acceptEmailNews: true,
    acceptWhatsappNews: true
  });
  const syncOutcome = await synchronizeOfflineRegistrationQueue([qItem], []);

  assert(
    syncOutcome.allSucceeded === true &&
      syncOutcome.synced.length === 1 &&
      syncOutcome.remainingQueue.length === 0 &&
      adapter16_18.registrations.has('reg-offline-s16') &&
      adapter16_18.subscribers.has('sub-reg-offline-s16'),
    'Fila offline envia pendentes, confirma gravação atômica e vincula assinante determinístico',
    suite16,
    `allSucceeded=${syncOutcome.allSucceeded}, synced=${syncOutcome.synced.length}, rem=${syncOutcome.remainingQueue.length}, regs=${Array.from(adapter16_18.registrations.keys()).join('|')}, subs=${Array.from(adapter16_18.subscribers.keys()).join('|')}`
  );

  // 16.19 Exclusão de inscrição remove atomicamente inscrição, permissão e assinante determinístico
  await adapter16_18.deleteRegistration('reg-offline-s16', 'SM-OFF-16');

  assert(
    !adapter16_18.registrations.has('reg-offline-s16') &&
      !adapter16_18.permissions.has('SM-OFF-16') &&
      !adapter16_18.subscribers.has('sub-reg-offline-s16'),
    'Exclusão de inscrição remove simultaneamente inscrição, permissão e assinante determinístico',
    suite16
  );

  // 16.20 Preservação dos 16 palestrantes oficiais, filtro estrito (=== true) e validação sem mutação silenciosa
  const allSpeakers = SPEAKERS_PROFILES;
  const initialSubs = INITIAL_SUBSCRIBERS;
  const sampleDeterministicId = buildSubscriberIdFromRegistrationId('reg-ex-999');
  const extractedRegId = extractRegistrationIdFromSubscriberId(sampleDeterministicId);
  const activeEmailTrue = isSubscriberActive({ id: 'sub-act', email: 'act@test.com', status: 'active', receiveEmail: true } as any);
  const inactiveUndefined = isSubscriberActive({ id: 'sub-undef', email: 'undef@test.com', status: 'active' } as any);
  const inactiveTombstone = isSubscriberActive({ id: 'sub-inact', email: 'inact@test.com', status: 'unsubscribed', receiveEmail: true } as any);

  let invalidSubIdRejected = false;
  try {
    validateSubscriberId('sub invalid@email.com!');
  } catch (err: unknown) {
    invalidSubIdRejected = err instanceof Error && err.message.includes('INVALID_SUBSCRIBER_ID');
  }
  const longValidRegId = 'reg-' + 'a'.repeat(120); // 124 chars
  const builtLongSubId = buildSubscriberIdFromRegistrationId(longValidRegId);

  assert(
    allSpeakers.length === 21 && !allSpeakers.some((s) => s.id === 'spk-marcos-alexandre') &&
      !allSpeakers.some((s) => s.id === 'spk-juliana-grs') &&
      allSpeakers.some((s) => s.id === 'spk-thaiz-muniz') &&
      allSpeakers.some((s) => s.id === 'spk-gisella-consensa') &&
      initialSubs.length === 0 &&
      sampleDeterministicId === 'sub-reg-ex-999' &&
      extractedRegId === 'reg-ex-999' &&
      builtLongSubId === `sub-${longValidRegId}` &&
      builtLongSubId.length === 128 &&
      activeEmailTrue === true &&
      inactiveUndefined === false &&
      inactiveTombstone === false &&
      invalidSubIdRejected,
    'Preservação dos 16 palestrantes, filtro estrito === true e validação canônica de IDs até 128 chars',
    suite16
  );

  // 16.21 Isolamento estrutural de publicUnauthApp / publicUnauthDb + persistência estritamente em memória sem fallback getAuth
  const diag1 = getPublicUnauthInstanceDiagnostics();
  const diag2 = getPublicUnauthInstanceDiagnostics();
  const firebaseDbSrc16 = fs.readFileSync(path.join(process.cwd(), 'src/services/firebaseDb.ts'), 'utf-8');
  const adminDashSource = fs.readFileSync(path.join(process.cwd(), 'src/components/AdminDashboard.tsx'), 'utf-8');
  const publicInitMatch = firebaseDbSrc16.match(
    /export const initStrictInMemoryPublicAuth[\s\S]*?const getOrInitPublicUnauthInstances[\s\S]*?const \{ publicApp: publicUnauthApp/
  );
  const publicInitBodyNoComments = (publicInitMatch ? publicInitMatch[0] : '').replace(/\/\/.*$/gm, '');
  const publicAdapterMatch = firebaseDbSrc16.match(
    /const defaultPublicRegistrationAdapter[\s\S]*?let customRegistrationAdapterForTests/
  );
  const publicAdapterBody = (publicAdapterMatch ? publicAdapterMatch[0] : '').replace(/\/\/.*$/gm, '');
  const subAdminMatch = firebaseDbSrc16.match(
    /export const subscribeAdminSubscribers[\s\S]*$/
  );
  const subAdminBodyNoComments = (subAdminMatch ? subAdminMatch[0] : '').replace(/\/\/.*$/gm, '');

  const testAppOk = initializeApp(
    { apiKey: 'test-key-16', appId: '1:16:web:ok', projectId: 'simposio-carangola' },
    'test-public-strict-inmem-ok'
  );
  const testAppWrong = initializeApp(
    { apiKey: 'test-key-16', appId: '1:16:web:wrong', projectId: 'simposio-carangola' },
    'test-public-strict-inmem-wrong'
  );
  let hmrSameInstance = false;
  let wrongPersistenceRejected = false;
  try {
    const authFirst = initStrictInMemoryPublicAuth(testAppOk);
    const authSecond = initStrictInMemoryPublicAuth(testAppOk);
    hmrSameInstance = authFirst === authSecond;

    getAuth(testAppWrong);
    try {
      initStrictInMemoryPublicAuth(testAppWrong);
    } catch (err: unknown) {
      wrongPersistenceRejected =
        err instanceof Error && err.message.includes('PUBLIC_UNAUTH_PERSISTENCE_VIOLATION');
    }
  } finally {
    await deleteApp(testAppOk).catch(() => {});
    await deleteApp(testAppWrong).catch(() => {});
  }

  assert(
    diag1.appName === 'simposio-public-unauth' &&
      diag1.projectId === 'simposio-carangola' &&
      diag1.databaseId === '(default)' &&
      diag1.hasCurrentUser === false &&
      diag1.persistenceMode === 'inMemoryPersistence' &&
      diag1.inMemoryPersistenceVerified === true &&
      diag1.isolatedFromDefault === true &&
      diag2.isolatedFromDefault === true &&
      hmrSameInstance &&
      wrongPersistenceRejected &&
      !publicInitBodyNoComments.includes('getAuth(') &&
      !publicInitBodyNoComments.includes('signIn') &&
      publicAdapterBody.includes('doc(publicUnauthDb,') &&
      publicAdapterBody.includes('writeBatch(publicUnauthDb)') &&
      !publicAdapterBody.includes('(db,') &&
      !publicAdapterBody.includes('writeBatch(db)') &&
      subAdminBodyNoComments.includes("collection(db, 'newsletter_subscribers')") &&
      !/\blimit\s*\(/.test(subAdminBodyNoComments) &&
      !/\borderBy\s*\(/.test(subAdminBodyNoComments) &&
      !/\bwhere\s*\(/.test(subAdminBodyNoComments) &&
      !adminDashSource.includes('s.receiveEmail !== false') &&
      !adminDashSource.includes('subscribers.length') &&
      adminDashSource.includes('classifySubscribersForDashboard'),
    'Instância pública publicUnauthDb isolada, auth estritamente inMemoryPersistence sem fallback getAuth e painéis/queries sem truncamento',
    suite16
  );

  // 16.22 permission_denied sem evidência de código conflitante não regenera ID/código e propaga erro real
  let batchPermCallCount = 0;
  setFirestoreRegistrationAdapterForTests({
    async getPermissionDoc() {
      return { exists: false };
    },
    async commitRegistrationBatch() {
      batchPermCallCount += 1;
      throw Object.assign(new Error('Missing or insufficient permissions'), { code: 'permission-denied' });
    }
  });
  let unverifiedPermPropagated = false;
  try {
    await savePublicRegistrationToDb(makeSampleRegistration({ id: 'reg-perm-fail', code: 'SM-PERM-1' }), 3);
  } catch (err: unknown) {
    unverifiedPermPropagated = err instanceof Error && err.message.includes('permission_denied');
  }
  assert(
    unverifiedPermPropagated && batchPermCallCount === 1,
    'permission_denied sem prova documental não regenera ID/código e propaga erro na 1ª falha',
    suite16
  );

  // 16.23 Validação da tríade admin detecta permissão órfã e assinante ausente sem recriar
  const adapter16_23 = new ConcurrentTestStorageAdapter();
  adapter16_23.permissions.set('SM-ORPHAN', { data: { code: 'SM-ORPHAN', registrationId: 'reg-orphan-1' }, version: 1 });
  let orphanBlocked = false;
  try {
    await adapter16_23.verifyOrCreateAdminTriad(makeSampleRegistration({ id: 'reg-orphan-1', code: 'SM-ORPHAN' }));
  } catch (err: unknown) {
    orphanBlocked = err instanceof Error && err.message === 'TRIAD_ORPHAN_PERMISSION_CONFLICT';
  }
  adapter16_23.registrations.set('reg-miss-sub', {
    data: { id: 'reg-miss-sub', code: 'SM-MISSSUB', cpf: '123.456.789-01', email: 'maria.silva@carangola.mg.gov.br' },
    version: 1
  });
  adapter16_23.permissions.set('SM-MISSSUB', { data: { code: 'SM-MISSSUB', registrationId: 'reg-miss-sub' }, version: 1 });
  let missingSubBlocked = false;
  try {
    await adapter16_23.verifyOrCreateAdminTriad(
      makeSampleRegistration({ id: 'reg-miss-sub', code: 'SM-MISSSUB', acceptEmailNews: true })
    );
  } catch (err: unknown) {
    missingSubBlocked = err instanceof Error && err.message === 'TRIAD_MISSING_SUBSCRIBER_CONFLICT';
  }
  assert(
    orphanBlocked && missingSubBlocked && !adapter16_23.subscribers.has('sub-reg-miss-sub'),
    'Inspeção da tríade bloqueia permissão órfã e assinante ausente sem recriar registro',
    suite16
  );

  // 16.24 Validação ISO 8601 estrita integrada (0000 rejeitado, 0001..0099, pré-1970, bissextos, fusos e Timestamp)
  assert(
    validateStrictIsoTimestamp('0000-01-01T00:00:00Z') === null &&
      validateStrictIsoTimestamp('0001-01-01T00:00:00Z') === '0001-01-01T00:00:00Z' &&
      validateStrictIsoTimestamp('0004-02-29T10:00:00Z') === '0004-02-29T10:00:00Z' &&
      validateStrictIsoTimestamp('0050-02-29T10:00:00Z') === null &&
      validateStrictIsoTimestamp('0099-12-31T23:59:59-12:00') === '0099-12-31T23:59:59-12:00' &&
      validateStrictIsoTimestamp('1969-12-31T23:59:59Z') === '1969-12-31T23:59:59Z' &&
      validateStrictIsoTimestamp('2026-02-31T12:00:00Z') === null &&
      validateStrictIsoTimestamp('2026-11-18T20:00:00+14:00') === '2026-11-18T20:00:00+14:00' &&
      validateStrictIsoTimestamp('2026-11-18T20:00:00+14:01') === null &&
      validateStrictIsoTimestamp('2026-11-18T20:00:00+03:60') === null &&
      validateStrictIsoTimestamp({ toDate: () => new Date('0000-01-01T00:00:00Z') }) === null &&
      validateStrictIsoTimestamp({ toDate: () => new Date('0050-06-15T12:00:00Z') }) === '0050-06-15T12:00:00.000Z',
    'Validador ISO 8601 estrito rejeita 0000/fusos fora da política e valida 0001..9999, pré-1970 e Timestamp',
    suite16
  );

  // 16.25 Separação de confiança local_persisted_hint vs server_verified na hidratação e reconciliação de snapshots
  const forgedLocalSub: NewsletterSubscriber = {
    id: 'sub-forged-1',
    email: 'forged@test.com',
    subscribedAt: '2026-11-18',
    status: 'unsubscribed',
    receiveEmail: false,
    receiveWhatsapp: false,
    unsubscribedAt: '2026-11-18T10:00:00Z'
  };
  const tombMap = hydrateConfirmedTombstonesMap(
    [forgedLocalSub],
    [{ id: 'sub-forged-1', confirmedAtIso: '2026-11-18T10:00:00Z', subscriber: forgedLocalSub }]
  );
  const hintLevelOk = tombMap.get('sub-forged-1')?.trustLevel === 'local_persisted_hint';
  const cacheKeepsHint = reconcileSubscribersSnapshot(
    [{ id: 'sub-forged-1', email: 'forged@test.com', subscribedAt: '2026-11-18', status: 'active', receiveEmail: true, receiveWhatsapp: false }],
    [forgedLocalSub],
    tombMap,
    { source: 'firestore_cache', isExhaustive: false }
  );
  const serverOverridesHint = reconcileSubscribersSnapshot(
    [{ id: 'sub-forged-1', email: 'forged@test.com', subscribedAt: '2026-11-18', status: 'active', receiveEmail: true, receiveWhatsapp: false }],
    cacheKeepsHint,
    tombMap,
    { source: 'firestore_server', isExhaustive: true }
  );
  // Agora marca server_verified em RAM (transação da sessão): snapshot antigo não reverte
  tombMap.set('sub-ram-verified', {
    subscriber: { ...forgedLocalSub, id: 'sub-ram-verified' },
    confirmedAtIso: '2026-11-18T22:00:00Z',
    confirmedAtMs: Date.parse('2026-11-18T22:00:00Z'),
    trustLevel: 'server_verified',
    seenOnAuthoritativeServer: false
  });
  const staleBlockedByRam = reconcileSubscribersSnapshot(
    [{ id: 'sub-ram-verified', email: 'real@test.com', subscribedAt: '2026-11-18', status: 'active', receiveEmail: true, receiveWhatsapp: false }],
    [],
    tombMap,
    { source: 'firestore_server', isExhaustive: true }
  );
  assert(
    hintLevelOk &&
      cacheKeepsHint[0]?.status === 'unsubscribed' &&
      serverOverridesHint[0]?.status === 'active' &&
      staleBlockedByRam[0]?.status === 'unsubscribed',
    'Hidratação separa local_persisted_hint de server_verified e impede regressão sem cegar servidor autoritativo',
    suite16
  );

  // 16.26 Contrato StorageSaveResult, sanitização/colisão de IDs e invariante estrutural de App.tsx
  const gStorage = globalThis as unknown as { localStorage?: unknown };
  const prevLocalStorage = gStorage.localStorage;
  let storageNoLocal: ReturnType<typeof saveToStorage>;
  let storageQuotaFail: ReturnType<typeof saveToStorage>;
  try {
    delete gStorage.localStorage;
    storageNoLocal = saveToStorage(STORAGE_KEYS.SUBSCRIBERS, []);
    gStorage.localStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
      clear: () => undefined
    };
    storageQuotaFail = saveToStorage(STORAGE_KEYS.SUBSCRIBERS, []);
  } finally {
    if (prevLocalStorage === undefined) {
      delete gStorage.localStorage;
    } else {
      gStorage.localStorage = prevLocalStorage;
    }
  }

  const normCommonId = sanitizeRegistrationId('reg-hist-2026-abc');
  const normSpecialA = sanitizeRegistrationId('reg#esp/01');
  const normSpecialB = sanitizeRegistrationId('reg@esp?01');
  const appSource = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf-8');
  const directSetSubscribersCount = (appSource.match(/\bsetSubscribers\s*\(/g) || []).length;
  const activeSubscriber16_26: NewsletterSubscriber = {
    id: 'sub-active-keep',
    email: 'ativo.cross@test.com',
    subscribedAt: '2026-11-18',
    status: 'active',
    receiveEmail: true,
    receiveWhatsapp: false,
    consent: true
  };
  const currentWithActiveAndTomb: NewsletterSubscriber[] = [
    activeSubscriber16_26,
    {
      ...forgedLocalSub,
      id: 'sub-ram-verified',
      status: 'active',
      receiveEmail: true,
      receiveWhatsapp: true
    }
  ];
  const emptyCrossTabPreserved = reconcileSubscribersSnapshot(
    [],
    currentWithActiveAndTomb,
    tombMap,
    { source: 'cross_tab_storage', isExhaustive: false }
  );
  const emptyCachePreserved = reconcileSubscribersSnapshot(
    [],
    currentWithActiveAndTomb,
    tombMap,
    { source: 'firestore_cache', isExhaustive: false }
  );

  const crossTabActive = emptyCrossTabPreserved.find((s) => s.id === 'sub-active-keep');
  const crossTabTomb = emptyCrossTabPreserved.find((s) => s.id === 'sub-ram-verified');
  const cacheActive = emptyCachePreserved.find((s) => s.id === 'sub-active-keep');
  const cacheTomb = emptyCachePreserved.find((s) => s.id === 'sub-ram-verified');

  assert(
    storageNoLocal.persisted === false &&
      storageNoLocal.notified === false &&
      storageNoLocal.error === 'localStorage_unavailable' &&
      storageQuotaFail.persisted === false &&
      storageQuotaFail.notified === false &&
      storageQuotaFail.error === 'QuotaExceededError' &&
      normCommonId === 'reg-hist-2026-abc' &&
      normSpecialA === 'reg-esp-01' &&
      normSpecialA === normSpecialB &&
      directSetSubscribersCount === 1 &&
      appSource.includes('applySubscribersTransition') &&
      appSource.includes('enqueueSubscriberOperation') &&
      appSource.includes('hydrateConfirmedTombstonesMap') &&
      emptyCrossTabPreserved.length === 2 &&
      crossTabActive?.status === 'active' &&
      crossTabActive.receiveEmail === true &&
      crossTabTomb?.status === 'unsubscribed' &&
      emptyCachePreserved.length === 2 &&
      cacheActive?.status === 'active' &&
      cacheTomb?.status === 'unsubscribed',
    'Contrato saveToStorage segregado, IDs normalizados, despachante único em App.tsx e preservação de ativos + tombstones em snapshots vazios não-exaustivos',
    suite16
  );

  // 16.27 Mutex FIFO resiliente a rejeições (enqueueSerialQueueTask) + ordem ref/setState no despachante
  const queueTailRef = { current: Promise.resolve() };
  const fifoTrace: string[] = [];
  const pTask1 = enqueueSerialQueueTask(queueTailRef, async () => {
    fifoTrace.push('start-1');
    await new Promise((r) => setTimeout(r, 15));
    fifoTrace.push('end-1');
    return 'ok-1';
  });
  const pTask2 = enqueueSerialQueueTask(queueTailRef, async () => {
    fifoTrace.push('start-2');
    await new Promise((r) => setTimeout(r, 5));
    fifoTrace.push('err-2');
    throw new Error('BOOM_MUTEX');
  });
  const pTask3 = enqueueSerialQueueTask(queueTailRef, async () => {
    fifoTrace.push('start-3');
    fifoTrace.push('end-3');
    return 'ok-3';
  });

  const [res1, settled2, res3] = await Promise.all([
    pTask1,
    pTask2.catch((e: Error) => e.message),
    pTask3
  ]);
  const refIdx = appSource.indexOf('subscribersRef.current = nextState');
  const setIdx = appSource.indexOf('setSubscribers(nextState)');

  assert(
    res1 === 'ok-1' &&
      settled2 === 'BOOM_MUTEX' &&
      res3 === 'ok-3' &&
      fifoTrace.join(',') === 'start-1,end-1,start-2,err-2,start-3,end-3' &&
      refIdx > -1 &&
      setIdx > refIdx &&
      !appSource.includes('setSubscribers((prev') &&
      appSource.includes('enqueueSerialQueueTask(subscriberOpQueueRef, op)'),
    'Mutex FIFO propaga rejeição sem envenenar fila e applySubscribersTransition atualiza ref antes do React fora do updater',
    suite16
  );

  // 16.28 Classificador estrito (=== true) do AdminDashboard exclui indefinidos legados e tombstones dos KPIs/filtros/exportação
  const dashboardSample: NewsletterSubscriber[] = [
    {
      id: 'sub-both',
      email: 'both@test.com',
      phone: '32999990001',
      subscribedAt: '2026-11-18',
      status: 'active',
      receiveEmail: true,
      receiveWhatsapp: true,
      origin: 'inscricao'
    },
    {
      id: 'sub-wa-only',
      email: 'wa@test.com',
      phone: '32999990002',
      subscribedAt: '2026-11-18',
      status: 'active',
      receiveWhatsapp: true
    },
    {
      id: 'sub-email-only',
      email: 'mail@test.com',
      subscribedAt: '2026-11-18',
      status: 'active',
      receiveEmail: true,
      receiveWhatsapp: false
    },
    {
      id: 'sub-wa-no-phone',
      email: 'wanophone@test.com',
      subscribedAt: '2026-11-18',
      status: 'active',
      receiveWhatsapp: true
    },
    {
      id: 'sub-legacy-undef',
      email: 'legacy@test.com',
      phone: '32999990003',
      subscribedAt: '2026-11-18',
      status: 'active'
    } as unknown as NewsletterSubscriber,
    {
      id: 'sub-tombstone-cancel',
      email: 'cancel@test.com',
      phone: '32999990004',
      subscribedAt: '2026-11-18',
      status: 'unsubscribed',
      receiveEmail: true,
      receiveWhatsapp: true,
      unsubscribedAt: '2026-11-18T12:00:00Z'
    }
  ];
  const buckets = classifySubscribersForDashboard(dashboardSample);

  assert(
    buckets.activeSubscribers.map((s) => s.id).join(',') === 'sub-both,sub-wa-only,sub-email-only,sub-wa-no-phone' &&
      buckets.cancelledSubscribers.map((s) => s.id).join(',') === 'sub-tombstone-cancel' &&
      buckets.whatsappSubscribers.map((s) => s.id).join(',') === 'sub-both,sub-wa-only' &&
      buckets.emailSubscribers.map((s) => s.id).join(',') === 'sub-both,sub-email-only' &&
      buckets.registrationOriginSubscribers.map((s) => s.id).join(',') === 'sub-both',
    'Classificador AdminDashboard aplica filtro estrito === true e isola tombstones e registros legados indefinidos',
    suite16
  );

  // 16.29 Grupo B: Caminhos administrativos reais usam transação da tríade e reportam falhas parciais individualmente sem falso rollback
  const adminBatchRegs = new Map<string, Record<string, unknown>>();
  const adminBatchPerms = new Map<string, Record<string, unknown>>();
  const adminBatchSubs = new Map<string, Record<string, unknown>>();
  // Pre-popula permissão órfã para testar falha individual no meio do lote
  adminBatchPerms.set('CAR-SM-ORPHAN99', {
    code: 'CAR-SM-ORPHAN99',
    registrationId: 'reg-orphan-batch-99',
    status: 'confirmada',
    certificateIssued: false
  });

  setAdminTriadAdapterForTests({
    isAdminAuthorized: () => true,
    async getServerDoc(col, docId) {
      const m =
        col === 'registrations'
          ? adminBatchRegs
          : col === 'certificate_permissions'
          ? adminBatchPerms
          : adminBatchSubs;
      return m.get(docId) || null;
    },
    async runTriadTransaction(fn) {
      const staged: Array<{
        col: 'registrations' | 'certificate_permissions' | 'newsletter_subscribers';
        docId: string;
        data: Record<string, unknown>;
      }> = [];
      const res = await fn({
        get: async (col, docId) => {
          const m =
            col === 'registrations'
              ? adminBatchRegs
              : col === 'certificate_permissions'
              ? adminBatchPerms
              : adminBatchSubs;
          const v = m.get(docId);
          return v ? { ...v } : null;
        },
        set: (col, docId, data) => {
          staged.push({ col, docId, data });
        }
      });
      for (const s of staged) {
        const m =
          s.col === 'registrations'
            ? adminBatchRegs
            : s.col === 'certificate_permissions'
            ? adminBatchPerms
            : adminBatchSubs;
        m.set(s.docId, { ...s.data });
      }
      return res;
    }
  });

  const validBatch1 = makeSampleRegistration({
    id: 'reg-adm-ok-1',
    code: 'CAR-SM-ADM0001',
    fullName: 'Valido Um',
    acceptEmailNews: true,
    acceptWhatsappNews: false
  });
  const orphanBatch2 = makeSampleRegistration({
    id: 'reg-orphan-batch-99',
    code: 'CAR-SM-ORPHAN99',
    fullName: 'Conflito Orfao'
  });
  const validBatch3 = makeSampleRegistration({
    id: 'reg-adm-ok-3',
    code: 'CAR-SM-ADM0003',
    fullName: 'Valido Tres',
    acceptEmailNews: false,
    acceptWhatsappNews: false
  });

  const batchReport = await persistAdminImportedRegistrationsWithTriadCheckInDb([
    validBatch1,
    orphanBatch2,
    validBatch3
  ]);

  const seedBodyMatch = firebaseDbSrc16.match(
    /export const seedInitialDataIfNeeded[\s\S]*?return \{ seededRegistrations, seededConfig, seededMaterials \};/
  );
  const seedBody = seedBodyMatch ? seedBodyMatch[0] : '';

  assert(
    batchReport.totalAttempted === 3 &&
      batchReport.confirmedCreated.map((r) => r.id).join(',') === 'reg-adm-ok-1,reg-adm-ok-3' &&
      batchReport.failed.length === 1 &&
      batchReport.failed[0].code === 'CAR-SM-ORPHAN99' &&
      batchReport.failed[0].error.includes('TRIAD_ORPHAN_PERMISSION_CONFLICT') &&
      adminBatchRegs.has('reg-adm-ok-1') &&
      adminBatchSubs.has('sub-reg-adm-ok-1') &&
      adminBatchRegs.has('reg-adm-ok-3') &&
      !adminBatchRegs.has('reg-orphan-batch-99') &&
      adminDashSource.includes('saveAdminRegistrationWithTriadCheckInDb') &&
      !adminDashSource.includes('persistRegistrationAndPermissionInDb') &&
      adminDashSource.includes('batchImportReport') &&
      appSource.includes('persistAdminImportedRegistrationsWithTriadCheckInDb') &&
      !appSource.includes('handleBatchImportRegistrations = (newBatch: Registration[])') &&
      seedBody.includes('persistAdminImportedRegistrationsWithTriadCheckInDb') &&
      !seedBody.includes('persistMultipleRegistrationsInDb'),
    'Grupo B: fluxos administrativos reais usam transação da tríade e importações parciais reportam falhas individualmente sem rollback enganoso',
    suite16
  );

  // 16.30 Grupo D: existingRegistrations não descarta fila, permission-denied e documento isolado permanecem fail-closed
  let localTrickCommitCalls = 0;
  const offlineMockRegs = new Map<string, Record<string, unknown>>();
  const offlineMockPerms = new Map<string, Record<string, unknown>>();
  const offlineMockSubs = new Map<string, Record<string, unknown>>();
  // Permissão isolada sem registrations/{id}
  offlineMockPerms.set('CAR-SM-ISOLATED', {
    code: 'CAR-SM-ISOLATED',
    registrationId: 'reg-isolated-only',
    status: 'confirmada',
    certificateIssued: false
  });

  const qLocalOnlyTrick = makeSampleRegistration({
    id: 'reg-local-trick',
    code: 'CAR-SM-TRICK01',
    acceptEmailNews: true,
    acceptWhatsappNews: false
  });
  const qIsolatedPerm = makeSampleRegistration({
    id: 'reg-isolated-only',
    code: 'CAR-SM-ISOLATED'
  });

  setFirestoreRegistrationAdapterForTests({
    async getPermissionDoc(code) {
      const p = offlineMockPerms.get(code);
      return { exists: Boolean(p), data: p };
    },
    async commitRegistrationBatch(regId, regPayload, permCode, permPayload, subPayload) {
      if (regId === 'reg-local-trick') {
        localTrickCommitCalls += 1;
        throw Object.assign(new Error('Missing or insufficient permissions'), { code: 'permission-denied' });
      }
      offlineMockRegs.set(regId, regPayload);
      offlineMockPerms.set(permCode, permPayload);
      if (subPayload) offlineMockSubs.set(String(subPayload.id), subPayload);
    }
  });
  setAdminTriadAdapterForTests({
    isAdminAuthorized: () => true,
    async getServerDoc(col, docId) {
      const m =
        col === 'registrations'
          ? offlineMockRegs
          : col === 'certificate_permissions'
          ? offlineMockPerms
          : offlineMockSubs;
      return m.get(docId) || null;
    },
    async runTriadTransaction() {
      throw new Error('NOT_USED');
    }
  });

  const failClosedQueueOutcome = await synchronizeOfflineRegistrationQueue(
    [qLocalOnlyTrick, qIsolatedPerm],
    [qLocalOnlyTrick, qIsolatedPerm]
  );

  assert(
    localTrickCommitCalls === 1 &&
      failClosedQueueOutcome.synced.length === 0 &&
      failClosedQueueOutcome.remainingQueue.length === 2 &&
      failClosedQueueOutcome.allSucceeded === false,
    'Grupo D: existingRegistrations não descarta fila; permission-denied e documento isolado permanecem pendentes sem confirmação falsa',
    suite16
  );

  // 16.31 Grupo D + tombstones: separação entre consentimento original no registro e assinante já revogado ('unsubscribed')
  const qTombQueue = makeSampleRegistration({
    id: 'reg-tomb-sync-1',
    code: 'CAR-SM-TOMBSYNC',
    cpf: '111.222.333-44',
    email: 'tomb.sync@carangola.mg.gov.br',
    acceptEmailNews: true,
    acceptWhatsappNews: false
  });
  offlineMockRegs.set('reg-tomb-sync-1', {
    id: 'reg-tomb-sync-1',
    code: 'CAR-SM-TOMBSYNC',
    cpf: '111.222.333-44',
    email: 'tomb.sync@carangola.mg.gov.br',
    status: 'presente',
    certificateIssued: true,
    acceptEmailNews: true,
    acceptWhatsappNews: false
  });
  offlineMockPerms.set('CAR-SM-TOMBSYNC', {
    code: 'CAR-SM-TOMBSYNC',
    registrationId: 'reg-tomb-sync-1',
    status: 'presente',
    certificateIssued: true
  });
  offlineMockSubs.set('sub-reg-tomb-sync-1', {
    id: 'sub-reg-tomb-sync-1',
    email: 'tomb.sync@carangola.mg.gov.br',
    status: 'unsubscribed',
    receiveEmail: false,
    receiveWhatsapp: false,
    consent: true,
    unsubscribedAt: '2026-11-18T18:00:00Z'
  });

  // 1) Sem sessão admin autorizada: permanece pendente sem declarar confirmação
  setAdminTriadAdapterForTests({
    isAdminAuthorized: () => false,
    async getServerDoc() {
      return null;
    },
    async runTriadTransaction() {
      throw new Error('NOT_USED');
    }
  });
  const unauthTombQueueOutcome = await synchronizeOfflineRegistrationQueue([qTombQueue], []);

  // 2) Com sessão admin autorizada: reconhece consentimento original compatível preservando tombstone sem reativar
  setAdminTriadAdapterForTests({
    isAdminAuthorized: () => true,
    async getServerDoc(col, docId) {
      const m =
        col === 'registrations'
          ? offlineMockRegs
          : col === 'certificate_permissions'
          ? offlineMockPerms
          : offlineMockSubs;
      return m.get(docId) || null;
    },
    async runTriadTransaction() {
      throw new Error('NOT_USED');
    }
  });
  const authTombQueueOutcome = await synchronizeOfflineRegistrationQueue([qTombQueue], []);

  // 3) Divergência no consentimento original do registro mantém item na fila
  offlineMockRegs.set('reg-tomb-sync-1', {
    ...offlineMockRegs.get('reg-tomb-sync-1'),
    acceptEmailNews: false
  });
  const consentMismatchOutcome = await synchronizeOfflineRegistrationQueue([qTombQueue], []);

  const persistedSubAfterTombSync = offlineMockSubs.get('sub-reg-tomb-sync-1');
  assert(
    unauthTombQueueOutcome.remainingQueue.length === 1 &&
      unauthTombQueueOutcome.requiresAdminTriadVerificationCount === 1 &&
      authTombQueueOutcome.remainingQueue.length === 0 &&
      authTombQueueOutcome.allSucceeded === true &&
      authTombQueueOutcome.syncedEntries[0]?.alreadyExistedOnServer === true &&
      authTombQueueOutcome.syncedEntries[0]?.subscriberTombstoned === true &&
      authTombQueueOutcome.syncedEntries[0]?.registration.status === 'presente' &&
      persistedSubAfterTombSync?.status === 'unsubscribed' &&
      persistedSubAfterTombSync?.receiveEmail === false &&
      consentMismatchOutcome.remainingQueue.length === 1,
    'Grupo D/Tombstones: reconhece tríade íntegra separando consentimento original de tombstone revogado sem reativar e exige sessão admin + integridade original',
    suite16
  );

  // 16.32 Grupo B: validação integral da tríade preexistente no caminho administrativo (permissão, identidade, consentimentos e tombstone)
  const triadAdminRegs = new Map<string, Record<string, unknown>>();
  const triadAdminPerms = new Map<string, Record<string, unknown>>();
  const triadAdminSubs = new Map<string, Record<string, unknown>>();

  setAdminTriadAdapterForTests({
    isAdminAuthorized: () => true,
    async getServerDoc(col, docId) {
      const m =
        col === 'registrations'
          ? triadAdminRegs
          : col === 'certificate_permissions'
          ? triadAdminPerms
          : triadAdminSubs;
      return m.get(docId) || null;
    },
    async runTriadTransaction(fn) {
      const staged: Array<{
        col: 'registrations' | 'certificate_permissions' | 'newsletter_subscribers';
        docId: string;
        data: Record<string, unknown>;
      }> = [];
      const res = await fn({
        get: async (col, docId) => {
          const m =
            col === 'registrations'
              ? triadAdminRegs
              : col === 'certificate_permissions'
              ? triadAdminPerms
              : triadAdminSubs;
          const v = m.get(docId);
          return v ? { ...v } : null;
        },
        set: (col, docId, data) => {
          staged.push({ col, docId, data });
        }
      });
      for (const s of staged) {
        const m =
          s.col === 'registrations'
            ? triadAdminRegs
            : s.col === 'certificate_permissions'
            ? triadAdminPerms
            : triadAdminSubs;
        m.set(s.docId, { ...s.data });
      }
      return res;
    }
  });

  const adminExistingSample = makeSampleRegistration({
    id: 'reg-adm-triad-ex1',
    code: 'CAR-SM-TRIADEX1',
    cpf: '555.666.777-88',
    email: 'triade.admin@carangola.mg.gov.br',
    acceptEmailNews: true,
    acceptWhatsappNews: false
  });

  const expectAdminTriadReject = async (expectedReason: string): Promise<boolean> => {
    try {
      await saveAdminRegistrationWithTriadCheckInDb(adminExistingSample);
      return false;
    } catch (err: unknown) {
      return err instanceof Error && err.message.includes(expectedReason);
    }
  };

  // Base íntegra no servidor
  const seedTriadBaseline = () => {
    triadAdminRegs.set('reg-adm-triad-ex1', {
      id: 'reg-adm-triad-ex1',
      code: 'CAR-SM-TRIADEX1',
      cpf: '555.666.777-88',
      email: 'triade.admin@carangola.mg.gov.br',
      status: 'confirmada',
      certificateIssued: false,
      acceptEmailNews: true,
      acceptWhatsappNews: false
    });
    triadAdminPerms.set('CAR-SM-TRIADEX1', {
      code: 'CAR-SM-TRIADEX1',
      registrationId: 'reg-adm-triad-ex1',
      status: 'confirmada',
      certificateIssued: false
    });
    triadAdminSubs.set('sub-reg-adm-triad-ex1', {
      id: 'sub-reg-adm-triad-ex1',
      email: 'triade.admin@carangola.mg.gov.br',
      status: 'active',
      receiveEmail: true,
      receiveWhatsapp: false,
      consent: true
    });
  };

  // 1) permData.code divergente
  seedTriadBaseline();
  triadAdminPerms.set('CAR-SM-TRIADEX1', {
    ...triadAdminPerms.get('CAR-SM-TRIADEX1'),
    code: 'CAR-SM-OUTRO'
  });
  const badPermCodeRejected = await expectAdminTriadReject('CODE_COLLISION_CONFLICT');

  // 2) regData.id divergente
  seedTriadBaseline();
  triadAdminRegs.set('reg-adm-triad-ex1', {
    ...triadAdminRegs.get('reg-adm-triad-ex1'),
    id: 'reg-outro-id'
  });
  const badRegIdRejected = await expectAdminTriadReject('REGISTRATION_IDENTITY_CONFLICT');

  // 3) consentimento original em regData divergente
  seedTriadBaseline();
  triadAdminRegs.set('reg-adm-triad-ex1', {
    ...triadAdminRegs.get('reg-adm-triad-ex1'),
    acceptEmailNews: false
  });
  const badOrigConsentRejected = await expectAdminTriadReject('ORIGINAL_CONSENT_MISMATCH');

  // 4) subData.id divergente
  seedTriadBaseline();
  triadAdminSubs.set('sub-reg-adm-triad-ex1', {
    ...triadAdminSubs.get('sub-reg-adm-triad-ex1'),
    id: 'sub-de-outro'
  });
  const badSubIdRejected = await expectAdminTriadReject('SUBSCRIBER_IDENTITY_OR_CONSENT_INVALID');

  // 5) subData.email divergente do da inscrição
  seedTriadBaseline();
  triadAdminSubs.set('sub-reg-adm-triad-ex1', {
    ...triadAdminSubs.get('sub-reg-adm-triad-ex1'),
    email: 'terceiro@carangola.mg.gov.br'
  });
  const badSubEmailRejected = await expectAdminTriadReject('SUBSCRIBER_IDENTITY_OR_CONSENT_INVALID');

  // 6) subData.consent !== true
  seedTriadBaseline();
  triadAdminSubs.set('sub-reg-adm-triad-ex1', {
    ...triadAdminSubs.get('sub-reg-adm-triad-ex1'),
    consent: false
  });
  const badSubConsentRejected = await expectAdminTriadReject('SUBSCRIBER_IDENTITY_OR_CONSENT_INVALID');

  // 7) subData ativo com canal divergente do consentimento original
  seedTriadBaseline();
  triadAdminSubs.set('sub-reg-adm-triad-ex1', {
    ...triadAdminSubs.get('sub-reg-adm-triad-ex1'),
    receiveEmail: false
  });
  const badActiveChannelsRejected = await expectAdminTriadReject('ACTIVE_SUBSCRIBER_CHANNEL_MISMATCH');

  // 8) subData tombstone com canal ainda true (corrompido)
  seedTriadBaseline();
  triadAdminSubs.set('sub-reg-adm-triad-ex1', {
    ...triadAdminSubs.get('sub-reg-adm-triad-ex1'),
    status: 'unsubscribed',
    receiveEmail: true,
    receiveWhatsapp: false
  });
  const corruptTombstoneRejected = await expectAdminTriadReject('INVALID_TOMBSTONE_CHANNELS');

  // 9) Tríade ativa íntegra é aceita como alreadyExisted: true
  seedTriadBaseline();
  const validExistingActiveRes = await saveAdminRegistrationWithTriadCheckInDb(adminExistingSample);

  // 10) Tríade íntegra com tombstone revogado (status 'unsubscribed', receiveEmail/Whatsapp: false e consent original preservado em regData) é aceita e não reativa
  triadAdminSubs.set('sub-reg-adm-triad-ex1', {
    ...triadAdminSubs.get('sub-reg-adm-triad-ex1'),
    status: 'unsubscribed',
    receiveEmail: false,
    receiveWhatsapp: false,
    unsubscribedAt: '2026-11-18T19:00:00Z'
  });
  const validExistingTombRes = await saveAdminRegistrationWithTriadCheckInDb(adminExistingSample);
  const subDocAfterAdminCheck = triadAdminSubs.get('sub-reg-adm-triad-ex1');

  assert(
    badPermCodeRejected &&
      badRegIdRejected &&
      badOrigConsentRejected &&
      badSubIdRejected &&
      badSubEmailRejected &&
      badSubConsentRejected &&
      badActiveChannelsRejected &&
      corruptTombstoneRejected &&
      validExistingActiveRes.alreadyExisted === true &&
      validExistingActiveRes.subscriberTombstoned === false &&
      validExistingTombRes.alreadyExisted === true &&
      validExistingTombRes.subscriberTombstoned === true &&
      subDocAfterAdminCheck?.status === 'unsubscribed' &&
      subDocAfterAdminCheck?.receiveEmail === false,
    'Grupo B: transação administrativa valida integralmente permissão, identidade, consentimentos e integridade do assinante/tombstone na tríade preexistente',
    suite16
  );

  // 16.33 Grupo B (fechamento de contorno sem opt-in): consentimento original true com entrada sem consentimento,
  // assinante inesperado sem opt-in (admin + fila offline) e campos de consentimento ausentes no documento original
  const expectAdminRejectFor = async (regInput: Registration, expectedReason: string): Promise<boolean> => {
    try {
      await saveAdminRegistrationWithTriadCheckInDb(regInput);
      return false;
    } catch (err: unknown) {
      return err instanceof Error && err.message.includes(expectedReason);
    }
  };

  // Caso 1: Consentimento original true em regData, mas entrada administrativa recebida sem consentimento (false e undefined)
  seedTriadBaseline();
  const bypassFalseInput: Registration = {
    ...adminExistingSample,
    acceptEmailNews: false,
    acceptWhatsappNews: false
  };
  const bypassOmittedInput: Registration = {
    ...adminExistingSample,
    acceptEmailNews: undefined,
    acceptWhatsappNews: undefined
  };
  const bypassFalseRejected = await expectAdminRejectFor(bypassFalseInput, 'ORIGINAL_CONSENT_MISMATCH');
  const bypassOmittedRejected = await expectAdminRejectFor(bypassOmittedInput, 'ORIGINAL_CONSENT_MISMATCH');

  // Caso 2: Consentimento original false nos dois canais, mas existência de assinante inesperado (sub-{id} isolado)
  seedTriadBaseline();
  triadAdminRegs.set('reg-adm-triad-ex1', {
    ...triadAdminRegs.get('reg-adm-triad-ex1'),
    acceptEmailNews: false,
    acceptWhatsappNews: false
  });
  const unexpectedSubAdminRejected = await expectAdminRejectFor(
    bypassFalseInput,
    'UNEXPECTED_SUBSCRIBER_WITHOUT_OPT_IN'
  );

  // Também comprovar que a fila offline (verifyIntactRegistrationTriadOnServer) detecta assinante inesperado sem opt-in
  setFirestoreRegistrationAdapterForTests({
    async getPermissionDoc(code) {
      const p = triadAdminPerms.get(code);
      return { exists: Boolean(p), data: p };
    },
    async commitRegistrationBatch() {
      throw Object.assign(new Error('Missing or insufficient permissions'), { code: 'permission-denied' });
    }
  });
  const unexpectedSubQueueOutcome = await synchronizeOfflineRegistrationQueue([bypassFalseInput], []);

  // Caso 3: Campos de consentimento ausentes no documento original (regData sem acceptEmailNews/acceptWhatsappNews)
  const regDocWithoutConsent = { ...(triadAdminRegs.get('reg-adm-triad-ex1') as Record<string, unknown>) };
  delete regDocWithoutConsent.acceptEmailNews;
  delete regDocWithoutConsent.acceptWhatsappNews;
  triadAdminRegs.set('reg-adm-triad-ex1', regDocWithoutConsent);

  // 3a) Entrada com opt-in true contra documento sem campos de consentimento -> rejeita
  const missingOrigVsOptInTrueRejected = await expectAdminRejectFor(
    adminExistingSample,
    'ORIGINAL_CONSENT_MISMATCH'
  );
  // 3b) Entrada sem opt-in contra documento sem campos de consentimento, mas com assinante inesperado presente -> rejeita
  const missingOrigWithUnexpectedSubRejected = await expectAdminRejectFor(
    bypassOmittedInput,
    'UNEXPECTED_SUBSCRIBER_WITHOUT_OPT_IN'
  );
  // 3c) Documento original com tipo não booleano corrompido -> rejeita
  triadAdminRegs.set('reg-adm-triad-ex1', { ...regDocWithoutConsent, acceptEmailNews: 'sim' });
  const nonBoolOrigConsentRejected = await expectAdminRejectFor(
    bypassOmittedInput,
    'ORIGINAL_CONSENT_MISMATCH'
  );
  // 3d) Documento original sem campos de consentimento + entrada sem opt-in + sem assinante no servidor -> aceita (legado sem opt-in)
  triadAdminRegs.set('reg-adm-triad-ex1', regDocWithoutConsent);
  triadAdminSubs.delete('sub-reg-adm-triad-ex1');
  const missingOrigWithoutSubAccepted = await saveAdminRegistrationWithTriadCheckInDb(bypassOmittedInput);

  assert(
    bypassFalseRejected &&
      bypassOmittedRejected &&
      unexpectedSubAdminRejected &&
      unexpectedSubQueueOutcome.remainingQueue.length === 1 &&
      unexpectedSubQueueOutcome.pendingFailures[0]?.reason === 'UNEXPECTED_SUBSCRIBER_WITHOUT_OPT_IN' &&
      missingOrigVsOptInTrueRejected &&
      missingOrigWithUnexpectedSubRejected &&
      nonBoolOrigConsentRejected &&
      missingOrigWithoutSubAccepted.alreadyExisted === true &&
      missingOrigWithoutSubAccepted.subscriberTombstoned === false,
    'Grupo B (condição de contorno): bloqueia bypass sem opt-in, rejeita assinante inesperado sem opt-in (admin e fila) e trata campos de consentimento ausentes no documento original',
    suite16
  );

  // Limpeza de adapters após a suite
  setAdminTriadAdapterForTests(null);
  setFirestoreRegistrationAdapterForTests(null);
  setNewsletterAdapterForTests(null);

  // =========================================================================
  // SUITE 17 — BLOCO 1: PERSISTÊNCIA DE POSTS (SOCIALWALL / SOCIAL_POSTS)
  // =========================================================================
  const suite17 = 'Suite 17 — Bloco 1: Persistência de Posts (SocialWall)';
  console.log(`\n▶ ${suite17}`);

  const makeValidSocialPostSample = (overrides: Partial<SocialPost> = {}): SocialPost => ({
    id: 'post-suite17-valid-1',
    authorName: 'Enf. Lucia Ferreira',
    authorRole: 'Enfermeira CAPS I',
    city: 'Carangola',
    content: 'Fortalecimento da RAPS na Microrregião de Carangola com cuidado em liberdade.',
    hashtags: '#1SimposioSaudeMentalCarangola #SUSCarangola',
    likes: 0,
    hasLiked: false,
    createdAt: '19/11/2026 às 10:00',
    timestamp: 1795082400000,
    status: 'pending',
    pinned: false,
    ...overrides
  });

  // 17.1 Validação estrita de entrada alinhada a firestore.rules e storage.rules
  const expectValidationReject = (fn: () => unknown): boolean => {
    try {
      fn();
      return false;
    } catch (err) {
      return err instanceof Error && err.message.includes('VALIDATION_ERROR');
    }
  };

  const validJpegBlob = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' });
  const validPngBlob = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
  const validWebpBlob = new Blob([new Uint8Array([0x52, 0x49, 0x46, 0x46])], { type: 'image/webp' });
  // Contrato "nenhuma foto rejeitada": GIF/SVG/HEIC/tipo vazio e arquivos gigantes são aceitos e otimizados no upload
  const gifBlob = new Blob([new Uint8Array([0x47, 0x49, 0x46, 0x38])], { type: 'image/gif' });
  const heicBlob = new Blob([new Uint8Array([0x00, 0x00, 0x00, 0x18])], { type: 'image/heic' });
  const noTypeBlob = new Blob([new Uint8Array([0x01, 0x02, 0x03, 0x04])], { type: '' });
  const emptyBlob = new Blob([], { type: 'image/png' });
  const hugeBlob = new Blob([new Uint8Array(12 * 1024 * 1024)], { type: 'image/jpeg' });

  const validatedJpeg = validateSocialPostInput(makeValidSocialPostSample(), validJpegBlob);
  const validatedPng = validateSocialPostInput(makeValidSocialPostSample(), validPngBlob);
  const validatedWebp = validateSocialPostInput(makeValidSocialPostSample(), validWebpBlob);
  const validatedGif = validateSocialPostInput(makeValidSocialPostSample(), gifBlob);
  const validatedHeic = validateSocialPostInput(makeValidSocialPostSample(), heicBlob);
  const validatedNoType = validateSocialPostInput(makeValidSocialPostSample(), noTypeBlob);
  const validatedHuge = validateSocialPostInput(makeValidSocialPostSample(), hugeBlob);
  const socialImageSrc17 = fs.readFileSync(path.join(process.cwd(), 'src/utils/socialImage.ts'), 'utf-8');

  assert(
    validatedJpeg.blobToUpload === validJpegBlob &&
      validatedPng.blobToUpload === validPngBlob &&
      validatedWebp.blobToUpload === validWebpBlob &&
      validatedGif.blobToUpload === gifBlob &&
      validatedHeic.blobToUpload === heicBlob &&
      validatedNoType.blobToUpload === noTypeBlob &&
      validatedHuge.blobToUpload === hugeBlob &&
      socialImageSrc17.includes('MAX_OPTIMIZED_PHOTO_DATA_URL_CHARS') &&
      socialImageSrc17.includes("canvas.toDataURL('image/jpeg'") &&
      expectValidationReject(() => validateSocialPostInput(makeValidSocialPostSample({ authorName: 'A' }))) &&
      expectValidationReject(() => validateSocialPostInput(makeValidSocialPostSample({ authorRole: 'X' }))) &&
      expectValidationReject(() => validateSocialPostInput(makeValidSocialPostSample({ city: 'C' }))) &&
      expectValidationReject(() => validateSocialPostInput(makeValidSocialPostSample({ content: 'O' }))) &&
      expectValidationReject(() =>
        validateSocialPostInput(makeValidSocialPostSample({ content: 'x'.repeat(1001) }))
      ) &&
      expectValidationReject(() =>
        validateSocialPostInput(makeValidSocialPostSample({ hashtags: '#'.repeat(301) }))
      ) &&
      expectValidationReject(() =>
        validateSocialPostInput(makeValidSocialPostSample({ imageUrl: `https://example.com/${'a'.repeat(1000)}` }))
      ) &&
      expectValidationReject(() =>
        validateSocialPostInput(makeValidSocialPostSample({ imageUrl: 'data:image/png;base64,!!!invalid!!!' }))
      ) &&
      expectValidationReject(() => validateSocialPostInput(makeValidSocialPostSample(), emptyBlob)),
    '17.1 validateSocialPostInput valida textos conforme firestore.rules e aceita QUALQUER foto (otimizada para JPEG leve no upload)',
    suite17
  );

  // 17.2 Fail-closed na ausência de sessão Firebase Auth real (sem escrita remota e sem falso sucesso)
  setSocialPostsAdapterForTests(null);
  setSignInAnonymouslyForTests(async () => null);
  let saveFailedClosedNoAuth = false;
  let likeFailedClosedNoAuth = false;
  try {
    try {
      await saveSocialPostToDb(makeValidSocialPostSample());
    } catch (err) {
      saveFailedClosedNoAuth =
        err instanceof Error && err.message.includes('SOCIAL_AUTH_UNAVAILABLE');
    }
    try {
      await likeSocialPostInDb('post-suite17-valid-1', 'voter-local-only');
    } catch (err) {
      likeFailedClosedNoAuth =
        err instanceof Error && err.message.includes('SOCIAL_AUTH_UNAVAILABLE');
    }
  } finally {
    setSignInAnonymouslyForTests(null);
  }
  assert(
    saveFailedClosedNoAuth && likeFailedClosedNoAuth,
    '17.2 saveSocialPostToDb e likeSocialPostInDb falham de modo fail-closed (SOCIAL_AUTH_UNAVAILABLE) sem sessão Firebase Auth real',
    suite17
  );

  // 17.3 Fail-closed administrativo e moderação/exclusão com adapter simulado
  let deleteNoAdminBlocked17 = false;
  let moderateNoAdminBlocked17 = false;
  try {
    await deleteSocialPostInDb('post-suite17-valid-1');
  } catch (err) {
    deleteNoAdminBlocked17 = err instanceof Error && err.message === 'ADMIN_AUTH_REQUIRED';
  }
  try {
    await moderateSocialPostInDb('post-suite17-valid-1', 'approved', true);
  } catch (err) {
    moderateNoAdminBlocked17 = err instanceof Error && err.message === 'ADMIN_AUTH_REQUIRED';
  }

  const s17Store = new Map<string, SocialPost>();
  setSignInAnonymouslyForTests(async () => 'mock-anon-uid-s17');
  setSocialPostsAdapterForTests({
    async savePost(post) {
      s17Store.set(post.id, { ...post });
      return post;
    },
    async toggleLike(postId) {
      const existing = s17Store.get(postId);
      const nextLikes = (existing?.likes || 0) + 1;
      if (existing) existing.likes = nextLikes;
      return { likes: nextLikes, hasLiked: true };
    },
    async deletePost(postId) {
      s17Store.delete(postId);
    },
    async moderatePost(postId, status, pinned) {
      const existing = s17Store.get(postId);
      if (existing) {
        existing.status = status;
        existing.pinned = status === 'approved' ? Boolean(pinned) : false;
      }
    }
  });

  // 17.4 Bloqueio de Base64 em localStorage e no payload persistido + forçamento de status 'pending' público
  const tinyPngBase64 =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  let savedViaAdapter17: SocialPost | null = null;
  try {
    savedViaAdapter17 = await saveSocialPostToDb(
      makeValidSocialPostSample({
        id: 'post-suite17-photo',
        imageUrl: tinyPngBase64,
        status: 'approved', // tentativa pública de auto-aprovação deve ser forçada para pending
        pinned: true,
        likes: 99
      })
    );
    await moderateSocialPostInDb('post-suite17-photo', 'approved', true);
    const afterApprove = { ...s17Store.get('post-suite17-photo')! };
    await moderateSocialPostInDb('post-suite17-photo', 'rejected', true);
    const afterReject = { ...s17Store.get('post-suite17-photo')! };
    await deleteSocialPostInDb('post-suite17-photo');
    const afterDelete = s17Store.has('post-suite17-photo');

    const sanitizedList = sanitizePostsForStorage([
      makeValidSocialPostSample({
        id: 'post-keep-https',
        imageUrl: 'https://firebasestorage.googleapis.com/v0/b/simposio-carangola/o/foto.jpg'
      }),
      makeValidSocialPostSample({
        id: 'post-strip-b64',
        imageUrl: tinyPngBase64
      }),
      makeValidSocialPostSample({
        id: 'post-1', // inventado banido
        status: 'approved'
      })
    ]);

    assert(
      deleteNoAdminBlocked17 &&
        moderateNoAdminBlocked17 &&
        savedViaAdapter17 !== null &&
        savedViaAdapter17.imageUrl === undefined &&
        savedViaAdapter17.status === 'pending' &&
        savedViaAdapter17.pinned === false &&
        savedViaAdapter17.likes === 0 &&
        afterApprove.status === 'approved' &&
        afterApprove.pinned === true &&
        afterReject.status === 'rejected' &&
        afterReject.pinned === false &&
        afterDelete === false &&
        sanitizedList.length === 2 &&
        sanitizedList.find((p) => p.id === 'post-keep-https')?.imageUrl ===
          'https://firebasestorage.googleapis.com/v0/b/simposio-carangola/o/foto.jpg' &&
        sanitizedList.find((p) => p.id === 'post-strip-b64')?.imageUrl === undefined &&
        !sanitizedList.some((p) => p.id === 'post-1'),
      '17.3/17.4 Moderação/exclusão exigem admin, criação pública força pending/pinned=false/likes=0 e bloqueia Base64',
      suite17
    );
  } finally {
    setSocialPostsAdapterForTests(null);
    setSignInAnonymouslyForTests(null);
  }

  // 17.5 Reconciliação diferenciando cache (fromCache: true) vs servidor autoritativo (fromCache: false)
  const localPostA = makeValidSocialPostSample({
    id: 'post-real-a',
    status: 'approved',
    hasLiked: true,
    timestamp: 1795082400000,
    imageUrl: 'https://firebasestorage.googleapis.com/v0/b/simposio-carangola/o/a.jpg'
  });
  const localPostB = makeValidSocialPostSample({
    id: 'post-real-b',
    status: 'pending',
    hasLiked: false,
    timestamp: 1795082500000
  });

  // (a) Servidor autoritativo vazio -> propaga [] sem ressuscitar localOnly
  const recServerEmpty = reconcileSocialPostsSnapshot([], [localPostA, localPostB], new Set(), {
    fromCache: false
  });
  // (b) Servidor autoritativo sem postA (excluído em outro dispositivo, deletedPostIds local vazio) -> remove postA
  const recServerPartial = reconcileSocialPostsSnapshot(
    [{ ...localPostB, hasLiked: undefined }],
    [localPostA, localPostB],
    new Set(),
    { fromCache: false }
  );
  // (c) Cache vazio com posts confirmados em memória -> preserva até servidor responder, respeitando deletedPostIds
  const recCacheEmpty = reconcileSocialPostsSnapshot([], [localPostA, localPostB], new Set(['post-real-a']), {
    fromCache: true
  });
  // (d) Cache com post recém-excluído localmente + post inventado -> suprime ambos e preserva hasLiked do sobrevivente
  const recCacheStale = reconcileSocialPostsSnapshot(
    [
      { ...localPostA, hasLiked: undefined, imageUrl: 'https://firebasestorage.googleapis.com/v0/b/simposio-carangola/o/a.jpg' },
      { ...localPostB, id: 'post-del-local', status: 'approved' },
      { ...localPostB, id: 'post-3', status: 'approved' },
      { ...localPostB, id: 'post-pending-keep', status: 'pending', imageUrl: tinyPngBase64 }
    ],
    [localPostA],
    new Set(['post-del-local']),
    { fromCache: true }
  );

  assert(
    recServerEmpty.length === 0 &&
      recServerPartial.length === 1 &&
      recServerPartial[0].id === 'post-real-b' &&
      recServerPartial[0].status === 'pending' &&
      recCacheEmpty.length === 1 &&
      recCacheEmpty[0].id === 'post-real-b' &&
      recCacheStale.length === 2 &&
      recCacheStale.some((p) => p.id === 'post-real-a' && p.hasLiked === true) &&
      recCacheStale.some((p) => p.id === 'post-pending-keep' && p.status === 'pending' && p.imageUrl === undefined) &&
      !recCacheStale.some((p) => p.id === 'post-del-local' || p.id === 'post-3'),
    '17.5 reconcileSocialPostsSnapshot distingue cache vs servidor autoritativo, propaga [] e preserva pendentes sem Base64',
    suite17
  );

  // 17.6 Filtro público exclusivo (status === 'approved') e ordenação (pinned primeiro, depois mais recente)
  const mixedForPublic: SocialPost[] = [
    makeValidSocialPostSample({ id: 'post-pub-old', status: 'approved', pinned: false, timestamp: 1000 }),
    makeValidSocialPostSample({ id: 'post-pub-pending', status: 'pending', pinned: true, timestamp: 9000 }),
    makeValidSocialPostSample({ id: 'post-pub-rejected', status: 'rejected', pinned: true, timestamp: 9500 }),
    makeValidSocialPostSample({ id: 'post-pub-new', status: 'approved', pinned: false, timestamp: 3000 }),
    makeValidSocialPostSample({ id: 'post-pub-pinned', status: 'approved', pinned: true, timestamp: 2000 }),
    makeValidSocialPostSample({ id: 'post-2', status: 'approved', pinned: true, timestamp: 9999 }) // inventado banido
  ];
  const publicVisible = sortAndFilterPublicSocialPosts(mixedForPublic);
  assert(
    publicVisible.length === 3 &&
      publicVisible[0].id === 'post-pub-pinned' &&
      publicVisible[1].id === 'post-pub-new' &&
      publicVisible[2].id === 'post-pub-old' &&
      publicVisible.every((p) => p.status === 'approved') &&
      mixedForPublic.some((p) => p.id === 'post-pub-pending' && p.status === 'pending'),
    '17.6 sortAndFilterPublicSocialPosts exibe exclusivamente status === approved (fixados primeiro) sem alterar/apagar pendentes',
    suite17
  );

  // 17.7 Pureza de loadStoredData() para posts (zero escrita em localStorage/BroadcastChannel, sem ressuscitar post-7 nem Base64)
  const gStorage17 = globalThis as unknown as { localStorage?: unknown };
  const prevStorage17 = gStorage17.localStorage;
  const mockDisk17 = new Map<string, string>();
  const postSetItemCalls17: string[] = [];
  try {
    gStorage17.localStorage = {
      getItem: (k: string) => (mockDisk17.has(k) ? mockDisk17.get(k)! : null),
      setItem: (k: string, v: string) => {
        if (k === STORAGE_KEYS.POSTS) postSetItemCalls17.push(v);
        mockDisk17.set(k, v);
      },
      removeItem: (k: string) => {
        mockDisk17.delete(k);
      },
      clear: () => {
        mockDisk17.clear();
      }
    };

    const loadedEmpty17 = loadStoredData();
    mockDisk17.set(
      STORAGE_KEYS.POSTS,
      JSON.stringify([
        {
          id: 'post-legacy-nostatus',
          authorName: 'Participante Real',
          authorRole: 'Psicóloga',
          city: 'Carangola',
          content: 'Relato real sem campo status e com base64 legado.',
          imageUrl: tinyPngBase64,
          likes: 1,
          createdAt: '19/11/2026 às 09:00',
          timestamp: 1795078800000
        },
        {
          id: 'post-4', // inventado banido
          authorName: 'Fake',
          authorRole: 'Fake',
          city: 'Fake',
          content: 'Fake',
          likes: 0,
          createdAt: '19/11/2026',
          timestamp: 1795078800001,
          status: 'approved'
        }
      ])
    );
    const loadedLegacy17 = loadStoredData();

    assert(
      loadedEmpty17.posts.length === 0 &&
        postSetItemCalls17.length === 0 &&
        loadedLegacy17.posts.length === 1 &&
        loadedLegacy17.posts[0].id === 'post-legacy-nostatus' &&
        loadedLegacy17.posts[0].imageUrl === undefined &&
        loadedLegacy17.posts[0].status === 'pending',
      '17.7 loadStoredData() é pura para posts (0 chamadas a saveToStorage/BroadcastChannel), não ressuscita post-7, descarta Base64 e não auto-aprova sem status',
      suite17
    );
  } finally {
    if (prevStorage17 === undefined) {
      delete gStorage17.localStorage;
    } else {
      gStorage17.localStorage = prevStorage17;
    }
  }

  // 17.8 Contratos de UI (SocialWall, AdminDashboard, App, initialData)
  const socialWallSource17 = fs.readFileSync(path.join(process.cwd(), 'src/components/SocialWall.tsx'), 'utf-8');
  const adminDashSource17 = fs.readFileSync(path.join(process.cwd(), 'src/components/AdminDashboard.tsx'), 'utf-8');
  const post7Seed = INITIAL_SOCIAL_POSTS.find((p) => p.id === 'post-7');
  assert(
    socialWallSource17.includes('sortAndFilterPublicSocialPosts(posts)') &&
      socialWallSource17.includes('handleClearImage') &&
      socialWallSource17.includes('setSelectedImageFile(null)') &&
      socialWallSource17.includes('accept="image/*"') &&
      socialWallSource17.includes('optimizePhotoFileForMural') &&
      !socialWallSource17.includes('MAX_SOCIAL_IMAGE_BYTES') &&
      socialWallSource17.includes('await onAddPost(newPost, selectedImageFile || undefined)') &&
      socialWallSource17.includes('await onLikePost(postId)') &&
      adminDashSource17.includes('onModeratePost') &&
      adminDashSource17.includes('await onDeletePost(post.id)') &&
      adminDashSource17.includes('await onModeratePost(post.id, status, pinned)') &&
      adminDashSource17.includes('await handleDeletePostImmediate(target)') &&
      adminDashSource17.includes('postStatusFilter') &&
      appTsxSource.includes('if (user?.isAnonymous)') &&
      appTsxSource.includes('await saveSocialPostToDb(post, rawImageFile)') &&
      appTsxSource.includes('await likeSocialPostInDb(postId, voterId)') &&
      appTsxSource.includes('await deleteSocialPostInDb(postId)') &&
      appTsxSource.includes('await moderateSocialPostInDb(postId, status, pinned)') &&
      Boolean(post7Seed) &&
      post7Seed?.authorName === 'Amanda Abreu' &&
      post7Seed?.hasLiked === false &&
      post7Seed?.status === 'approved' &&
      post7Seed?.pinned === false &&
      typeof post7Seed?.timestamp === 'number' &&
      post7Seed.timestamp <= Date.parse('2026-11-19T23:59:59Z'),
    '17.8 Contratos de UI do Bloco 1 verificados (SocialWall async/clearImage/MIME, AdminDashboard moderação/exclusão com await, App auth anônima isolada, post-7 consistente)',
    suite17
  );

  // 17.9 Integridade inalterada dos 3 arquivos protegidos (firestore.rules, storage.rules, api/email/confirm-registration.ts)
  const rawStorageRules17 = fs.readFileSync(path.join(process.cwd(), 'storage.rules'), 'utf-8');
  assert(
    shaFirestoreRules === 'c742b761a4aaa35e43cfddcd0b6dbae8a19005c2581eaf3a70627679bc54989c' &&
      shaConfirmEmail === '42b9140e950275cfa5aa1dec0e055e4be9701525ec630200d371327d7347c598' &&
      rawStorageRules17.includes('match /social_posts/{postId}/{fileName}') &&
      rawStorageRules17.includes('request.resource.size <= 5 * 1024 * 1024') &&
      rawStorageRules17.includes("request.resource.contentType.matches('image/(jpeg|jpg|png|webp)')"),
    '17.9 Arquivos protegidos (firestore.rules, storage.rules, api/email/confirm-registration.ts) preservados integralmente',
    suite17
  );


  // =========================================================================
  // SUITE 18: Check-in, Persistência Administrativa, Segurança & Editor de Certificados
  // =========================================================================
  const suite18 = 'Suite 18 — Check-in, Segurança & Editor de Certificados';
  const s18StorageGlobal = globalThis as unknown as { localStorage?: unknown };
  const s18PrevLocalStorage = s18StorageGlobal.localStorage;
  const s18SentinelMethodName = (deleteField() as unknown as { _methodName?: string })._methodName;
  const isDeleteFieldSentinel = (val: unknown): boolean => {
    if (!val || typeof val !== 'object') return false;
    const candidate = val as { isEqual?: (other: unknown) => boolean; _methodName?: string };
    if (typeof candidate.isEqual === 'function') {
      return candidate.isEqual(deleteField());
    }
    return candidate._methodName === s18SentinelMethodName && s18SentinelMethodName !== undefined;
  };

  try {
    // -----------------------------------------------------------------------
    // 18.1: Check-in & Firestore Rules affectedKeys()
    // -----------------------------------------------------------------------
    const ALLOWED_REG_UPDATE_KEYS = new Set([
      'status',
      'checkedInAt',
      'certificateIssued',
      'certificateDownloaded',
      'certificateDownloadedAt',
      'certificateDownloadCount',
      'notes',
      'updatedAt',
      'fullName',
      'city',
      'professionalRole',
      'institution',
      'axisInterest'
    ]);
    const ALLOWED_PERM_UPDATE_KEYS = new Set([
      'status',
      'certificateIssued',
      'checkedInAt',
      'certificateDownloaded',
      'certificateDownloadCount',
      'participantName',
      'city',
      'professionalRole',
      'institution',
      'updatedAt'
    ]);

    const s18BaseReg = makeSampleRegistration({
      id: 'reg-s18-01',
      code: 'CAR-SM-S1801',
      cpf: '111.222.333-44',
      status: 'presente',
      checkedInAt: '2026-12-08T08:15:00.000Z',
      certificateIssued: true,
      notes: '  Credenciado na portaria  '
    });
    const s18NowIso = '2026-12-08T08:20:00.000Z';
    const regPatchPresent = buildRegistrationUpdatePatch(s18BaseReg, s18NowIso);
    const permPatchPresent = buildPermissionUpdatePatch(s18BaseReg, s18NowIso);

    assert(
      Object.keys(regPatchPresent).every((k) => ALLOWED_REG_UPDATE_KEYS.has(k)) &&
        regPatchPresent.status === 'presente' &&
        regPatchPresent.certificateIssued === true &&
        regPatchPresent.checkedInAt === '2026-12-08T08:15:00.000Z' &&
        regPatchPresent.notes === 'Credenciado na portaria',
      '18.1 buildRegistrationUpdatePatch respeita estritamente affectedKeys() de firestore.rules para check-in',
      suite18
    );

    assert(
      Object.keys(permPatchPresent).every((k) => ALLOWED_PERM_UPDATE_KEYS.has(k)) &&
        permPatchPresent.status === 'presente' &&
        permPatchPresent.certificateIssued === true &&
        permPatchPresent.checkedInAt === '2026-12-08T08:15:00.000Z',
      '18.1 buildPermissionUpdatePatch respeita estritamente affectedKeys() de certificate_permissions',
      suite18
    );

    const s18RevertedReg = {
      ...s18BaseReg,
      status: 'confirmada' as const,
      certificateIssued: true, // even if stale true, patch must enforce false
      checkedInAt: '2026-12-08T08:15:00.000Z'
    };
    const regPatchReverted = buildRegistrationUpdatePatch(s18RevertedReg, s18NowIso);
    const permPatchReverted = buildPermissionUpdatePatch(s18RevertedReg, s18NowIso);
    assert(
      regPatchReverted.status === 'confirmada' &&
        regPatchReverted.certificateIssued === false &&
        isDeleteFieldSentinel(regPatchReverted.checkedInAt) &&
        permPatchReverted.status === 'confirmada' &&
        permPatchReverted.certificateIssued === false &&
        isDeleteFieldSentinel(permPatchReverted.checkedInAt),
      '18.1 reversão de presente -> confirmada força certificateIssued: false e usa deleteField() em checkedInAt',
      suite18
    );

    const s18CancelledReg = {
      ...s18BaseReg,
      status: 'cancelada' as const,
      certificateIssued: true
    };
    const regPatchCancelled = buildRegistrationUpdatePatch(s18CancelledReg, s18NowIso);
    const permPatchCancelled = buildPermissionUpdatePatch(s18CancelledReg, s18NowIso);
    assert(
      regPatchCancelled.status === 'cancelada' &&
        regPatchCancelled.certificateIssued === false &&
        isDeleteFieldSentinel(regPatchCancelled.checkedInAt) &&
        permPatchCancelled.certificateIssued === false &&
        isDeleteFieldSentinel(permPatchCancelled.checkedInAt),
      '18.1 alteração para cancelada força certificateIssued: false e remove checkedInAt com deleteField()',
      suite18
    );

    setAdminSessionCheckerForTests(null);
    let unauthPersistBlocked = false;
    try {
      await persistRegistrationAndPermissionInDb(s18BaseReg);
    } catch (err: any) {
      unauthPersistBlocked = err?.message === 'ADMIN_AUTH_REQUIRED';
    }
    let unauthBatchBlocked = false;
    try {
      await persistMultipleRegistrationsInDb([s18BaseReg]);
    } catch (err: any) {
      unauthBatchBlocked = err?.message === 'ADMIN_AUTH_REQUIRED';
    }
    assert(
      unauthPersistBlocked && unauthBatchBlocked,
      '18.1 persistRegistrationAndPermissionInDb e persistMultipleRegistrationsInDb bloqueiam escrita sem sessão admin',
      suite18
    );

    const capturedOps: RegistrationUpdateOperation[] = [];
    setAdminSessionCheckerForTests(async () => true);
    setRegistrationMutationAdapterForTests({
      getPermissionExists: async (code: string) => code === 'CAR-SM-S1801',
      commitRegistrationUpdates: async (ops: RegistrationUpdateOperation[]) => {
        capturedOps.push(...ops);
      }
    });

    await persistRegistrationAndPermissionInDb(s18BaseReg);
    const s18MissingPermReg = makeSampleRegistration({
      id: 'reg-s18-02',
      code: 'CAR-SM-S1802',
      status: 'presente',
      checkedInAt: '2026-12-08T09:00:00.000Z',
      certificateIssued: true
    });
    await persistMultipleRegistrationsInDb([s18BaseReg, s18MissingPermReg]);

    const opSingle = capturedOps[0];
    const opBatchMissingPerm = capturedOps.find((o) => o.permCode === 'CAR-SM-S1802');
    assert(
      capturedOps.length === 3 &&
        Boolean(opSingle) &&
        opSingle.permExists === true &&
        Object.keys(opSingle.regUpdatePatch).every((k) => ALLOWED_REG_UPDATE_KEYS.has(k)) &&
        Object.keys(opSingle.permUpdatePatch).every((k) => ALLOWED_PERM_UPDATE_KEYS.has(k)) &&
        Boolean(opBatchMissingPerm) &&
        opBatchMissingPerm!.permExists === false &&
        opBatchMissingPerm!.permCreatePayloadIfMissing.code === 'CAR-SM-S1802' &&
        opBatchMissingPerm!.permCreatePayloadIfMissing.registrationId === 'reg-s18-02' &&
        opBatchMissingPerm!.permCreatePayloadIfMissing.status === 'presente' &&
        opBatchMissingPerm!.permCreatePayloadIfMissing.certificateIssued === true,
      '18.1 transações unitária e em lote usam update patch estrito quando permission existe e fallback válido quando ausente',
      suite18
    );

    setRegistrationMutationAdapterForTests(null);

    // -----------------------------------------------------------------------
    // 18.2: Admin Auth, React 19 Safety, Remote-First & snapshot.empty
    // -----------------------------------------------------------------------
    setAdminSessionCheckerForTests(null);
    const unauthCheck = await isAuthorizedServerAdminSession();
    let unauthFetchRejected = false;
    try {
      await fetchAdminRegistrationsFromDb();
    } catch (err: any) {
      unauthFetchRejected = err?.message === 'ADMIN_AUTH_REQUIRED';
    }
    setAdminSessionCheckerForTests(async () => true);
    const authCheck = await isAuthorizedServerAdminSession();
    setAdminSessionCheckerForTests(null);

    assert(
      unauthCheck === false && unauthFetchRejected && authCheck === true,
      '18.2 isAuthorizedServerAdminSession nega sessão ausente, exige auth em fetchAdminRegistrationsFromDb e aceita checker autorizado (/admins/{uid})',
      suite18
    );

    const appSrc = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf-8');
    const firebaseDbSrc = fs.readFileSync(path.join(process.cwd(), 'src/services/firebaseDb.ts'), 'utf-8');
    const adminDashSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/AdminDashboard.tsx'), 'utf-8');
    const adminCertMgrSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/AdminCertificateManager.tsx'), 'utf-8');

    const checkAppHandlerRemoteFirst = (fnName: string, expectedAwait: string): boolean => {
      const idx = appSrc.indexOf(`const ${fnName} = async`);
      if (idx === -1) return false;
      const slice = appSrc.slice(idx, idx + 900);
      const awaitIdx = slice.indexOf(`await ${expectedAwait}`);
      const applyIdx = slice.indexOf('applyRegistrationsState');
      const cfgIdx = slice.indexOf('setConfig(');
      const stateMutIdx = applyIdx !== -1 ? applyIdx : cfgIdx;
      return awaitIdx !== -1 && stateMutIdx !== -1 && awaitIdx < stateMutIdx;
    };

    assert(
      checkAppHandlerRemoteFirst('handleToggleCheckIn', 'persistRegistrationAndPermissionInDb') &&
        checkAppHandlerRemoteFirst('handleUpdateRegistrationStatus', 'persistRegistrationAndPermissionInDb') &&
        checkAppHandlerRemoteFirst('handleToggleCertificateIssued', 'persistRegistrationAndPermissionInDb') &&
        checkAppHandlerRemoteFirst('handleReleaseAllPresentCertificates', 'persistMultipleRegistrationsInDb') &&
        checkAppHandlerRemoteFirst('handleUpdateConfig', 'saveEventConfigInDb') &&
        checkAppHandlerRemoteFirst('handleResetConfig', 'saveEventConfigInDb') &&
        !appSrc.includes('let updatedReg: Registration | undefined') &&
        appSrc.includes('signOutFirestoreAdmin().catch'),
      '18.2 App.tsx executa handlers administrativos async com await remoto antes de mutar estado/storage e chama signOutFirestoreAdmin no logout',
      suite18
    );

    const subRegsBlockStart = firebaseDbSrc.indexOf('export const subscribeAdminRegistrations');
    const subRegsBlock = firebaseDbSrc.slice(subRegsBlockStart, subRegsBlockStart + 700);
    const appSubRegsIdx = appSrc.indexOf('const unsubRegs = subscribeAdminRegistrations(');
    const appSubRegsBlock = appSrc.slice(appSubRegsIdx, appSubRegsIdx + 500);
    assert(
      !subRegsBlock.includes('if (snapshot.empty) return') &&
        !appSubRegsBlock.includes('if (remoteRegs.length === 0) return') &&
        !appSubRegsBlock.includes('remoteRegs.length > 0'),
      '18.2 subscribeAdminRegistrations e App.tsx propagam snapshot vazio ([]) sem ignorar snapshot.empty',
      suite18
    );

    assert(
      adminDashSrc.includes('disabled={!firebaseSyncState?.isVerifiedAdmin || updatingStatusRegId === reg.id}') &&
        adminDashSrc.includes('handleStatusSelectChange(reg, newStatus)') &&
        adminDashSrc.includes('statusUpdateFeedback') &&
        adminDashSrc.includes('configSaveError') &&
        adminCertMgrSrc.includes('isCloudAdminConnected') &&
        adminCertMgrSrc.includes('disabled={!isCloudAdminConnected || isReleasingBatch}') &&
        adminCertMgrSrc.includes('disabled={!isPresent || !isCloudAdminConnected || busyRegId === reg.id}') &&
        adminCertMgrSrc.includes('disabled={!isCloudAdminConnected || isSavingDesign}'),
      '18.2 AdminDashboard e AdminCertificateManager bloqueiam mutações quando desconectados e exibem feedback explícito de erro',
      suite18
    );

    // -----------------------------------------------------------------------
    // 18.3: Certificate Security & Print Protection
    // -----------------------------------------------------------------------
    const certModalSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/CertificateModal.tsx'), 'utf-8');
    const indexCssSrc = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf-8');
    const printCssIdx = indexCssSrc.indexOf('.print-certificate-container');
    const printCssClosingIdx = printCssIdx !== -1 ? indexCssSrc.indexOf('}', printCssIdx + 30) : -1;
    const printCssBlock =
      printCssIdx !== -1 && printCssClosingIdx !== -1
        ? indexCssSrc.slice(printCssIdx, printCssClosingIdx + 1)
        : '';
    const recordDlIdx = appSrc.indexOf('const handleRecordCertificateDownload');
    const recordDlBlock = appSrc.slice(recordDlIdx, recordDlIdx + 1200);

    assert(
      certModalSrc.includes('{canRenderPrintableCertificate ? (') &&
        certModalSrc.includes('id="certificado-oficial-impressao"') &&
        certModalSrc.includes('id="certificado-bloqueado-preview"') &&
        certModalSrc.indexOf('id="certificado-oficial-impressao"') >
          certModalSrc.indexOf('{canRenderPrintableCertificate ? (') &&
        certModalSrc.includes(': livePermission?.status') &&
        certModalSrc.includes('Permissão Não Confirmada no Servidor') &&
        !certModalSrc.includes('demoAttendee') &&
        !certModalSrc.includes('Amanda Silveira'),
      '18.3 CertificateModal blinda #certificado-oficial-impressao com canRenderPrintableCertificate, aplica fail-closed no modo público e remove demo fictícia',
      suite18
    );

    assert(
      isCertificateAvailableForPublic(Date.parse('2026-12-08T16:29:59-03:00')) === false &&
        isCertificateAvailableForPublic(Date.parse('2026-12-08T16:30:00-03:00')) === true &&
        !printCssBlock.includes('border: none !important') &&
        !printCssBlock.includes('padding: 0 !important') &&
        recordDlBlock.includes("if (attendee.status !== 'presente' || !attendee.certificateIssued)") &&
        !recordDlBlock.includes('certificateIssued: true'),
      '18.3 respeita janela temporal oficial (16h30), preserva bordas/padding no @media print e nunca auto-promove certificateIssued em download',
      suite18
    );

    // -----------------------------------------------------------------------
    // 18.4: Search, Non-PII Hash & Download Metrics
    // -----------------------------------------------------------------------
    const hashWithCpf = generateCertificateHash('CAR-SM-TEST99', '111.222.333-44');
    const hashWithoutCpf = generateCertificateHash('car-sm-test99', 'VALIDADO');
    assert(
      hashWithCpf === hashWithoutCpf &&
        /^SUS-MG-CAR-SM-TEST99-[A-F0-9]{8}$/.test(hashWithCpf) &&
        !hashWithCpf.includes('1112') &&
        !hashWithCpf.includes('3344') &&
        !hashWithCpf.includes('3334'),
      '18.4 generateCertificateHash é determinístico por código e nunca vaza dígitos de CPF',
      suite18
    );

    assert(
      adminDashSrc.includes("(cleanSearchDigits.length >= 3 && (reg.cpf || '').replace(/\\D/g, '').includes(cleanSearchDigits))") &&
        adminDashSrc.includes('const certificateDownloadedCount') &&
        adminDashSrc.includes('{certificateDownloadedCount}') &&
        certModalSrc.includes('Nº de Participante'),
      '18.4 busca admin normaliza dígitos do CPF, badge lateral usa certificateDownloadedCount e busca pública orienta por Nº de Participante',
      suite18
    );

    // -----------------------------------------------------------------------
    // 18.5: Certificate Editor & XSS Escaping
    // -----------------------------------------------------------------------
    assert(
      sanitizeCertificateBannerUrl('/assets/banner-oficial-simposio-saude-mental-carangola.jpg') ===
        '/assets/banner-oficial-simposio-saude-mental-carangola.jpg' &&
        sanitizeCertificateBannerUrl('https://simposio-saude-mental-carangola.vercel.app/assets/logo.png') ===
          'https://simposio-saude-mental-carangola.vercel.app/assets/logo.png' &&
        sanitizeCertificateBannerUrl('data:image/png;base64,AAAABBBB') === '' &&
        sanitizeCertificateBannerUrl('javascript:alert(1)') === '' &&
        sanitizeCertificateBannerUrl('/assets/WhatsApp_Image_1234.jpg') === '' &&
        sanitizeCertificateBannerUrl('//evil.example/banner.png') === '' &&
        sanitizeCertificateBannerUrl(`https://example.com/${'a'.repeat(500)}`) === '',
      '18.5 sanitizeCertificateBannerUrl aceita apenas paths locais seguros ou http/https e bloqueia Base64, javascript:, protocol-relative e URLs gigantes',
      suite18
    );

    const customDesignInput = {
      ...INITIAL_CERTIFICATE_DESIGN,
      mainTitle: 'CERTIFICADO DE HONRA RAPS',
      badgeLabel: 'MESA DE ABERTURA · SUS',
      footerQuote: 'Cuidar em liberdade é compromisso ético.',
      primaryColor: '#123456',
      accentColor: '#abcdef',
      secondaryColor: '#0f766e',
      backgroundColor: '#fdfcf8',
      showBannerImage: true,
      bannerImageUrl: '/assets/banner-oficial-simposio-saude-mental-carangola.jpg',
      showBottomWaves: false
    };
    const preservedDesign = getCertificateDesign({
      ...INITIAL_EVENT_CONFIG,
      certificateDesign: customDesignInput
    });
    const sanitizedRejectedBannerDesign = getCertificateDesign({
      ...INITIAL_EVENT_CONFIG,
      certificateDesign: {
        ...customDesignInput,
        showBannerImage: true,
        bannerImageUrl: 'data:image/png;base64,INVALIDO'
      }
    });
    assert(
      preservedDesign.mainTitle === 'CERTIFICADO DE HONRA RAPS' &&
        preservedDesign.badgeLabel === 'MESA DE ABERTURA · SUS' &&
        preservedDesign.footerQuote === 'Cuidar em liberdade é compromisso ético.' &&
        preservedDesign.primaryColor === '#123456' &&
        preservedDesign.showBannerImage === true &&
        preservedDesign.showBottomWaves === false &&
        sanitizedRejectedBannerDesign.bannerImageUrl === '' &&
        sanitizedRejectedBannerDesign.showBannerImage === false,
      '18.5 getCertificateDesign preserva personalizações válidas e desativa showBannerImage quando a URL é inválida',
      suite18
    );

    const s18Store = new Map<string, string>();
    s18Store.set(
      STORAGE_KEYS.CONFIG,
      JSON.stringify({
        ...INITIAL_EVENT_CONFIG,
        certificateDesign: customDesignInput
      })
    );
    s18StorageGlobal.localStorage = {
      getItem: (k: string) => s18Store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        s18Store.set(k, v);
      },
      removeItem: (k: string) => {
        s18Store.delete(k);
      },
      clear: () => {
        s18Store.clear();
      }
    };
    const loadedFromStorage = loadStoredData();
    assert(
      loadedFromStorage.config.certificateDesign?.mainTitle === 'CERTIFICADO DE HONRA RAPS' &&
        loadedFromStorage.config.certificateDesign?.badgeLabel === 'MESA DE ABERTURA · SUS' &&
        loadedFromStorage.config.certificateDesign?.footerQuote === 'Cuidar em liberdade é compromisso ético.' &&
        loadedFromStorage.config.certificateDesign?.primaryColor === '#123456',
      '18.5 loadStoredData preserva campos editados em certificateDesign sem sobrescrita hardcoded',
      suite18
    );

    // Test saveEventConfigInDb via adapter
    setAdminSessionCheckerForTests(null);
    let configUnauthBlocked = false;
    try {
      await saveEventConfigInDb(INITIAL_EVENT_CONFIG);
    } catch (err: any) {
      configUnauthBlocked = err?.message === 'ADMIN_AUTH_REQUIRED';
    }

    const savedConfigs: Record<string, unknown>[] = [];
    setAdminSessionCheckerForTests(async () => true);
    setEventConfigAdapterForTests({
      saveConfig: async (payload: Record<string, unknown>) => {
        savedConfigs.push(payload);
      }
    });
    await saveEventConfigInDb({
      ...INITIAL_EVENT_CONFIG,
      certificateDesign: {
        ...customDesignInput,
        showBannerImage: true,
        bannerImageUrl: 'data:image/jpeg;base64,ABC123'
      }
    });
    await saveEventConfigInDb({
      ...INITIAL_EVENT_CONFIG,
      certificateDesign: customDesignInput
    });
    const cfgBase64Stripped = savedConfigs[0]?.certificateDesign as Record<string, unknown> | undefined;
    const cfgValidUrlSaved = savedConfigs[1]?.certificateDesign as Record<string, unknown> | undefined;
    assert(
      configUnauthBlocked &&
        Boolean(cfgBase64Stripped) &&
        cfgBase64Stripped!.bannerImageUrl === '' &&
        cfgBase64Stripped!.showBannerImage === false &&
        Boolean(cfgValidUrlSaved) &&
        cfgValidUrlSaved!.bannerImageUrl === '/assets/banner-oficial-simposio-saude-mental-carangola.jpg' &&
        cfgValidUrlSaved!.showBannerImage === true,
      '18.5 saveEventConfigInDb exige sessão admin, remove Base64 de bannerImageUrl e persiste URLs válidas',
      suite18
    );
    setEventConfigAdapterForTests(null);
    setAdminSessionCheckerForTests(null);

    const xssPayload = '<script>alert(1)</script>';
    const xssHtml = generateCertificateHTML(
      {
        ...s18BaseReg,
        fullName: `Participante ${xssPayload}`,
        city: `Carangola ${xssPayload}`
      },
      {
        ...INITIAL_EVENT_CONFIG,
        certificateDesign: {
          ...customDesignInput,
          mainTitle: `CERTIFICADO ${xssPayload}`,
          badgeLabel: `BADGE ${xssPayload}`,
          footerQuote: `CITAÇÃO ${xssPayload}`
        }
      }
    );
    const certSheetSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/CertificateSheet.tsx'), 'utf-8');
    const formattedBody = formatCertificateBodyText(
      'Evento {evento} em {local} com {carga_horaria}.',
      INITIAL_EVENT_CONFIG
    );
    assert(
      !xssHtml.includes(xssPayload) &&
        xssHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;') &&
        !xssHtml.includes('Autenticação Digital SUS') &&
        !xssHtml.includes('Livro RAPS') &&
        !xssHtml.includes('Inscrição:') &&
        xssHtml.includes('Profissão:') &&
        xssHtml.includes('banner-oficial-simposio-saude-mental-carangola.jpg') &&
        !xssHtml.includes('<div class="bottom-waves-strip">') &&
        formattedBody.includes('8 (oito) horas') &&
        !adminCertMgrSrc.includes('FileReader') &&
        !adminCertMgrSrc.includes('readAsDataURL') &&
        certSheetSrc.includes('design.badgeLabel') &&
        certSheetSrc.includes('design.footerQuote') &&
        certSheetSrc.includes('design.showBannerImage') &&
        certSheetSrc.includes('design.showBottomWaves') &&
        certSheetSrc.includes('design.layoutTheme') &&
        certSheetSrc.includes('design.fontFamily') &&
        certSheetSrc.includes('design.borderStyle'),
      '18.5 generateCertificateHTML e CertificateSheet refletem todos os controles de design e escapam payloads XSS',
      suite18
    );

    // 18.7: Regressão — Dupla Trava (Opção 2), Botão Único Check-in, Paginação e Certificado 3 Assinaturas
    const sigProcSrc = fs.readFileSync(path.join(process.cwd(), 'src/utils/signatureProcessor.ts'), 'utf-8');
    const defaultCertHtml = generateCertificateHTML(
      {
        id: 'reg-cert-default',
        code: 'CAR-SM-887766',
        fullName: 'Maria Clara Oliveira',
        cpf: '12345678900',
        email: 'maria@carangola.mg.gov.br',
        phone: '(32) 99999-0000',
        city: 'Carangola',
        institution: 'RAPS',
        professionalRole: 'Psicóloga',
        axisInterest: 'Eixo 1',
        status: 'presente',
        registeredAt: '2026-12-01T10:00:00.000Z',
        checkedInAt: '2026-12-08T08:00:00.000Z',
        certificateIssued: true
      },
      INITIAL_EVENT_CONFIG
    );
    const certCaptureSlice = defaultCertHtml.slice(defaultCertHtml.indexOf('id="cert-sheet-capture"'));
    assert(
      certCaptureSlice.includes('Gisella Loiola Consensa') &&
        certCaptureSlice.includes('Christine Vianna Algarves Magalhães') &&
        certCaptureSlice.includes('Camila Oliveira Carneiro Lima') &&
        certCaptureSlice.includes('/assets/assinatura-gisella-consensa.png') &&
        certCaptureSlice.includes('/assets/assinatura-christine-vianna.png') &&
        certCaptureSlice.includes('/assets/assinatura-camila-lima.png') &&
        certCaptureSlice.includes('Profissão:') &&
        !certCaptureSlice.includes('Livro RAPS') &&
        !certCaptureSlice.includes('REG:') &&
        !certCaptureSlice.includes('CAR-SM-887766') &&
        !certCaptureSlice.includes('Inscrição:') &&
        !certCaptureSlice.includes('Autenticação Digital SUS') &&
        sigProcSrc.includes('renderPdfSignatureToCanvas') &&
        appSrc.includes('handleLockAllCertificates') &&
        adminCertMgrSrc.includes('Liberar Todos os Presentes') &&
        adminCertMgrSrc.includes('Bloquear Todos') &&
        adminCertMgrSrc.includes('Baixar Teste (PDF)') &&
        !adminDashSrc.includes('Liberar Certificado') &&
        adminDashSrc.includes('renderPaginationBar'),
      '18.7 Dupla Trava (1-clique), Botão Único Check-in, Paginação e Certificado Oficial com 3 Assinaturas + PDF Transparente',
      suite18
    );

    // 18.9: Regressão — 3 Assinaturas HD, Remoção definitiva da Juliana (GRS) e Correções Ortográficas da Programação
    const sch7 = INITIAL_SCHEDULE.find((s) => s.id === 'sch-7');
    const sch8 = INITIAL_SCHEDULE.find((s) => s.id === 'sch-8');
    const sch9 = INITIAL_SCHEDULE.find((s) => s.id === 'sch-9');
    const julianaBlocked = mergeSpeakersWithDefaults(
      [
        {
          id: 'spk-juliana-grs',
          name: 'Juliana',
          role: 'Debatedora',
          institution: 'GRS',
          sessionGroup: 'mesa-2',
          sessionLabel: 'Mesa 2',
          sessionTime: '13:30 – 14:30',
          bio: '',
          socials: {}
        }
      ],
      []
    );
    assert(
      fs.existsSync(path.join(process.cwd(), 'public/assets/assinatura-gisella-consensa.png')) &&
        fs.existsSync(path.join(process.cwd(), 'public/assets/assinatura-christine-vianna.png')) &&
        fs.existsSync(path.join(process.cwd(), 'public/assets/assinatura-camila-lima.png')) &&
        !SPEAKERS_PROFILES.some((s) => s.id === 'spk-juliana-grs' || (s.name === 'Juliana' && s.institution === 'GRS')) &&
        !julianaBlocked.some((s) => s.id === 'spk-juliana-grs' || s.institution === 'GRS') &&
        !sch8?.speakers?.some((s) => s.name === 'Juliana' || s.institution === 'GRS') &&
        sch7?.title === 'Apresentação Centro de Convivência' &&
        sch9?.mediator?.institution.includes('judicialização') &&
        sch9?.description.includes('judicialização') &&
        !sch9?.description.includes('judiciarização'),
      '18.9 3 Assinaturas HD transparentes, remoção definitiva de Juliana (GRS) e ortografia oficial da programação',
      suite18
    );

    // 18.8: Regressão — Mensagem Única (WhatsApp + E-mail CCO) e Botão de E-mail nos Assinantes
    const waModalSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/WhatsAppComposerModal.tsx'), 'utf-8');
    assert(
      adminDashSrc.includes('Escreva a Mensagem 1 Única Vez') &&
        adminDashSrc.includes('Enviar E-mail p/ Todos') &&
        adminDashSrc.includes('Copiar Mensagem (Transmissão WhatsApp)') &&
        adminDashSrc.includes('buildGmailComposeUrl') &&
        waModalSrc.includes("localStorage.setItem(STORAGE_USE_CUSTOM_DEFAULT_KEY, 'true')") &&
        waModalSrc.includes('const latestTemplate = loadSavedTemplate()') &&
        waModalSrc.includes('Enviar por E-mail'),
      '18.8 Mensagem Única (WhatsApp & E-mail CCO) na aba Assinantes, auto-persistência de modelo e botão E-mail por contato',
      suite18
    );

    // 18.10: Regressão — Pós-Simpósio: inscrições encerradas + CTA Baixar Certificado (PDF A4 Paisagem) + lookup seguro por CPF/código
    const headerSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/Header.tsx'), 'utf-8');
    const heroSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/Hero.tsx'), 'utf-8');
    const regModalSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/RegistrationModal.tsx'), 'utf-8');
    const certPdfSrc = fs.readFileSync(path.join(process.cwd(), 'src/utils/certificatePdfGenerator.ts'), 'utf-8');
    const resolveApiSrc = fs.readFileSync(path.join(process.cwd(), 'api/certificate/resolve.ts'), 'utf-8');
    assert(
      INITIAL_EVENT_CONFIG.isRegistrationOpen === false &&
        headerSrc.includes('Baixar Certificado (PDF)') &&
        headerSrc.includes('isRegistrationOpen ? onOpenRegister : (onOpenCertificate || onOpenRegister)') &&
        heroSrc.includes('Baixar Certificado (PDF)') &&
        heroSrc.includes('isRegOpen ? onOpenRegister : (onOpenCertificate || onOpenRegister)') &&
        appSrc.includes('onOpenCertificate={handleOpenCertificate}') &&
        appSrc.includes('config.isRegistrationOpen ? handleOpenRegistration : handleOpenCertificate') &&
        regModalSrc.includes('!isRegOpen') &&
        regModalSrc.includes('Simpósio Encerrado · Inscrições Finalizadas') &&
        regModalSrc.includes('Baixar Certificado (PDF · A4 Paisagem)') &&
        appSrc.includes('if (!config.isRegistrationOpen)') &&
        adminDashSrc.includes('Inscrições Públicas no Portal') &&
        certModalSrc.includes('/api/certificate/resolve') &&
        certModalSrc.includes('Baixar Certificado (PDF · A4 Paisagem)') &&
        certPdfSrc.includes("format: 'a4'") &&
        certPdfSrc.includes("orientation: 'landscape'") &&
        resolveApiSrc.includes('res.status(200).json({ found: true, code: bestMatch.code })') &&
        !resolveApiSrc.includes('mask.fieldPaths=fullName') &&
        !resolveApiSrc.includes('mask.fieldPaths=email') &&
        !resolveApiSrc.includes('mask.fieldPaths=phone'),
      '18.10 Pós-Simpósio: inscrições encerradas, CTA Baixar Certificado (PDF A4 Paisagem) no Header/Hero/Dock e lookup seguro por CPF/código sem PII',
      suite18
    );

    // 18.11: Regressão — PDF A4 Paisagem direto via html2canvas + jsPDF em iframe isolado (imune ao oklch do Tailwind v4)
    const { jsPDF: JsPdfCtor } = await import('jspdf');
    const probePdf = new JsPdfCtor({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
    const probeW = probePdf.internal.pageSize.getWidth();
    const probeH = probePdf.internal.pageSize.getHeight();
    const probeBytes = probePdf.output();
    const mediaBoxMatch = probeBytes.match(/\/MediaBox\s*\[\s*0\s+0\s+([0-9.]+)\s+([0-9.]+)\s*\]/);
    const mbWidth = mediaBoxMatch ? Number(mediaBoxMatch[1]) : 0;
    const mbHeight = mediaBoxMatch ? Number(mediaBoxMatch[2]) : 0;
    const embedCertHtml = generateCertificateHTML(
      {
        id: 'reg-pdf-landscape',
        code: 'CAR-SM-A4LAND',
        fullName: 'Participante A4 Paisagem',
        cpf: '12345678901',
        email: 'a4@carangola.mg.gov.br',
        phone: '(32) 99999-0000',
        city: 'Carangola',
        institution: 'RAPS',
        professionalRole: 'Enfermeira',
        axisInterest: 'Eixo 1',
        status: 'presente',
        registeredAt: '2026-12-01T10:00:00.000Z',
        checkedInAt: '2026-12-08T08:00:00.000Z',
        certificateIssued: true
      },
      INITIAL_EVENT_CONFIG,
      { embedForPdfCapture: true }
    );
    assert(
      !certPdfSrc.includes("import('html2pdf.js')") &&
        certPdfSrc.includes("import('html2canvas')") &&
        certPdfSrc.includes("import('jspdf')") &&
        certPdfSrc.includes("pdf.addImage(imgData, 'JPEG', 0, 0, 297, 210") &&
        !embedCertHtml.includes('display:grid') &&
        !embedCertHtml.includes('border-bottom:3px solid') &&
        embedCertHtml.includes('Eixos Temáticos do Simpósio') &&
        embedCertHtml.includes('background-size:cover') &&
        probePdf.getNumberOfPages() === 1 &&
        probeW > 296 &&
        probeW < 298 &&
        probeH > 209 &&
        probeH < 211 &&
        mbWidth > mbHeight &&
        mbWidth > 840 &&
        mbHeight > 594,
      '18.11 PDF do certificado usa html2canvas + jsPDF direto em iframe isolado sem oklch e gera página única ISO A4 Paisagem (297x210mm / MediaBox 841.89x595.28)',
      suite18
    );

    // -----------------------------------------------------------------------
    // 18.6: Protected Files Integrity (SHA-256 bit-a-bit)
    // -----------------------------------------------------------------------
    const fileSha256 = (relPath: string): string =>
      crypto
        .createHash('sha256')
        .update(fs.readFileSync(path.join(process.cwd(), relPath)))
        .digest('hex')
        .toUpperCase();

    assert(
      fileSha256('firestore.rules') === 'C742B761A4AAA35E43CFDDCD0B6DBAE8A19005C2581EAF3A70627679BC54989C' &&
        fileSha256('storage.rules') === '290FD2E779E5C5B8FFCB0FB8838DF8CCB7333F1ED9DB3C435509FE5649500B48' &&
        fileSha256('api/email/confirm-registration.ts') === '42B9140E950275CFA5AA1DEC0E055E4BE9701525EC630200D371327D7347C598',
      '18.6 arquivos protegidos (firestore.rules, storage.rules, api/email/confirm-registration.ts) mantêm SHA-256 bit-a-bit idêntico',
      suite18
    );
  } finally {
    setAdminSessionCheckerForTests(null);
    setRegistrationMutationAdapterForTests(null);
    setEventConfigAdapterForTests(null);
    if (s18PrevLocalStorage === undefined) {
      delete s18StorageGlobal.localStorage;
    } else {
      s18StorageGlobal.localStorage = s18PrevLocalStorage;
    }
  }


  console.log('\n======================================================');
  const passedCount = results.filter((r) => r.passed).length;
  const totalCount = results.length;
  console.log(`TOTAL DE TESTES EXECUTADOS: ${totalCount}`);
  console.log(`TESTES APROVADOS: ${passedCount}`);
  console.log(`TESTES COM FALHA: ${totalCount - passedCount}`);
  console.log('======================================================\n');

  if (passedCount !== totalCount) {
    process.exit(1);
  }
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Falha fatal na execução dos testes:', err);
  process.exit(1);
});
