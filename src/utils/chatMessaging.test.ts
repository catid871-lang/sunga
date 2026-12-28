import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAttachmentKind,
  formatFileSize,
  validateChatFileSelection,
} from '../chat/chatAttachmentUtils';
import { getConversationListOutboundStatus } from '../chat/chatRules';
import { ChatAttachment } from '../chat/chatTypes';
import {
  extractPersistedChatState,
  localDemoChatAdapter,
  mergeChatState,
} from '../chat/localChatAdapter';
import { DEMO_CONVERSATIONS, DEMO_PROVIDERS } from '../data/sungaMockData';
import {
  appendDemoMessage,
  archiveConversation,
  canSendMessageDraft,
  computeComposerTextareaHeight,
  deleteConversation,
  filterConversations,
  getConversationLastMessagePreview,
  getMessageDateLabel,
  markConversationAsRead,
  openOrCreateProviderConversation,
  resolveConversationAvailability,
  resolveMessagesScreenState,
  toggleConversationMute,
} from './sungaLogic';

test('Phase 3: creates a local session conversation and separates it from demo seeds', () => {
  const provider = { ...DEMO_PROVIDERS[3], availabilityKnown: false };
  const created = openOrCreateProviderConversation(DEMO_CONVERSATIONS, provider);
  const conv = created.conversations.find((c) => c.id === created.conversationId);

  assert.ok(conv);
  assert.equal(conv.dataSource, 'local_session');
  assert.equal(conv.isDemo, false);
  assert.equal(conv.availabilityKnown, false);
  assert.equal(conv.isOnline, undefined);
  assert.equal(conv.locationLabel, 'Ngaliema, Joli Parc');
});

test('Phase 3: sends text or attachment messages, updates lastMessage/unreadCount, and supports mark-as-read', () => {
  const attachment: ChatAttachment = {
    id: 'att-test-1',
    name: 'devis-fuite.pdf',
    size: 24576,
    mimeType: 'application/pdf',
    kind: 'pdf',
    previewUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
    persistedLocally: true,
  };

  const afterSend = appendDemoMessage(
    DEMO_CONVERSATIONS,
    'conv-1',
    'Voici le document demandé.',
    '14:30',
    [attachment],
  );
  const conv1 = afterSend.find((c) => c.id === 'conv-1');
  assert.ok(conv1);
  assert.equal(conv1.unreadCount, 0);
  assert.equal(conv1.lastMessage, 'Voici le document demandé.');
  assert.equal(conv1.lastTime, '14:30');

  const lastMsg = conv1.messages[conv1.messages.length - 1];
  assert.equal(lastMsg.deliveryStatus, 'sent_local');
  assert.equal(lastMsg.dateGroupLabel, "Aujourd'hui");
  assert.equal(lastMsg.attachments?.length, 1);

  const afterRead = markConversationAsRead(afterSend, 'conv-1');
  const conv1Read = afterRead.find((c) => c.id === 'conv-1');
  assert.ok(conv1Read);
  assert.equal(
    conv1Read.messages[conv1Read.messages.length - 1].deliveryStatus,
    'read_local',
  );

  // Attachment-only message sets readable lastMessage summary
  const attachOnly = appendDemoMessage(afterRead, 'conv-1', '', '14:31', [attachment]);
  const conv1Attach = attachOnly.find((c) => c.id === 'conv-1');
  assert.equal(conv1Attach?.lastMessage, 'Pièce jointe : devis-fuite.pdf');
});

test('Phase 3: supports search, Toutes/Non lues/Archivées filtering, archiving and reopening', () => {
  const archived = archiveConversation(DEMO_CONVERSATIONS, 'conv-1', true);

  assert.equal(
    filterConversations(archived, '', 'all').some((c) => c.id === 'conv-1'),
    false,
  );
  assert.equal(
    filterConversations(archived, '', 'unread').some((c) => c.id === 'conv-1'),
    false,
  );
  const archivedList = filterConversations(archived, '', 'archived');
  assert.equal(archivedList.length, 1);
  assert.equal(archivedList[0].id, 'conv-1');

  // Search by locationLabel works in archived tab too
  assert.equal(filterConversations(archived, 'Socimat', 'archived').length, 1);

  // Reopening provider unarchives conversation cleanly
  const reopened = openOrCreateProviderConversation(archived, DEMO_PROVIDERS[0]);
  const target = reopened.conversations.find((c) => c.id === 'conv-1');
  assert.equal(target?.isArchived, false);
  assert.equal(target?.unreadCount, 0);
});

test('Phase 3: validates and classifies photos, videos, PDF, Word, audio and rejects executables', () => {
  assert.equal(classifyAttachmentKind('image/jpeg', 'chantier.jpg'), 'image');
  assert.equal(classifyAttachmentKind('video/mp4', 'demo.mp4'), 'video');
  assert.equal(classifyAttachmentKind('application/pdf', 'facture.pdf'), 'pdf');
  assert.equal(
    classifyAttachmentKind(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'contrat.docx',
    ),
    'word',
  );
  assert.equal(classifyAttachmentKind('audio/mpeg', 'note.mp3'), 'audio');
  assert.equal(classifyAttachmentKind('text/plain', 'notes.txt'), 'file');

  assert.equal(
    validateChatFileSelection({ name: 'photo.png', size: 12000, type: 'image/png' }).valid,
    true,
  );
  assert.equal(
    validateChatFileSelection({ name: 'virus.exe', size: 12000, type: '' }).valid,
    false,
  );
  assert.equal(
    validateChatFileSelection({ name: 'vide.pdf', size: 0, type: 'application/pdf' }).valid,
    false,
  );
  assert.equal(
    validateChatFileSelection({
      name: 'gros.mp4',
      size: 30 * 1024 * 1024,
      type: 'video/mp4',
    }).valid,
    false,
  );
  assert.equal(formatFileSize(2048), '2 Ko');
});

test('Phase 3: persists local session threads, messages, read/archive states, and strips ephemeral blob URLs on save', async () => {
  await localDemoChatAdapter.clearSession();

  const { conversations: withNew, conversationId } = openOrCreateProviderConversation(
    DEMO_CONVERSATIONS,
    DEMO_PROVIDERS[3],
  );
  const persistedAtt: ChatAttachment = {
    id: 'att-small',
    name: 'plan.png',
    size: 4096,
    mimeType: 'image/png',
    kind: 'image',
    previewUrl: 'data:image/png;base64,iVBORw0KGgo=',
    persistedLocally: true,
  };
  const sessionBlobAtt: ChatAttachment = {
    id: 'att-big-video',
    name: 'visite.mp4',
    size: 8_000_000,
    mimeType: 'video/mp4',
    kind: 'video',
    previewUrl: 'blob:http://localhost:3000/fake-blob',
    persistedLocally: false,
  };

  let state = appendDemoMessage(withNew, conversationId, 'Message persistant', '15:05', [
    persistedAtt,
    sessionBlobAtt,
  ]);
  state = archiveConversation(state, 'conv-2', true);
  state = toggleConversationMute(state, 'conv-1');
  state = markConversationAsRead(state, 'conv-1');

  const extracted = extractPersistedChatState(state, DEMO_CONVERSATIONS);
  assert.equal(extracted.sessionConversations.length, 1);
  assert.equal(extracted.sessionConversations[0].dataSource, 'local_session');
  assert.ok(extracted.demoOverrides['conv-2']?.isArchived);
  assert.equal(extracted.demoOverrides['conv-1']?.unreadCount, 0);

  const saveRes = await localDemoChatAdapter.saveConversations(state, DEMO_CONVERSATIONS);
  assert.equal(saveRes.persisted, true);

  // Simulated reload
  const reloaded = await localDemoChatAdapter.loadConversations(DEMO_CONVERSATIONS);
  const reloadedSession = reloaded.find((c) => c.id === conversationId);
  assert.ok(reloadedSession);
  assert.equal(reloadedSession.dataSource, 'local_session');
  assert.equal(reloadedSession.messages.length, 1);
  assert.equal(reloadedSession.messages[0].text, 'Message persistant');
  assert.equal(reloadedSession.messages[0].attachments?.[0].previewUrl, persistedAtt.previewUrl);
  assert.equal(reloadedSession.messages[0].attachments?.[1].previewUrl, undefined);
  assert.equal(reloadedSession.messages[0].attachments?.[1].persistedLocally, false);

  const reloadedDemo2 = reloaded.find((c) => c.id === 'conv-2');
  assert.equal(reloadedDemo2?.isArchived, true);
  assert.equal(reloadedDemo2?.dataSource, 'local_demo');

  const reloadedDemo1 = reloaded.find((c) => c.id === 'conv-1');
  assert.equal(reloadedDemo1?.muted, true);
  assert.equal(reloadedDemo1?.unreadCount, 0);

  // Merge with null recovers pristine demo seed
  const clean = mergeChatState(DEMO_CONVERSATIONS, null);
  assert.equal(clean.length, DEMO_CONVERSATIONS.length);
  await localDemoChatAdapter.clearSession();
});

test('Phase 3: getMessageDateLabel resolves today, yesterday, and historical labels', () => {
  assert.equal(
    getMessageDateLabel({ id: '1', sender: 'me', text: 'x', timestamp: '10:00' }),
    "Aujourd'hui",
  );
  assert.equal(
    getMessageDateLabel({ id: '2', sender: 'them', text: 'x', timestamp: 'Hier' }),
    'Hier',
  );
  assert.equal(
    getMessageDateLabel({
      id: '3',
      sender: 'me',
      text: 'x',
      timestamp: '09:00',
      createdAt: new Date().toISOString(),
    }),
    "Aujourd'hui",
  );
});

test('Messages redesign: getConversationLastMessagePreview formats short labels without exposing raw filenames', () => {
  const imageConv = appendDemoMessage(DEMO_CONVERSATIONS, 'conv-1', '', '14:20', [
    {
      id: 'att-img',
      name: 'IMG_20261222_WA0042.jpg',
      size: 12000,
      mimeType: 'image/jpeg',
      kind: 'image',
      persistedLocally: false,
    },
  ]).find((c) => c.id === 'conv-1')!;
  assert.deepEqual(getConversationLastMessagePreview(imageConv), {
    text: 'Photo',
    isAttachment: true,
    attachmentKind: 'image',
  });

  const videoConv = appendDemoMessage(DEMO_CONVERSATIONS, 'conv-2', '', '14:21', [
    {
      id: 'att-vid',
      name: 'chantier_visite_long_filename.mp4',
      size: 500000,
      mimeType: 'video/mp4',
      kind: 'video',
      persistedLocally: false,
    },
  ]).find((c) => c.id === 'conv-2')!;
  assert.equal(getConversationLastMessagePreview(videoConv).text, 'Vidéo');

  const pdfConv = appendDemoMessage(DEMO_CONVERSATIONS, 'conv-3', '', '14:22', [
    {
      id: 'att-pdf',
      name: 'devis_final_plomberie_gombe.pdf',
      size: 40000,
      mimeType: 'application/pdf',
      kind: 'pdf',
      persistedLocally: false,
    },
  ]).find((c) => c.id === 'conv-3')!;
  assert.equal(getConversationLastMessagePreview(pdfConv).text, 'Document PDF');

  const audioConv = appendDemoMessage(DEMO_CONVERSATIONS, 'conv-4', '', '14:23', [
    {
      id: 'att-aud',
      name: 'note_vocale_client.mp3',
      size: 20000,
      mimeType: 'audio/mpeg',
      kind: 'audio',
      persistedLocally: false,
    },
  ]).find((c) => c.id === 'conv-4')!;
  assert.equal(getConversationLastMessagePreview(audioConv).text, 'Fichier audio');

  const textWithAtt = appendDemoMessage(
    DEMO_CONVERSATIONS,
    'conv-5',
    'Voici la facture signée',
    '14:24',
    [
      {
        id: 'att-pdf-2',
        name: 'facture.pdf',
        size: 10000,
        mimeType: 'application/pdf',
        kind: 'pdf',
        persistedLocally: false,
      },
    ],
  ).find((c) => c.id === 'conv-5')!;
  assert.deepEqual(getConversationLastMessagePreview(textWithAtt), {
    text: 'Voici la facture signée',
    isAttachment: true,
    attachmentKind: 'pdf',
  });
});

test('Messages redesign: deleteConversation removes locally and persists without mutating DEMO_CONVERSATIONS', async () => {
  await localDemoChatAdapter.clearSession();
  const initialCount = DEMO_CONVERSATIONS.length;
  const afterDelete = deleteConversation(DEMO_CONVERSATIONS, 'conv-3');

  assert.equal(afterDelete.length, initialCount - 1);
  assert.equal(afterDelete.some((c) => c.id === 'conv-3'), false);
  // Seed stays pristine
  assert.equal(DEMO_CONVERSATIONS.length, initialCount);

  const saved = await localDemoChatAdapter.saveConversations(afterDelete, DEMO_CONVERSATIONS);
  assert.equal(saved.persisted, true);

  const reloaded = await localDemoChatAdapter.loadConversations(DEMO_CONVERSATIONS);
  assert.equal(reloaded.length, initialCount - 1);
  assert.equal(reloaded.some((c) => c.id === 'conv-3'), false);

  await localDemoChatAdapter.clearSession();
});

test('Messages redesign: resolveMessagesScreenState handles all 7 states cleanly', () => {
  assert.equal(
    resolveMessagesScreenState({
      isLoading: true,
      loadError: null,
      searchQuery: '',
      filterTab: 'all',
      filteredCount: 0,
    }),
    'loading',
  );
  assert.equal(
    resolveMessagesScreenState({
      isLoading: false,
      loadError: 'Impossible de charger les discussions.',
      searchQuery: '',
      filterTab: 'all',
      filteredCount: 0,
    }),
    'error',
  );
  assert.equal(
    resolveMessagesScreenState({
      isLoading: false,
      loadError: null,
      searchQuery: '',
      filterTab: 'all',
      filteredCount: 4,
    }),
    'list',
  );
  assert.equal(
    resolveMessagesScreenState({
      isLoading: false,
      loadError: null,
      searchQuery: 'inexistant',
      filterTab: 'all',
      filteredCount: 0,
    }),
    'empty_search',
  );
  assert.equal(
    resolveMessagesScreenState({
      isLoading: false,
      loadError: null,
      searchQuery: '',
      filterTab: 'unread',
      filteredCount: 0,
    }),
    'empty_unread',
  );
  assert.equal(
    resolveMessagesScreenState({
      isLoading: false,
      loadError: null,
      searchQuery: '',
      filterTab: 'archived',
      filteredCount: 0,
    }),
    'empty_archived',
  );
  assert.equal(
    resolveMessagesScreenState({
      isLoading: false,
      loadError: null,
      searchQuery: '',
      filterTab: 'all',
      filteredCount: 0,
    }),
    'empty_all',
  );
});

test('Conversation refinement: availability, draft validation, and composer auto-height behave truthfully', () => {
  assert.equal(
    resolveConversationAvailability({ availabilityKnown: false, isOnline: true }),
    null,
  );
  assert.equal(
    resolveConversationAvailability({ availabilityKnown: true, isOnline: true }),
    'Disponible',
  );
  assert.equal(
    resolveConversationAvailability({ availabilityKnown: true, isOnline: false }),
    'Hors ligne',
  );

  assert.equal(canSendMessageDraft('', 0), false);
  assert.equal(canSendMessageDraft('   \n  ', 0), false);
  assert.equal(canSendMessageDraft('Bonjour', 0), true);
  assert.equal(canSendMessageDraft('', 1), true);

  assert.equal(computeComposerTextareaHeight(24), 40);
  assert.equal(computeComposerTextareaHeight(40), 40);
  assert.equal(computeComposerTextareaHeight(68.4), 69);
  assert.equal(computeComposerTextareaHeight(180), 112);
});

test('Messages refinement: getConversationListOutboundStatus returns send status only when last message is from me', () => {
  assert.equal(
    getConversationListOutboundStatus({
      messages: [
        { id: '1', sender: 'me', text: 'Bonjour', timestamp: '10:00', deliveryStatus: 'read_by_peer' },
        { id: '2', sender: 'them', text: 'Oui bonjour !', timestamp: '10:01' },
      ],
    }),
    null,
  );

  assert.equal(getConversationListOutboundStatus({ messages: [] }), null);

  assert.deepEqual(
    getConversationListOutboundStatus({
      messages: [{ id: '1', sender: 'me', text: 'Envoi', timestamp: '10:00', deliveryStatus: 'sending' }],
    }),
    { label: 'Envoi…', tone: 'muted' },
  );

  assert.deepEqual(
    getConversationListOutboundStatus({
      messages: [{ id: '1', sender: 'me', text: 'Envoyé', timestamp: '10:00', deliveryStatus: 'sent_server' }],
    }),
    { label: 'Envoyé', tone: 'muted' },
  );

  assert.deepEqual(
    getConversationListOutboundStatus({
      messages: [{ id: '1', sender: 'me', text: 'Lu', timestamp: '10:00', deliveryStatus: 'read_by_peer' }],
    }),
    { label: 'Lu', tone: 'read' },
  );

  assert.deepEqual(
    getConversationListOutboundStatus({
      messages: [{ id: '1', sender: 'me', text: 'Échec', timestamp: '10:00', deliveryStatus: 'failed' }],
    }),
    { label: 'Échec', tone: 'failed' },
  );
});

