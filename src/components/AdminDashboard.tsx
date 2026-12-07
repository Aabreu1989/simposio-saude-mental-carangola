import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  CheckCircle2,
  Calendar,
  Send,
  Bell,
  Download,
  Settings,
  Search,
  Filter,
  FileSpreadsheet,
  Printer,
  Sparkles,
  BarChart3,
  TrendingUp,
  MapPin,
  Briefcase,
  Layers,
  RefreshCw,
  Mail,
  ShieldCheck,
  Smartphone,
  Eye,
  Heart,
  FileText,
  Trash2,
  Image as ImageIcon,
  MessageCircle,
  Activity,
  Accessibility,
  Upload,
  Plus,
  FileUp,
  Instagram,
  Linkedin,
  Copy,
  Check,
  Share2,
  GraduationCap,
  Building2,
  UserCheck,
  ChevronDown,
  ChevronUp,
  Grid,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Award,
  Globe,
  Palette,
  Lock,
  Cloud,
  CloudOff,
  IdCard,
  AlertCircle,
  Loader2,
  Link2,
  ExternalLink,
  Edit3,
  X,
  Pin,
  Ban
} from 'lucide-react';
import {
  Registration,
  EventConfig,
  PushNotificationItem,
  NewsletterSubscriber,
  DownloadMaterial,
  SocialPost,
  EvaluationFeedback,
  CertificateDownloadRecord,
  SpeakerProfile
} from '../types.ts';
import { REGIONAL_CITIES, PROFESSIONAL_ROLES, INITIAL_SCHEDULE } from '../data/initialData.ts';
import {
  exportToCSV,
  exportToExcel,
  generatePrintablePDFReport,
  formatCPF,
  formatPhone,
  sendBrowserNotification,
  triggerMaterialDownload,
  normalizeGoogleDriveImageUrl,
  isProhibitedPrivateMaterial,
  classifySubscribersForDashboard
} from '../utils/helpers.ts';
import {
  sendRegistrationConfirmationEmail,
  buildRegistrationConfirmationEmail,
  sendBroadcastEmailToAttendees
} from '../services/confirmationEmailService.ts';
import {
  saveAdminRegistrationWithTriadCheckInDb,
  isVerifiedAdminUser,
  firestoreAuth,
  type AdminBatchImportResult,
  type CertificateParityReport
} from '../services/firebaseDb.ts';
import {
  formatNotificationWhatsAppMessage,
  formatRegistrationWhatsAppMessage,
  applyWhatsAppTemplateVariables,
  createWhatsAppChatUrl,
  createWhatsAppBroadcastUrl
} from '../utils/whatsapp.ts';
import { BadgeModal } from './BadgeModal.tsx';
import { GmailNotificationHub } from './GmailNotificationHub.tsx';
import { GoogleFormsSyncModal } from './GoogleFormsSyncModal.tsx';
import { RechartsVisualDashboard } from './RechartsVisualDashboard.tsx';
import { AdminCertificateManager } from './AdminCertificateManager.tsx';
import {
  WhatsAppComposerModal,
  STORAGE_CUSTOM_TEMPLATE_KEY,
  STORAGE_USE_CUSTOM_DEFAULT_KEY,
  STORAGE_EMAIL_SUBJECT_KEY,
  type WhatsAppRecipientTarget
} from './WhatsAppComposerModal.tsx';

export interface FirebaseSyncState {
  isConnected: boolean;
  userEmail: string | null;
  isVerifiedAdmin: boolean;
  isSyncing: boolean;
  error: string | null;
}

interface AdminDashboardProps {
  config: EventConfig;
  onUpdateConfig: (newConfig: EventConfig) => Promise<void> | void;
  onResetConfig: () => Promise<void> | void;
  registrations: Registration[];
  onToggleCheckIn: (id: string) => Promise<Registration> | Promise<void> | void;
  onUpdateRegistrationStatus?: (
    id: string,
    newStatus: 'confirmada' | 'presente' | 'cancelada'
  ) => Promise<Registration> | Promise<void> | void;
  onDeleteRegistration?: (id: string) => void;
  onBatchImportRegistrations?: (imported: Registration[]) => Promise<AdminBatchImportResult | void> | void;
  notifications: PushNotificationItem[];
  onSendNotification: (notif: PushNotificationItem) => void;
  onDeleteNotification?: (id: string) => void;
  subscribers: NewsletterSubscriber[];
  onDeleteSubscriber?: (id: string) => Promise<void> | void;
  materials: DownloadMaterial[];
  onAddMaterial?: (
    mat: DownloadMaterial,
    onProgress?: (pct: number) => void
  ) => Promise<{ cloudSynced: boolean; requiresAuth?: boolean; error?: string; material: DownloadMaterial }> | void;
  onDeleteMaterial?: (id: string) => Promise<void> | void;
  socialPosts: SocialPost[];
  onDeletePost?: (id: string) => Promise<void> | void;
  onModeratePost?: (id: string, status: 'approved' | 'rejected', pinned?: boolean) => Promise<void> | void;
  evaluations?: EvaluationFeedback[];
  onBackToPublic: () => void;
  onLogout?: () => void;
  certificateDownloads?: CertificateDownloadRecord[];
  onToggleCertificateIssued?: (id: string) => Promise<Registration | void> | void;
  onReleaseAllPresentCertificates?: () => Promise<number> | number;
  onLockAllCertificates?: () => Promise<number> | number;
  onAuditCertificateParity?: () => Promise<CertificateParityReport>;
  onReconcileCertificatePermissions?: (releaseAllPresent?: boolean) => Promise<CertificateParityReport>;
  onPreviewCertificate?: (attendee: Registration) => void;
  speakers?: SpeakerProfile[];
  onUpdateSpeaker?: (speaker: SpeakerProfile) => Promise<void> | void;
  onAddSpeaker?: (speaker: SpeakerProfile) => Promise<void> | void;
  onDeleteSpeaker?: (id: string) => Promise<void> | void;
  onResetSpeakers?: () => Promise<void> | void;
  firebaseSyncState?: FirebaseSyncState;
  onConnectFirebaseAdmin?: (options?: { preferRedirect?: boolean }) => Promise<boolean | void>;
  onDisconnectFirebaseAdmin?: () => Promise<void>;
  onRefreshRegistrations?: () => Promise<number | void>;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  config,
  onUpdateConfig,
  onResetConfig,
  registrations,
  onToggleCheckIn,
  onUpdateRegistrationStatus,
  onDeleteRegistration,
  onBatchImportRegistrations,
  notifications,
  onSendNotification,
  onDeleteNotification,
  subscribers,
  onDeleteSubscriber,
  materials,
  onAddMaterial,
  onDeleteMaterial,
  socialPosts,
  onDeletePost,
  onModeratePost,
  onBackToPublic,
  onLogout,
  certificateDownloads = [],
  onToggleCertificateIssued,
  onReleaseAllPresentCertificates,
  onLockAllCertificates,
  onAuditCertificateParity,
  onReconcileCertificatePermissions,
  onPreviewCertificate,
  speakers = [],
  onUpdateSpeaker,
  onAddSpeaker,
  onDeleteSpeaker,
  onResetSpeakers,
  firebaseSyncState,
  onConnectFirebaseAdmin,
  onDisconnectFirebaseAdmin,
  onRefreshRegistrations
}) => {
  const [activeTab, setActiveTab] = useState<'analytics' | 'attendees' | 'certificates' | 'materials' | 'posts' | 'notifications' | 'subscribers' | 'customizer' | 'speakers'>('analytics');
  const [isGoogleFormsModalOpen, setIsGoogleFormsModalOpen] = useState(false);
  const [batchImportReport, setBatchImportReport] = useState<AdminBatchImportResult | null>(null);
  const [filterOrigin, setFilterOrigin] = useState<'all' | 'portal' | 'google_forms'>('all');
  const [postSearch, setPostSearch] = useState('');
  const [postStatusFilter, setPostStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [postActionFeedback, setPostActionFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyPostId, setBusyPostId] = useState<string | null>(null);
  const [postToDelete, setPostToDelete] = useState<SocialPost | null>(null);
  const [attendeeToDelete, setAttendeeToDelete] = useState<Registration | null>(null);
  const [attendeeDeleteNotice, setAttendeeDeleteNotice] = useState<string | null>(null);
  const [analyticsCategoryFilter, setAnalyticsCategoryFilter] = useState<'all' | 'recharts' | 'form_fields' | 'posts'>('all');
  const [lastSyncTime, setLastSyncTime] = useState<string>(() => new Date().toLocaleTimeString('pt-BR'));

  // Materials state
  const [materialSearch, setMaterialSearch] = useState('');
  const [materialCategoryFilter, setMaterialCategoryFilter] = useState('all');
  const [isAddMaterialModalOpen, setIsAddMaterialModalOpen] = useState(false);
  const [materialToDelete, setMaterialToDelete] = useState<DownloadMaterial | null>(null);
  const [materialNotice, setMaterialNotice] = useState<{ type: 'success' | 'warning'; text: string } | null>(null);
  const [materialError, setMaterialError] = useState<string | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isSavingMaterial, setIsSavingMaterial] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [downloadingMaterialId, setDownloadingMaterialId] = useState<string | null>(null);
  const [isRefreshingRegs, setIsRefreshingRegs] = useState(false);

  // New PDF Material Form state
  const [newMaterialForm, setNewMaterialForm] = useState({
    title: '',
    category: 'Fluxograma' as DownloadMaterial['category'],
    format: 'PDF' as DownloadMaterial['format'],
    author: 'Secretaria Municipal de Saúde de Carangola',
    description: '',
    pages: 4,
    size: '1.2 MB',
    fileUrl: '',
    fileName: '',
    externalUrl: ''
  });

  // Speakers Management State & Handlers
  const [speakerSearch, setSpeakerSearch] = useState('');
  const [speakerGroupFilter, setSpeakerGroupFilter] = useState<'todos' | SpeakerProfile['sessionGroup']>('todos');
  const [editingSpeaker, setEditingSpeaker] = useState<SpeakerProfile | null>(null);
  const [isSpeakerModalOpen, setIsSpeakerModalOpen] = useState(false);
  const [speakerToDelete, setSpeakerToDelete] = useState<SpeakerProfile | null>(null);
  const [speakerNotice, setSpeakerNotice] = useState<{ type: 'success' | 'warning' | 'info' | 'error'; text: string } | null>(null);
  const [isSpeakerActionBusy, setIsSpeakerActionBusy] = useState(false);
  const [speakerCardImgErrors, setSpeakerCardImgErrors] = useState<Record<string, boolean>>({});

  const [speakerFormData, setSpeakerFormData] = useState({
    id: '',
    name: '',
    role: '',
    institution: '',
    sessionGroup: 'abertura' as SpeakerProfile['sessionGroup'],
    sessionLabel: '',
    sessionTime: '',
    photoUrl: '',
    photoPosition: 'center 18%',
    bio: '',
    instagramUrl: '',
    linkedinUrl: '',
    lattesUrl: ''
  });

  const handleOpenAddSpeaker = () => {
    setEditingSpeaker(null);
    setSpeakerFormData({
      id: '',
      name: '',
      role: '',
      institution: '',
      sessionGroup: 'abertura',
      sessionLabel: 'Mesa de Abertura',
      sessionTime: '08:30 – 09:15',
      photoUrl: '',
      photoPosition: 'center 18%',
      bio: '',
      instagramUrl: '',
      linkedinUrl: '',
      lattesUrl: ''
    });
    setIsSpeakerModalOpen(true);
  };

  const handleOpenEditSpeaker = (spk: SpeakerProfile) => {
    setEditingSpeaker(spk);
    const currentIgUrl = spk.socials?.instagramUrl && spk.socials.instagramUrl !== 'https://www.instagram.com/'
      ? spk.socials.instagramUrl
      : spk.socials?.instagram || spk.socials?.instagramUrl || '';
    const currentLiUrl = spk.socials?.linkedinUrl && spk.socials.linkedinUrl !== 'https://www.linkedin.com/'
      ? spk.socials.linkedinUrl
      : spk.socials?.linkedinUrl || '';
    const currentLattesUrl = spk.socials?.lattesUrl && spk.socials.lattesUrl !== 'https://lattes.cnpq.br/'
      ? spk.socials.lattesUrl
      : spk.socials?.lattesUrl || '';

    setSpeakerFormData({
      id: spk.id,
      name: spk.name,
      role: spk.role,
      institution: spk.institution,
      sessionGroup: spk.sessionGroup,
      sessionLabel: spk.sessionLabel,
      sessionTime: spk.sessionTime,
      photoUrl: spk.photoUrl || '',
      photoPosition: spk.photoPosition || 'center 18%',
      bio: spk.bio,
      instagramUrl: currentIgUrl,
      linkedinUrl: currentLiUrl,
      lattesUrl: currentLattesUrl
    });
    setIsSpeakerModalOpen(true);
  };

  const formatSpeakerPersistenceError = (err: unknown, actionLabel: string): string => {
    const raw = err instanceof Error ? err.message : String(err || '');
    if (raw.includes('ADMIN_AUTH_REQUIRED') || raw.includes('permission-denied')) {
      return `Não foi possível ${actionLabel} na nuvem: conecte sua conta Google de Gestor autorizada no topo do painel e tente novamente.`;
    }
    return `Erro ao ${actionLabel} no servidor (${raw || 'falha de comunicação'}). Nenhuma alteração foi confirmada.`;
  };

  const handleSaveSpeakerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSpeakerActionBusy) return;
    if (!speakerFormData.name.trim() || !speakerFormData.role.trim()) {
      setSpeakerNotice({ type: 'warning', text: 'Por favor, informe ao menos o nome completo e a especialidade/cargo do palestrante.' });
      return;
    }

    const rawIg = speakerFormData.instagramUrl.trim();
    let finalIgHandle: string | undefined = undefined;
    let finalIgUrl: string | undefined = undefined;
    if (rawIg) {
      if (rawIg.startsWith('@')) {
        finalIgHandle = rawIg;
        finalIgUrl = `https://www.instagram.com/${rawIg.slice(1)}`;
      } else if (/^https?:\/\//i.test(rawIg)) {
        finalIgUrl = rawIg;
        const match = rawIg.match(/instagram\.com\/([^/?#]+)/i);
        finalIgHandle = match && match[1] ? `@${match[1]}` : editingSpeaker?.socials?.instagram;
      } else if (rawIg.includes('instagram.com/')) {
        finalIgUrl = `https://${rawIg.replace(/^\/+/, '')}`;
        const match = rawIg.match(/instagram\.com\/([^/?#]+)/i);
        finalIgHandle = match && match[1] ? `@${match[1]}` : undefined;
      } else {
        finalIgHandle = `@${rawIg.replace(/^@/, '')}`;
        finalIgUrl = `https://www.instagram.com/${rawIg.replace(/^@/, '')}`;
      }
    } else if (editingSpeaker?.socials?.instagram) {
      finalIgHandle = editingSpeaker.socials.instagram;
      finalIgUrl = editingSpeaker.socials.instagramUrl || `https://www.instagram.com/${editingSpeaker.socials.instagram.replace(/^@/, '')}`;
    }

    const rawLi = speakerFormData.linkedinUrl.trim();
    let finalLiUrl: string | undefined = undefined;
    let finalLiHandle: string | undefined = undefined;
    if (rawLi) {
      if (/^https?:\/\//i.test(rawLi)) {
        finalLiUrl = rawLi;
        const match = rawLi.match(/linkedin\.com\/(?:in|company)\/([^/?#]+)/i);
        finalLiHandle = match && match[1] ? match[1] : (editingSpeaker?.socials?.linkedin || speakerFormData.name.trim());
      } else if (rawLi.includes('linkedin.com')) {
        finalLiUrl = `https://${rawLi.replace(/^\/+/, '')}`;
        const match = rawLi.match(/linkedin\.com\/(?:in|company)\/([^/?#]+)/i);
        finalLiHandle = match && match[1] ? match[1] : speakerFormData.name.trim();
      } else {
        finalLiHandle = rawLi;
        finalLiUrl = `https://www.linkedin.com/in/${rawLi.replace(/^@/, '')}`;
      }
    } else if (editingSpeaker?.socials?.linkedin) {
      finalLiHandle = editingSpeaker.socials.linkedin;
      finalLiUrl = editingSpeaker.socials.linkedinUrl;
    }

    const rawLattes = speakerFormData.lattesUrl.trim();
    const finalLattesUrl = rawLattes
      ? /^https?:\/\//i.test(rawLattes)
        ? rawLattes
        : `https://${rawLattes}`
      : editingSpeaker?.socials?.lattesUrl;

    const speakerId = editingSpeaker?.id || (speakerFormData.id ? speakerFormData.id : `spk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
    const savedProfile: SpeakerProfile = {
      id: speakerId,
      name: speakerFormData.name.trim(),
      role: speakerFormData.role.trim(),
      institution: speakerFormData.institution.trim() || 'Secretaria Municipal de Saúde',
      sessionGroup: speakerFormData.sessionGroup,
      sessionLabel: speakerFormData.sessionLabel.trim() || 'Apresentação Técnica',
      sessionTime: speakerFormData.sessionTime.trim() || '09h00 às 10h00',
      photoUrl: speakerFormData.photoUrl.trim() || undefined,
      photoPosition: speakerFormData.photoPosition || 'center 18%',
      bio: speakerFormData.bio.trim(),
      socials: {
        instagram: finalIgHandle,
        instagramUrl: finalIgUrl,
        linkedin: finalLiHandle,
        linkedinUrl: finalLiUrl,
        lattesUrl: finalLattesUrl
      }
    };

    setIsSpeakerActionBusy(true);
    try {
      if (editingSpeaker) {
        await onUpdateSpeaker?.(savedProfile);
        setSpeakerNotice({ type: 'success', text: `Palestrante "${savedProfile.name}" atualizado e salvo na nuvem com sucesso!` });
      } else {
        await onAddSpeaker?.(savedProfile);
        setSpeakerNotice({ type: 'success', text: `Palestrante "${savedProfile.name}" cadastrado e salvo na nuvem com sucesso!` });
      }
      setIsSpeakerModalOpen(false);
      setEditingSpeaker(null);
      setTimeout(() => setSpeakerNotice(null), 5000);
    } catch (err) {
      setSpeakerNotice({
        type: 'error',
        text: formatSpeakerPersistenceError(err, editingSpeaker ? 'salvar as alterações do palestrante' : 'cadastrar o palestrante')
      });
    } finally {
      setIsSpeakerActionBusy(false);
    }
  };

  const handleConfirmDeleteSpeaker = async () => {
    if (!speakerToDelete || isSpeakerActionBusy) return;
    const target = speakerToDelete;
    setIsSpeakerActionBusy(true);
    try {
      await onDeleteSpeaker?.(target.id);
      setSpeakerToDelete(null);
      setSpeakerNotice({
        type: 'success',
        text: `Palestrante "${target.name}" excluído permanentemente da plataforma e da nuvem.`
      });
      setTimeout(() => setSpeakerNotice(null), 5000);
    } catch (err) {
      setSpeakerToDelete(null);
      setSpeakerNotice({
        type: 'error',
        text: formatSpeakerPersistenceError(err, `excluir "${target.name}"`)
      });
    } finally {
      setIsSpeakerActionBusy(false);
    }
  };

  const handleConfirmResetSpeakers = async () => {
    if (isSpeakerActionBusy) return;
    if (window.confirm('Deseja realmente restaurar os palestrantes oficiais do Simpósio? Palestrantes oficiais excluídos voltarão a aparecer e alterações personalizadas serão substituídas pela lista padrão.')) {
      setIsSpeakerActionBusy(true);
      try {
        await onResetSpeakers?.();
        setSpeakerNotice({ type: 'info', text: 'Lista oficial de palestrantes restaurada na nuvem.' });
        setTimeout(() => setSpeakerNotice(null), 5000);
      } catch (err) {
        setSpeakerNotice({
          type: 'error',
          text: formatSpeakerPersistenceError(err, 'restaurar os palestrantes oficiais')
        });
      } finally {
        setIsSpeakerActionBusy(false);
      }
    }
  };

  // Light Theme Enforced (Dark theme removed per request)
  const isDarkMode = false;

  // Official SUS styling tokens (Clean, Accessible Light Theme)
  const theme = {
    root: 'bg-[#f7f5f0] text-stone-900',
    header: 'bg-[#0a3641] border-[#0f4b59]',
    card: 'bg-white border-stone-200/90 text-stone-900 shadow-2xs',
    subCard: 'bg-[#faf8f5] border-stone-200 text-stone-800',
    innerTrack: 'bg-stone-100',
    textMuted: 'text-stone-500',
    textHeading: 'text-[#0a3641]',
    tableHead: 'bg-stone-50 border-stone-200 text-stone-600',
    tableRow: 'hover:bg-stone-50 border-stone-100 text-stone-800',
    input: 'bg-white border-stone-300 text-stone-900 focus:ring-[#0a3641]',
    inputModal: 'bg-stone-50 border-stone-300 text-stone-900',
    modalBg: 'bg-white border-stone-200 text-stone-900',
    banner: 'bg-gradient-to-r from-emerald-50 via-teal-50 to-white border-emerald-200/90 text-emerald-950'
  };

  // Search & Filter for Attendees (Nome, E-mail de Inscrição e Número de Inscrição)
  const [attendeeSearch, setAttendeeSearch] = useState('');
  const [attendeeNameFilter, setAttendeeNameFilter] = useState('');
  const [attendeeEmailFilter, setAttendeeEmailFilter] = useState('');
  const [attendeeCodeFilter, setAttendeeCodeFilter] = useState('');
  const [filterCity, setFilterCity] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterRole, setFilterRole] = useState('all');
  const [filterSusCareLevel, setFilterSusCareLevel] = useState('all');
  const [showAdvancedAttendeeFilters, setShowAdvancedAttendeeFilters] = useState(false);
  const [attendeesPage, setAttendeesPage] = useState(1);
  const [attendeesPerPage, setAttendeesPerPage] = useState(15);

  // Search & Filter for Subscribers (WhatsApp & Newsletter)
  const [subscriberSearch, setSubscriberSearch] = useState('');
  const [subscriberFilter, setSubscriberFilter] = useState<'all' | 'whatsapp' | 'email' | 'cancelled'>('all');
  const [subscribersPage, setSubscribersPage] = useState(1);
  const [subscribersPerPage, setSubscribersPerPage] = useState(15);

  useEffect(() => {
    setAttendeesPage(1);
  }, [
    attendeeSearch,
    attendeeNameFilter,
    attendeeEmailFilter,
    attendeeCodeFilter,
    filterCity,
    filterStatus,
    filterRole,
    filterSusCareLevel,
    filterOrigin,
    attendeesPerPage
  ]);

  useEffect(() => {
    setSubscribersPage(1);
  }, [subscriberSearch, subscriberFilter, subscribersPerPage]);

  const renderPaginationBar = ({
    currentPage,
    totalPages,
    totalItems,
    pageSize,
    itemLabel,
    onPageChange,
    onPageSizeChange,
    compact = false
  }: {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    pageSize: number;
    itemLabel: string;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
    compact?: boolean;
  }) => {
    if (totalItems === 0) return null;
    const startItem = (currentPage - 1) * pageSize + 1;
    const endItem = Math.min(totalItems, currentPage * pageSize);

    const buildPageNumbers = (): Array<number | 'ellipsis'> => {
      if (totalPages <= 7) {
        return Array.from({ length: totalPages }, (_, i) => i + 1);
      }
      const pages: Array<number | 'ellipsis'> = [1];
      const left = Math.max(2, currentPage - 1);
      const right = Math.min(totalPages - 1, currentPage + 1);
      if (left > 2) pages.push('ellipsis');
      for (let p = left; p <= right; p += 1) pages.push(p);
      if (right < totalPages - 1) pages.push('ellipsis');
      pages.push(totalPages);
      return pages;
    };

    const pageNumbers = buildPageNumbers();

    return (
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-stone-200 bg-stone-50/90 ${
          compact ? 'px-3 py-2' : 'px-3.5 py-3'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2.5 text-[11px] text-stone-600">
          <span className="font-mono font-semibold">
            Mostrando <strong className="text-[#0a3641]">{startItem}–{endItem}</strong> de{' '}
            <strong className="text-[#0a3641]">{totalItems}</strong> {itemLabel}
          </span>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-600">
            <span>Por página:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label={`Quantidade de ${itemLabel} por página`}
              className="px-2 py-1 text-xs font-bold rounded-lg border border-stone-300 bg-white text-[#0a3641] focus:outline-none focus:ring-1 focus:ring-[#0a3641] cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-xs font-bold rounded-lg border border-stone-300 bg-white text-[#0a3641] hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Anterior</span>
          </button>

          <div className="flex items-center gap-1">
            {pageNumbers.map((entry, idx) =>
              entry === 'ellipsis' ? (
                <span key={`el-${idx}`} className="px-1.5 text-xs font-bold text-stone-400 select-none">
                  …
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  onClick={() => onPageChange(entry)}
                  aria-current={entry === currentPage ? 'page' : undefined}
                  className={`min-w-[34px] min-h-[36px] px-2 text-xs font-mono font-extrabold rounded-lg border transition-colors cursor-pointer ${
                    entry === currentPage
                      ? 'bg-[#0a3641] text-white border-[#0a3641] shadow-2xs'
                      : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-100'
                  }`}
                >
                  {entry}
                </button>
              )
            )}
          </div>

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-xs font-bold rounded-lg border border-stone-300 bg-white text-[#0a3641] hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <span>Próxima</span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>
    );
  };
  const [copiedWhatsappList, setCopiedWhatsappList] = useState(false);
  const [copiedEmailList, setCopiedEmailList] = useState(false);
  const [copiedBroadcastMessage, setCopiedBroadcastMessage] = useState(false);
  const [broadcastEmailSubject, setBroadcastEmailSubject] = useState<string>(() => {
    if (typeof localStorage === 'undefined') {
      return `Comunicado Oficial · ${config.editionTitle || '1º Simpósio de Saúde Mental'} ${config.regionTitle || 'da Microrregião de Carangola'}`;
    }
    try {
      return (
        localStorage.getItem(STORAGE_EMAIL_SUBJECT_KEY) ||
        `Comunicado Oficial · ${config.editionTitle || '1º Simpósio de Saúde Mental'} ${config.regionTitle || 'da Microrregião de Carangola'}`
      );
    } catch {
      return `Comunicado Oficial · ${config.editionTitle || '1º Simpósio de Saúde Mental'} ${config.regionTitle || 'da Microrregião de Carangola'}`;
    }
  });
  const [broadcastMessageDraft, setBroadcastMessageDraft] = useState<string>(() => {
    if (typeof localStorage === 'undefined') return '';
    try {
      return localStorage.getItem(STORAGE_CUSTOM_TEMPLATE_KEY) || '';
    } catch {
      return '';
    }
  });
  const updateBroadcastSubject = (value: string) => {
    setBroadcastEmailSubject(value);
    try {
      localStorage.setItem(STORAGE_EMAIL_SUBJECT_KEY, value);
    } catch {
      // ignore storage errors
    }
  };
  const updateBroadcastMessage = (value: string) => {
    setBroadcastMessageDraft(value);
    try {
      localStorage.setItem(STORAGE_CUSTOM_TEMPLATE_KEY, value);
      localStorage.setItem(STORAGE_USE_CUSTOM_DEFAULT_KEY, value.trim() ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  };
  const [deletingSubscriberId, setDeletingSubscriberId] = useState<string | null>(null);
  const [subscriberActionFeedback, setSubscriberActionFeedback] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  // Badge print modal
  const [selectedBadgeAttendee, setSelectedBadgeAttendee] = useState<Registration | null>(null);

  // Resend confirmation email from attendees table
  const [resendingEmailRegId, setResendingEmailRegId] = useState<string | null>(null);
  const [emailResendToast, setEmailResendToast] = useState<{
    success: boolean;
    message: string;
    mailtoHref?: string;
  } | null>(null);

  // Customizer form state
  const [customConfig, setCustomConfig] = useState<EventConfig>({ ...config });
  const [configSavedSuccess, setConfigSavedSuccess] = useState(false);
  const [configSaveError, setConfigSaveError] = useState<string | null>(null);
  const [updatingStatusRegId, setUpdatingStatusRegId] = useState<string | null>(null);
  const [statusUpdateFeedback, setStatusUpdateFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Real-time synchronization when platform data updates in same tab or other tabs
  useEffect(() => {
    setLastSyncTime(new Date().toLocaleTimeString('pt-BR'));
  }, [registrations, socialPosts, materials, subscribers, notifications, certificateDownloads]);

  useEffect(() => {
    setCustomConfig({ ...config });
  }, [config]);

  // Notification composer state
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifCategory, setNotifCategory] = useState<'lembrete' | 'aviso' | 'material' | 'certificado' | 'urgente'>('lembrete');
  const [notifAudience, setNotifAudience] = useState<'todos' | 'inscritos' | 'presentes' | 'profissionais'>('todos');
  const [notifSentNotice, setNotifSentNotice] = useState(false);
  const [notifChannelPortal, setNotifChannelPortal] = useState(true);
  const [notifChannelWhatsapp, setNotifChannelWhatsapp] = useState(true);
  const [notifChannelEmail, setNotifChannelEmail] = useState(false);
  const [isBroadcastingEmail, setIsBroadcastingEmail] = useState(false);
  const [whatsappDispatchModal, setWhatsappDispatchModal] = useState<PushNotificationItem | null>(null);
  const [whatsappComposerTarget, setWhatsappComposerTarget] = useState<WhatsAppRecipientTarget | null>(null);
  const [emailBroadcastNotice, setEmailBroadcastNotice] = useState<string | null>(null);
  const [whatsappSearchFilter, setWhatsappSearchFilter] = useState('');

  // Analytics Math
  const totalRegistrations = registrations.length;
  const checkedInCount = registrations.filter((r) => r.status === 'presente').length;
  const checkInRate = totalRegistrations > 0 ? Math.round((checkedInCount / totalRegistrations) * 100) : 0;
  const totalMaterialsDownloads = materials.reduce((acc, m) => acc + m.downloadsCount, 0);
  const subscriberBuckets = classifySubscribersForDashboard(subscribers);
  const activeSubscribersList = subscriberBuckets.activeSubscribers;
  const totalSubscribers = activeSubscribersList.length;

  // Base microrregion cities (first 9 without 'Outros')
  const microrregionCities = REGIONAL_CITIES.filter((c) => c !== 'Outros');
  const standardRoles = PROFESSIONAL_ROLES.filter((r) => r !== 'Outros');

  // Breakdown by City (guaranteeing 'Outros' option is present)
  const cityCounts = REGIONAL_CITIES.reduce((acc, c) => {
    acc[c] = 0;
    return acc;
  }, {} as Record<string, number>);

  registrations.forEach((reg) => {
    if (microrregionCities.includes(reg.city)) {
      cityCounts[reg.city] = (cityCounts[reg.city] || 0) + 1;
    } else {
      // Any custom municipality outside the 9 microrregion towns or marked 'Outros'
      cityCounts['Outros'] = (cityCounts['Outros'] || 0) + 1;
    }
  });

  const sortedCities = Object.entries(cityCounts).sort((a, b) => b[1] - a[1]);
  const displayCities = sortedCities.filter(([name, count]) => count > 0 || name === 'Outros');

  // Breakdown by Role (guaranteeing 'Outros' option is present)
  const roleCounts = PROFESSIONAL_ROLES.reduce((acc, r) => {
    acc[r] = 0;
    return acc;
  }, {} as Record<string, number>);

  registrations.forEach((reg) => {
    if (standardRoles.includes(reg.professionalRole)) {
      roleCounts[reg.professionalRole] = (roleCounts[reg.professionalRole] || 0) + 1;
    } else {
      // Any custom professional category or marked 'Outros'
      roleCounts['Outros'] = (roleCounts['Outros'] || 0) + 1;
    }
  });

  const sortedRoles = Object.entries(roleCounts).sort((a, b) => b[1] - a[1]);
  const displayRoles = sortedRoles.filter(([name, count]) => count > 0 || name === 'Outros');

  // Breakdown by Axis
  const axisCounts = registrations.reduce((acc, reg) => {
    acc[reg.axisInterest] = (acc[reg.axisInterest] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // Breakdown by Accessibility Needs
  const accessibilityCounts = registrations.reduce((acc, reg) => {
    const need = reg.accessibilityNeeds || 'Nenhuma';
    acc[need] = (acc[need] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // Breakdown by SUS Care Level (Nível de Atenção no SUS)
  const SUS_CARE_LEVEL_LIST = [
    'Atenção Primária / Saúde da Família (ESF/UBS/eMulti/ACS)',
    'Atenção Psicossocial Especializada (CAPS I, CAPS II, CAPS AD)',
    'Atenção Farmacêutica',
    'Atenção Hospitalar & Urgência (Hospital Casa de Caridade / PA / SAMU 192)',
    'Gestão Municipal / Secretaria de Saúde / Regulação',
    'Assistência Social (CRAS, CREAS, Acolhimento)',
    'Sistema de Justiça & Direitos Humanos (TJMG / MP / Defensoria)',
    'Academia / Universidade / Estudante / Residente',
    'Usuário(a) do SUS / Familiar / Controle Social',
    'Outro Vínculo'
  ];

  const susCareLevelCounts = registrations.reduce((acc, reg) => {
    const lvl = reg.susCareLevel || 'Atenção Primária / Saúde da Família (ESF/UBS/eMulti/ACS)';
    acc[lvl] = (acc[lvl] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const sortedSusCareLevels = Object.entries(susCareLevelCounts).sort((a, b) => b[1] - a[1]);

  // Breakdown by Age Group (Faixa Etária)
  const AGE_GROUP_LIST = ['18 a 29 anos', '30 a 39 anos', '40 a 49 anos', '50 a 59 anos', '60 anos ou mais'];
  const ageGroupCounts = registrations.reduce((acc, reg) => {
    const grp = reg.ageGroup || '30 a 39 anos';
    acc[grp] = (acc[grp] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // Breakdown by Education Level (Escolaridade)
  const EDUCATION_LEVEL_LIST = [
    'Ensino Médio / Técnico',
    'Superior Incompleto',
    'Superior Completo',
    'Especialização / Residência',
    'Mestrado',
    'Doutorado',
    'Pós Doutorado'
  ];
  const educationLevelCounts = registrations.reduce((acc, reg) => {
    const ed = reg.educationLevel || 'Superior Completo';
    acc[ed] = (acc[ed] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // Breakdown by Referral Source (Canal de Divulgação)
  const referralSourceCounts = registrations.reduce((acc, reg) => {
    const src = reg.referralSource || 'Grupo de WhatsApp do SUS / Trabalho';
    acc[src] = (acc[src] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const sortedReferralSources = Object.entries(referralSourceCounts).sort((a, b) => b[1] - a[1]);

  // Social Media & Communication Opt-In Stats
  const registrantsWithInstagram = registrations.filter((r) => !!r.instagram).length;
  const registrantsWithLinkedin = registrations.filter((r) => !!(r.linkedin || r.otherSocial)).length;
  const registrantsWithSocial = registrations.filter((r) => !!r.instagram || !!r.linkedin || !!r.otherSocial).length;
  const registrantsAcceptWhatsapp = registrations.filter((r) => r.acceptWhatsappNews !== false).length;
  const registrantsAcceptEmail = registrations.filter((r) => r.acceptEmailNews !== false).length;
  const instagramPct = totalRegistrations > 0 ? Math.round((registrantsWithInstagram / totalRegistrations) * 100) : 0;
  const linkedinPct = totalRegistrations > 0 ? Math.round((registrantsWithLinkedin / totalRegistrations) * 100) : 0;
  const socialPct = totalRegistrations > 0 ? Math.round((registrantsWithSocial / totalRegistrations) * 100) : 0;
  const whatsappOptInPct = totalRegistrations > 0 ? Math.round((registrantsAcceptWhatsapp / totalRegistrations) * 100) : 0;
  const emailOptInPct = totalRegistrations > 0 ? Math.round((registrantsAcceptEmail / totalRegistrations) * 100) : 0;

  // Breakdown by Attendance Status
  const statusCounts = {
    presente: registrations.filter((r) => r.status === 'presente').length,
    confirmada: registrations.filter((r) => r.status === 'confirmada').length,
    cancelada: registrations.filter((r) => r.status === 'cancelada').length
  };

  // Capacity & Enrollment metrics
  const remainingSpots = Math.max(0, config.maxSpots - totalRegistrations);
  const occupancyRate = config.maxSpots > 0 ? Math.min(100, Math.round((totalRegistrations / config.maxSpots) * 100)) : 0;

  // Social Wall (Postagens) Analytics & Metrics
  const totalPosts = socialPosts.length;
  const totalLikes = socialPosts.reduce((acc, p) => acc + (p.likes || 0), 0);
  const postsWithPhoto = socialPosts.filter((p) => !!p.imageUrl).length;
  const postsTextOnly = totalPosts - postsWithPhoto;
  const avgLikesPerPost = totalPosts > 0 ? (totalLikes / totalPosts).toFixed(1) : '0';

  const postCityCounts = socialPosts.reduce((acc, p) => {
    const city = p.city || 'Carangola';
    acc[city] = (acc[city] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const sortedPostCities = Object.entries(postCityCounts).sort((a, b) => b[1] - a[1]);

  // Multichannel Registration Stats
  const googleFormsCount = registrations.filter((r) => r.origin === 'google_forms').length;
  const portalCount = registrations.filter((r) => r.origin !== 'google_forms' && r.origin !== 'presencial').length;
  const presencialCount = registrations.filter((r) => r.origin === 'presencial').length;

  // Breakdown by Major Institutions & Workplaces (Top 10)
  const institutionCounts = registrations.reduce((acc, reg) => {
    const inst = (reg.institution || 'Não informada').trim();
    acc[inst] = (acc[inst] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const sortedInstitutions = Object.entries(institutionCounts).sort((a, b) => b[1] - a[1]).slice(0, 10);

  // Certificate Issuance & Public Download Metrics (Estrito: somente Credenciado/Presente)
  const certificateIssuedCount = registrations.filter((r) => r.status === 'presente' && r.certificateIssued).length;
  const certificatePendingCount = Math.max(0, totalRegistrations - certificateIssuedCount);
  const certificateRate = totalRegistrations > 0 ? Math.round((certificateIssuedCount / totalRegistrations) * 100) : 0;
  const certificateDownloadedCount = registrations.filter(
    (r) =>
      r.certificateDownloaded ||
      certificateDownloads.some((d) => d.registrationId === r.id || d.code === r.code)
  ).length;
  const certificateDownloadedPct = totalRegistrations > 0 ? Math.round((certificateDownloadedCount / totalRegistrations) * 100) : 0;

  // Registration Timeline by Date (registeredAt)
  const registrationDateCounts = registrations.reduce((acc, reg) => {
    const parsed = new Date(reg.registeredAt);
    const key = Number.isNaN(parsed.getTime())
      ? 'Sem data'
      : parsed.toISOString().split('T')[0];
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const sortedRegistrationDates = Object.entries(registrationDateCounts)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([isoDate, count]) => {
      const label = isoDate === 'Sem data'
        ? 'Sem data'
        : isoDate.split('-').reverse().join('/');
      return { isoDate, label, count };
    });

  // Social Posts: Breakdown by Author Role
  const postRoleCounts = socialPosts.reduce((acc, p) => {
    const role = p.authorRole || 'Participante';
    acc[role] = (acc[role] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const sortedPostRoles = Object.entries(postRoleCounts).sort((a, b) => b[1] - a[1]);

  // Social Posts: Likes / Engagement by City
  const postLikesByCity = socialPosts.reduce((acc, p) => {
    const city = p.city || 'Carangola';
    acc[city] = (acc[city] || 0) + (p.likes || 0);
    return acc;
  }, {} as Record<string, number>);
  const sortedPostLikesByCity = Object.entries(postLikesByCity).sort((a, b) => b[1] - a[1]);

  // Social Posts: Ranking of Most Liked / Supported Posts
  const topLikedPosts = [...socialPosts].sort((a, b) => (b.likes || 0) - (a.likes || 0)).slice(0, 5);

  // Filtered Attendees
  const filteredAttendees = registrations.filter((reg) => {
    const rawSearch = attendeeSearch.trim();
    const searchLower = rawSearch.toLowerCase();
    const cleanSearchDigits = rawSearch.replace(/\D/g, '');
    const cleanSearchAlnum = rawSearch.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const regCodeAlnum = (reg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const matchesSearch =
      rawSearch === '' ||
      reg.fullName.toLowerCase().includes(searchLower) ||
      (reg.email && reg.email.toLowerCase().includes(attendeeSearch.toLowerCase())) ||
      (reg.email && reg.email.toLowerCase().includes(searchLower)) ||
      reg.code.toLowerCase().includes(searchLower) ||
      (cleanSearchAlnum.length >= 2 && regCodeAlnum.includes(cleanSearchAlnum)) ||
      reg.cpf.includes(rawSearch) ||
      (cleanSearchDigits.length >= 3 && (reg.cpf || '').replace(/\D/g, '').includes(cleanSearchDigits)) ||
      reg.institution.toLowerCase().includes(searchLower) ||
      reg.city.toLowerCase().includes(searchLower) ||
      reg.professionalRole.toLowerCase().includes(searchLower) ||
      (reg.instagram && reg.instagram.toLowerCase().includes(searchLower)) ||
      (reg.linkedin && reg.linkedin.toLowerCase().includes(searchLower)) ||
      (reg.otherSocial && reg.otherSocial.toLowerCase().includes(searchLower));

    const nameFilterQuery = attendeeNameFilter.trim().toLowerCase();
    const matchesNameFilter =
      nameFilterQuery === '' || (reg.fullName || '').toLowerCase().includes(nameFilterQuery);

    const emailFilterQuery = attendeeEmailFilter.trim().toLowerCase();
    const matchesEmailFilter =
      emailFilterQuery === '' || Boolean(reg.email && reg.email.toLowerCase().includes(emailFilterQuery));

    const codeFilterQuery = attendeeCodeFilter.trim().toLowerCase();
    const codeFilterAlnum = codeFilterQuery.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const matchesCodeFilter =
      codeFilterQuery === '' ||
      (reg.code || '').toLowerCase().includes(codeFilterQuery) ||
      (codeFilterAlnum.length >= 1 && regCodeAlnum.includes(codeFilterAlnum));

    const matchesCity =
      filterCity === 'all' ||
      reg.city === filterCity ||
      (filterCity === 'Outros' && (!microrregionCities.includes(reg.city) || reg.city === 'Outros'));

    const matchesStatus = filterStatus === 'all' || reg.status === filterStatus;

    const matchesRole =
      filterRole === 'all' ||
      reg.professionalRole === filterRole ||
      (filterRole.toLowerCase().includes('farmac') && (reg.professionalRole || '').toLowerCase().includes('farmac')) ||
      (filterRole === 'Outros' && (!standardRoles.includes(reg.professionalRole) || reg.professionalRole === 'Outros'));

    const matchesSusCare =
      filterSusCareLevel === 'all' ||
      reg.susCareLevel === filterSusCareLevel ||
      (filterSusCareLevel.toLowerCase().includes('farmac') && (reg.susCareLevel || '').toLowerCase().includes('farmac')) ||
      (!reg.susCareLevel && filterSusCareLevel.includes('Atenção Primária'));

    const matchesOrigin =
      filterOrigin === 'all' ||
      (filterOrigin === 'google_forms' && reg.origin === 'google_forms') ||
      (filterOrigin === 'portal' && reg.origin !== 'google_forms');

    return (
      matchesSearch &&
      matchesNameFilter &&
      matchesEmailFilter &&
      matchesCodeFilter &&
      matchesCity &&
      matchesStatus &&
      matchesRole &&
      matchesSusCare &&
      matchesOrigin
    );
  });

  // Filtered Social Posts for Moderation Tab
  const pendingPostsCount = socialPosts.filter((p) => (p.status || 'pending') === 'pending').length;
  const approvedPostsCount = socialPosts.filter((p) => p.status === 'approved').length;
  const rejectedPostsCount = socialPosts.filter((p) => p.status === 'rejected').length;

  const filteredPosts = socialPosts.filter((post) => {
    const normalizedStatus = post.status || 'pending';
    if (postStatusFilter !== 'all' && normalizedStatus !== postStatusFilter) return false;
    if (!postSearch.trim()) return true;
    const term = postSearch.toLowerCase();
    return (
      post.authorName.toLowerCase().includes(term) ||
      post.city.toLowerCase().includes(term) ||
      post.content.toLowerCase().includes(term) ||
      post.authorRole.toLowerCase().includes(term)
    );
  });

  // Filtered Materials for Materials Tab
  const filteredMaterials = materials.filter((mat) => {
    if (!mat || mat.id === 'mat-5' || mat.id === 'mat-0' || isProhibitedPrivateMaterial(mat)) return false;
    const matchesCategory = materialCategoryFilter === 'all' || mat.category === materialCategoryFilter;
    const matchesSearch =
      materialSearch.trim() === '' ||
      mat.title.toLowerCase().includes(materialSearch.toLowerCase()) ||
      mat.description.toLowerCase().includes(materialSearch.toLowerCase()) ||
      mat.author.toLowerCase().includes(materialSearch.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setMaterialError(null);

    const maxBytes = 15 * 1024 * 1024; // 15 MB limit for Firestore chunked storage
    if (file.size > maxBytes) {
      setMaterialError(
        `O arquivo "${file.name}" possui ${(file.size / (1024 * 1024)).toFixed(1)} MB e ultrapassa o limite de 15 MB para envio direto. Comprima o PDF ou informe o link direto (Google Drive) abaixo.`
      );
      e.target.value = '';
      return;
    }

    const sizeInMB = file.size / (1024 * 1024);
    const sizeStr = sizeInMB >= 0.1 ? `${sizeInMB.toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`;
    const estPages = Math.max(1, Math.min(200, Math.round(file.size / (100 * 1024))));
    const lowerName = file.name.toLowerCase();
    const detectedFormat: DownloadMaterial['format'] =
      lowerName.endsWith('.docx') || lowerName.endsWith('.doc')
        ? 'DOCX'
        : lowerName.endsWith('.zip') || lowerName.endsWith('.rar')
        ? 'ZIP'
        : 'PDF';

    setIsReadingFile(true);
    const reader = new FileReader();
    reader.onload = () => {
      setNewMaterialForm((prev) => ({
        ...prev,
        title: prev.title.trim() ? prev.title : file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
        format: detectedFormat,
        size: sizeStr,
        pages: prev.pages === 4 ? estPages : prev.pages,
        fileUrl: String(reader.result || ''),
        fileName: file.name,
        externalUrl: ''
      }));
      setIsReadingFile(false);
    };
    reader.onerror = () => {
      setIsReadingFile(false);
      setMaterialError('Não foi possível ler o arquivo selecionado. Tente selecionar novamente.');
    };
    reader.readAsDataURL(file);
  };

  const handleCreateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadingFile || isSavingMaterial) return;
    setMaterialError(null);

    const trimmedTitle = newMaterialForm.title.trim();
    const trimmedDesc = newMaterialForm.description.trim();
    const chosenUrl = newMaterialForm.fileUrl || newMaterialForm.externalUrl.trim();

    if (!trimmedTitle || !trimmedDesc) {
      setMaterialError('Preencha o título e a descrição técnica do documento.');
      return;
    }

    if (!chosenUrl) {
      setMaterialError('Anexe um arquivo ou cole o link direto do documento antes de publicar.');
      return;
    }

    const chosenFormat = newMaterialForm.format || 'PDF';
    const chosenMime =
      chosenFormat === 'DOCX'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : chosenFormat === 'ZIP'
        ? 'application/zip'
        : 'application/pdf';

    const newMat: DownloadMaterial = {
      id: `mat-${Date.now()}`,
      title: trimmedTitle,
      category: newMaterialForm.category,
      author: newMaterialForm.author.trim() || 'Secretaria Municipal de Saúde de Carangola',
      format: chosenFormat,
      size: newMaterialForm.size || 'Link Externo',
      description: trimmedDesc,
      pages: Number(newMaterialForm.pages) || 4,
      downloadsCount: 0,
      fileUrl: chosenUrl,
      fileName: newMaterialForm.fileName || undefined,
      mimeType: chosenMime,
      createdAt: new Date().toISOString()
    };

    setIsSavingMaterial(true);
    setUploadProgress(5);

    try {
      const result = onAddMaterial ? await onAddMaterial(newMat, (pct) => setUploadProgress(pct)) : undefined;

      if (result && result.cloudSynced) {
        setMaterialNotice({
          type: 'success',
          text: `Documento PDF "${newMat.title}" salvo na nuvem com sucesso! Já está visível e disponível para download em todos os dispositivos e links.`
        });
      } else if (result && !result.cloudSynced) {
        setMaterialNotice({
          type: 'warning',
          text:
            result.error ||
            `Documento "${newMat.title}" adicionado apenas localmente porque a conta Google do gestor (${firebaseSyncState?.userEmail || 'desconectada'}) não está conectada à nuvem. Clique em "Conectar Google" acima para publicar para todos.`
        });
      } else {
        setMaterialNotice({
          type: 'success',
          text: `Documento PDF "${newMat.title}" publicado com sucesso!`
        });
      }

      setTimeout(() => setMaterialNotice(null), 7000);
      setIsAddMaterialModalOpen(false);
      setNewMaterialForm({
        title: '',
        category: 'Fluxograma',
        format: 'PDF',
        author: 'Secretaria Municipal de Saúde de Carangola',
        description: '',
        pages: 4,
        size: '1.2 MB',
        fileUrl: '',
        fileName: '',
        externalUrl: ''
      });
    } catch (err: unknown) {
      setMaterialError(err instanceof Error ? err.message : 'Falha ao publicar documento.');
    } finally {
      setIsSavingMaterial(false);
      setUploadProgress(0);
    }
  };

  const handleDeleteMaterialItem = async (material: DownloadMaterial) => {
    try {
      await onDeleteMaterial?.(material.id);
      setMaterialNotice({
        type: 'success',
        text: `Documento "${material.title}" excluído imediatamente com sucesso!`
      });
      setTimeout(() => setMaterialNotice(null), 4000);
    } catch {
      // ignore
    }
  };

  const handleDeleteAttendeeImmediate = (reg: Registration) => {
    onDeleteRegistration?.(reg.id);
    setAttendeeDeleteNotice(`Inscrição de "${reg.fullName}" (${reg.code}) excluída imediatamente! 1 vaga liberada no auditório.`);
    setTimeout(() => setAttendeeDeleteNotice(null), 4500);
  };

  const formatPostAdminError = (err: unknown, fallback: string): string => {
    const msg = err instanceof Error ? err.message : String(err || '');
    if (msg.includes('ADMIN_AUTH_REQUIRED')) {
      return 'Conecte a conta Google oficial do gestor (farmaciademinas.marketing@gmail.com) no banner acima para confirmar alterações na nuvem.';
    }
    if (msg.startsWith('{')) {
      try {
        const parsed = JSON.parse(msg) as { error?: string; category?: string };
        if (parsed.category === 'permission_denied') {
          return 'Permissão recusada pelo Firestore. Verifique se a conta Google oficial do gestor está autenticada.';
        }
        if (parsed.error) return parsed.error;
      } catch {
        // usa fallback abaixo
      }
    }
    return msg || fallback;
  };

  const handleDeletePostImmediate = async (post: SocialPost) => {
    if (!onDeletePost || busyPostId) return;
    setBusyPostId(post.id);
    setPostActionFeedback(null);
    try {
      await onDeletePost(post.id);
      setPostActionFeedback({
        type: 'success',
        text: `Postagem de "${post.authorName}" excluída com confirmação remota no Firestore.`
      });
      setTimeout(() => setPostActionFeedback(null), 4000);
    } catch (err) {
      setPostActionFeedback({
        type: 'error',
        text: `Não foi possível excluir a postagem de "${post.authorName}": ${formatPostAdminError(err, 'falha de persistência no Firestore.')}`
      });
    } finally {
      setBusyPostId(null);
    }
  };

  const handleModeratePostAction = async (
    post: SocialPost,
    status: 'approved' | 'rejected',
    pinned = false
  ) => {
    if (!onModeratePost || busyPostId) return;
    setBusyPostId(post.id);
    setPostActionFeedback(null);
    try {
      await onModeratePost(post.id, status, pinned);
      const label =
        status === 'rejected'
          ? 'rejeitada e ocultada do mural público'
          : pinned
          ? 'aprovada e fixada no topo do mural'
          : post.status === 'approved' && post.pinned && !pinned
          ? 'desafixada do topo do mural'
          : 'aprovada e publicada no mural público';
      setPostActionFeedback({
        type: 'success',
        text: `Postagem de "${post.authorName}" ${label} com confirmação no Firestore.`
      });
      setTimeout(() => setPostActionFeedback(null), 4000);
    } catch (err) {
      setPostActionFeedback({
        type: 'error',
        text: `Não foi possível moderar a postagem de "${post.authorName}": ${formatPostAdminError(err, 'falha de persistência no Firestore.')}`
      });
    } finally {
      setBusyPostId(null);
    }
  };

  const handleTestDownloadMaterial = async (material: DownloadMaterial) => {
    setDownloadingMaterialId(material.id);
    try {
      await triggerMaterialDownload(material);
    } catch (err) {
      console.error('Erro ao baixar material no painel:', err);
      setMaterialNotice({
        type: 'warning',
        text: `Não foi possível baixar "${material.title}". Verifique se a sincronização em nuvem foi concluída.`
      });
      setTimeout(() => setMaterialNotice(null), 5000);
    } finally {
      setDownloadingMaterialId(null);
    }
  };

  // EXPORT HANDLERS: Inscritos (Excel, CSV, PDF)
  const getAttendeeExportData = () =>
    registrations.map((r) => ({
      Codigo: r.code,
      Nome_Completo: r.fullName,
      CPF: r.cpf,
      CNS: r.cns || 'Não informado',
      Email: r.email,
      Telefone_WhatsApp: r.phone,
      Instagram: r.instagram || 'Não informado',
      LinkedIn_Curriculo_Site: r.linkedin || r.otherSocial || 'Não informado',
      Municipio: r.city,
      Categoria_Profissional: r.professionalRole,
      Nivel_Atencao_SUS: r.susCareLevel || 'Atenção Primária',
      Instituicao_Lotacao: r.institution,
      Faixa_Etaria: r.ageGroup || 'Não informada',
      Escolaridade: r.educationLevel || 'Superior',
      Como_Soube_Evento: r.referralSource || 'Rede de Saúde',
      Eixo_Interesse: r.axisInterest,
      Acessibilidade: r.accessibilityNeeds || 'Nenhuma',
      Aceita_WhatsApp: r.acceptWhatsappNews !== false ? 'Sim' : 'Não',
      Aceita_Email: r.acceptEmailNews !== false ? 'Sim' : 'Não',
      Status_Presenca:
        r.status === 'presente'
          ? 'Presente / Credenciado'
          : r.status === 'confirmada'
          ? 'Confirmada (Pendente Check-in)'
          : 'Cancelada',
      Data_Inscricao: r.registeredAt,
      Data_Credenciamento: r.checkedInAt || 'Pendente',
      Certificado_Liberado: r.certificateIssued ? 'Sim' : 'Não',
      Certificado_Baixado_Publico:
        r.certificateDownloaded ||
        certificateDownloads.some((d) => d.registrationId === r.id || d.code === r.code)
          ? 'Sim'
          : 'Não',
      Canal_Origem: r.origin === 'google_forms' ? 'Google Forms (Planilha)' : 'Portal Web Oficial'
    }));

  const handleExportAttendeesCSV = () => {
    exportToCSV(`lista_inscritos_simposio_carangola_${new Date().toISOString().split('T')[0]}`, getAttendeeExportData());
  };

  const handleExportAttendeesExcel = () => {
    exportToExcel(`banco_dados_inscritos_simposio_carangola_${new Date().toISOString().split('T')[0]}`, 'Inscritos SUS', getAttendeeExportData());
  };

  const handleExportAttendeesPDF = () => {
    generatePrintablePDFReport({
      title: 'Folha Oficial de Credenciamento e Lista de Presença',
      subtitle: `${config.editionTitle} ${config.regionTitle} · Carangola - MG`,
      categoryBadge: 'Documento Oficial SUS / Credenciamento',
      summaryStats: [
        { label: 'Total Inscritos', value: totalRegistrations },
        { label: 'Vagas do Evento', value: config.maxSpots },
        { label: 'Presentes / Check-in', value: checkedInCount },
        { label: 'Taxa de Presença', value: `${checkInRate}%` }
      ],
      tables: [
        {
          title: `Relação Nominal de Participantes Inscritos (${registrations.length} registros)`,
          headers: ['Nº', 'Código', 'Nome Completo', 'CPF', 'Município', 'Categoria / Lotação', 'Nível Atenção SUS', 'Assinatura do Participante'],
          rows: registrations.map((r, idx) => [
            idx + 1,
            r.code,
            r.fullName,
            r.cpf,
            r.city,
            `${r.professionalRole} - ${r.institution}`,
            r.susCareLevel ? r.susCareLevel.split('/')[0].slice(0, 22) : 'Atenção Básica',
            r.status === 'presente' ? 'CREDENCIADO [X]' : '_______________________'
          ])
        }
      ],
      notes: 'Lista oficial emitida para controle da comissão organizadora do SUS. Participantes com check-in validado terão certificado de 8 horas liberado.'
    });
  };

  // EXPORT HANDLERS: Estatísticas & Análises (Excel, PDF)
  const handleExportAnalyticsExcel = () => {
    const statsRows: Record<string, unknown>[] = [];
    
    // Overview
    statsRows.push({
      Categoria_Analise: 'Visão Geral',
      Indicador: 'Total de Inscritos',
      Valor: totalRegistrations,
      Percentual: '100%'
    });
    statsRows.push({
      Categoria_Analise: 'Visão Geral',
      Indicador: 'Capacidade Total',
      Valor: config.maxSpots,
      Percentual: '-'
    });
    statsRows.push({
      Categoria_Analise: 'Visão Geral',
      Indicador: 'Vagas Restantes',
      Valor: remainingSpots,
      Percentual: `${100 - occupancyRate}%`
    });
    statsRows.push({
      Categoria_Analise: 'Visão Geral',
      Indicador: 'Taxa de Ocupação',
      Valor: `${occupancyRate}%`,
      Percentual: `${occupancyRate}%`
    });
    statsRows.push({
      Categoria_Analise: 'Visão Geral',
      Indicador: 'Credenciados / Presentes',
      Valor: checkedInCount,
      Percentual: `${checkInRate}%`
    });
    statsRows.push({
      Categoria_Analise: 'Visão Geral',
      Indicador: 'Inscritos com Instagram',
      Valor: registrantsWithInstagram,
      Percentual: `${instagramPct}%`
    });
    statsRows.push({
      Categoria_Analise: 'Visão Geral',
      Indicador: 'Inscritos com LinkedIn / Currículo / Site',
      Valor: registrantsWithLinkedin,
      Percentual: `${linkedinPct}%`
    });
    statsRows.push({
      Categoria_Analise: 'Visão Geral',
      Indicador: 'Aceitam WhatsApp (Novidades & Alertas)',
      Valor: registrantsAcceptWhatsapp,
      Percentual: `${whatsappOptInPct}%`
    });
    statsRows.push({
      Categoria_Analise: 'Visão Geral',
      Indicador: 'Aceitam E-mail / Newsletter',
      Valor: registrantsAcceptEmail,
      Percentual: `${emailOptInPct}%`
    });

    // Cities
    displayCities.forEach(([cityName, count]) => {
      statsRows.push({
        Categoria_Analise: 'Distribuição por Município',
        Indicador: cityName,
        Valor: count,
        Percentual: `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
      });
    });

    // SUS Care Levels
    sortedSusCareLevels.forEach(([levelName, count]) => {
      statsRows.push({
        Categoria_Analise: 'Nível de Atenção no SUS / Vínculo RAPS',
        Indicador: levelName,
        Valor: count,
        Percentual: `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
      });
    });

    // Roles
    displayRoles.forEach(([roleName, count]) => {
      statsRows.push({
        Categoria_Analise: 'Distribuição por Categoria Profissional',
        Indicador: roleName,
        Valor: count,
        Percentual: `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
      });
    });

    // Age Groups
    Object.entries(ageGroupCounts).forEach(([ageGroup, count]) => {
      statsRows.push({
        Categoria_Analise: 'Faixa Etária dos Participantes',
        Indicador: ageGroup,
        Valor: count,
        Percentual: `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
      });
    });

    // Education Levels
    Object.entries(educationLevelCounts).forEach(([edLevel, count]) => {
      statsRows.push({
        Categoria_Analise: 'Escolaridade e Formação Acadêmica',
        Indicador: edLevel,
        Valor: count,
        Percentual: `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
      });
    });

    // Referral Sources
    sortedReferralSources.forEach(([src, count]) => {
      statsRows.push({
        Categoria_Analise: 'Canal de Conhecimento do Evento',
        Indicador: src,
        Valor: count,
        Percentual: `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
      });
    });

    // Axes
    Object.entries(axisCounts).forEach(([axisName, count]) => {
      statsRows.push({
        Categoria_Analise: 'Eixo Temático de Interesse',
        Indicador: axisName,
        Valor: count,
        Percentual: `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
      });
    });

    // Accessibility
    Object.entries(accessibilityCounts).forEach(([accNeed, count]) => {
      statsRows.push({
        Categoria_Analise: 'Necessidades de Acessibilidade',
        Indicador: accNeed,
        Valor: count,
        Percentual: `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
      });
    });

    // Status
    statsRows.push({
      Categoria_Analise: 'Status & Credenciamento',
      Indicador: 'Credenciados / Presentes no Evento',
      Valor: statusCounts.presente,
      Percentual: `${checkInRate}%`
    });
    statsRows.push({
      Categoria_Analise: 'Status & Credenciamento',
      Indicador: 'Inscrições Confirmadas (Pendente Check-in)',
      Valor: statusCounts.confirmada,
      Percentual: `${totalRegistrations > 0 ? Math.round((statusCounts.confirmada / totalRegistrations) * 100) : 0}%`
    });
    statsRows.push({
      Categoria_Analise: 'Status & Credenciamento',
      Indicador: 'Inscrições Canceladas',
      Valor: statusCounts.cancelada,
      Percentual: `${totalRegistrations > 0 ? Math.round((statusCounts.cancelada / totalRegistrations) * 100) : 0}%`
    });

    // Origin
    statsRows.push({
      Categoria_Analise: 'Canal de Entrada da Inscrição',
      Indicador: 'Portal Web Oficial SUS',
      Valor: portalCount,
      Percentual: `${totalRegistrations > 0 ? Math.round((portalCount / totalRegistrations) * 100) : 0}%`
    });
    statsRows.push({
      Categoria_Analise: 'Canal de Entrada da Inscrição',
      Indicador: 'Importação Google Forms (.xlsx)',
      Valor: googleFormsCount,
      Percentual: `${totalRegistrations > 0 ? Math.round((googleFormsCount / totalRegistrations) * 100) : 0}%`
    });

    // Certificates
    statsRows.push({
      Categoria_Analise: 'Emissão de Certificados (8 horas)',
      Indicador: 'Certificados Liberados para Download',
      Valor: certificateIssuedCount,
      Percentual: `${certificateRate}%`
    });
    statsRows.push({
      Categoria_Analise: 'Emissão de Certificados (8 horas)',
      Indicador: 'Certificados Pendentes (Sem Check-in)',
      Valor: certificatePendingCount,
      Percentual: `${100 - certificateRate}%`
    });
    statsRows.push({
      Categoria_Analise: 'Emissão de Certificados (8 horas)',
      Indicador: 'Certificados Baixados pelo Público',
      Valor: certificateDownloadedCount,
      Percentual: `${certificateDownloadedPct}%`
    });

    // Daily Registration Evolution
    sortedRegistrationDates.forEach(({ label, count }) => {
      statsRows.push({
        Categoria_Analise: 'Evolução Diária das Inscrições (registeredAt)',
        Indicador: label,
        Valor: count,
        Percentual: `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
      });
    });

    // Top Institutions
    sortedInstitutions.forEach(([inst, count]) => {
      statsRows.push({
        Categoria_Analise: 'Instituição de Lotação / Workplace',
        Indicador: inst,
        Valor: count,
        Percentual: `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
      });
    });

    // Posts
    statsRows.push({
      Categoria_Analise: 'Mural da Comunidade (Postagens)',
      Indicador: 'Total de Posts',
      Valor: totalPosts,
      Percentual: '-'
    });
    statsRows.push({
      Categoria_Analise: 'Mural da Comunidade (Postagens)',
      Indicador: 'Total de Curtidas',
      Valor: totalLikes,
      Percentual: '-'
    });
    statsRows.push({
      Categoria_Analise: 'Mural da Comunidade (Postagens)',
      Indicador: 'Posts com Foto Anexada',
      Valor: postsWithPhoto,
      Percentual: `${totalPosts > 0 ? Math.round((postsWithPhoto / totalPosts) * 100) : 0}%`
    });
    statsRows.push({
      Categoria_Analise: 'Mural da Comunidade (Postagens)',
      Indicador: 'Posts em Texto Puro',
      Valor: postsTextOnly,
      Percentual: `${totalPosts > 0 ? Math.round((postsTextOnly / totalPosts) * 100) : 0}%`
    });
    statsRows.push({
      Categoria_Analise: 'Mural da Comunidade (Postagens)',
      Indicador: 'Média de Curtidas por Post',
      Valor: avgLikesPerPost,
      Percentual: '-'
    });

    // Posts by Author City
    sortedPostCities.forEach(([c, count]) => {
      statsRows.push({
        Categoria_Analise: 'Postagens por Município do Autor',
        Indicador: c,
        Valor: count,
        Percentual: `${totalPosts > 0 ? Math.round((count / totalPosts) * 100) : 0}%`
      });
    });

    // Posts by Author Role
    sortedPostRoles.forEach(([r, count]) => {
      statsRows.push({
        Categoria_Analise: 'Postagens por Categoria do Autor',
        Indicador: r,
        Valor: count,
        Percentual: `${totalPosts > 0 ? Math.round((count / totalPosts) * 100) : 0}%`
      });
    });

    exportToExcel(`estatisticas_completas_simposio_carangola_${new Date().toISOString().split('T')[0]}`, 'Estatísticas Gerais', statsRows);
  };

  const handleExportAnalyticsPDF = () => {
    generatePrintablePDFReport({
      title: 'Dossiê Estatístico e Analítico Oficial do Simpósio',
      subtitle: `${config.editionTitle} ${config.regionTitle} · Relatório Técnico SUS`,
      categoryBadge: 'Relatório Executivo SUS',
      summaryStats: [
        { label: 'Total Inscritos', value: totalRegistrations },
        { label: 'Ocupação Auditório', value: `${occupancyRate}%` },
        { label: 'Adesão WhatsApp', value: `${whatsappOptInPct}%` },
        { label: 'Total de Posts', value: totalPosts }
      ],
      tables: [
        {
          title: '1. Nível de Atenção no SUS / Vínculo com a Rede Psicossocial (RAPS)',
          headers: ['Nível de Atenção no SUS', 'Profissionais', 'Participação (%)'],
          rows: sortedSusCareLevels.map(([lvl, count]) => [
            lvl,
            count,
            `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
          ])
        },
        {
          title: '2. Distribuição Territorial por Município da Microrregião e Adjacências',
          headers: ['Município', 'Total Inscritos', 'Representatividade (%)'],
          rows: displayCities.map(([c, count]) => [
            c,
            count,
            `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
          ])
        },
        {
          title: '3. Perfil das Equipes por Categoria Profissional e Ocupação no SUS',
          headers: ['Categoria Profissional', 'Total Inscritos', 'Proporção (%)'],
          rows: displayRoles.map(([r, count]) => [
            r,
            count,
            `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
          ])
        },
        {
          title: '4. Perfil Etário e Escolaridade / Formação dos Participantes',
          headers: ['Faixa Etária / Escolaridade', 'Participantes', 'Proporção (%)'],
          rows: [
            ...Object.entries(ageGroupCounts).map(([age, count]) => [
              `Idade: ${age}`,
              count,
              `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
            ]),
            ...Object.entries(educationLevelCounts).map(([ed, count]) => [
              `Formação: ${ed}`,
              count,
              `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
            ])
          ]
        },
        {
          title: '5. Canais de Divulgação e Origem do Conhecimento do Evento',
          headers: ['Canal de Divulgação', 'Indicações', 'Eficácia (%)'],
          rows: sortedReferralSources.map(([src, count]) => [
            src,
            count,
            `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
          ])
        },
        {
          title: '6. Adesão aos Eixos Temáticos Estratégicos da RAPS',
          headers: ['Eixo Temático', 'Total Inscritos', 'Adesão (%)'],
          rows: Object.entries(axisCounts).map(([ax, count]) => [
            ax,
            count,
            `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
          ])
        },
        {
          title: '7. Status da Inscrição, Credenciamento e Emissão de Certificados',
          headers: ['Status / Documento', 'Quantidade', 'Percentual (%)'],
          rows: [
            ['Credenciados / Presentes no Local', statusCounts.presente, `${checkInRate}%`],
            ['Inscrições Confirmadas (Pendente Check-in)', statusCounts.confirmada, `${totalRegistrations > 0 ? Math.round((statusCounts.confirmada / totalRegistrations) * 100) : 0}%`],
            ['Inscrições Canceladas', statusCounts.cancelada, `${totalRegistrations > 0 ? Math.round((statusCounts.cancelada / totalRegistrations) * 100) : 0}%`],
            ['Certificados Oficiais de 8h Liberados', certificateIssuedCount, `${certificateRate}%`],
            ['Certificados Baixados pelo Público', certificateDownloadedCount, `${certificateDownloadedPct}%`],
            ['Com LinkedIn / Currículo / Site', registrantsWithLinkedin, `${linkedinPct}%`],
            ['Com Instagram', registrantsWithInstagram, `${instagramPct}%`]
          ]
        },
        {
          title: '8. Evolução Diária das Inscrições (Data de Cadastro)',
          headers: ['Data de Inscrição', 'Novos Inscritos', 'Participação (%)'],
          rows: sortedRegistrationDates.map(({ label, count }) => [
            label,
            count,
            `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
          ])
        },
        {
          title: '9. Principais Instituições e Unidades de Lotação Declaradas',
          headers: ['Instituição / Unidade de Saúde', 'Participantes', 'Proporção (%)'],
          rows: sortedInstitutions.map(([inst, count]) => [
            inst,
            count,
            `${totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0}%`
          ])
        },
        {
          title: '10. Métricas e Interações no Mural da Comunidade (Postagens)',
          headers: ['Indicador de Comunicação', 'Valor Registrado', 'Detalhes'],
          rows: [
            ['Total de Postagens Publicadas', totalPosts, 'Mensagens no mural coletivo'],
            ['Total de Curtidas / Apoios', totalLikes, `Média de ${avgLikesPerPost} por post`],
            ['Postagens com Foto Anexada', postsWithPhoto, `${totalPosts > 0 ? Math.round((postsWithPhoto / totalPosts) * 100) : 0}% do total`],
            ['Postagens em Texto Puro', postsTextOnly, `${totalPosts > 0 ? Math.round((postsTextOnly / totalPosts) * 100) : 0}% do total`]
          ]
        },
        {
          title: '11. Postagens Feitas por Município e Categoria Profissional',
          headers: ['Segmento', 'Postagens', 'Representatividade (%)'],
          rows: [
            ...sortedPostCities.map(([c, count]) => [
              `Município: ${c}`,
              count,
              `${totalPosts > 0 ? Math.round((count / totalPosts) * 100) : 0}%`
            ]),
            ...sortedPostRoles.map(([r, count]) => [
              `Categoria: ${r}`,
              count,
              `${totalPosts > 0 ? Math.round((count / totalPosts) * 100) : 0}%`
            ])
          ]
        }
      ],
      notes: 'Dados agregados para planejamento estratégico do Colegiado Gestor da RAPS e Secretaria de Saúde de Carangola.'
    });
  };

  const handleExportSocialPostsExcel = () => {
    const postRows = socialPosts.map((p, idx) => ({
      ID: p.id,
      Num: idx + 1,
      Autor: p.authorName,
      Cargo_Funcao: p.authorRole,
      Municipio: p.city,
      Curtidas: p.likes || 0,
      Possui_Foto: p.imageUrl ? 'Sim' : 'Não',
      Data_Publicacao: p.createdAt,
      Conteudo_Mensagem: p.content
    }));
    exportToExcel(`mural_postagens_simposio_carangola_${new Date().toISOString().split('T')[0]}`, 'Postagens Mural', postRows);
  };

  const handleExportSocialPostsPDF = () => {
    generatePrintablePDFReport({
      title: 'Relatório Oficial de Interações no Mural da Comunidade',
      subtitle: `${config.editionTitle} ${config.regionTitle} · Gestão Comunitária SUS`,
      categoryBadge: 'Mural Comunitário SUS',
      summaryStats: [
        { label: 'Total de Posts', value: totalPosts },
        { label: 'Total de Curtidas', value: totalLikes },
        { label: 'Média Curtidas/Post', value: avgLikesPerPost },
        { label: 'Posts com Foto', value: `${postsWithPhoto} (${totalPosts > 0 ? Math.round((postsWithPhoto / totalPosts) * 100) : 0}%)` }
      ],
      tables: [
        {
          title: 'Postagens Mais Apoiadas pela Comunidade (Top Ranking)',
          headers: ['Autor(a)', 'Função / Cidade', 'Curtidas', 'Mensagem'],
          rows: topLikedPosts.map((p) => [
            p.authorName,
            `${p.authorRole} (${p.city})`,
            p.likes || 0,
            p.content.slice(0, 90) + (p.content.length > 90 ? '...' : '')
          ])
        },
        {
          title: 'Distribuição das Postagens por Município dos Autores',
          headers: ['Município', 'Total Postagens', 'Representatividade (%)'],
          rows: sortedPostCities.map(([c, count]) => [
            c,
            count,
            `${totalPosts > 0 ? Math.round((count / totalPosts) * 100) : 0}%`
          ])
        },
        {
          title: 'Distribuição das Postagens por Categoria Profissional',
          headers: ['Categoria Profissional', 'Total Postagens', 'Proporção (%)'],
          rows: sortedPostRoles.map(([r, count]) => [
            r,
            count,
            `${totalPosts > 0 ? Math.round((count / totalPosts) * 100) : 0}%`
          ])
        }
      ],
      notes: 'Relatório gerado a partir do mural comunitário público do Simpósio de Saúde Mental.'
    });
  };

  const handleExportSubscribers = () => {
    const data = activeSubscribersList.map((s) => ({
      Nome: s.name || '',
      Email: s.email,
      Telefone_WhatsApp: s.phone || '',
      Municipio: s.city || '',
      Recebe_Email: s.receiveEmail === true ? 'Sim' : 'Não',
      Recebe_WhatsApp: s.receiveWhatsapp === true ? 'Sim' : 'Não',
      Data_Inscricao: s.subscribedAt
    }));
    exportToExcel(`newsletter_whatsapp_simposio_carangola_${new Date().toISOString().split('T')[0]}`, 'Assinantes', data);
  };

  // Dispatch Notification
  const handleTriggerNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifBody.trim()) return;

    const newNotif: PushNotificationItem = {
      id: `notif-${Date.now()}`,
      title: notifTitle.trim(),
      body: notifBody.trim(),
      category: notifCategory,
      targetAudience: notifAudience,
      sentAt: new Date().toISOString(),
      readCount: Math.floor(Math.random() * 20) + 15,
      totalSent: totalRegistrations || 150
    };

    // 1. Channel Portal & Web Push
    if (notifChannelPortal) {
      onSendNotification(newNotif);
      await sendBrowserNotification(newNotif.title, newNotif.body);
    }

    // 2. Channel E-mail Broadcast
    if (notifChannelEmail) {
      setIsBroadcastingEmail(true);
      let targetEmails: string[] = [];
      if (notifAudience === 'presentes') {
        targetEmails = registrations.filter(r => r.status === 'presente' && r.email).map(r => r.email);
      } else if (notifAudience === 'profissionais') {
        targetEmails = registrations.filter(r => r.professionalRole !== 'Estudante' && r.professionalRole !== 'Outro' && r.email).map(r => r.email);
      } else {
        targetEmails = registrations.filter(r => r.email).map(r => r.email);
      }

      if (targetEmails.length > 0) {
        const emailRes = await sendBroadcastEmailToAttendees(
          targetEmails,
          `[SUS Carangola] ${newNotif.title}`,
          newNotif.body,
          undefined,
          'farmaciademinas.marketing@gmail.com'
        );
        setEmailBroadcastNotice(emailRes.message);
        setTimeout(() => setEmailBroadcastNotice(null), 6000);
      } else {
        setEmailBroadcastNotice('Nenhum e-mail de participante encontrado para o público selecionado.');
        setTimeout(() => setEmailBroadcastNotice(null), 4000);
      }
      setIsBroadcastingEmail(false);
    }

    // 3. Channel WhatsApp (opens WhatsApp transmission modal)
    if (notifChannelWhatsapp) {
      setWhatsappDispatchModal(newNotif);
    }

    setNotifSentNotice(true);
    setTimeout(() => setNotifSentNotice(false), 3000);
    setNotifTitle('');
    setNotifBody('');
  };

  const applyTemplate = (title: string, body: string, cat: PushNotificationItem['category']) => {
    setNotifTitle(title);
    setNotifBody(body);
    setNotifCategory(cat);
  };

  const handleManagerResendConfirmationEmail = async (reg: Registration) => {
    if (!reg.email) {
      setEmailResendToast({
        success: false,
        message: `O participante ${reg.fullName} (${reg.code}) não possui e-mail cadastrado.`
      });
      return;
    }
    setResendingEmailRegId(reg.id);
    try {
      let res = await sendRegistrationConfirmationEmail(reg, INITIAL_SCHEDULE, config, { resend: true });

      // Se a inscrição não for encontrada no Firestore institucional (ex: dados legados em cache ou importados),
      // sincroniza no Firestore com verificação transacional da tríade caso o gestor esteja autenticado e reexecuta o disparo
      if (!res.actuallyDelivered && res.errorCode === 'REGISTRATION_NOT_FOUND') {
        let triadSyncError: string | null = null;
        try {
          if (isVerifiedAdminUser(firestoreAuth.currentUser)) {
            await saveAdminRegistrationWithTriadCheckInDb(reg);
            res = await sendRegistrationConfirmationEmail(reg, INITIAL_SCHEDULE, config, { resend: true });
          }
        } catch (syncErr: unknown) {
          triadSyncError = syncErr instanceof Error ? syncErr.message : String(syncErr);
        }
        if (triadSyncError) {
          setEmailResendToast({
            success: false,
            message: `Inscrição ${reg.code} não sincronizada no Firestore: bloqueio na verificação transacional da tríade (${triadSyncError}).`
          });
          return;
        }
      }

      if (res.actuallyDelivered) {
        setEmailResendToast({
          success: true,
          message: `E-mail de confirmação (Programa + Nº ${reg.code}) enviado para ${reg.email} via ${res.deliveryMethod.toUpperCase()}.`
        });
      } else {
        const payload = buildRegistrationConfirmationEmail(reg, INITIAL_SCHEDULE, config);
        const mailtoHref = `mailto:${encodeURIComponent(reg.email)}?subject=${encodeURIComponent(payload.subject)}&body=${encodeURIComponent(payload.bodyText.slice(0, 1800))}`;
        const reason = res.deliveryDetail || (res.errorCode ? `Erro: ${res.errorCode}` : 'Falha no servidor');
        setEmailResendToast({
          success: false,
          message: `E-mail de ${reg.fullName} (${reg.code}) preparado, mas o envio automático não foi concluído (${reason}). Você pode enviar direto pelo seu cliente de e-mail:`,
          mailtoHref
        });
      }
    } catch {
      setEmailResendToast({
        success: false,
        message: `Não foi possível enviar o e-mail de confirmação para ${reg.email}.`
      });
    } finally {
      setResendingEmailRegId(null);
    }
  };

  const handleStatusSelectChange = async (
    reg: Registration,
    newStatus: 'confirmada' | 'presente' | 'cancelada'
  ) => {
    if (!firebaseSyncState?.isVerifiedAdmin) {
      setStatusUpdateFeedback({
        type: 'error',
        message:
          'Conecte a conta Google oficial do gestor antes de registrar check-in ou alterar status.'
      });
      return;
    }

    setUpdatingStatusRegId(reg.id);
    setStatusUpdateFeedback(null);
    try {
      if (onUpdateRegistrationStatus) {
        await onUpdateRegistrationStatus(reg.id, newStatus);
      } else {
        await onToggleCheckIn(reg.id);
      }
      setStatusUpdateFeedback({
        type: 'success',
        message: `Presença/status de ${reg.fullName} confirmado no Firestore.`
      });
      setTimeout(() => setStatusUpdateFeedback(null), 4000);
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Falha ao salvar no Firestore.';
      const msg =
        rawMsg === 'ADMIN_AUTH_REQUIRED'
          ? 'Sessão administrativa Google expirada ou desconectada. Reconecte para registrar o check-in.'
          : rawMsg;
      setStatusUpdateFeedback({
        type: 'error',
        message: `Não foi possível atualizar ${reg.fullName}: ${msg}`
      });
    } finally {
      setUpdatingStatusRegId((curr) => (curr === reg.id ? null : curr));
    }
  };

  const handleAttendeeCertificateToggle = async (reg: Registration) => {
    if (!onToggleCertificateIssued) return;
    if (!firebaseSyncState?.isVerifiedAdmin) {
      setStatusUpdateFeedback({
        type: 'error',
        message: 'Conecte a conta Google oficial do gestor antes de liberar ou bloquear certificados.'
      });
      return;
    }
    if (reg.status !== 'presente') {
      setStatusUpdateFeedback({
        type: 'error',
        message: `O participante ${reg.fullName} precisa estar com Check-in confirmado (Presente) para liberar o certificado.`
      });
      return;
    }
    setUpdatingStatusRegId(reg.id);
    setStatusUpdateFeedback(null);
    try {
      await onToggleCertificateIssued(reg.id);
      setStatusUpdateFeedback({
        type: 'success',
        message: `Certificado de ${reg.fullName} ${reg.certificateIssued ? 'bloqueado' : 'liberado'} com confirmação no Firestore.`
      });
      setTimeout(() => setStatusUpdateFeedback(null), 4000);
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Falha ao atualizar certificado no Firestore.';
      setStatusUpdateFeedback({
        type: 'error',
        message: `Não foi possível atualizar o certificado de ${reg.fullName}: ${rawMsg}`
      });
    } finally {
      setUpdatingStatusRegId((curr) => (curr === reg.id ? null : curr));
    }
  };

  // Save Event Customizer
  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigSaveError(null);
    setConfigSavedSuccess(false);
    try {
      await onUpdateConfig({
        ...customConfig,
        emailJsConfig: config.emailJsConfig,
        certificateDesign: config.certificateDesign,
        badgeDesign: config.badgeDesign
      });
      setConfigSavedSuccess(true);
      setTimeout(() => setConfigSavedSuccess(false), 3000);
    } catch (err: unknown) {
      const rawMsg =
        err instanceof Error ? err.message : 'Falha ao salvar configurações no Firestore.';
      setConfigSaveError(
        rawMsg === 'ADMIN_AUTH_REQUIRED'
          ? 'Conecte a conta Google oficial do gestor para salvar configurações na nuvem.'
          : rawMsg
      );
    }
  };

  const handleResetConfigClick = async () => {
    setConfigSaveError(null);
    setConfigSavedSuccess(false);
    try {
      await onResetConfig();
      setConfigSavedSuccess(true);
      setTimeout(() => setConfigSavedSuccess(false), 3000);
    } catch (err: unknown) {
      const rawMsg =
        err instanceof Error ? err.message : 'Falha ao restaurar configurações no Firestore.';
      setConfigSaveError(
        rawMsg === 'ADMIN_AUTH_REQUIRED'
          ? 'Conecte a conta Google oficial do gestor para restaurar configurações na nuvem.'
          : rawMsg
      );
    }
  };

  return (
    <div className={`min-h-screen overflow-x-hidden transition-colors duration-200 pb-20 ${theme.root}`}>
      
      {/* Top Admin Header Bar (100% Responsive for Mobile, Tablet & Desktop) */}
      <div className={`text-white border-b shadow-sm ${theme.header}`}>
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-full overflow-hidden bg-white shadow-md border-2 border-sky-300/80 flex items-center justify-center p-0.5 shrink-0 ring-2 ring-white/20">
              <img
                src="/assets/aistudio/Institutional_logo_displayed_ver__4c1d163d_2K__1__2b74545f.jpg"
                alt="Logo Oficial SUS"
                className="w-full h-full object-contain rounded-full"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-xs uppercase font-mono tracking-wider sm:tracking-widest text-[#ea7a38] font-bold flex flex-wrap items-center gap-1.5">
                <span>Painel do Gestor do Evento · SUS Carangola</span>
                <span className="hidden md:inline text-stone-400">|</span>
                <span className="hidden md:inline-flex items-center gap-1 text-emerald-300 font-semibold text-[10px] bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Gestor Titular: SIMPOSIO CARANGOLA
                </span>
              </div>
              <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight leading-snug">
                Controle, Análises &amp; Notificações
              </h1>
            </div>
          </div>

          {/* Action Buttons: Excel, PDF Oficial & Ver Portal (No CSV, No Dark Theme) */}
          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full md:w-auto">
            <div className="flex items-center gap-1.5">
              <button
                onClick={handleExportAttendeesExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 active:scale-95 rounded-xl shadow-xs transition-all cursor-pointer"
                title="Exportar Banco de Dados de Inscritos no formato Excel (.xls)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-100" />
                <span>Excel</span>
              </button>

              <button
                onClick={handleExportAttendeesPDF}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#028090] hover:bg-[#0396a8] active:scale-95 rounded-xl shadow-xs transition-all cursor-pointer"
                title="Gerar Folha Oficial de Credenciamento e Presença em PDF"
              >
                <Printer className="w-3.5 h-3.5 text-teal-100" />
                <span>PDF Oficial</span>
              </button>
            </div>



            {/* Back to Public View Button */}
            <button
              onClick={onBackToPublic}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0a3641] bg-white hover:bg-stone-100 active:scale-95 rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#d96522]" />
              <span className="hidden sm:inline">Ver Portal do Público</span>
              <span className="sm:hidden">Ver Portal</span>
            </button>

            {/* Logout Button */}
            {onLogout && (
              <button
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-red-100 hover:text-white bg-red-950/60 hover:bg-red-900 border border-red-400/40 active:scale-95 rounded-xl shadow-xs transition-all cursor-pointer"
                title="Encerrar sessão administrativa"
              >
                <LogOut className="w-3.5 h-3.5 text-red-400" />
                <span className="hidden sm:inline">Encerrar Sessão</span>
                <span className="sm:hidden">Sair</span>
              </button>
            )}
          </div>
        </div>

        {/* Real-time Capacity & Slots Remaining Monitor Bar (Mobile & Desktop Optimized) */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 border-t border-white/10 bg-black/20">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 flex items-center gap-2.5 sm:gap-3">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#ea7a38]/20 border border-[#ea7a38]/40 flex items-center justify-center text-[#ea7a38] shrink-0">
                <Activity className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-stone-300 flex flex-wrap items-center gap-1.5">
                  <span>Capacidade do Auditório:</span>
                  <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                    !config.isRegistrationOpen || remainingSpots <= 15 ? 'bg-rose-500 text-white' : 'bg-emerald-500 text-white'
                  }`}>
                    {!config.isRegistrationOpen
                      ? 'Inscrições Encerradas'
                      : remainingSpots === 0
                        ? 'Esgotado'
                        : remainingSpots <= 20
                          ? 'Últimas Vagas'
                          : 'Vagas Abertas'}
                  </span>
                </div>
                <div className="text-xs sm:text-sm font-bold text-white flex flex-wrap items-center gap-1.5 mt-0.5">
                  <span className="text-[#ea7a38] font-black">{totalRegistrations}</span> inscritos
                  <span className="text-stone-400">·</span>
                  <span>Restam <strong className="text-amber-300 font-black">{remainingSpots}</strong> vagas</span>
                  <span className="text-stone-400 text-xs">(de {config.maxSpots})</span>
                </div>
              </div>
            </div>

            <div className="md:col-span-7 flex flex-col justify-center gap-1.5">
              <div className="flex items-center justify-between text-[11px] sm:text-xs font-mono text-stone-300">
                <span>Ocupação: <strong className="text-white">{occupancyRate}%</strong></span>
                <span>{checkedInCount} credenciados ({checkInRate}%)</span>
              </div>
              <div className="w-full h-2 sm:h-2.5 bg-white/10 rounded-full overflow-hidden p-0.5 border border-white/15">
                <div
                  className={`h-full rounded-full transition-all duration-500 shadow-xs ${
                    occupancyRate >= 95
                      ? 'bg-rose-500'
                      : occupancyRate >= 80
                      ? 'bg-gradient-to-r from-amber-400 to-[#ea7a38]'
                      : 'bg-gradient-to-r from-emerald-400 to-teal-400'
                  }`}
                  style={{ width: `${occupancyRate}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Alerta imediato acima das abas no celular/desktop quando a nuvem ainda não está conectada */}
        {firebaseSyncState && !(firebaseSyncState.isConnected && firebaseSyncState.isVerifiedAdmin) && (
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 border-t border-amber-400/30 bg-amber-500/15 py-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start sm:items-center gap-2 text-xs text-amber-100">
                <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5 sm:mt-0" />
                <div>
                  <span className="font-bold">
                    Nuvem desconectada neste aparelho — conecte o Google para ver os inscritos em tempo real.
                  </span>
                  {firebaseSyncState.error && (
                    <span className="block text-[11px] text-rose-200 mt-0.5 font-medium">
                      {firebaseSyncState.error}
                    </span>
                  )}
                </div>
              </div>
              {onConnectFirebaseAdmin && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onConnectFirebaseAdmin()}
                    className="px-3 py-1.5 rounded-lg bg-[#ea7a38] hover:bg-[#d96522] text-white text-xs font-extrabold shadow-xs cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Conectar Google (Gestor)
                  </button>
                  <button
                    type="button"
                    onClick={() => onConnectFirebaseAdmin({ preferRedirect: true })}
                    className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Modo Celular (Redirecionar)
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab Navigation: Painel Gestor com Palestrantes Editáveis */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 border-t border-white/10 pt-3 pb-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 xl:grid-cols-9 gap-2 sm:gap-2.5">
            {/* 1. Análises & Estatísticas */}
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between border ${
                activeTab === 'analytics'
                  ? 'bg-[#ea7a38] text-white border-[#ea7a38] shadow-md ring-2 ring-white/30'
                  : 'bg-white/5 hover:bg-white/10 text-stone-200 border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-2">
                <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'analytics' ? 'bg-white/20 text-white' : 'bg-amber-500 text-white'
                }`}>
                  <BarChart3 className="w-4 h-4" />
                </div>
                <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full ${
                  activeTab === 'analytics' ? 'bg-white/25 text-white' : 'bg-white/10 text-amber-300'
                }`}>
                  SUS
                </span>
              </div>
              <div>
                <div className="text-xs sm:text-xs md:text-sm font-bold leading-tight">
                  Análises & Estatísticas
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight mt-0.5 ${
                  activeTab === 'analytics' ? 'text-white/85' : 'text-stone-400'
                }`}>
                  Métricas e gráficos
                </div>
              </div>
            </button>

            {/* 2. Inscritos */}
            <button
              type="button"
              onClick={() => setActiveTab('attendees')}
              className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between border ${
                activeTab === 'attendees'
                  ? 'bg-[#ea7a38] text-white border-[#ea7a38] shadow-md ring-2 ring-white/30'
                  : 'bg-white/5 hover:bg-white/10 text-stone-200 border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-2">
                <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'attendees' ? 'bg-white/20 text-white' : 'bg-emerald-600 text-white'
                }`}>
                  <Users className="w-4 h-4" />
                </div>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  activeTab === 'attendees' ? 'bg-white text-[#ea7a38]' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                }`}>
                  {registrations.length}
                </span>
              </div>
              <div>
                <div className="text-xs sm:text-xs md:text-sm font-bold leading-tight">
                  Inscritos ({registrations.length})
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight mt-0.5 ${
                  activeTab === 'attendees' ? 'text-white/85' : 'text-stone-400'
                }`}>
                  Credenciamento & lista
                </div>
              </div>
            </button>

            {/* 3. Certificados & Design */}
            <button
              type="button"
              onClick={() => setActiveTab('certificates')}
              className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between border ${
                activeTab === 'certificates'
                  ? 'bg-[#ea7a38] text-white border-[#ea7a38] shadow-md ring-2 ring-white/30'
                  : 'bg-white/5 hover:bg-white/10 text-stone-200 border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-2">
                <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'certificates' ? 'bg-white/20 text-white' : 'bg-cyan-600 text-white'
                }`}>
                  <Award className="w-4 h-4" />
                </div>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  activeTab === 'certificates' ? 'bg-white text-[#ea7a38]' : 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/30'
                }`}>
                  {certificateDownloadedCount}
                </span>
              </div>
              <div>
                <div className="text-xs sm:text-xs md:text-sm font-bold leading-tight">
                  Certificados & Design
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight mt-0.5 ${
                  activeTab === 'certificates' ? 'text-white/85' : 'text-stone-400'
                }`}>
                  Downloads & layout
                </div>
              </div>
            </button>

            {/* 4. Palestrantes & Convidados */}
            <button
              type="button"
              onClick={() => setActiveTab('speakers')}
              className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between border ${
                activeTab === 'speakers'
                  ? 'bg-[#ea7a38] text-white border-[#ea7a38] shadow-md ring-2 ring-white/30'
                  : 'bg-white/5 hover:bg-white/10 text-stone-200 border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-2">
                <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'speakers' ? 'bg-white/20 text-white' : 'bg-teal-600 text-white'
                }`}>
                  <GraduationCap className="w-4 h-4" />
                </div>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  activeTab === 'speakers' ? 'bg-white text-[#ea7a38]' : 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                }`}>
                  {speakers.length}
                </span>
              </div>
              <div>
                <div className="text-xs sm:text-xs md:text-sm font-bold leading-tight">
                  Palestrantes ({speakers.length})
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight mt-0.5 ${
                  activeTab === 'speakers' ? 'text-white/85' : 'text-stone-400'
                }`}>
                  Mesa, biografia & links
                </div>
              </div>
            </button>

            {/* 3. Materiais & PDFs */}
            <button
              type="button"
              onClick={() => setActiveTab('materials')}
              className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between border ${
                activeTab === 'materials'
                  ? 'bg-[#ea7a38] text-white border-[#ea7a38] shadow-md ring-2 ring-white/30'
                  : 'bg-white/5 hover:bg-white/10 text-stone-200 border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-2">
                <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'materials' ? 'bg-white/20 text-white' : 'bg-blue-600 text-white'
                }`}>
                  <FileText className="w-4 h-4" />
                </div>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  activeTab === 'materials' ? 'bg-white text-[#ea7a38]' : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                }`}>
                  {materials.length}
                </span>
              </div>
              <div>
                <div className="text-xs sm:text-xs md:text-sm font-bold leading-tight">
                  Materiais & PDFs ({materials.length})
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight mt-0.5 ${
                  activeTab === 'materials' ? 'text-white/85' : 'text-stone-400'
                }`}>
                  Apostilas e downloads
                </div>
              </div>
            </button>

            {/* 4. Mural */}
            <button
              type="button"
              onClick={() => setActiveTab('posts')}
              className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between border ${
                activeTab === 'posts'
                  ? 'bg-[#ea7a38] text-white border-[#ea7a38] shadow-md ring-2 ring-white/30'
                  : 'bg-white/5 hover:bg-white/10 text-stone-200 border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-2">
                <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'posts' ? 'bg-white/20 text-white' : 'bg-purple-600 text-white'
                }`}>
                  <MessageCircle className="w-4 h-4" />
                </div>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  activeTab === 'posts' ? 'bg-white text-[#ea7a38]' : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                }`}>
                  {socialPosts.length}
                </span>
              </div>
              <div>
                <div className="text-xs sm:text-xs md:text-sm font-bold leading-tight">
                  Mural ({socialPosts.length})
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight mt-0.5 ${
                  activeTab === 'posts' ? 'text-white/85' : 'text-stone-400'
                }`}>
                  Moderação e fotos
                </div>
              </div>
            </button>

            {/* 5. Notificações & Gmail */}
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between border ${
                activeTab === 'notifications'
                  ? 'bg-[#ea7a38] text-white border-[#ea7a38] shadow-md ring-2 ring-white/30'
                  : 'bg-white/5 hover:bg-white/10 text-stone-200 border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-2">
                <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'notifications' ? 'bg-white/20 text-white' : 'bg-rose-600 text-white'
                }`}>
                  <Mail className="w-4 h-4" />
                </div>
                <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full ${
                  activeTab === 'notifications' ? 'bg-white/25 text-white' : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                }`}>
                  Alertas
                </span>
              </div>
              <div>
                <div className="text-xs sm:text-xs md:text-sm font-bold leading-tight">
                  Notificações & Gmail
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight mt-0.5 ${
                  activeTab === 'notifications' ? 'text-white/85' : 'text-stone-400'
                }`}>
                  Envio e comunicados
                </div>
              </div>
            </button>

            {/* 6. Assinantes */}
            <button
              type="button"
              onClick={() => setActiveTab('subscribers')}
              className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between border ${
                activeTab === 'subscribers'
                  ? 'bg-[#ea7a38] text-white border-[#ea7a38] shadow-md ring-2 ring-white/30'
                  : 'bg-white/5 hover:bg-white/10 text-stone-200 border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-2">
                <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'subscribers' ? 'bg-white/20 text-white' : 'bg-teal-600 text-white'
                }`}>
                  <Smartphone className="w-4 h-4" />
                </div>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  activeTab === 'subscribers' ? 'bg-white text-[#ea7a38]' : 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                }`}>
                  {totalSubscribers}
                </span>
              </div>
              <div>
                <div className="text-xs sm:text-xs md:text-sm font-bold leading-tight">
                  Assinantes ({totalSubscribers})
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight mt-0.5 ${
                  activeTab === 'subscribers' ? 'text-white/85' : 'text-stone-400'
                }`}>
                  WhatsApp & E-mail
                </div>
              </div>
            </button>

            {/* 7. Configurar Evento */}
            <button
              type="button"
              onClick={() => setActiveTab('customizer')}
              className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between border ${
                activeTab === 'customizer'
                  ? 'bg-[#ea7a38] text-white border-[#ea7a38] shadow-md ring-2 ring-white/30'
                  : 'bg-white/5 hover:bg-white/10 text-stone-200 border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-2">
                <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'customizer' ? 'bg-white/20 text-white' : 'bg-stone-600 text-white'
                }`}>
                  <Settings className="w-4 h-4" />
                </div>
                <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full ${
                  activeTab === 'customizer' ? 'bg-white/25 text-white' : 'bg-stone-500/30 text-stone-300'
                }`}>
                  Ajustes
                </span>
              </div>
              <div>
                <div className="text-xs sm:text-xs md:text-sm font-bold leading-tight">
                  Configurar Evento
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight mt-0.5 ${
                  activeTab === 'customizer' ? 'text-white/85' : 'text-stone-400'
                }`}>
                  Vagas, data e local
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Main Admin Content Container */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-28 lg:pb-12">

        {/* Firestore Cloud Persistence & Permission Sync Banner */}
        {firebaseSyncState && (
          <div
            className={`mb-6 rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              firebaseSyncState.isConnected && firebaseSyncState.isVerifiedAdmin
                ? 'bg-emerald-50/90 border-emerald-200 text-emerald-950'
                : 'bg-amber-50/90 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex items-start sm:items-center gap-3 text-xs">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  firebaseSyncState.isConnected && firebaseSyncState.isVerifiedAdmin
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-500 text-white'
                }`}
              >
                {firebaseSyncState.isConnected && firebaseSyncState.isVerifiedAdmin ? (
                  <Cloud className="w-4 h-4" />
                ) : (
                  <CloudOff className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-extrabold flex flex-wrap items-center gap-2 break-words">
                  <span>
                    {firebaseSyncState.isConnected && firebaseSyncState.isVerifiedAdmin
                      ? 'Banco de Dados e Gestão Ativos (farmaciademinas.marketing@gmail.com)'
                      : 'Sincronização em Nuvem Pendente de Autenticação do Gestor'}
                  </span>
                  {firebaseSyncState.isSyncing && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/80 text-teal-800 border border-teal-200">
                      Sincronizando...
                    </span>
                  )}
                </div>
                <div className="text-[11px] opacity-85 mt-0.5 break-words">
                  {firebaseSyncState.isConnected && firebaseSyncState.isVerifiedAdmin
                    ? `Conectado como ${firebaseSyncState.userEmail || 'farmaciademinas.marketing@gmail.com'} · Alterações em Status & Presença, Certificados e Materiais são persistidas em tempo real.`
                    : firebaseSyncState.error ||
                      'Conecte com a conta autorizada (farmaciademinas.marketing@gmail.com) para sincronizar diretamente com o banco de dados Firebase.'}
                </div>
                {firebaseSyncState.isConnected && firebaseSyncState.isVerifiedAdmin && firebaseSyncState.error && (
                  <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-rose-100 border border-rose-300 text-rose-900 text-[11px] font-semibold break-words">
                    {firebaseSyncState.error}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 shrink-0 w-full md:w-auto">
              {firebaseSyncState.isConnected && firebaseSyncState.isVerifiedAdmin ? (
                <>
                  {onRefreshRegistrations && (
                    <button
                      type="button"
                      disabled={isRefreshingRegs}
                      onClick={async () => {
                        setIsRefreshingRegs(true);
                        try {
                          await onRefreshRegistrations();
                        } finally {
                          setIsRefreshingRegs(false);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[11px] font-bold text-[#0a3641] bg-white hover:bg-emerald-100 border border-emerald-300 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingRegs ? 'animate-spin' : ''}`} />
                      <span>{isRefreshingRegs ? 'Atualizando...' : 'Atualizar Nuvem'}</span>
                    </button>
                  )}
                  {onDisconnectFirebaseAdmin && (
                    <button
                      type="button"
                      onClick={onDisconnectFirebaseAdmin}
                      className="px-3 py-2 text-[11px] font-bold text-emerald-900 bg-white hover:bg-emerald-100 border border-emerald-300 rounded-xl transition-colors cursor-pointer text-center"
                    >
                      Encerrar Sessão do Gestor
                    </button>
                  )}
                </>
              ) : (
                onConnectFirebaseAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => onConnectFirebaseAdmin()}
                      className="px-4 py-2 text-xs font-extrabold text-white bg-[#0a3641] hover:bg-[#0f4b59] rounded-xl shadow-xs transition-colors cursor-pointer text-center break-words"
                    >
                      <span className="sm:hidden">Conectar Google (Gestor)</span>
                      <span className="hidden sm:inline">Conectar com farmaciademinas.marketing@gmail.com</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onConnectFirebaseAdmin({ preferRedirect: true })}
                      className="px-3 py-2 text-xs font-bold text-[#0a3641] bg-white hover:bg-amber-100 border border-amber-300 rounded-xl transition-colors cursor-pointer text-center"
                    >
                      Modo Celular (Redirecionar)
                    </button>
                  </>
                )
              )}
            </div>
          </div>
        )}

        {/* TAB CERTIFICADOS & DESIGN */}
        {activeTab === 'certificates' && (
          <AdminCertificateManager
            config={config}
            onUpdateConfig={onUpdateConfig}
            registrations={registrations}
            certificateDownloads={certificateDownloads}
            isCloudAdminConnected={Boolean(firebaseSyncState?.isVerifiedAdmin)}
            onToggleCertificateIssued={
              onToggleCertificateIssued ||
              (async () => {
                throw new Error('ADMIN_AUTH_REQUIRED');
              })
            }
            onReleaseAllPresentCertificates={
              onReleaseAllPresentCertificates ||
              (async () => {
                throw new Error('ADMIN_AUTH_REQUIRED');
              })
            }
            onLockAllCertificates={onLockAllCertificates}
            onAuditCertificateParity={onAuditCertificateParity}
            onReconcileCertificatePermissions={onReconcileCertificatePermissions}
            onPreviewCertificate={onPreviewCertificate || (() => {})}
            onGoToAttendees={() => setActiveTab('attendees')}
          />
        )}

        {/* TAB 1: GRÁFICOS & ANÁLISES DO PÚBLICO */}
        {activeTab === 'analytics' && (
          <div className="space-y-8">
            
            {/* Dedicated SUS Manager Export Callout */}
            <div className={`rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5 border transition-colors ${theme.banner}`}>
              <div className="flex items-start sm:items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-emerald-950">
                      Central Executiva de Relatórios e Exportação do SUS (Excel & PDF)
                    </h3>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded font-mono bg-emerald-200/80 text-emerald-800">
                      Formatos Oficiais
                    </span>
                  </div>
                  <p className="text-xs mt-1 leading-relaxed max-w-2xl text-emerald-800/90">
                    Exporte o dossiê analítico consolidado (com todos os campos da ficha e métricas das postagens) ou o relatório exclusivo do mural comunitário em Excel e PDF.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 w-full lg:w-auto shrink-0">
                <button
                  onClick={handleExportAnalyticsExcel}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 active:scale-95 rounded-xl shadow-xs transition-all cursor-pointer whitespace-nowrap"
                  title="Exportar todas as tabelas estatísticas em formato Microsoft Excel (.xls)"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-200" />
                  <span>Estatísticas em Excel (.xls)</span>
                </button>

                <button
                  onClick={handleExportAnalyticsPDF}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-[#028090] hover:bg-[#0396a8] active:scale-95 rounded-xl shadow-xs transition-all cursor-pointer whitespace-nowrap"
                  title="Gerar Dossiê Estatístico Oficial em PDF com cabeçalho SUS"
                >
                  <Printer className="w-4 h-4 text-teal-100" />
                  <span>Dossiê Estatístico (PDF)</span>
                </button>

                <button
                  onClick={handleExportSocialPostsExcel}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-stone-700 bg-white hover:bg-stone-50 border border-stone-300 active:scale-95 rounded-xl shadow-xs transition-all cursor-pointer whitespace-nowrap"
                  title="Exportar dados do Mural e engajamento em formato Excel"
                >
                  <MessageCircle className="w-4 h-4 text-[#ea7a38]" />
                  <span>Posts Mural (Excel)</span>
                </button>

                <button
                  onClick={handleExportSocialPostsPDF}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-stone-700 bg-white hover:bg-stone-50 border border-stone-300 active:scale-95 rounded-xl shadow-xs transition-all cursor-pointer whitespace-nowrap"
                  title="Exportar relatório do Mural Social em PDF"
                >
                  <Printer className="w-4 h-4 text-purple-600" />
                  <span>Posts Mural (PDF)</span>
                </button>
              </div>
            </div>

            {/* Real-time Status & Sync Bar */}
            <div className={`p-4 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${theme.card}`}>
              <div className="flex items-center gap-3">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                </span>
                <div>
                  <div className="text-xs font-bold text-[#0a3641] flex items-center gap-1.5">
                    <span>Sincronização em Tempo Real Ativa</span>
                    <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.2 rounded-full font-bold">
                      LIVE
                    </span>
                  </div>
                  <div className="text-[11px] text-stone-500">
                    Os gráficos atualizam instantaneamente conforme o uso da plataforma (novas inscrições, exclusões e postagens no mural).
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                <span className="text-[11px] font-mono text-stone-400">
                  Atualizado: {lastSyncTime}
                </span>
                <button
                  onClick={() => setLastSyncTime(new Date().toLocaleTimeString('pt-BR'))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0a3641] bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors cursor-pointer"
                  title="Forçar atualização das métricas agora"
                >
                  <RefreshCw className="w-3 h-3 text-[#ea7a38]" />
                  <span>Atualizar Agora</span>
                </button>
              </div>
            </div>

            {/* KPI Cards Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className={`p-5 rounded-2xl border transition-colors ${theme.card}`}>
                <div className={`flex items-center justify-between text-xs font-medium mb-1 ${theme.textMuted}`}>
                  <span>Total de Inscrições</span>
                  <Users className="w-4 h-4 text-[#0a3641]" />
                </div>
                <div className="text-3xl font-extrabold tabular-nums text-[#0a3641]">
                  {totalRegistrations}
                </div>
                <div className={`text-xs mt-1 flex items-center gap-1 ${theme.textMuted}`}>
                  <span>Capacidade: <strong>{config.maxSpots}</strong></span>
                  <span className="opacity-40">·</span>
                  <span className="text-[#ea7a38] font-semibold">{remainingSpots} vagas livres</span>
                </div>
              </div>

              <div className={`p-5 rounded-2xl border transition-colors ${theme.card}`}>
                <div className={`flex items-center justify-between text-xs font-medium mb-1 ${theme.textMuted}`}>
                  <span>Credenciamento</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="text-3xl font-extrabold text-emerald-500 tabular-nums">
                  {checkedInCount}
                </div>
                <div className={`text-xs mt-1 ${theme.textMuted}`}>
                  Taxa de presença: <strong>{checkInRate}%</strong> ({totalRegistrations - checkedInCount} pendentes)
                </div>
              </div>

              <div className={`p-5 rounded-2xl border transition-colors ${theme.card}`}>
                <div className={`flex items-center justify-between text-xs font-medium mb-1 ${theme.textMuted}`}>
                  <span>Mural da Comunidade</span>
                  <MessageCircle className="w-4 h-4 text-[#ea7a38]" />
                </div>
                <div className="text-3xl font-extrabold text-[#ea7a38] tabular-nums">
                  {totalPosts}
                </div>
                <div className={`text-xs mt-1 ${theme.textMuted}`}>
                  {totalLikes} curtidas · {postsWithPhoto} com foto ({avgLikesPerPost}/post)
                </div>
              </div>

              <div className={`p-5 rounded-2xl border transition-colors ${theme.card}`}>
                <div className={`flex items-center justify-between text-xs font-medium mb-1 ${theme.textMuted}`}>
                  <span>Downloads da RAPS</span>
                  <Download className="w-4 h-4 text-[#2a9d8f]" />
                </div>
                <div className="text-3xl font-extrabold text-[#2a9d8f] tabular-nums">
                  {totalMaterialsDownloads}
                </div>
                <div className={`text-xs mt-1 ${theme.textMuted}`}>
                  Materiais técnicos baixados ({materials.length} PDFs disponíveis)
                </div>
              </div>
            </div>

            {/* Category Filter for Analytics Tabs */}
            <div className="flex flex-wrap items-center gap-2 p-1.5 bg-stone-100 rounded-xl border border-stone-200">
              <button
                type="button"
                onClick={() => setAnalyticsCategoryFilter('all')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  analyticsCategoryFilter === 'all'
                    ? 'bg-white text-[#0a3641] shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Todos os Gráficos ({totalRegistrations} inscritos · {totalPosts} posts)
              </button>
              <button
                type="button"
                onClick={() => setAnalyticsCategoryFilter('recharts')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  analyticsCategoryFilter === 'recharts'
                    ? 'bg-white text-[#0a3641] shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5 text-[#0a3641]" />
                <span>Dashboard Visual Recharts (Destaque)</span>
              </button>
              <button
                type="button"
                onClick={() => setAnalyticsCategoryFilter('form_fields')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  analyticsCategoryFilter === 'form_fields'
                    ? 'bg-white text-[#0a3641] shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-[#028090]" />
                <span>Campos da Ficha de Inscrição (14 Gráficos)</span>
              </button>
              <button
                type="button"
                onClick={() => setAnalyticsCategoryFilter('posts')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  analyticsCategoryFilter === 'posts'
                    ? 'bg-white text-[#0a3641] shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#ea7a38]" />
                <span>Mural Comunitário & Postagens (5 Gráficos)</span>
              </button>
            </div>

            {/* SECTION 0: DASHBOARD VISUAL RECHARTS (CATEGORIA PROFISSIONAL, NÍVEL SUS, EVOLUÇÃO & POSTAGENS) */}
            {(analyticsCategoryFilter === 'all' || analyticsCategoryFilter === 'recharts') && (
              <RechartsVisualDashboard
                registrations={registrations}
                socialPosts={socialPosts}
                maxSpots={config.maxSpots}
              />
            )}

            {/* SECTION 1: GRÁFICOS SOBRE TODOS OS CAMPOS DA FICHA DE INSCRIÇÃO */}
            {(analyticsCategoryFilter === 'all' || analyticsCategoryFilter === 'form_fields') && (
              <div className="space-y-6">
                <div className="border-b pb-2 border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#028090] shrink-0" />
                    <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-stone-700">
                      Gráficos Analíticos: Todos os Campos da Ficha de Inscrição
                    </h3>
                  </div>
                  <span className="text-xs text-stone-500 font-mono">
                    Base: {totalRegistrations} participantes cadastrados
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  
                  {/* 1. Município de Atuação / Residência */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 ${theme.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-[#d96522]" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          1. Município de Atuação / Residência
                        </h3>
                      </div>
                      <span className={`text-xs font-mono ${theme.textMuted}`}>Campo: city</span>
                    </div>

                    <div className="space-y-3 pt-2">
                      {displayCities.map(([cityName, count]) => {
                        const percentage = totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0;
                        return (
                          <div key={cityName} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-stone-800">{cityName}</span>
                              <span className={`font-mono ${theme.textMuted}`}>{count} inscritos ({percentage}%)</span>
                            </div>
                            <div className={`w-full h-2 rounded-full overflow-hidden ${theme.innerTrack}`}>
                              <div
                                className="h-full rounded-full transition-all duration-300 bg-[#0a3641]"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Categoria Profissional / Ocupação */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 ${theme.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-[#0a3641]" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          2. Categoria Profissional & Ocupações
                        </h3>
                      </div>
                      <span className={`text-xs font-mono ${theme.textMuted}`}>Campo: professionalRole</span>
                    </div>

                    <div className="space-y-3 pt-2">
                      {displayRoles.map(([roleName, count]) => {
                        const percentage = totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0;
                        return (
                          <div key={roleName} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold truncate pr-2 text-stone-800">{roleName}</span>
                              <span className={`font-mono shrink-0 ${theme.textMuted}`}>{count} ({percentage}%)</span>
                            </div>
                            <div className={`w-full h-2 rounded-full overflow-hidden ${theme.innerTrack}`}>
                              <div
                                className="h-full bg-gradient-to-r from-[#d96522] to-[#ea7a38] rounded-full transition-all duration-300"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Nível de Atenção no SUS / Vínculo com a RAPS */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 lg:col-span-2 ${theme.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#028090]" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          3. Nível de Atenção no SUS & Vínculo com a RAPS
                        </h3>
                      </div>
                      <span className={`text-xs font-mono ${theme.textMuted}`}>Campo: susCareLevel</span>
                    </div>

                    <div className="space-y-3 pt-2">
                      {sortedSusCareLevels.map(([lvl, count]) => {
                        const percentage = totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0;
                        return (
                          <div key={lvl} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-stone-800">{lvl}</span>
                              <span className={`font-mono ${theme.textMuted}`}>{count} profissionais ({percentage}%)</span>
                            </div>
                            <div className={`w-full h-2 rounded-full overflow-hidden ${theme.innerTrack}`}>
                              <div
                                className="h-full bg-gradient-to-r from-[#028090] via-[#2a9d8f] to-[#ea7a38] rounded-full transition-all duration-300"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4. Eixo Temático de Interesse */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 ${theme.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-[#2a9d8f]" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          4. Eixo Temático de Maior Interesse
                        </h3>
                      </div>
                      <span className={`text-xs font-mono ${theme.textMuted}`}>Campo: axisInterest</span>
                    </div>

                    <div className="space-y-3 pt-2">
                      {Object.entries(axisCounts).map(([axisTitle, count]) => {
                        const pct = totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0;
                        return (
                          <div key={axisTitle} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-stone-800 line-clamp-1">{axisTitle}</span>
                              <span className="font-mono text-stone-500 shrink-0">{count} ({pct}%)</span>
                            </div>
                            <div className="w-full h-2.5 rounded-full overflow-hidden bg-stone-100">
                              <div
                                className="h-full bg-gradient-to-r from-[#028090] to-[#2a9d8f] rounded-full transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 5. Status da Inscrição & Credenciamento */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 ${theme.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          5. Status da Inscrição & Presença
                        </h3>
                      </div>
                      <span className={`text-xs font-mono ${theme.textMuted}`}>Campo: status</span>
                    </div>

                    <div className="space-y-3 pt-2">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-emerald-800">Credenciado / Presente no Local</span>
                          <span className="font-mono text-emerald-700 font-bold">{statusCounts.presente} ({checkInRate}%)</span>
                        </div>
                        <div className="w-full h-2 rounded-full overflow-hidden bg-stone-100">
                          <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${checkInRate}%` }} />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-amber-800">Confirmada (Pendente Check-in)</span>
                          <span className="font-mono text-amber-700 font-bold">
                            {statusCounts.confirmada} ({totalRegistrations > 0 ? Math.round((statusCounts.confirmada / totalRegistrations) * 100) : 0}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full overflow-hidden bg-stone-100">
                          <div className="h-full bg-amber-400 rounded-full" style={{ width: `${totalRegistrations > 0 ? (statusCounts.confirmada / totalRegistrations) * 100 : 0}%` }} />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-rose-800">Cancelada</span>
                          <span className="font-mono text-rose-700 font-bold">
                            {statusCounts.cancelada} ({totalRegistrations > 0 ? Math.round((statusCounts.cancelada / totalRegistrations) * 100) : 0}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full overflow-hidden bg-stone-100">
                          <div className="h-full bg-rose-400 rounded-full" style={{ width: `${totalRegistrations > 0 ? (statusCounts.cancelada / totalRegistrations) * 100 : 0}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 6. Perfil Etário (Faixa Etária) */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 ${theme.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-[#ea7a38]" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          6. Perfil Demográfico por Faixa Etária
                        </h3>
                      </div>
                      <span className={`text-xs font-mono ${theme.textMuted}`}>Campo: ageGroup</span>
                    </div>

                    <div className="space-y-3 pt-2">
                      {Object.entries(ageGroupCounts).map(([ageGroup, count]) => {
                        const percentage = totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0;
                        return (
                          <div key={ageGroup} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-stone-800">{ageGroup}</span>
                              <span className={`font-mono ${theme.textMuted}`}>{count} ({percentage}%)</span>
                            </div>
                            <div className={`w-full h-2 rounded-full overflow-hidden ${theme.innerTrack}`}>
                              <div
                                className="h-full bg-gradient-to-r from-[#0a3641] to-[#028090] rounded-full transition-all duration-300"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 7. Escolaridade & Formação Acadêmica */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 ${theme.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <GraduationCap className="w-4 h-4 text-[#028090]" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          7. Nível de Escolaridade & Formação
                        </h3>
                      </div>
                      <span className={`text-xs font-mono ${theme.textMuted}`}>Campo: educationLevel</span>
                    </div>

                    <div className="space-y-3 pt-2">
                      {Object.entries(educationLevelCounts).map(([edLevel, count]) => {
                        const percentage = totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0;
                        return (
                          <div key={edLevel} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-stone-800">{edLevel}</span>
                              <span className={`font-mono ${theme.textMuted}`}>{count} ({percentage}%)</span>
                            </div>
                            <div className={`w-full h-2 rounded-full overflow-hidden ${theme.innerTrack}`}>
                              <div
                                className="h-full bg-gradient-to-r from-[#d96522] to-[#ea7a38] rounded-full transition-all duration-300"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 8. Eficácia dos Canais de Divulgação */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 ${theme.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Send className="w-4 h-4 text-[#ea7a38]" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          8. Canais de Divulgação Mais Eficazes
                        </h3>
                      </div>
                      <span className={`text-xs font-mono ${theme.textMuted}`}>Campo: referralSource</span>
                    </div>

                    <div className="space-y-3 pt-2">
                      {sortedReferralSources.map(([src, count]) => {
                        const percentage = totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0;
                        return (
                          <div key={src} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold truncate pr-2 text-stone-800">{src}</span>
                              <span className={`font-mono shrink-0 ${theme.textMuted}`}>{count} ({percentage}%)</span>
                            </div>
                            <div className={`w-full h-2 rounded-full overflow-hidden ${theme.innerTrack}`}>
                              <div
                                className="h-full bg-gradient-to-r from-[#2a9d8f] to-[#028090] rounded-full transition-all duration-300"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 9. Demandas de Acessibilidade & Inclusão */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 ${theme.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Accessibility className="w-4 h-4 text-[#028090]" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          9. Demandas de Acessibilidade & Inclusão
                        </h3>
                      </div>
                      <span className={`text-xs font-mono ${theme.textMuted}`}>Campo: accessibilityNeeds</span>
                    </div>

                    <div className="space-y-3 pt-2">
                      {Object.entries(accessibilityCounts).map(([accNeed, count]) => {
                        const percentage = totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0;
                        return (
                          <div key={accNeed} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-stone-800">
                                {accNeed === 'Nenhuma' ? 'Sem necessidade declarada' : accNeed}
                              </span>
                              <span className={`font-mono ${theme.textMuted}`}>{count} ({percentage}%)</span>
                            </div>
                            <div className={`w-full h-2 rounded-full overflow-hidden ${theme.innerTrack}`}>
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  accNeed === 'Nenhuma' ? 'bg-[#028090]' : 'bg-[#ea7a38]'
                                }`}
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 10. Canal de Entrada da Inscrição */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 ${theme.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-purple-600" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          10. Canal de Entrada da Inscrição
                        </h3>
                      </div>
                      <span className={`text-xs font-mono ${theme.textMuted}`}>Campo: origin</span>
                    </div>

                    <div className="space-y-3 pt-2">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-emerald-800">Portal Web Oficial SUS</span>
                          <span className="font-mono text-emerald-700 font-bold">
                            {portalCount} ({totalRegistrations > 0 ? Math.round((portalCount / totalRegistrations) * 100) : 0}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full overflow-hidden bg-stone-100">
                          <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${totalRegistrations > 0 ? (portalCount / totalRegistrations) * 100 : 0}%` }} />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-purple-800">Google Forms / Planilha Excel</span>
                          <span className="font-mono text-purple-700 font-bold">
                            {googleFormsCount} ({totalRegistrations > 0 ? Math.round((googleFormsCount / totalRegistrations) * 100) : 0}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full overflow-hidden bg-stone-100">
                          <div className="h-full bg-purple-600 rounded-full" style={{ width: `${totalRegistrations > 0 ? (googleFormsCount / totalRegistrations) * 100 : 0}%` }} />
                        </div>
                      </div>

                      {presencialCount > 0 && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-stone-800">Inscrição Presencial</span>
                            <span className="font-mono text-stone-700 font-bold">
                              {presencialCount} ({totalRegistrations > 0 ? Math.round((presencialCount / totalRegistrations) * 100) : 0}%)
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full overflow-hidden bg-stone-100">
                            <div className="h-full bg-stone-500 rounded-full" style={{ width: `${totalRegistrations > 0 ? (presencialCount / totalRegistrations) * 100 : 0}%` }} />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 11. Redes Sociais & Adesão aos Canais Oficiais */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 ${theme.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Instagram className="w-4 h-4 text-pink-600" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          11. Redes Sociais & Preferências de Contato
                        </h3>
                      </div>
                      <span className={`text-xs font-mono ${theme.textMuted}`}>Campos: instagram, whatsapp</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <div className={`p-3 rounded-xl border ${theme.subCard}`}>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-pink-600">
                          <Instagram className="w-4 h-4" />
                          <span>Com Instagram</span>
                        </div>
                        <div className="text-2xl font-black mt-1 font-mono text-[#0a3641]">{registrantsWithInstagram}</div>
                        <div className="text-[11px] text-stone-500 mt-0.5">{instagramPct}% dos inscritos</div>
                      </div>

                      <div className={`p-3 rounded-xl border ${theme.subCard}`}>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700">
                          <Globe className="w-4 h-4 shrink-0" />
                          <span>LinkedIn / Currículo / Site</span>
                        </div>
                        <div className="text-2xl font-black mt-1 font-mono text-[#0a3641]">{registrantsWithLinkedin}</div>
                        <div className="text-[11px] text-stone-500 mt-0.5">{linkedinPct}% dos inscritos</div>
                      </div>

                      <div className={`p-3 rounded-xl border ${theme.subCard}`}>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                          <MessageCircle className="w-4 h-4" />
                          <span>Aceitam WhatsApp</span>
                        </div>
                        <div className="text-2xl font-black mt-1 font-mono text-emerald-600">{registrantsAcceptWhatsapp}</div>
                        <div className="text-[11px] text-stone-500 mt-0.5">{whatsappOptInPct}% da base</div>
                      </div>

                      <div className={`p-3 rounded-xl border ${theme.subCard}`}>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#0a3641]">
                          <Mail className="w-4 h-4" />
                          <span>Aceitam E-mail</span>
                        </div>
                        <div className="text-2xl font-black mt-1 font-mono text-[#0a3641]">{registrantsAcceptEmail}</div>
                        <div className="text-[11px] text-stone-500 mt-0.5">{emailOptInPct}% da base</div>
                      </div>
                    </div>
                  </div>

                  {/* 12. Emissão e Downloads de Certificados de 8 horas */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 ${theme.card}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <GraduationCap className="w-4 h-4 text-emerald-600 shrink-0" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          12. Emissão &amp; Downloads de Certificados (8h)
                        </h3>
                      </div>
                      <span className={`text-xs font-mono shrink-0 ${theme.textMuted}`}>Campos: certificateIssued/Downloaded</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                      <div className={`p-3.5 rounded-xl border ${theme.subCard}`}>
                        <div className="text-[11px] font-bold text-emerald-700">Liberados</div>
                        <div className="text-2xl font-black mt-1 font-mono text-emerald-600">{certificateIssuedCount}</div>
                        <div className="text-[11px] text-stone-500 mt-0.5">{certificateRate}% credenciados</div>
                      </div>

                      <div className={`p-3.5 rounded-xl border ${theme.subCard}`}>
                        <div className="text-[11px] font-bold text-amber-700">Aguardando</div>
                        <div className="text-2xl font-black mt-1 font-mono text-amber-600">{certificatePendingCount}</div>
                        <div className="text-[11px] text-stone-500 mt-0.5">{100 - certificateRate}% pendentes</div>
                      </div>

                      <div className={`p-3.5 rounded-xl border ${theme.subCard}`}>
                        <div className="text-[11px] font-bold text-cyan-700">Baixados</div>
                        <div className="text-2xl font-black mt-1 font-mono text-cyan-600">{certificateDownloadedCount}</div>
                        <div className="text-[11px] text-stone-500 mt-0.5">{certificateDownloadedPct}% emitidos</div>
                      </div>
                    </div>

                    <div className="w-full h-2 rounded-full overflow-hidden bg-stone-100 flex">
                      <div className="h-full bg-emerald-500" style={{ width: `${certificateRate}%` }} />
                      <div className="h-full bg-amber-300" style={{ width: `${100 - certificateRate}%` }} />
                    </div>
                  </div>

                  {/* 13. Principais Instituições e Lotações */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 ${theme.card}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#0a3641] shrink-0" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          13. Principais Instituições e Lotações (Top 10)
                        </h3>
                      </div>
                      <span className={`text-xs font-mono shrink-0 ${theme.textMuted}`}>Campo: institution</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      {sortedInstitutions.map(([inst, count]) => {
                        const pct = totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0;
                        return (
                          <div key={inst} className={`p-3 rounded-xl border flex items-center justify-between ${theme.subCard}`}>
                            <div className="min-w-0 pr-2">
                              <div className="font-bold text-xs text-stone-900 truncate">{inst}</div>
                              <div className="text-[10px] text-stone-500">{pct}% do público inscrito</div>
                            </div>
                            <span className="font-mono font-bold text-xs text-[#ea7a38] shrink-0 bg-white px-2 py-0.5 rounded border border-stone-200">
                              {count}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 14. Evolução Diária das Inscrições */}
                  <div className={`p-6 rounded-2xl border transition-colors space-y-4 lg:col-span-2 ${theme.card}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#028090] shrink-0" />
                        <h3 className={`text-base font-bold ${theme.textHeading}`}>
                          14. Ritmo Diário das Inscrições (Por Data)
                        </h3>
                      </div>
                      <span className={`text-xs font-mono shrink-0 ${theme.textMuted}`}>Campo: registeredAt</span>
                    </div>

                    <div className="space-y-3 pt-2">
                      {sortedRegistrationDates.map(({ isoDate, label, count }) => {
                        const pct = totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0;
                        return (
                          <div key={isoDate} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono font-semibold text-stone-800">{label}</span>
                              <span className={`font-mono ${theme.textMuted}`}>{count} inscrições ({pct}%)</span>
                            </div>
                            <div className={`w-full h-2 rounded-full overflow-hidden ${theme.innerTrack}`}>
                              <div
                                className="h-full bg-gradient-to-r from-[#028090] to-emerald-500 rounded-full transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* SECTION 2: GRÁFICOS SOBRE POSTAGENS FEITAS (MURAL SOCIAL) */}
            {(analyticsCategoryFilter === 'all' || analyticsCategoryFilter === 'posts') && (
              <div className="space-y-6 pt-4">
                <div className="border-b pb-2 border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ea7a38]" />
                    <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-stone-700">
                      Métricas & Gráficos: Postagens Feitas no Mural da Comunidade
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleExportSocialPostsExcel}
                      className="px-3 py-1 text-xs font-bold text-stone-700 bg-white border border-stone-200 hover:bg-stone-50 rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Exportar Posts (Excel)</span>
                    </button>
                    <button
                      onClick={handleExportSocialPostsPDF}
                      className="px-3 py-1 text-xs font-bold text-white bg-[#0a3641] hover:bg-[#0f4b59] rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#ea7a38]" />
                      <span>Relatório Posts (PDF)</span>
                    </button>
                  </div>
                </div>

                <div className={`p-6 rounded-2xl border transition-colors space-y-6 ${theme.card}`}>
                  
                  {/* KPI Cards Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className={`p-3.5 rounded-xl border ${theme.subCard}`}>
                      <div className="text-[11px] font-medium text-stone-500">Total de Postagens</div>
                      <div className="text-2xl font-black font-mono mt-1 text-[#0a3641]">{totalPosts}</div>
                      <div className="text-[11px] text-stone-400 mt-0.5">Mensagens publicadas</div>
                    </div>

                    <div className={`p-3.5 rounded-xl border ${theme.subCard}`}>
                      <div className="text-[11px] font-medium text-stone-500">Total de Curtidas / Apoios</div>
                      <div className="text-2xl font-black font-mono mt-1 text-rose-500">{totalLikes}</div>
                      <div className="text-[11px] text-stone-400 mt-0.5">{avgLikesPerPost} por publicação</div>
                    </div>

                    <div className={`p-3.5 rounded-xl border ${theme.subCard}`}>
                      <div className="text-[11px] font-medium text-stone-500">Posts com Fotos</div>
                      <div className="text-2xl font-black font-mono mt-1 text-[#028090]">{postsWithPhoto}</div>
                      <div className="text-[11px] text-stone-400 mt-0.5">
                        {totalPosts > 0 ? Math.round((postsWithPhoto / totalPosts) * 100) : 0}% com anexo visual
                      </div>
                    </div>

                    <div className={`p-3.5 rounded-xl border ${theme.subCard}`}>
                      <div className="text-[11px] font-medium text-stone-500">Posts em Texto Puro</div>
                      <div className="text-2xl font-black font-mono mt-1 text-amber-600">{postsTextOnly}</div>
                      <div className="text-[11px] text-stone-400 mt-0.5">Depoimentos reflexivos</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
                    
                    {/* Gráfico 1: Postagens por Município do Autor */}
                    <div className={`p-5 rounded-xl border space-y-3 ${theme.subCard}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-[#ea7a38]" />
                          <h4 className="text-xs font-bold uppercase tracking-wider text-stone-800 font-mono">
                            Postagens por Município dos Autores
                          </h4>
                        </div>
                        <span className="text-[10px] font-mono text-stone-500">Território</span>
                      </div>

                      <div className="space-y-2 pt-1">
                        {sortedPostCities.map(([c, count]) => {
                          const pct = totalPosts > 0 ? Math.round((count / totalPosts) * 100) : 0;
                          return (
                            <div key={c} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-stone-800">{c}</span>
                                <span className="font-mono text-stone-500 font-bold">{count} posts ({pct}%)</span>
                              </div>
                              <div className="w-full h-2 rounded-full overflow-hidden bg-stone-200">
                                <div className="h-full bg-[#ea7a38] rounded-full" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Gráfico 2: Postagens por Categoria Profissional do Autor */}
                    <div className={`p-5 rounded-xl border space-y-3 ${theme.subCard}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Briefcase className="w-4 h-4 text-[#028090]" />
                          <h4 className="text-xs font-bold uppercase tracking-wider text-stone-800 font-mono">
                            Postagens por Categoria Profissional
                          </h4>
                        </div>
                        <span className="text-[10px] font-mono text-stone-500">Ocupações</span>
                      </div>

                      <div className="space-y-2 pt-1">
                        {sortedPostRoles.slice(0, 6).map(([r, count]) => {
                          const pct = totalPosts > 0 ? Math.round((count / totalPosts) * 100) : 0;
                          return (
                            <div key={r} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold truncate pr-2 text-stone-800">{r}</span>
                                <span className="font-mono text-stone-500 font-bold shrink-0">{count} posts ({pct}%)</span>
                              </div>
                              <div className="w-full h-2 rounded-full overflow-hidden bg-stone-200">
                                <div className="h-full bg-[#028090] rounded-full" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Gráfico 3: Formato de Conteúdo (Foto vs Texto) */}
                    <div className={`p-5 rounded-xl border space-y-3 lg:col-span-2 ${theme.subCard}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <ImageIcon className="w-4 h-4 text-purple-600" />
                          <h4 className="text-xs font-bold uppercase tracking-wider text-stone-800 font-mono">
                            Proporção de Conteúdo: Fotos vs Texto
                          </h4>
                        </div>
                        <span className="text-[10px] font-mono text-stone-500">Formato</span>
                      </div>

                      <div className="pt-2 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[#028090]">Com Fotos Anexadas: {postsWithPhoto} ({totalPosts > 0 ? Math.round((postsWithPhoto / totalPosts) * 100) : 0}%)</span>
                          <span className="font-bold text-amber-700">Texto Puro: {postsTextOnly} ({totalPosts > 0 ? Math.round((postsTextOnly / totalPosts) * 100) : 0}%)</span>
                        </div>

                        <div className="w-full h-3.5 rounded-full overflow-hidden bg-stone-200 flex">
                          <div
                            className="h-full bg-gradient-to-r from-[#028090] to-teal-500"
                            style={{ width: `${totalPosts > 0 ? (postsWithPhoto / totalPosts) * 100 : 0}%` }}
                          />
                          <div
                            className="h-full bg-gradient-to-r from-amber-400 to-[#ea7a38]"
                            style={{ width: `${totalPosts > 0 ? (postsTextOnly / totalPosts) * 100 : 0}%` }}
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
                          <div className="p-2 rounded-lg bg-teal-50 border border-teal-200 text-teal-900">
                            <strong>{postsWithPhoto} posts</strong> trazem registros fotográficos das equipes e unidades do SUS.
                          </div>
                          <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                            <strong>{postsTextOnly} posts</strong> são reflexões e depoimentos textuais sobre a Saúde Mental.
                          </div>
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* Gráfico 4: Ranking das 5 Postagens Mais Curtidas / Apoiadas */}
                  <div className="space-y-3 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
                        <h4 className="text-xs font-bold uppercase tracking-wider text-stone-800 font-mono">
                          4. Ranking: Postagens Mais Apoiadas da Comunidade
                        </h4>
                      </div>
                      <button
                        onClick={() => setActiveTab('posts')}
                        className="text-xs text-[#d96522] hover:underline font-bold cursor-pointer"
                      >
                        Ver todas as postagens &rarr;
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {topLikedPosts.map((p, idx) => (
                        <div key={p.id} className="p-3.5 rounded-xl border border-stone-200 bg-white shadow-2xs space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <span className="w-5 h-5 rounded-full bg-[#0a3641] text-white flex items-center justify-center text-[10px] font-black">
                                {idx + 1}
                              </span>
                              <span className="font-bold text-xs text-stone-900 truncate max-w-[130px]">{p.authorName}</span>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-50 text-rose-600 border border-rose-200">
                              <Heart className="w-3 h-3 fill-rose-500" /> {p.likes}
                            </span>
                          </div>

                          <p className="text-[11px] text-stone-600 line-clamp-2 leading-relaxed italic">
                            "{p.content}"
                          </p>

                          <div className="text-[10px] text-stone-400 flex items-center justify-between pt-1 border-t border-stone-100">
                            <span>{p.city} · {p.authorRole}</span>
                            <span>{p.createdAt}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Gráfico 5: Engajamento / Curtidas por Município */}
                  <div className={`p-5 rounded-xl border space-y-3 ${theme.subCard}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-rose-500" />
                        <h4 className="text-xs font-bold uppercase tracking-wider text-stone-800 font-mono">
                          5. Engajamento (Total de Curtidas por Município)
                        </h4>
                      </div>
                      <span className="text-[10px] font-mono text-stone-500">Interações</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                      {sortedPostLikesByCity.map(([c, likesSum]) => {
                        const pct = totalLikes > 0 ? Math.round((likesSum / totalLikes) * 100) : 0;
                        return (
                          <div key={c} className="p-3 rounded-lg bg-white border border-stone-200 space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-stone-800">{c}</span>
                              <span className="font-mono text-rose-600 font-bold">{likesSum} curtidas ({pct}%)</span>
                            </div>
                            <div className="w-full h-2 rounded-full overflow-hidden bg-stone-100">
                              <div className="h-full bg-gradient-to-r from-rose-500 to-[#ea7a38] rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                </div>
              </div>
            )}

          </div>
        )}

        {/* TAB 2: INSCRIÇÕES & CHECK-IN (100% Responsivo: Telefone, Tablet e Computador) */}
        {activeTab === 'attendees' && (() => {
          const activeAdvancedFilterCount = [
            attendeeNameFilter.trim() !== '',
            attendeeEmailFilter.trim() !== '',
            attendeeCodeFilter.trim() !== '',
            filterCity !== 'all',
            filterRole !== 'all',
            filterSusCareLevel !== 'all',
            filterOrigin !== 'all'
          ].filter(Boolean).length;

          const hasAnyAttendeeFilter =
            attendeeSearch.trim() !== '' || filterStatus !== 'all' || activeAdvancedFilterCount > 0;

          const clearAllAttendeeFilters = () => {
            setAttendeeSearch('');
            setAttendeeNameFilter('');
            setAttendeeEmailFilter('');
            setAttendeeCodeFilter('');
            setFilterCity('all');
            setFilterStatus('all');
            setFilterRole('all');
            setFilterSusCareLevel('all');
            setFilterOrigin('all');
          };

          const copyCertificateDirectLink = (reg: Registration) => {
            const link = `https://simposio-saude-mental-carangola.vercel.app/#certificado?code=${encodeURIComponent(
              reg.code
            )}`;
            navigator.clipboard?.writeText(link).catch(() => {});
            setStatusUpdateFeedback({
              type: 'success',
              message: `Link direto do certificado de ${reg.fullName} (${reg.code}) copiado!`
            });
            setTimeout(() => setStatusUpdateFeedback(null), 3500);
          };

          const totalAttendeePages = Math.max(1, Math.ceil(filteredAttendees.length / attendeesPerPage));
          const safeAttendeesPage = Math.min(attendeesPage, totalAttendeePages);
          const attendeeStartIndex = (safeAttendeesPage - 1) * attendeesPerPage;
          const paginatedAttendees = filteredAttendees.slice(
            attendeeStartIndex,
            attendeeStartIndex + attendeesPerPage
          );

          return (
          <div className={`rounded-2xl border p-3 sm:p-5 lg:p-6 space-y-4 sm:space-y-5 transition-colors min-w-0 ${theme.card}`}>

            {/* Delete Notice Banner */}
            {attendeeDeleteNotice && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2.5 animate-in fade-in">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{attendeeDeleteNotice}</span>
              </div>
            )}

            {/* Header & Export/Import Toolbar (Mobile-first grid -> Desktop inline) */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 sm:gap-4">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#ea7a38] uppercase tracking-wider mb-1 font-mono flex flex-wrap items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#ea7a38] shrink-0" />
                  <span>Credenciamento &amp; Inscritos · SUS Carangola</span>
                </div>
                <h3 className={`text-base sm:text-lg font-bold leading-snug ${theme.textHeading}`}>
                  Gestão de Check-in e Base de Participantes
                </h3>
                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-stone-600">
                  <span className="font-semibold text-[#0a3641]">{totalRegistrations} inscritos</span>
                  <span aria-hidden="true">·</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                    Portal: {portalCount}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200 font-semibold">
                    Google Forms: {googleFormsCount}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
                {firebaseSyncState?.isVerifiedAdmin && onRefreshRegistrations && (
                  <button
                    type="button"
                    disabled={isRefreshingRegs}
                    onClick={async () => {
                      setIsRefreshingRegs(true);
                      try {
                        await onRefreshRegistrations();
                      } finally {
                        setIsRefreshingRegs(false);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#0a3641] hover:bg-[#0f4b59] active:scale-95 rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-60 min-h-[38px]"
                    title="Recarregar lista oficial de inscritos diretamente do Firestore"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#ea7a38] shrink-0 ${isRefreshingRegs ? 'animate-spin' : ''}`} />
                    <span className="truncate">{isRefreshingRegs ? 'Atualizando...' : 'Atualizar'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsGoogleFormsModalOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-extrabold text-white bg-gradient-to-r from-purple-700 via-purple-600 to-indigo-700 hover:brightness-110 active:scale-95 rounded-xl shadow-xs transition-all cursor-pointer min-h-[38px]"
                  title="Importar respostas do Google Forms (Arquivo Excel / CSV ou link)"
                >
                  <Upload className="w-3.5 h-3.5 text-purple-100 shrink-0" />
                  <span className="truncate">Importar Excel</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportAttendeesExcel}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 active:scale-95 rounded-xl shadow-xs transition-all cursor-pointer min-h-[38px]"
                  title="Baixar banco de dados completo de inscritos em formato Microsoft Excel (.xls)"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-100 shrink-0" />
                  <span className="truncate">Excel (.xls)</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportAttendeesPDF}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#028090] hover:bg-[#0396a8] active:scale-95 rounded-xl shadow-xs transition-all cursor-pointer min-h-[38px]"
                  title="Gerar Folha Oficial de Presença e Credenciamento em PDF"
                >
                  <Printer className="w-3.5 h-3.5 text-teal-100 shrink-0" />
                  <span className="truncate">Lista PDF</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportAttendeesCSV}
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-stone-700 bg-stone-100 hover:bg-stone-200 border border-stone-200 rounded-xl transition-colors cursor-pointer min-h-[38px]"
                  title="Exportar CSV padrão"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {batchImportReport && batchImportReport.totalAttempted > 0 && (
              <div
                className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                  batchImportReport.failed.length > 0
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="font-bold">
                    Resultado da importação transacional ({batchImportReport.totalAttempted} tentada(s)):{' '}
                    {batchImportReport.confirmedCreated.length} criada(s) no Firestore ·{' '}
                    {batchImportReport.confirmedExisting.length} já existente(s) íntegra(s) ·{' '}
                    {batchImportReport.failed.length} rejeitada(s) sem gravação
                  </div>
                  <button
                    type="button"
                    onClick={() => setBatchImportReport(null)}
                    className="self-start sm:self-auto px-2.5 py-1 text-[11px] font-semibold rounded bg-white/80 hover:bg-white border border-current/20 cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
                {batchImportReport.failed.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold">
                      As inscrições confirmadas permaneceram gravadas no Firestore; os itens abaixo falharam individualmente e não foram gravados:
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px] font-mono break-words">
                      {batchImportReport.failed.map((item) => (
                        <li key={`${item.id}-${item.code}`}>
                          {item.fullName} [{item.code}] ({item.email || 'sem e-mail'}): {item.error}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Quick Check-in Bar (1-Tap Status Filter Pills + Mobile-Safe Search + Collapsible Advanced Filters) */}
            <div className={`space-y-3 p-3 sm:p-4 rounded-xl border transition-colors ${theme.subCard}`}>
              {/* 1-Tap Check-in Status Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setFilterStatus('all')}
                  className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-1.5 min-h-[42px] ${
                    filterStatus === 'all'
                      ? 'bg-[#0a3641] text-white border-[#0a3641] shadow-xs'
                      : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  <span className="text-xs font-bold truncate">Todos</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-extrabold ${
                      filterStatus === 'all' ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-700'
                    }`}
                  >
                    {totalRegistrations}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFilterStatus('confirmada')}
                  className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-1.5 min-h-[42px] ${
                    filterStatus === 'confirmada'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                      : 'bg-amber-50/70 text-amber-900 border-amber-200 hover:bg-amber-100/70'
                  }`}
                >
                  <span className="text-xs font-bold truncate">Pendentes</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-extrabold ${
                      filterStatus === 'confirmada' ? 'bg-white/25 text-white' : 'bg-amber-200/80 text-amber-950'
                    }`}
                  >
                    {statusCounts.confirmada}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFilterStatus('presente')}
                  className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-1.5 min-h-[42px] ${
                    filterStatus === 'presente'
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                      : 'bg-emerald-50/70 text-emerald-900 border-emerald-200 hover:bg-emerald-100/70'
                  }`}
                >
                  <span className="text-xs font-bold truncate">Presentes</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-extrabold ${
                      filterStatus === 'presente' ? 'bg-white/25 text-white' : 'bg-emerald-200/80 text-emerald-950'
                    }`}
                  >
                    {statusCounts.presente}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFilterStatus('cancelada')}
                  className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-1.5 min-h-[42px] ${
                    filterStatus === 'cancelada'
                      ? 'bg-rose-700 text-white border-rose-700 shadow-xs'
                      : 'bg-rose-50/70 text-rose-900 border-rose-200 hover:bg-rose-100/70'
                  }`}
                >
                  <span className="text-xs font-bold truncate">Cancelados</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-extrabold ${
                      filterStatus === 'cancelada' ? 'bg-white/25 text-white' : 'bg-rose-200/80 text-rose-950'
                    }`}
                  >
                    {statusCounts.cancelada}
                  </span>
                </button>
              </div>

              {/* Main Unified Search Bar (16px on mobile to prevent iOS Safari zoom) + Advanced Filters Toggle */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${theme.textMuted}`} />
                  <input
                    type="search"
                    value={attendeeSearch}
                    onChange={(e) => setAttendeeSearch(e.target.value)}
                    placeholder="Buscar por nome, código CAR-SM, CPF ou e-mail..."
                    aria-label="Busca rápida por nome, e-mail de inscrição, CPF ou número de inscrição"
                    className={`w-full pl-10 pr-9 py-2.5 text-base sm:text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-[#0a3641] transition-colors min-h-[44px] ${theme.input}`}
                  />
                  {attendeeSearch && (
                    <button
                      type="button"
                      onClick={() => setAttendeeSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                      title="Limpar busca rápida"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedAttendeeFilters((prev) => !prev)}
                    className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold rounded-xl border transition-colors cursor-pointer min-h-[44px] ${
                      showAdvancedAttendeeFilters || activeAdvancedFilterCount > 0
                        ? 'bg-[#0a3641] text-white border-[#0a3641]'
                        : 'bg-white text-[#0a3641] border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    <Filter className="w-3.5 h-3.5 shrink-0" />
                    <span>Filtros</span>
                    {activeAdvancedFilterCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-[#ea7a38] text-white">
                        {activeAdvancedFilterCount}
                      </span>
                    )}
                    {showAdvancedAttendeeFilters ? (
                      <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>

                  {hasAnyAttendeeFilter && (
                    <button
                      type="button"
                      onClick={clearAllAttendeeFilters}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors cursor-pointer min-h-[44px]"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Limpar</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
                <span className="font-mono font-semibold">
                  Exibindo <strong>{filteredAttendees.length}</strong> de <strong>{totalRegistrations}</strong> participante(s)
                </span>
                <span className="text-stone-500">
                  Use o botão de <strong className="text-emerald-700">Check-in / Status</strong> para alternar entre Pendente, Presente ou Cancelada
                </span>
              </div>

              {/* Collapsible Advanced Filters */}
              {showAdvancedAttendeeFilters && (
                <div className="space-y-3 pt-3 border-t border-stone-200/80 animate-in fade-in">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">
                        Filtrar por Nome
                      </label>
                      <input
                        type="text"
                        value={attendeeNameFilter}
                        onChange={(e) => setAttendeeNameFilter(e.target.value)}
                        placeholder="Nome do participante..."
                        aria-label="Filtrar participante pelo nome"
                        className={`w-full px-3 py-2 text-base sm:text-xs rounded-lg border focus:outline-none focus:ring-1 ${theme.input}`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">
                        Filtrar por E-mail
                      </label>
                      <input
                        type="text"
                        value={attendeeEmailFilter}
                        onChange={(e) => setAttendeeEmailFilter(e.target.value)}
                        placeholder="E-mail de inscrição..."
                        aria-label="Filtrar participante pelo e-mail de inscrição"
                        className={`w-full px-3 py-2 text-base sm:text-xs rounded-lg border focus:outline-none focus:ring-1 ${theme.input}`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">
                        Número de Inscrição
                      </label>
                      <input
                        type="text"
                        value={attendeeCodeFilter}
                        onChange={(e) => setAttendeeCodeFilter(e.target.value)}
                        placeholder="Ex: CAR-SM-..."
                        aria-label="Filtrar participante pelo número de inscrição"
                        className={`w-full px-3 py-2 text-base sm:text-xs font-mono rounded-lg border focus:outline-none focus:ring-1 ${theme.input}`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <select
                      value={filterCity}
                      onChange={(e) => setFilterCity(e.target.value)}
                      className={`w-full px-3 py-2 text-base sm:text-xs rounded-lg border focus:outline-none focus:ring-1 ${theme.input}`}
                    >
                      <option value="all">Todos os Municípios</option>
                      {REGIONAL_CITIES.map((c) => (
                        <option key={c} value={c} className="bg-white text-stone-900">
                          {c}
                        </option>
                      ))}
                    </select>

                    <select
                      value={filterRole}
                      onChange={(e) => setFilterRole(e.target.value)}
                      className={`w-full px-3 py-2 text-base sm:text-xs rounded-lg border focus:outline-none focus:ring-1 ${theme.input}`}
                    >
                      <option value="all">Todas as Funções</option>
                      {PROFESSIONAL_ROLES.map((r) => (
                        <option key={r} value={r} className="bg-white text-stone-900">
                          {r}
                        </option>
                      ))}
                    </select>

                    <select
                      value={filterSusCareLevel}
                      onChange={(e) => setFilterSusCareLevel(e.target.value)}
                      className={`w-full px-3 py-2 text-base sm:text-xs rounded-lg border focus:outline-none focus:ring-1 ${theme.input}`}
                    >
                      <option value="all">Todos os Vínculos SUS</option>
                      {SUS_CARE_LEVEL_LIST.map((lvl) => (
                        <option key={lvl} value={lvl} className="bg-white text-stone-900">
                          {lvl.split('/')[0]}
                        </option>
                      ))}
                    </select>

                    <select
                      value={filterOrigin}
                      onChange={(e) => setFilterOrigin(e.target.value as any)}
                      className={`w-full px-3 py-2 text-base sm:text-xs rounded-lg border focus:outline-none focus:ring-1 ${theme.input}`}
                    >
                      <option value="all">Todas as Origens ({totalRegistrations})</option>
                      <option value="portal">Apenas Portal Oficial ({portalCount})</option>
                      <option value="google_forms">Apenas Google Forms ({googleFormsCount})</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {emailResendToast && (
              <div
                className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  emailResendToast.success
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <Mail className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="break-words">{emailResendToast.message}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {emailResendToast.mailtoHref && (
                    <a
                      href={emailResendToast.mailtoHref}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0a3641] text-white font-bold hover:bg-[#028090] transition-colors"
                    >
                      <Send className="w-3 h-3" />
                      <span>Abrir App de E-mail</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setEmailResendToast(null)}
                    className="px-2 py-1 text-[11px] font-bold rounded-md hover:bg-black/5 cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            )}

            {firebaseSyncState && !firebaseSyncState.isVerifiedAdmin && (
              <div className="p-4 rounded-xl border-2 border-amber-300 bg-amber-50 text-amber-950 space-y-3">
                <div className="flex items-start gap-2.5 text-xs">
                  <CloudOff className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-amber-950">
                      Conecte a conta Google oficial para fazer Check-in na nuvem
                    </div>
                    <p className="mt-0.5 leading-relaxed">
                      Os inscritos ficam protegidos na nuvem (Firebase). Conecte a conta oficial <strong className="font-mono break-all">farmaciademinas.marketing@gmail.com</strong> neste aparelho para liberar o check-in.
                    </p>
                  </div>
                </div>
                {onConnectFirebaseAdmin && (
                  <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onConnectFirebaseAdmin()}
                      className="px-4 py-2.5 text-xs font-extrabold text-white bg-[#0a3641] hover:bg-[#0f4b59] rounded-xl cursor-pointer transition-colors text-center"
                    >
                      Conectar com Google Agora
                    </button>
                    <button
                      type="button"
                      onClick={() => onConnectFirebaseAdmin({ preferRedirect: true })}
                      className="px-3.5 py-2.5 text-xs font-bold text-[#0a3641] bg-white hover:bg-amber-100 border border-amber-300 rounded-xl cursor-pointer transition-colors text-center"
                    >
                      Modo Celular (Redirecionar)
                    </button>
                  </div>
                )}
              </div>
            )}

            {statusUpdateFeedback && (
              <div
                role={statusUpdateFeedback.type === 'error' ? 'alert' : 'status'}
                className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                  statusUpdateFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <span className="break-words min-w-0">{statusUpdateFeedback.message}</span>
                <button
                  type="button"
                  onClick={() => setStatusUpdateFeedback(null)}
                  className="px-2 py-1 text-[11px] font-bold rounded hover:bg-black/5 cursor-pointer shrink-0"
                >
                  Fechar
                </button>
              </div>
            )}

            {/* Paginação superior — Inscritos */}
            {renderPaginationBar({
              currentPage: safeAttendeesPage,
              totalPages: totalAttendeePages,
              totalItems: filteredAttendees.length,
              pageSize: attendeesPerPage,
              itemLabel: 'participante(s)',
              onPageChange: setAttendeesPage,
              onPageSizeChange: setAttendeesPerPage,
              compact: true
            })}

            {/* Mobile (1 col) & Tablet (2 cols) Check-in Cards — Fast 1-Tap Touch Ergonomics */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:hidden gap-3">
              {filteredAttendees.length === 0 ? (
                <div className={`col-span-full p-8 text-center text-xs rounded-xl border ${theme.subCard} ${theme.textMuted}`}>
                  Nenhum participante encontrado com os filtros atuais.
                </div>
              ) : (
                paginatedAttendees.map((reg) => {
                  const isBusy = updatingStatusRegId === reg.id;
                  const canEdit = Boolean(firebaseSyncState?.isVerifiedAdmin) && !isBusy;
                  const isPresent = reg.status === 'presente';

                  return (
                    <div
                      key={reg.id}
                      className={`p-3.5 sm:p-4 rounded-2xl border bg-white shadow-2xs flex flex-col justify-between gap-3 min-w-0 transition-colors ${
                        isPresent
                          ? 'border-emerald-300 bg-emerald-50/20'
                          : reg.status === 'cancelada'
                            ? 'border-rose-200 bg-rose-50/15'
                            : 'border-stone-200'
                      }`}
                    >
                      {/* Card Top: Code, Status Pill, Name & Metadata */}
                      <div className="space-y-2 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="font-mono text-[11px] font-extrabold text-[#ea7a38] uppercase">
                              {reg.code}
                            </span>
                            {reg.origin === 'google_forms' ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                                <FileSpreadsheet className="w-2.5 h-2.5" />
                                Forms
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Portal
                              </span>
                            )}
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 border ${
                              isPresent
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : reg.status === 'cancelada'
                                  ? 'bg-rose-100 text-rose-800 border-rose-300'
                                  : 'bg-amber-100 text-amber-800 border-amber-300'
                            }`}
                          >
                            {isPresent ? 'Presente' : reg.status === 'cancelada' ? 'Cancelada' : 'Pendente'}
                          </span>
                        </div>

                        <div className="min-w-0">
                          <h4 className="text-sm sm:text-base font-extrabold text-[#0a3641] leading-snug break-words">
                            {reg.fullName}
                          </h4>
                          <div className="text-[11px] font-mono text-stone-500 mt-0.5">
                            CPF: {reg.cpf}
                            {reg.phone ? ` · ${reg.phone}` : ''}
                          </div>
                        </div>

                        {/* Compact Details Box */}
                        <div className="text-xs text-stone-700 bg-stone-50 p-2.5 rounded-xl border border-stone-200/70 space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-bold text-[#0a3641]">{reg.city}</span>
                            <span className="text-stone-400">·</span>
                            <span className="font-medium break-words">{reg.professionalRole}</span>
                          </div>
                          <div className="text-[11px] text-stone-600 break-words">
                            {reg.institution}
                            {reg.susCareLevel ? ` · ${reg.susCareLevel.split('/')[0].trim()}` : ''}
                          </div>
                          {reg.email ? (
                            <div
                              title={`E-mail cadastrado: ${reg.email}`}
                              className="flex items-center gap-1.5 text-[11px] text-teal-900 font-mono break-all pt-0.5"
                            >
                              <Mail className="w-3 h-3 text-teal-600 shrink-0" />
                              <span>{reg.email}</span>
                            </div>
                          ) : null}
                          {(reg.instagram || reg.linkedin || reg.otherSocial) && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-stone-200/70">
                              {reg.instagram && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-pink-700 bg-pink-50 px-1.5 py-0.5 rounded border border-pink-200">
                                  <Instagram className="w-2.5 h-2.5 shrink-0" />
                                  <span className="truncate max-w-[140px]">{reg.instagram}</span>
                                </span>
                              )}
                              {(reg.linkedin || reg.otherSocial) && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 break-all">
                                  <Globe className="w-2.5 h-2.5 shrink-0" />
                                  <span>{reg.linkedin || reg.otherSocial}</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* PRIMARY CHECK-IN ZONE (Botão único de Status & Check-in) */}
                      <div className="space-y-2 pt-2 border-t border-stone-100">
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 flex items-center">
                            {isBusy ? (
                              <Loader2
                                className={`w-4 h-4 animate-spin ${
                                  isPresent ? 'text-white' : reg.status === 'cancelada' ? 'text-rose-700' : 'text-amber-800'
                                }`}
                              />
                            ) : isPresent ? (
                              <CheckCircle2 className="w-4 h-4 text-white" />
                            ) : reg.status === 'cancelada' ? (
                              <Ban className="w-4 h-4 text-rose-700" />
                            ) : (
                              <UserCheck className="w-4 h-4 text-amber-800" />
                            )}
                          </span>

                          <select
                            value={reg.status}
                            disabled={!firebaseSyncState?.isVerifiedAdmin || updatingStatusRegId === reg.id}
                            onChange={(e) => {
                              const newStatus = e.target.value as 'confirmada' | 'presente' | 'cancelada';
                              handleStatusSelectChange(reg, newStatus);
                            }}
                            aria-label="Alterar status e check-in do participante"
                            title={
                              !firebaseSyncState?.isVerifiedAdmin
                                ? 'Conecte a conta Google oficial do gestor para registrar presença no Firestore.'
                                : 'Clique para selecionar: Pendente, Presente (Check-in) ou Cancelada'
                            }
                            className={`w-full appearance-none pl-9 pr-9 py-2.5 min-h-[44px] text-base sm:text-xs font-extrabold rounded-xl border shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#0a3641]/30 transition-colors disabled:opacity-55 disabled:cursor-not-allowed ${
                              canEdit ? 'cursor-pointer' : 'cursor-not-allowed'
                            } ${
                              isPresent
                                ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                                : reg.status === 'cancelada'
                                  ? 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
                                  : 'bg-amber-50 text-amber-950 border-amber-300 hover:bg-amber-100'
                            }`}
                          >
                            <option value="confirmada" className="bg-white text-stone-900">
                              {isBusy ? 'Salvando...' : 'Pendente (Aguardando Check-in)'}
                            </option>
                            <option value="presente" className="bg-white text-stone-900">
                              {isBusy ? 'Salvando...' : 'Presente (Check-in Confirmado)'}
                            </option>
                            <option value="cancelada" className="bg-white text-stone-900">
                              Cancelada
                            </option>
                          </select>

                          <ChevronDown
                            className={`pointer-events-none w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 ${
                              isPresent ? 'text-white/90' : reg.status === 'cancelada' ? 'text-rose-700' : 'text-amber-900'
                            }`}
                          />
                        </div>

                        {isPresent && reg.checkedInAt && (
                          <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-emerald-700 px-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span>
                              Check-in confirmado às{' '}
                              {new Date(reg.checkedInAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                          </div>
                        )}

                        {isPresent && (
                          <div className="space-y-2">
                            {/* Certificate Quick Row */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              {reg.certificateIssued ? (
                                <>
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 mr-auto">
                                    <Award className="w-3.5 h-3.5 shrink-0" />
                                    <span>Certificado Liberado</span>
                                  </span>
                                  {onPreviewCertificate && (
                                    <button
                                      type="button"
                                      onClick={() => onPreviewCertificate(reg)}
                                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-teal-50 hover:bg-teal-100 text-[#0a3641] border border-teal-200 cursor-pointer"
                                    >
                                      Ver PDF
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => copyCertificateDirectLink(reg)}
                                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                                  >
                                    Copiar Link
                                  </button>
                                </>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
                                  <Lock className="w-3.5 h-3.5 shrink-0" />
                                  <span>Aguardando liberação geral (aba Certificados)</span>
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Secondary Action Buttons — Clean Responsive 2x2 / 4-col Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                          {reg.phone ? (
                            <button
                              type="button"
                              onClick={() =>
                                setWhatsappComposerTarget({
                                  name: reg.fullName,
                                  phone: reg.phone,
                                  email: reg.email,
                                  code: reg.code,
                                  city: reg.city,
                                  registration: reg
                                })
                              }
                              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-800 cursor-pointer transition-colors"
                            >
                              <Smartphone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>WhatsApp</span>
                            </button>
                          ) : (
                            <div className="inline-flex items-center justify-center px-2 py-2 min-h-[38px] rounded-xl border border-stone-200 bg-stone-50 text-[11px] text-stone-400">
                              Sem Tel.
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => handleManagerResendConfirmationEmail(reg)}
                            disabled={resendingEmailRegId === reg.id}
                            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-bold text-[#0a3641] cursor-pointer disabled:opacity-60"
                          >
                            <Mail className={`w-3.5 h-3.5 text-[#028090] shrink-0 ${resendingEmailRegId === reg.id ? 'animate-pulse' : ''}`} />
                            <span>{resendingEmailRegId === reg.id ? '...' : 'E-mail'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedBadgeAttendee(reg)}
                            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-700 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#0a3641] shrink-0" />
                            <span>Crachá</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteAttendeeImmediate(reg)}
                            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            <span>Deletar</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop View (xl: >= 1280px): Compact 4-Column Table — ZERO Horizontal Scroll */}
            <div className="hidden xl:block rounded-xl border border-stone-200 overflow-hidden">
              <table className="w-full table-fixed text-left text-xs">
                <thead className={`border-b font-bold uppercase tracking-wider font-mono ${theme.tableHead}`}>
                  <tr>
                    <th className="py-3 px-3.5 w-[33%]">Participante &amp; Contato</th>
                    <th className="py-3 px-3.5 w-[24%]">Município &amp; Atuação SUS</th>
                    <th className="py-3 px-3.5 w-[26%]">Check-in &amp; Certificado</th>
                    <th className="py-3 px-3.5 w-[17%] text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredAttendees.length === 0 ? (
                    <tr>
                      <td colSpan={4} className={`py-8 text-center ${theme.textMuted}`}>
                        Nenhum participante encontrado com os filtros atuais.
                      </td>
                    </tr>
                  ) : (
                    paginatedAttendees.map((reg) => {
                      const isBusy = updatingStatusRegId === reg.id;
                      const canEdit = Boolean(firebaseSyncState?.isVerifiedAdmin) && !isBusy;
                      const isPresent = reg.status === 'presente';

                      return (
                        <tr
                          key={reg.id}
                          className={`hover:bg-stone-50 border-stone-100 text-stone-800 transition-colors align-top ${
                            isPresent ? 'bg-emerald-50/20' : ''
                          }`}
                        >
                          {/* Col 1: Participant, Code, CPF, Email & Socials */}
                          <td className="py-3 px-3.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                              <span className="font-mono text-[11px] font-extrabold text-[#ea7a38]">
                                {reg.code}
                              </span>
                              {reg.origin === 'google_forms' ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                                  <FileSpreadsheet className="w-2.5 h-2.5" />
                                  Google Forms
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  Portal SUS
                                </span>
                              )}
                            </div>
                            <div className="font-bold text-stone-900 text-[13px] leading-snug break-words">
                              {reg.fullName}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                              <span className={`text-[11px] font-mono ${theme.textMuted}`}>CPF: {reg.cpf}</span>
                              {reg.email ? (
                                <span
                                  className="inline-flex items-center gap-1 text-[10.5px] font-mono text-teal-900 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200/80 font-medium max-w-full truncate"
                                  title={`E-mail oficial de cadastro: ${reg.email}`}
                                >
                                  <Mail className="w-2.5 h-2.5 text-teal-600 shrink-0" />
                                  <span className="truncate">{reg.email}</span>
                                </span>
                              ) : (
                                <span className="text-[10px] text-stone-400 italic font-mono">(sem e-mail)</span>
                              )}
                            </div>
                            {(reg.instagram || reg.linkedin || reg.otherSocial) && (
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                {reg.instagram && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-medium text-pink-700 bg-pink-50 px-1.5 py-0.2 rounded border border-pink-200 max-w-[140px]">
                                    <Instagram className="w-2.5 h-2.5 shrink-0" />
                                    <span className="truncate">{reg.instagram}</span>
                                  </span>
                                )}
                                {(reg.linkedin || reg.otherSocial) && (
                                  <span
                                    title={reg.linkedin || reg.otherSocial}
                                    className="inline-flex items-center gap-0.5 text-[10px] font-medium text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200 max-w-[190px]"
                                  >
                                    <Globe className="w-2.5 h-2.5 shrink-0" />
                                    <span className="truncate">{reg.linkedin || reg.otherSocial}</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Col 2: City, Role, Institution & SUS Care Level */}
                          <td className="py-3 px-3.5 min-w-0">
                            <div className="font-bold text-[#0a3641]">{reg.city}</div>
                            <div className="font-medium text-stone-800 break-words leading-snug mt-0.5">
                              {reg.professionalRole}
                            </div>
                            <div className={`text-[11px] break-words leading-snug mt-0.5 ${theme.textMuted}`}>
                              {reg.institution}
                            </div>
                            <span className="inline-block mt-1.5 px-2 py-0.5 rounded text-[10px] font-bold bg-[#e2f0f2] text-[#0a3641] border border-[#028090]/20 max-w-full truncate">
                              {reg.susCareLevel ? reg.susCareLevel.split('/')[0] : 'Atenção Primária'}
                            </span>
                          </td>

                          {/* Col 3: Botão único de Check-in / Status + Controles de Certificado */}
                          <td className="py-3 px-3.5 min-w-0">
                            <div className="flex flex-col gap-1.5">
                              <div className="relative">
                                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 flex items-center">
                                  {isBusy ? (
                                    <Loader2
                                      className={`w-3.5 h-3.5 animate-spin ${
                                        isPresent ? 'text-white' : reg.status === 'cancelada' ? 'text-rose-700' : 'text-amber-800'
                                      }`}
                                    />
                                  ) : isPresent ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                                  ) : reg.status === 'cancelada' ? (
                                    <Ban className="w-3.5 h-3.5 text-rose-700" />
                                  ) : (
                                    <UserCheck className="w-3.5 h-3.5 text-amber-800" />
                                  )}
                                </span>

                                <select
                                  value={reg.status}
                                  disabled={!firebaseSyncState?.isVerifiedAdmin || updatingStatusRegId === reg.id}
                                  onChange={(e) => {
                                    const newStatus = e.target.value as 'confirmada' | 'presente' | 'cancelada';
                                    handleStatusSelectChange(reg, newStatus);
                                  }}
                                  aria-label="Editar status e presença do participante"
                                  title={
                                    !firebaseSyncState?.isVerifiedAdmin
                                      ? 'Conecte a conta Google oficial do gestor para registrar presença no Firestore.'
                                      : 'Alterar status e credenciamento no Firestore'
                                  }
                                  className={`w-full appearance-none pl-8 pr-8 py-2 text-xs font-extrabold rounded-lg border shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#0a3641]/30 transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                                    canEdit ? 'cursor-pointer' : 'cursor-not-allowed'
                                  } ${
                                    isPresent
                                      ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                                      : reg.status === 'cancelada'
                                        ? 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
                                        : 'bg-amber-50 text-amber-950 border-amber-300 hover:bg-amber-100'
                                  }`}
                                >
                                  <option value="confirmada" className="bg-white text-stone-900">
                                    {isBusy ? 'Salvando...' : 'Pendente (Aguardando Check-in)'}
                                  </option>
                                  <option value="presente" className="bg-white text-stone-900">
                                    {isBusy ? 'Salvando...' : 'Presente (Check-in Confirmado)'}
                                  </option>
                                  <option value="cancelada" className="bg-white text-stone-900">
                                    Cancelada
                                  </option>
                                </select>

                                <ChevronDown
                                  className={`pointer-events-none w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 ${
                                    isPresent ? 'text-white/90' : reg.status === 'cancelada' ? 'text-rose-700' : 'text-amber-900'
                                  }`}
                                />
                              </div>

                              {isPresent && reg.certificateIssued ? (
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                                    <Award className="w-3 h-3 shrink-0" />
                                    <span>Certificado OK</span>
                                  </span>
                                  {onPreviewCertificate && (
                                    <button
                                      type="button"
                                      onClick={() => onPreviewCertificate(reg)}
                                      className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 hover:bg-teal-100 text-[#0a3641] border border-teal-200 cursor-pointer"
                                    >
                                      Ver
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => copyCertificateDirectLink(reg)}
                                    title="Copiar link direto para o participante baixar o certificado"
                                    className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                                  >
                                    Link
                                  </button>
                                </div>
                              ) : isPresent ? (
                                <div className="text-[10px] font-bold text-amber-700 flex items-center gap-1">
                                  <Lock className="w-3 h-3 shrink-0" />
                                  <span>Aguardando liberação geral</span>
                                </div>
                              ) : (
                                <div className="text-[10px] font-bold text-rose-700 flex items-center gap-1">
                                  <Lock className="w-3 h-3 shrink-0" />
                                  <span>Certificado Bloqueado</span>
                                </div>
                              )}

                              {reg.checkedInAt && isPresent && (
                                <div className={`text-[10px] font-mono flex items-center gap-1 ${theme.textMuted}`}>
                                  <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                                  <span>
                                    Check-in:{' '}
                                    {new Date(reg.checkedInAt).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })}
                                  </span>
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Col 4: Compact 2x2 Action Grid — Never Overflows 1280px! */}
                          <td className="py-3 px-3.5 text-right">
                            <div className="grid grid-cols-2 gap-1.5">
                              {reg.phone ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setWhatsappComposerTarget({
                                      name: reg.fullName,
                                      phone: reg.phone,
                                      email: reg.email,
                                      code: reg.code,
                                      city: reg.city,
                                      registration: reg
                                    })
                                  }
                                  className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg cursor-pointer transition-colors text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200"
                                  title="Editar texto e escolher conta do WhatsApp"
                                >
                                  <Smartphone className="w-3 h-3 text-emerald-600 shrink-0" />
                                  <span>Whats</span>
                                </button>
                              ) : (
                                <span className="inline-flex items-center justify-center px-2 py-1.5 rounded-lg text-[10px] text-stone-400 bg-stone-50 border border-stone-200">
                                  —
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => handleManagerResendConfirmationEmail(reg)}
                                disabled={resendingEmailRegId === reg.id}
                                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg cursor-pointer transition-colors text-[11px] font-bold text-[#0a3641] bg-teal-50 hover:bg-teal-100 border border-teal-200 disabled:opacity-60"
                                title="Reenviar E-mail de Confirmação"
                              >
                                <Mail className={`w-3 h-3 text-[#028090] shrink-0 ${resendingEmailRegId === reg.id ? 'animate-pulse' : ''}`} />
                                <span>{resendingEmailRegId === reg.id ? '...' : 'E-mail'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setSelectedBadgeAttendee(reg)}
                                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg cursor-pointer transition-colors text-[11px] font-bold text-stone-700 hover:text-[#0a3641] bg-stone-100 hover:bg-stone-200 border border-stone-200"
                                title="Imprimir Crachá"
                              >
                                <Printer className="w-3 h-3 shrink-0" />
                                <span>Crachá</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeleteAttendeeImmediate(reg)}
                                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg cursor-pointer transition-colors text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200"
                                title="Deletar Participante imediatamente (libera vaga)"
                              >
                                <Trash2 className="w-3 h-3 shrink-0" />
                                <span>Deletar</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Paginação inferior — Inscritos */}
            {renderPaginationBar({
              currentPage: safeAttendeesPage,
              totalPages: totalAttendeePages,
              totalItems: filteredAttendees.length,
              pageSize: attendeesPerPage,
              itemLabel: 'participante(s)',
              onPageChange: setAttendeesPage,
              onPageSizeChange: setAttendeesPerPage
            })}

          </div>
          );
        })()}

        {/* TAB: PALESTRANTES E CORPO TÉCNICO EDITÁVEL */}
        {activeTab === 'speakers' && (() => {
          const filteredAdminSpeakers = speakers.filter((spk) => {
            const q = speakerSearch.trim().toLowerCase();
            const matchesGroup =
              speakerGroupFilter === 'todos' ||
              spk.sessionGroup === speakerGroupFilter ||
              (speakerGroupFilter === 'abertura' && spk.sessionLabel.toLowerCase().includes('abertura'));
            if (!matchesGroup) return false;
            if (!q) return true;
            return (
              spk.name.toLowerCase().includes(q) ||
              spk.role.toLowerCase().includes(q) ||
              spk.institution.toLowerCase().includes(q) ||
              spk.sessionLabel.toLowerCase().includes(q) ||
              spk.bio.toLowerCase().includes(q)
            );
          });

          const getSpeakerInitials = (name: string): string => {
            const clean = name.replace(/^(Dra?\.ª?|Dr\.|Enf\.|Psic\.)\s+/i, '').trim();
            const parts = clean.split(/\s+/).filter(Boolean);
            if (parts.length === 0) return 'SM';
            if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
            return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
          };

          const getGroupBadge = (group: SpeakerProfile['sessionGroup']) => {
            switch (group) {
              case 'mesa-1':
                return { label: 'Mesa 1 · RAPS', bg: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
              case 'mesa-2':
                return { label: 'Mesa 2 · Urgência & Hospital', bg: 'bg-amber-50 text-amber-800 border-amber-200' };
              case 'mesa-3':
                return { label: 'Mesa 3 · Justiça & Direitos', bg: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
              default:
                return { label: 'Mesa de Abertura', bg: 'bg-teal-50 text-teal-800 border-teal-200' };
            }
          };

          return (
            <div className="space-y-6">
              {/* Cloud Sync Status Banner */}
              {firebaseSyncState?.isVerifiedAdmin ? (
                <div className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/90 text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5">
                    <Cloud className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      <strong>Nuvem Firebase Conectada:</strong> qualquer edição de palestrante, bio, foto ou links é salva na nuvem e exibida instantaneamente para todos os participantes na página pública.
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px] shrink-0">
                    Sincronizado
                  </span>
                </div>
              ) : (
                <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50 text-amber-950 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <CloudOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block text-amber-900">Armazenamento Local Ativo (Para nuvem pública, conecte o Gestor)</strong>
                      <span className="text-amber-800/90">
                        Os palestrantes cadastrados ou editados ficam salvos neste navegador. Para que apareçam na nuvem para todos os usuários externos, entre com a conta oficial (<span className="font-mono">farmaciademinas.marketing@gmail.com</span>).
                      </span>
                    </div>
                  </div>
                  {onConnectFirebaseAdmin && (
                    <button
                      type="button"
                      onClick={() => onConnectFirebaseAdmin()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0a3641] hover:bg-[#0f4b59] rounded-xl shadow-xs cursor-pointer shrink-0"
                    >
                      <Cloud className="w-3.5 h-3.5 text-[#ea7a38]" />
                      <span>Conectar Firebase</span>
                    </button>
                  )}
                </div>
              )}

              {/* Notice Banner */}
              {speakerNotice && (
                <div className={`p-3.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 border animate-in fade-in ${
                  speakerNotice.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : speakerNotice.type === 'error'
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : speakerNotice.type === 'warning'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-blue-50 text-blue-800 border-blue-200'
                }`}>
                  <div className="flex items-center gap-2">
                    {speakerNotice.type === 'error' ? (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    )}
                    <span>{speakerNotice.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSpeakerNotice(null)}
                    className="p-1 hover:bg-black/5 rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Top Controls: Search, Filters & Action Buttons */}
              <div className={`p-4 sm:p-5 rounded-2xl border ${theme.card} space-y-4`}>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#0a3641] flex items-center gap-2">
                      <GraduationCap className="w-5 h-5 text-[#ea7a38]" />
                      <span>Gestão de Mesa de Abertura, Palestrantes & Mediadores</span>
                      <span className="text-xs font-normal text-stone-500">({speakers.length} cadastrados)</span>
                    </h2>
                    <p className="text-xs text-stone-600 mt-0.5">
                      Edite nomes, títulos, biografias, fotos e links sociais (Instagram, LinkedIn, Currículo Lattes) que aparecem na plataforma pública.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenAddSpeaker}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#ea7a38] hover:bg-[#d96522] rounded-xl shadow-xs cursor-pointer transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Novo Palestrante</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmResetSpeakers}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl border border-stone-200 cursor-pointer transition-all"
                      title="Restaura a lista oficial padrão de palestrantes do Simpósio"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-stone-500" />
                      <span>Restaurar Oficiais</span>
                    </button>
                  </div>
                </div>

                {/* Filter and Search Bar */}
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-2 border-t border-stone-100">
                  {/* Search Input */}
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Buscar por nome, especialidade, instituição ou tema..."
                      value={speakerSearch}
                      onChange={(e) => setSpeakerSearch(e.target.value)}
                      className={`w-full pl-9 pr-8 py-2 text-xs rounded-xl border ${theme.input} focus:outline-none`}
                    />
                    {speakerSearch && (
                      <button
                        type="button"
                        onClick={() => setSpeakerSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Group Filter Tabs */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'todos', label: 'Todos' },
                      { id: 'abertura', label: 'Mesa de Abertura' },
                      { id: 'mesa-1', label: 'Mesa 1 · RAPS' },
                      { id: 'mesa-2', label: 'Mesa 2 · Urgência' },
                      { id: 'mesa-3', label: 'Mesa 3 · Direitos' }
                    ].map((tab) => {
                      const isSelected = speakerGroupFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSpeakerGroupFilter(tab.id as 'todos' | SpeakerProfile['sessionGroup'])}
                          className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer border ${
                            isSelected
                              ? 'bg-[#0a3641] text-white border-[#0a3641]'
                              : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Speaker Cards Grid */}
              {filteredAdminSpeakers.length === 0 ? (
                <div className={`p-12 text-center rounded-2xl border ${theme.card}`}>
                  <GraduationCap className="w-12 h-12 text-stone-300 mx-auto mb-3" />
                  <h3 className="text-sm font-bold text-stone-800">Nenhum palestrante encontrado</h3>
                  <p className="text-xs text-stone-500 mt-1 max-w-md mx-auto">
                    Não encontramos nenhum palestrante correspondente à busca ou ao filtro selecionado. Tente alterar o filtro ou clique em "Novo Palestrante".
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenAddSpeaker}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#ea7a38] hover:bg-[#d96522] rounded-xl cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adicionar Palestrante</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredAdminSpeakers.map((spk) => {
                    const badge = getGroupBadge(spk.sessionGroup);
                    const hasInstagram = Boolean(spk.socials?.instagramUrl || spk.socials?.instagram);
                    const hasLinkedin = Boolean(spk.socials?.linkedinUrl || spk.socials?.linkedin);
                    const hasLattes = Boolean(spk.socials?.lattesUrl);

                    const resolvedPhotoUrl = spk.photoUrl ? normalizeGoogleDriveImageUrl(spk.photoUrl).url : '';
                    const photoErrorKey = `${spk.id}::${resolvedPhotoUrl}`;

                    return (
                      <div
                        key={spk.id}
                        className={`rounded-2xl border ${theme.card} p-4 sm:p-5 flex flex-col justify-between transition-all hover:shadow-md`}
                      >
                        <div>
                          {/* Card Top: Photo/Initials + Badges */}
                          <div className="flex items-start justify-between gap-3 mb-3">
                            <div className="flex items-center gap-3">
                              {resolvedPhotoUrl && !speakerCardImgErrors[photoErrorKey] ? (
                                <img
                                  key={photoErrorKey}
                                  src={resolvedPhotoUrl}
                                  alt={spk.name}
                                  referrerPolicy="no-referrer"
                                  loading="lazy"
                                  style={{ objectPosition: spk.photoPosition || 'center 18%' }}
                                  className="w-12 h-12 rounded-xl object-cover border border-stone-200 shadow-2xs shrink-0"
                                  onError={() =>
                                    setSpeakerCardImgErrors((prev) => ({ ...prev, [photoErrorKey]: true }))
                                  }
                                />
                              ) : (
                                <div
                                  className="fallback-initials flex w-12 h-12 rounded-xl bg-gradient-to-br from-[#0a3641] to-[#028090] text-white font-extrabold text-sm items-center justify-center shrink-0 shadow-2xs"
                                >
                                  {getSpeakerInitials(spk.name)}
                                </div>
                              )}

                              <div>
                                <h3 className="text-sm font-bold text-[#0a3641] leading-snug line-clamp-1">
                                  {spk.name}
                                </h3>
                                <p className="text-xs font-medium text-stone-600 line-clamp-1">
                                  {spk.role}
                                </p>
                                <p className="text-[11px] text-stone-500 line-clamp-1">
                                  {spk.institution}
                                </p>
                              </div>
                            </div>
                          </div>

                          {/* Session Info Badges */}
                          <div className="flex flex-wrap items-center gap-1.5 mb-3">
                            {spk.sessionGroup !== 'abertura' &&
                              spk.sessionLabel.toLowerCase().includes('abertura') && (
                                <span className="px-2 py-0.5 text-[10px] font-bold rounded-md border bg-teal-50 text-teal-800 border-teal-200">
                                  Mesa de Abertura
                                </span>
                              )}
                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${badge.bg}`}>
                              {badge.label}
                            </span>
                            <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-stone-100 text-stone-700 border border-stone-200">
                              {spk.sessionTime || 'Horário oficial'}
                            </span>
                          </div>

                          {/* Session Title */}
                          <div className="text-xs font-semibold text-stone-700 mb-2 line-clamp-1 bg-stone-50 px-2 py-1 rounded-md border border-stone-150">
                            {spk.sessionLabel}
                          </div>

                          {/* Bio Excerpt */}
                          <p className="text-xs text-stone-600 line-clamp-10 whitespace-pre-line leading-relaxed mb-3">
                            {spk.bio}
                          </p>

                          {/* Social & Institutional Links */}
                          <div className="pt-2.5 border-t border-stone-100 mb-3">
                            <div className="text-[10px] font-bold text-stone-400 uppercase tracking-wider mb-1.5">
                              Links e Perfis Oficiais
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {hasInstagram && (
                                <a
                                  href={spk.socials?.instagramUrl || `https://www.instagram.com/${(spk.socials?.instagram || '').replace(/^@/, '')}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-pink-700 bg-pink-50 hover:bg-pink-100 rounded-md border border-pink-200 transition-colors"
                                  title="Ver Instagram do palestrante"
                                >
                                  <Instagram className="w-3 h-3 text-pink-600" />
                                  <span>{spk.socials?.instagram || 'Instagram'}</span>
                                  <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                                </a>
                              )}
                              {hasLinkedin && (
                                <a
                                  href={spk.socials?.linkedinUrl || `https://www.linkedin.com/in/${(spk.socials?.linkedin || '').replace(/^@/, '')}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-md border border-sky-200 transition-colors"
                                  title="Ver LinkedIn do palestrante"
                                >
                                  <Linkedin className="w-3 h-3 text-sky-600" />
                                  <span>{spk.socials?.linkedin || 'LinkedIn'}</span>
                                  <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                                </a>
                              )}
                              {hasLattes && (
                                <a
                                  href={spk.socials?.lattesUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md border border-emerald-200 transition-colors"
                                  title="Acessar Currículo Lattes (CNPq)"
                                >
                                  <GraduationCap className="w-3 h-3 text-emerald-600" />
                                  <span>Lattes CNPq</span>
                                  <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                                </a>
                              )}
                              {!hasInstagram && !hasLinkedin && !hasLattes && (
                                <span className="text-[11px] text-stone-400 italic">
                                  Nenhum link externo cadastrado
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Card Footer Actions */}
                        <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEditSpeaker(spk)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0a3641] bg-teal-50 hover:bg-teal-100 rounded-lg border border-teal-200 cursor-pointer transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#028090]" />
                            <span>Editar Palestrante</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSpeakerToDelete(spk)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 cursor-pointer transition-colors"
                            title="Remover palestrante"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Excluir</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Modal: Adicionar ou Editar Palestrante */}
              {isSpeakerModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
                  <div className={`relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden my-6 animate-in zoom-in-95 duration-150`}>
                    {/* Modal Header */}
                    <div className="bg-[#0a3641] text-white px-5 py-4 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <GraduationCap className="w-5 h-5 text-[#ea7a38]" />
                        <h3 className="text-base font-bold">
                          {editingSpeaker ? `Editar Perfil: ${editingSpeaker.name}` : 'Cadastrar Novo Integrante / Palestrante'}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsSpeakerModalOpen(false)}
                        className="p-1 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition-colors cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Modal Form */}
                    <form onSubmit={handleSaveSpeakerSubmit} className="p-5 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                      {speakerNotice && (speakerNotice.type === 'error' || speakerNotice.type === 'warning') && (
                        <div className={`p-3 rounded-xl border text-xs font-medium flex items-start justify-between gap-2 ${
                          speakerNotice.type === 'error'
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}>
                          <div className="flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{speakerNotice.text}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSpeakerNotice(null)}
                            className="p-0.5 rounded hover:bg-black/5 cursor-pointer shrink-0"
                            aria-label="Fechar aviso"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                        {/* Nome Completo */}
                        <div>
                          <label className="block text-xs font-bold text-stone-700 mb-1">
                            Nome Completo *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="Ex: Dra. Raquel Martins Pinheiro"
                            value={speakerFormData.name}
                            onChange={(e) => setSpeakerFormData({ ...speakerFormData, name: e.target.value })}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#0a3641]"
                          />
                        </div>

                        {/* Cargo / Especialidade */}
                        <div>
                          <label className="block text-xs font-bold text-stone-700 mb-1">
                            Cargo / Especialidade *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="Ex: Supervisora Clínico-Institucional"
                            value={speakerFormData.role}
                            onChange={(e) => setSpeakerFormData({ ...speakerFormData, role: e.target.value })}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#0a3641]"
                          />
                        </div>

                        {/* Instituição */}
                        <div>
                          <label className="block text-xs font-bold text-stone-700 mb-1">
                            Instituição / Vínculo
                          </label>
                          <input
                            type="text"
                            placeholder="Ex: Ministério da Saúde / Fiocruz · CAPS AD"
                            value={speakerFormData.institution}
                            onChange={(e) => setSpeakerFormData({ ...speakerFormData, institution: e.target.value })}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#0a3641]"
                          />
                        </div>

                        {/* Grupo da Mesa */}
                        <div>
                          <label className="block text-xs font-bold text-stone-700 mb-1">
                            Grupo da Mesa / Sessão *
                          </label>
                          <select
                            value={speakerFormData.sessionGroup}
                            onChange={(e) => {
                              const group = e.target.value as SpeakerProfile['sessionGroup'];
                              let defaultLabel = speakerFormData.sessionLabel;
                              if (group === 'abertura') defaultLabel = 'Mesa de Abertura';
                              if (group === 'mesa-1') defaultLabel = 'Mesa 1 · Rede de Atenção Psicossocial (RAPS) Microrregional';
                              if (group === 'mesa-2') defaultLabel = 'Mesa 2 · O Papel do Hospital Geral e da Urgência em Saúde Mental';
                              if (group === 'mesa-3') defaultLabel = 'Mesa 3 · Saúde Mental, Direitos Humanos e Intersetorialidade';
                              setSpeakerFormData({ ...speakerFormData, sessionGroup: group, sessionLabel: defaultLabel });
                            }}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#0a3641] bg-white cursor-pointer"
                          >
                            <option value="abertura">Mesa de Abertura</option>
                            <option value="mesa-1">Mesa 1 · RAPS e Atenção Básica</option>
                            <option value="mesa-2">Mesa 2 · Urgência e Hospital Geral</option>
                            <option value="mesa-3">Mesa 3 · Direitos Humanos e Justiça</option>
                          </select>
                        </div>

                        {/* Título da Mesa */}
                        <div>
                          <label className="block text-xs font-bold text-stone-700 mb-1">
                            Título da Apresentação / Mesa
                          </label>
                          <input
                            type="text"
                            placeholder="Ex: Mesa 1 · Fortalecimento da RAPS Microrregional"
                            value={speakerFormData.sessionLabel}
                            onChange={(e) => setSpeakerFormData({ ...speakerFormData, sessionLabel: e.target.value })}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#0a3641]"
                          />
                        </div>

                        {/* Horário */}
                        <div>
                          <label className="block text-xs font-bold text-stone-700 mb-1">
                            Horário da Apresentação
                          </label>
                          <input
                            type="text"
                            placeholder="Ex: 09h30 às 11h30"
                            value={speakerFormData.sessionTime}
                            onChange={(e) => setSpeakerFormData({ ...speakerFormData, sessionTime: e.target.value })}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#0a3641]"
                          />
                        </div>
                      </div>

                      {/* URL / Arquivo da Foto */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-bold text-stone-700">
                            Foto de Perfil (Opcional)
                          </label>
                          {speakerFormData.photoUrl && (
                            <button
                              type="button"
                              onClick={() => setSpeakerFormData({ ...speakerFormData, photoUrl: '' })}
                              className="text-[11px] text-rose-600 hover:text-rose-800 font-medium cursor-pointer"
                            >
                              Remover foto
                            </button>
                          )}
                        </div>

                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Cole o link da foto ou selecione o arquivo ao lado..."
                            value={speakerFormData.photoUrl}
                            onChange={(e) => {
                              const inputVal = e.target.value.trim();
                              const normalized = normalizeGoogleDriveImageUrl(inputVal);
                              setSpeakerFormData({
                                ...speakerFormData,
                                photoUrl: normalized.isDriveFile ? normalized.url : inputVal
                              });
                            }}
                            className="flex-1 px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#0a3641]"
                          />
                          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs font-semibold cursor-pointer transition-colors shrink-0 shadow-2xs" title="Carregar imagem do seu computador">
                            <Upload className="w-3.5 h-3.5 text-[#0a3641]" />
                            <span>Arquivo</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  if (file.size > 4 * 1024 * 1024) {
                                    alert('A foto selecionada excede o limite de 4MB. Por favor, escolha uma imagem menor.');
                                    return;
                                  }
                                  const reader = new FileReader();
                                  reader.onloadend = () => {
                                    setSpeakerFormData((prev) => ({ ...prev, photoUrl: reader.result as string }));
                                  };
                                  reader.readAsDataURL(file);
                                }
                              }}
                            />
                          </label>
                        </div>

                        {/* Alerta se colou link de pasta do Google Drive */}
                        {normalizeGoogleDriveImageUrl(speakerFormData.photoUrl).isDriveFolder && (
                          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-start gap-2 mt-2">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                              <strong>Link de pasta detectado:</strong> Você colou o link de uma <em>pasta</em> do Google Drive (<code className="text-[10px] bg-amber-100 px-1 py-0.5 rounded">/drive/folders/...</code>). Navegadores web não conseguem renderizar uma pasta como imagem.
                              <div className="mt-1">
                                <strong>Como resolver:</strong> Abra a foto dentro da pasta no Google Drive, clique com o botão direito &gt; <em>Compartilhar</em> (defina como &quot;Qualquer pessoa com o link&quot;) e cole o link do arquivo da foto (ou use o botão <strong>&quot;Arquivo&quot;</strong> acima para enviar a foto direto do seu computador).
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Confirmação e instrução quando link de arquivo do Google Drive foi convertido */}
                        {speakerFormData.photoUrl.includes('googleusercontent.com/d/') && (
                          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs space-y-1 mt-2">
                            <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Link do Google Drive convertido automaticamente para imagem direta.</span>
                            </div>
                            <div className="text-[11px] text-emerald-700">
                              <strong>Atenção:</strong> No Google Drive, o arquivo precisa estar com o Acesso Geral definido como <u>&quot;Qualquer pessoa com o link&quot;</u> (e não &quot;Restrito&quot;) para que os visitantes consigam visualizar a foto.
                            </div>
                          </div>
                        )}

                        <p className="text-[11px] text-stone-500 mt-1">
                          Cole o link direto da imagem (PNG, JPG) ou envie o arquivo do seu computador.
                        </p>

                        {/* Estúdio de Diagramação & Enquadramento da Moldura */}
                        {speakerFormData.photoUrl && (
                          <div className="mt-3 p-3 bg-stone-50 border border-stone-200 rounded-xl space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[#0a3641] flex items-center gap-1.5">
                                <span>Diagramação &amp; Enquadramento na Moldura</span>
                              </span>
                              <span className="text-[10px] text-stone-500 font-mono">
                                Posição: {speakerFormData.photoPosition || 'center 18%'}
                              </span>
                            </div>

                            {/* Dual Live Preview */}
                            <div className="flex items-center gap-4 bg-white p-3 rounded-xl border border-stone-200">
                              <div className="flex flex-col items-center gap-1">
                                <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-[#028090] shadow-sm bg-stone-100 shrink-0">
                                  <img
                                    key={`pub-${normalizeGoogleDriveImageUrl(speakerFormData.photoUrl).url}`}
                                    src={normalizeGoogleDriveImageUrl(speakerFormData.photoUrl).url}
                                    alt="Pré-visualização Vitrine Pública"
                                    referrerPolicy="no-referrer"
                                    style={{ objectPosition: speakerFormData.photoPosition || 'center 18%' }}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                      (e.currentTarget as HTMLElement).style.display = 'none';
                                    }}
                                  />
                                </div>
                                <span className="text-[10px] text-stone-500 font-medium">Vitrine Pública (80px)</span>
                              </div>

                              <div className="flex flex-col items-center gap-1">
                                <div className="w-12 h-12 rounded-xl overflow-hidden border border-stone-300 shadow-2xs bg-stone-100 shrink-0">
                                  <img
                                    key={`adm-${normalizeGoogleDriveImageUrl(speakerFormData.photoUrl).url}`}
                                    src={normalizeGoogleDriveImageUrl(speakerFormData.photoUrl).url}
                                    alt="Pré-visualização Tabela Gestor"
                                    referrerPolicy="no-referrer"
                                    style={{ objectPosition: speakerFormData.photoPosition || 'center 18%' }}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                      (e.currentTarget as HTMLElement).style.display = 'none';
                                    }}
                                  />
                                </div>
                                <span className="text-[10px] text-stone-500 font-medium">Miniatura (48px)</span>
                              </div>

                              <div className="flex-1 text-xs text-stone-600 space-y-1">
                                <p className="font-semibold text-[#0a3641] text-[11px]">
                                  Controle de Enquadramento &amp; Rosto
                                </p>
                                <p className="text-[11px] leading-relaxed text-stone-500">
                                  Garante que o rosto, queixo e cabelo fiquem sempre bem diagramados dentro da moldura, sem cortes indesejados.
                                </p>
                              </div>
                            </div>

                            {/* Predefinições Rápidas */}
                            <div>
                              <label className="block text-[11px] font-bold text-stone-600 mb-1.5">
                                Predefinições Rápidas:
                              </label>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSpeakerFormData((prev) => ({ ...prev, photoPosition: 'center 18%' }))}
                                  className={`px-2.5 py-1.5 text-xs rounded-lg font-medium border transition-all ${
                                    (speakerFormData.photoPosition === 'center 18%' || !speakerFormData.photoPosition)
                                      ? 'bg-[#0a3641] text-white border-[#0a3641] shadow-2xs'
                                      : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                                  }`}
                                >
                                  👤 Rosto (Recomendado)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSpeakerFormData((prev) => ({ ...prev, photoPosition: 'center top' }))}
                                  className={`px-2.5 py-1.5 text-xs rounded-lg font-medium border transition-all ${
                                    speakerFormData.photoPosition === 'center top'
                                      ? 'bg-[#0a3641] text-white border-[#0a3641] shadow-2xs'
                                      : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                                  }`}
                                >
                                  🔝 Topo
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSpeakerFormData((prev) => ({ ...prev, photoPosition: 'center center' }))}
                                  className={`px-2.5 py-1.5 text-xs rounded-lg font-medium border transition-all ${
                                    speakerFormData.photoPosition === 'center center'
                                      ? 'bg-[#0a3641] text-white border-[#0a3641] shadow-2xs'
                                      : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                                  }`}
                                >
                                  ⚖️ Centro
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSpeakerFormData((prev) => ({ ...prev, photoPosition: 'center 35%' }))}
                                  className={`px-2.5 py-1.5 text-xs rounded-lg font-medium border transition-all ${
                                    speakerFormData.photoPosition === 'center 35%'
                                      ? 'bg-[#0a3641] text-white border-[#0a3641] shadow-2xs'
                                      : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                                  }`}
                                >
                                  📐 Meio-Superior
                                </button>
                              </div>
                            </div>

                            {/* Slider de Ajuste Fino */}
                            <div>
                              <div className="flex items-center justify-between text-[11px] text-stone-600 mb-1">
                                <span className="font-semibold">Ajuste Fino Vertical do Enquadramento:</span>
                                <span className="font-mono text-stone-500">
                                  {speakerFormData.photoPosition?.includes('%')
                                    ? speakerFormData.photoPosition.replace('center ', '')
                                    : speakerFormData.photoPosition === 'center top'
                                    ? '0% (Topo)'
                                    : speakerFormData.photoPosition === 'center center'
                                    ? '50% (Centro)'
                                    : '18%'}
                                </span>
                              </div>
                              <input
                                type="range"
                                min="0"
                                max="100"
                                value={
                                  speakerFormData.photoPosition?.includes('%')
                                    ? parseInt(speakerFormData.photoPosition.replace(/[^0-9]/g, ''), 10) || 18
                                    : speakerFormData.photoPosition === 'center top'
                                    ? 0
                                    : speakerFormData.photoPosition === 'center center'
                                    ? 50
                                    : 18
                                }
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setSpeakerFormData((prev) => ({ ...prev, photoPosition: `center ${val}%` }));
                                }}
                                className="w-full accent-[#028090] cursor-pointer"
                              />
                              <div className="flex justify-between text-[10px] text-stone-400 mt-0.5">
                                <span>0% (Mais alto)</span>
                                <span className="text-emerald-700 font-semibold">18% (Ideal para retrato)</span>
                                <span>50% (Centro)</span>
                                <span>100% (Mais baixo)</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Biografia / Currículo */}
                      <div>
                        <label className="block text-xs font-bold text-stone-700 mb-1">
                          Resumo Biográfico / Minicurriculo *
                        </label>
                        <textarea
                          required
                          rows={10}
                          maxLength={1500}
                          placeholder="Descreva a trajetória técnica, formação acadêmica e contribuições na saúde mental (até 10 linhas)..."
                          value={speakerFormData.bio}
                          onChange={(e) => {
                            const limited = e.target.value.split('\n').slice(0, 10).join('\n');
                            setSpeakerFormData({ ...speakerFormData, bio: limited });
                          }}
                          className="w-full px-3 py-2 text-xs leading-relaxed rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#0a3641] resize-y"
                        />
                        <p className="mt-1 text-[10px] text-stone-500 text-right font-mono">
                          {speakerFormData.bio.split('\n').length}/10 linhas · {speakerFormData.bio.length}/1500 caracteres
                        </p>
                      </div>

                      {/* Redes Sociais e Links Oficiais */}
                      <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 space-y-3">
                        <div className="text-xs font-bold text-[#0a3641] flex items-center gap-1.5">
                          <Link2 className="w-4 h-4 text-[#ea7a38]" />
                          <span>Links e Redes Oficiais do Palestrante</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {/* Instagram */}
                          <div>
                            <label className="block text-[11px] font-semibold text-stone-600 mb-1 flex items-center gap-1">
                              <Instagram className="w-3.5 h-3.5 text-pink-600" />
                              <span>Instagram (@arroba ou Link)</span>
                            </label>
                            <input
                              type="text"
                              placeholder="@usuario ou https://instagram.com/..."
                              value={speakerFormData.instagramUrl}
                              onChange={(e) => setSpeakerFormData({ ...speakerFormData, instagramUrl: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 focus:outline-none bg-white"
                            />
                          </div>

                          {/* LinkedIn */}
                          <div>
                            <label className="block text-[11px] font-semibold text-stone-600 mb-1 flex items-center gap-1">
                              <Linkedin className="w-3.5 h-3.5 text-sky-600" />
                              <span>LinkedIn (@arroba ou Link)</span>
                            </label>
                            <input
                              type="text"
                              placeholder="https://linkedin.com/in/usuario"
                              value={speakerFormData.linkedinUrl}
                              onChange={(e) => setSpeakerFormData({ ...speakerFormData, linkedinUrl: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 focus:outline-none bg-white"
                            />
                          </div>

                          {/* Lattes */}
                          <div>
                            <label className="block text-[11px] font-semibold text-stone-600 mb-1 flex items-center gap-1">
                              <GraduationCap className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Currículo Lattes (CNPq)</span>
                            </label>
                            <input
                              type="text"
                              placeholder="http://lattes.cnpq.br/..."
                              value={speakerFormData.lattesUrl}
                              onChange={(e) => setSpeakerFormData({ ...speakerFormData, lattesUrl: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 focus:outline-none bg-white"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Modal Footer */}
                      <div className="pt-3 border-t border-stone-200 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIsSpeakerModalOpen(false)}
                          className="px-4 py-2 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-[#0a3641] hover:bg-[#0f4b59] rounded-xl shadow-xs cursor-pointer transition-all"
                        >
                          <Check className="w-4 h-4 text-[#ea7a38]" />
                          <span>{editingSpeaker ? 'Salvar Alterações' : 'Cadastrar Palestrante'}</span>
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Modal de Exclusão com Confirmação */}
              {speakerToDelete && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
                  <div className="bg-white rounded-2xl shadow-xl border border-stone-200 max-w-md w-full p-6 text-center animate-in zoom-in-95">
                    <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-3">
                      <Trash2 className="w-6 h-6" />
                    </div>
                    <h3 className="text-base font-bold text-stone-900 mb-1">
                      Excluir Palestrante?
                    </h3>
                    <p className="text-xs text-stone-600 mb-5">
                      Tem certeza de que deseja remover <strong>"{speakerToDelete.name}"</strong>? Ele deixará de aparecer na programação e no mural de palestrantes da plataforma.
                    </p>
                    <div className="flex items-center justify-center gap-3">
                      <button
                        type="button"
                        disabled={isSpeakerActionBusy}
                        onClick={() => setSpeakerToDelete(null)}
                        className="px-4 py-2 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl cursor-pointer disabled:opacity-50"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={isSpeakerActionBusy}
                        onClick={handleConfirmDeleteSpeaker}
                        className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer disabled:opacity-50"
                      >
                        {isSpeakerActionBusy ? 'Excluindo...' : 'Confirmar Exclusão'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* TAB: MATERIAIS DE APOIO & PDFS */}
        {activeTab === 'materials' && (
          <div className="space-y-6">
            
            {/* Cloud Sync Status Banner for Materials */}
            {firebaseSyncState?.isVerifiedAdmin ? (
              <div className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/90 text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <Cloud className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <strong>Armazenamento em Nuvem Ativo:</strong> todos os PDFs enviados são salvos no Firebase e ficam visíveis automaticamente em outros celulares, computadores e no link compartilhado.
                  </span>
                </div>
                {materials.some((m) => m.pendingCloudSync) && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px] shrink-0">
                    Sincronizando pendentes...
                  </span>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50 text-amber-950 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <CloudOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block text-amber-900">Conecte a conta Google do gestor para publicar PDFs em todos os dispositivos</strong>
                    <span className="text-amber-800/90">
                      Sem conexão oficial (<span className="font-mono">farmaciademinas.marketing@gmail.com</span>), PDFs enviados ficam apenas neste navegador e não aparecem no link compartilhado nem em outros aparelhos.
                    </span>
                  </div>
                </div>
                {onConnectFirebaseAdmin && (
                  <button
                    type="button"
                    onClick={() => onConnectFirebaseAdmin()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0a3641] hover:bg-[#0f4b59] rounded-xl shadow-xs cursor-pointer shrink-0"
                  >
                    <Cloud className="w-3.5 h-3.5 text-[#ea7a38]" />
                    <span>Conectar Google Agora</span>
                  </button>
                )}
              </div>
            )}

            {/* Notice Toast */}
            {materialNotice && (
              <div className={`p-4 rounded-2xl flex items-center gap-3 text-xs font-medium animate-fade-in ${
                materialNotice.type === 'warning'
                  ? 'bg-amber-50 border border-amber-300 text-amber-900'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-900'
              }`}>
                {materialNotice.type === 'warning' ? (
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                )}
                <span>{materialNotice.text}</span>
              </div>
            )}

            {/* Top Bar */}
            <div className={`rounded-2xl border p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${theme.card}`}>
              <div>
                <div className="text-xs font-bold text-[#ea7a38] uppercase tracking-wider mb-1 font-mono flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#ea7a38]" />
                  <span>Repositório Técnico · Microrregião de Carangola</span>
                </div>
                <h3 className={`text-xl font-bold ${theme.textHeading}`}>
                  Gerenciamento de Materiais de Apoio & PDFs
                </h3>
                <p className={`text-xs mt-0.5 ${theme.textMuted}`}>
                  Adicione e organize fluxogramas, legislações e cadernos em PDF (até 15 MB por arquivo). Os arquivos são salvos na nuvem e exibidos imediatamente no portal público.
                </p>
              </div>

              <button
                onClick={() => {
                  setMaterialError(null);
                  setIsAddMaterialModalOpen(true);
                }}
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-4.5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#d96522] to-[#ea7a38] hover:brightness-105 active:scale-95 rounded-xl shadow-sm transition-all cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 text-white" />
                <span>Adicionar Novo Documento PDF</span>
              </button>
            </div>

            {/* Filters Row */}
            <div className={`grid grid-cols-1 sm:grid-cols-12 gap-3 p-3.5 rounded-xl border transition-colors ${theme.subCard}`}>
              <div className="sm:col-span-8 relative">
                <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${theme.textMuted}`} />
                <input
                  type="text"
                  value={materialSearch}
                  onChange={(e) => setMaterialSearch(e.target.value)}
                  placeholder="Buscar documento por título, conteúdo ou órgão expedidor..."
                  className={`w-full pl-9 pr-3 py-1.5 text-xs rounded-md border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                />
              </div>

              <div className="sm:col-span-4">
                <select
                  value={materialCategoryFilter}
                  onChange={(e) => setMaterialCategoryFilter(e.target.value)}
                  className={`w-full px-3 py-1.5 text-xs rounded-md border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                >
                  <option value="all">Todas as Categorias</option>
                  <option value="Fluxograma">Fluxogramas</option>
                  <option value="Apostila">Apostilas</option>
                  <option value="Legislação">Legislações & Portarias</option>
                  <option value="Apresentação">Apresentações & Slides</option>
                  <option value="Cartilha">Cartilhas Informativas</option>
                </select>
              </div>
            </div>

            {/* Grid of Materials */}
            {filteredMaterials.length === 0 ? (
              <div className={`p-12 text-center rounded-2xl border space-y-3 ${theme.card}`}>
                <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                  <FileText className="w-6 h-6" />
                </div>
                <h4 className={`text-sm font-bold ${theme.textHeading}`}>Nenhum material encontrado</h4>
                <p className={`text-xs max-w-md mx-auto ${theme.textMuted}`}>
                  Nenhum documento corresponde aos termos pesquisados. Você pode adicionar um novo PDF agora mesmo.
                </p>
                <button
                  onClick={() => {
                    setMaterialError(null);
                    setIsAddMaterialModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0a3641] hover:bg-[#0f4b59] rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Cadastrar PDF</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredMaterials.map((mat) => {
                  const isDownloadingMat = downloadingMaterialId === mat.id;
                  return (
                    <div
                      key={mat.id}
                      className={`p-5 rounded-2xl border transition-all flex flex-col justify-between space-y-4 ${theme.card}`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/15 text-rose-600 border border-rose-500/30 uppercase">
                              {mat.format || 'PDF'}
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              mat.category === 'Fluxograma'
                                ? 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/30'
                                : mat.category === 'Legislação'
                                ? 'bg-blue-500/15 text-blue-700 border border-blue-500/30'
                                : 'bg-amber-500/15 text-amber-700 border border-amber-500/30'
                            }`}>
                              {mat.category}
                            </span>
                            {mat.pendingCloudSync ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                <CloudOff className="w-3 h-3" />
                                Local
                              </span>
                            ) : (mat.fileUrl?.startsWith('firestore-chunked://') || mat.fileUrl?.startsWith('/assets/') || mat.fileUrl?.startsWith('http')) ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <Cloud className="w-3 h-3" />
                                Publicado
                              </span>
                            ) : null}
                          </div>

                          <span className={`text-[11px] font-mono shrink-0 ${theme.textMuted}`}>
                            {mat.size || '1.5 MB'} · {mat.pages} págs
                          </span>
                        </div>

                        <div>
                          <h4 className={`text-sm font-bold leading-snug ${theme.textHeading}`}>
                            {mat.title}
                          </h4>
                          <div className={`text-[11px] font-medium mt-1 text-[#0a3641]`}>
                            {mat.author}
                          </div>
                        </div>

                        <p className={`text-xs line-clamp-2 leading-relaxed ${theme.textMuted}`}>
                          {mat.description}
                        </p>
                      </div>

                      <div className="pt-3 border-t flex items-center justify-between gap-2 border-stone-100">
                        <div className={`text-[11px] font-mono ${theme.textMuted}`}>
                          <span>{mat.downloadsCount} downloads</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleTestDownloadMaterial(mat)}
                            disabled={isDownloadingMat}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer bg-stone-100 border-stone-200 text-stone-700 hover:bg-stone-200 disabled:opacity-60"
                            title="Baixar ou testar este documento PDF"
                          >
                            {isDownloadingMat ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#ea7a38]" />
                            ) : (
                              <Download className="w-3.5 h-3.5 text-[#ea7a38]" />
                            )}
                            <span>{isDownloadingMat ? 'Baixando...' : 'Baixar PDF'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteMaterialItem(mat);
                            }}
                            className="p-1.5 rounded-lg border transition-colors cursor-pointer border-rose-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300"
                            title="Excluir este documento"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

          </div>
        )}

        {/* TAB: MURAL & MODERAÇÃO DE POSTS */}
        {activeTab === 'posts' && (
          <div className="space-y-6">
            
            {/* Top Bar */}
            <div className={`rounded-2xl border p-6 space-y-4 transition-colors ${theme.card}`}>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold text-[#ea7a38] uppercase tracking-wider mb-1 font-mono flex items-center gap-1.5">
                    <MessageCircle className="w-4 h-4 text-[#ea7a38]" />
                    <span>Moderação Comunitária · SUS Carangola</span>
                  </div>
                  <h3 className={`text-xl font-bold ${theme.textHeading}`}>
                    Gerenciamento e Moderação de Postagens do Mural
                  </h3>
                  <p className={`text-xs mt-0.5 ${theme.textMuted}`}>
                    Postagens públicas entram como pendentes. Aprove, fixe, rejeite ou exclua com confirmação direta no Firestore.
                  </p>
                </div>

                <div className="flex items-center gap-2 w-full md:w-auto">
                  <div className="relative w-full md:w-72">
                    <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${theme.textMuted}`} />
                    <input
                      type="text"
                      value={postSearch}
                      onChange={(e) => setPostSearch(e.target.value)}
                      placeholder="Buscar postagem por autor, cidade ou texto..."
                      className={`pl-9 pr-3 py-2 text-xs rounded-xl border focus:outline-none focus:ring-1 transition-colors w-full ${theme.input}`}
                    />
                  </div>
                </div>
              </div>

              {/* Status Filter Pills */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100">
                {[
                  { id: 'all' as const, label: `Todas (${socialPosts.length})` },
                  { id: 'pending' as const, label: `Pendentes (${pendingPostsCount})` },
                  { id: 'approved' as const, label: `Aprovadas (${approvedPostsCount})` },
                  { id: 'rejected' as const, label: `Rejeitadas (${rejectedPostsCount})` }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPostStatusFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      postStatusFilter === opt.id
                        ? 'bg-[#0a3641] text-white border-[#0a3641]'
                        : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Post Moderation / Delete Feedback Notice */}
            {postActionFeedback && (
              <div
                role={postActionFeedback.type === 'error' ? 'alert' : 'status'}
                className={`p-4 border rounded-2xl flex items-center justify-between gap-3 text-xs font-medium animate-fade-in ${
                  postActionFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {postActionFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                  )}
                  <span>{postActionFeedback.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPostActionFeedback(null)}
                  className="p-1 rounded hover:bg-black/5 cursor-pointer shrink-0"
                  aria-label="Fechar aviso"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Posts Grid & Management List */}
            {filteredPosts.length === 0 ? (
              <div className={`p-12 text-center rounded-2xl border ${theme.card} space-y-2`}>
                <MessageCircle className="w-8 h-8 text-stone-400 mx-auto" />
                <h4 className={`text-sm font-bold ${theme.textHeading}`}>Nenhuma postagem encontrada</h4>
                <p className={`text-xs ${theme.textMuted}`}>Tente alterar os filtros de status ou os termos de busca.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredPosts.map((post) => {
                  const postStatus = post.status || 'pending';
                  const isBusy = busyPostId === post.id;
                  return (
                  <div
                    key={post.id}
                    className={`rounded-2xl border p-5 flex flex-col justify-between space-y-4 transition-all hover:shadow-md ${theme.card}`}
                  >
                    <div className="space-y-3">
                      {/* Status & Pin Badges */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            postStatus === 'approved'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : postStatus === 'rejected'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {postStatus === 'approved'
                            ? 'Aprovada (Pública)'
                            : postStatus === 'rejected'
                            ? 'Rejeitada (Oculta)'
                            : 'Pendente de Aprovação'}
                        </span>
                        {post.pinned && postStatus === 'approved' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                            <Pin className="w-2.5 h-2.5" />
                            <span>Fixada</span>
                          </span>
                        )}
                      </div>

                      {/* Author Header */}
                      <div className="flex items-start justify-between gap-2 border-b pb-3 border-stone-200/50">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0a3641] to-[#028090] text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                            {post.authorName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className={`text-xs font-bold leading-tight ${isDarkMode ? 'text-stone-100' : 'text-stone-900'}`}>
                              {post.authorName}
                            </div>
                            <div className={`text-[11px] leading-tight mt-0.5 ${theme.textMuted}`}>
                              {post.authorRole} · <span className="text-[#ea7a38] font-medium">{post.city}</span>
                            </div>
                          </div>
                        </div>

                        <span className={`text-[10px] font-mono shrink-0 ${theme.textMuted}`}>
                          {post.timestamp
                            ? `${new Date(post.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })} às ${new Date(post.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                            : post.createdAt}
                        </span>
                      </div>

                      {/* Content */}
                      <p className={`text-xs leading-relaxed ${isDarkMode ? 'text-stone-200' : 'text-stone-700'}`}>
                        "{post.content}"
                      </p>

                      {/* Attached Photo */}
                      {post.imageUrl && (
                        <div className="relative rounded-xl overflow-hidden border border-stone-200/80 dark:border-stone-700/60 bg-stone-100 dark:bg-stone-800/60 max-h-36 flex items-center justify-center p-1 group">
                          <img
                            src={post.imageUrl}
                            alt="Foto anexada pelo participante"
                            className="w-full max-h-36 object-contain object-center group-hover:scale-102 transition-transform duration-300"
                          />
                          <div className="absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-bold bg-black/60 text-white backdrop-blur-xs flex items-center gap-1">
                            <ImageIcon className="w-3 h-3" />
                            <span>Foto</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Footer Actions */}
                    <div className={`pt-3 border-t space-y-2.5 ${
                      isDarkMode ? 'border-[#133540]' : 'border-stone-200/70'
                    }`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs text-rose-500 font-semibold font-mono">
                          <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                          <span>{post.likes} {post.likes === 1 ? 'curtida' : 'curtidas'}</span>
                        </div>
                        {isBusy && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Salvando...</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {postStatus !== 'approved' && onModeratePost && (
                          <button
                            type="button"
                            disabled={Boolean(busyPostId)}
                            onClick={() => handleModeratePostAction(post, 'approved', false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer transition-colors disabled:opacity-50"
                            title="Aprovar e exibir no mural público"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Aprovar</span>
                          </button>
                        )}

                        {postStatus === 'approved' && onModeratePost && (
                          <button
                            type="button"
                            disabled={Boolean(busyPostId)}
                            onClick={() => handleModeratePostAction(post, 'approved', !post.pinned)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-lg border cursor-pointer transition-colors disabled:opacity-50 ${
                              post.pinned
                                ? 'text-amber-900 bg-amber-100 hover:bg-amber-200 border-amber-300'
                                : 'text-stone-700 bg-stone-50 hover:bg-stone-100 border-stone-200'
                            }`}
                            title={post.pinned ? 'Remover destaque do topo' : 'Fixar publicação no topo do mural'}
                          >
                            <Pin className="w-3.5 h-3.5" />
                            <span>{post.pinned ? 'Desafixar' : 'Fixar'}</span>
                          </button>
                        )}

                        {postStatus !== 'rejected' && onModeratePost && (
                          <button
                            type="button"
                            disabled={Boolean(busyPostId)}
                            onClick={() => handleModeratePostAction(post, 'rejected', false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer transition-colors disabled:opacity-50"
                            title="Rejeitar e ocultar do mural público"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Rejeitar</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={Boolean(busyPostId)}
                          onClick={() => handleDeletePostImmediate(post)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer transition-colors disabled:opacity-50"
                          title="Excluir definitivamente esta publicação do Firestore"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Excluir</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}

          </div>
        )}

        {/* TAB: CONFIRMAÇÃO DE INSCRIÇÃO & CONSENTIMENTOS */}
        {activeTab === 'notifications' && (
          <div className="space-y-6">

            {/* STATUS DO EMAIL DE CONFIRMAÇÃO */}
            <div className={`rounded-2xl border p-6 space-y-4 ${theme.card}`}>
              <div className={`flex items-center gap-3 border-b pb-4 ${isDarkMode ? 'border-[#133540]' : 'border-stone-200'}`}>
                <div className="w-9 h-9 rounded-xl bg-[#0a3641]/10 flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5 text-[#0a3641]" />
                </div>
                <div>
                  <h3 className={`text-base font-bold ${theme.textHeading}`}>E-mail de Confirmação de Inscrição</h3>
                  <p className={`text-xs mt-0.5 ${theme.textMuted}`}>Enviado automaticamente ao participante no momento da inscrição, com número de inscrito e informações do evento.</p>
                </div>
              </div>

              <div className={`rounded-xl border p-4 space-y-2 text-sm ${isDarkMode ? 'bg-emerald-950/30 border-emerald-700/40' : 'bg-emerald-50 border-emerald-200'}`}>
                <p className={`font-bold flex items-center gap-2 ${isDarkMode ? 'text-emerald-300' : 'text-emerald-800'}`}>
                  <span>📧</span> Configuração Oficial: Gmail SMTP (Conta farmaciademinas.marketing@gmail.com)
                </p>
                <ol className={`list-decimal list-inside space-y-1.5 text-xs leading-relaxed ${isDarkMode ? 'text-emerald-200/90' : 'text-emerald-900/90'}`}>
                  <li>Acesse sua Conta Google em <strong>myaccount.google.com/security</strong> e confirme que a <strong>Verificação em 2 etapas</strong> está ativa.</li>
                  <li>Acesse o link direto: <strong>myaccount.google.com/apppasswords</strong></li>
                  <li>Em "Nome do app", digite <strong>Simpósio SUS</strong> e clique em <strong>Criar</strong>.</li>
                  <li>Copie a <strong>Senha de App</strong> de 16 caracteres gerada pelo Google (ex: <code className="font-mono bg-white/70 px-1 rounded">abcd efgh ijkl mnop</code>).</li>
                  <li>No arquivo <code className="font-mono bg-white/70 px-1 rounded">.env</code> (e nas Variáveis de Ambiente da Vercel para produção), configure:
                    <div className="mt-1 p-2 rounded bg-white/90 border border-emerald-300 font-mono text-[11px] text-stone-800 space-y-0.5">
                      <div>SMTP_HOST=smtp.gmail.com</div>
                      <div>SMTP_PORT=465</div>
                      <div>SMTP_USER=farmaciademinas.marketing@gmail.com</div>
                      <div>SMTP_PASS=sua_senha_de_app_16_caracteres</div>
                    </div>
                  </li>
                  <li>Pronto! O servidor enviará os e-mails oficiais de confirmação diretamente pelo seu endereço Gmail, sem necessitar de domínio próprio.</li>
                </ol>
              </div>

              {/* Conteúdo do email */}
              <div className={`rounded-xl border p-4 space-y-1.5 text-xs ${isDarkMode ? 'bg-[#071a21] border-[#133540]' : 'bg-stone-50 border-stone-200'}`}>
                <p className={`font-bold uppercase tracking-wide font-mono ${theme.textMuted}`}>O e-mail de confirmação inclui:</p>
                <ul className={`space-y-1 ${theme.textMuted}`}>
                  <li>✅ Nome completo do participante</li>
                  <li>✅ Número de inscrito (usado também para retirar o certificado)</li>
                  <li>✅ CPF (consta no comprovante e na gestão interna; a retirada pública do certificado utiliza o Nº de Participante)</li>
                  <li>✅ Data, horário e local do evento</li>
                  <li>✅ Programação completa</li>
                  <li>✅ Instruções para retirada do certificado</li>
                </ul>
              </div>
            </div>

            {/* CRIAR NOVO ALERTA / LEMBRETE PARA O TOPO DO PORTAL */}
            <div className={`rounded-2xl border p-6 space-y-4 ${theme.card}`}>
              <div className="flex items-center gap-3 border-b pb-4">
                <div className="w-9 h-9 rounded-xl bg-[#ea7a38]/10 flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5 text-[#ea7a38]" />
                </div>
                <div>
                  <h3 className={`text-base font-bold ${theme.textHeading}`}>Criar Novo Alerta / Lembrete para o Portal</h3>
                  <p className={`text-xs mt-0.5 ${theme.textMuted}`}>Escreva comunicados, avisos e lembretes que serão exibidos na barra superior do webapp para todos os visitantes.</p>
                </div>
              </div>

              <form onSubmit={handleTriggerNotification} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2 space-y-1">
                    <label className={`text-xs font-bold ${theme.textHeading}`}>Título do Alerta / Aviso</label>
                    <input
                      type="text"
                      value={notifTitle}
                      onChange={(e) => setNotifTitle(e.target.value)}
                      placeholder="Ex: Atenção ao Credenciamento, Caderno Disponível, etc."
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#ea7a38] ${theme.subCard}`}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={`text-xs font-bold ${theme.textHeading}`}>Categoria</label>
                    <select
                      value={notifCategory}
                      onChange={(e) => setNotifCategory(e.target.value as any)}
                      className={`w-full px-3 py-2.5 rounded-xl border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#ea7a38] ${theme.subCard}`}
                    >
                      <option value="lembrete">Lembrete</option>
                      <option value="aviso">Aviso Geral</option>
                      <option value="material">Material de Apoio</option>
                      <option value="certificado">Certificado</option>
                      <option value="urgente">Urgente</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className={`text-xs font-bold ${theme.textHeading}`}>Mensagem do Alerta</label>
                  <textarea
                    value={notifBody}
                    onChange={(e) => setNotifBody(e.target.value)}
                    rows={2}
                    placeholder="Digite a mensagem que os participantes e visitantes verão na barra de notificações..."
                    className={`w-full px-3.5 py-2 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-[#ea7a38] ${theme.subCard}`}
                    required
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <div className="text-xs text-stone-500">
                    O alerta aparece imediatamente no topo do portal para todos os usuários.
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#ea7a38] hover:bg-[#d96522] text-white text-xs font-bold shadow-md cursor-pointer transition-all active:scale-95"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Publicar Alerta no Portal</span>
                  </button>
                </div>
              </form>
            </div>

            {/* LISTA DE ALERTAS ATIVOS NO PORTAL COM BOTÃO DE EXCLUIR IMEDIATAMENTE */}
            <div className={`rounded-2xl border p-6 space-y-4 ${theme.card}`}>
              <div className="flex items-center justify-between border-b pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-rose-500/10 flex items-center justify-center shrink-0">
                    <Trash2 className="w-5 h-5 text-rose-600" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold ${theme.textHeading}`}>Alertas Ativos no Portal ({notifications.length})</h3>
                    <p className={`text-xs mt-0.5 ${theme.textMuted}`}>Qualquer alerta listado abaixo pode ser excluído imediatamente clicando no botão de lixeira.</p>
                  </div>
                </div>
              </div>

              {notifications.length === 0 ? (
                <div className={`p-6 text-center rounded-xl border border-dashed ${isDarkMode ? 'border-stone-700 text-stone-400' : 'border-stone-300 text-stone-500'} text-xs`}>
                  Nenhum alerta ativo no portal. Use o formulário acima para escrever novos alertas.
                </div>
              ) : (
                <div className="space-y-3">
                  {notifications.map((notif) => (
                    <div
                      key={notif.id}
                      className={`p-4 rounded-xl border flex items-start justify-between gap-4 transition-all ${
                        isDarkMode ? 'bg-[#0a2530] border-[#133540]' : 'bg-stone-50 border-stone-200'
                      }`}
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200">
                            {notif.category}
                          </span>
                          <span className="text-xs text-stone-400 font-mono">
                            {notif.sentAt ? new Date(notif.sentAt).toLocaleString('pt-BR') : 'Agora'}
                          </span>
                        </div>
                        <div className={`text-sm font-bold ${theme.textHeading}`}>{notif.title}</div>
                        <div className={`text-xs ${theme.textMuted}`}>{notif.body}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteNotification?.(notif.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer transition-colors shrink-0"
                        title="Excluir este alerta imediatamente da plataforma"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Deletar</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Fim da aba Notificações */}
          </div>
        )}
        {/* TAB 4: ASSINANTES DA NEWSLETTER & WHATSAPP (Alimentado pelo Formulário de Inscrição) */}
        {activeTab === 'subscribers' && (() => {
          const {
            activeSubscribers,
            cancelledSubscribers,
            whatsappSubscribers,
            emailSubscribers,
            registrationOriginSubscribers
          } = subscriberBuckets;

          const baseListForFilter =
            subscriberFilter === 'cancelled'
              ? cancelledSubscribers
              : subscriberFilter === 'whatsapp'
              ? whatsappSubscribers
              : subscriberFilter === 'email'
              ? emailSubscribers
              : activeSubscribers;

          const filteredSubList = baseListForFilter.filter((s) => {
            const matchesSearch =
              !subscriberSearch.trim() ||
              (s.name && s.name.toLowerCase().includes(subscriberSearch.toLowerCase())) ||
              s.email.toLowerCase().includes(subscriberSearch.toLowerCase()) ||
              (s.phone && s.phone.includes(subscriberSearch)) ||
              (s.city && s.city.toLowerCase().includes(subscriberSearch.toLowerCase()));

            return matchesSearch;
          });

          const totalSubscriberPages = Math.max(1, Math.ceil(filteredSubList.length / subscribersPerPage));
          const safeSubscribersPage = Math.min(subscribersPage, totalSubscriberPages);
          const subscriberStartIndex = (safeSubscribersPage - 1) * subscribersPerPage;
          const paginatedSubList = filteredSubList.slice(
            subscriberStartIndex,
            subscriberStartIndex + subscribersPerPage
          );

          const handleDeleteSubscriberClick = async (subId: string) => {
            if (!onDeleteSubscriber || deletingSubscriberId) return;
            setDeletingSubscriberId(subId);
            setSubscriberActionFeedback(null);
            try {
              await onDeleteSubscriber(subId);
              setSubscriberActionFeedback({
                success: true,
                message: 'Assinante cancelado (tombstone) com confirmação remota no Firestore.'
              });
              setTimeout(() => setSubscriberActionFeedback(null), 4000);
            } catch (err: unknown) {
              const detail = err instanceof Error ? err.message : 'Falha ao confirmar remoção no Firestore.';
              setSubscriberActionFeedback({
                success: false,
                message: `Não foi possível cancelar o assinante remotamente: ${detail}`
              });
            } finally {
              setDeletingSubscriberId(null);
            }
          };

          const handleCopyWhatsappBroadcast = () => {
            const phoneList = whatsappSubscribers.map((s) => s.phone).filter(Boolean).join('; ');
            navigator.clipboard.writeText(phoneList);
            setCopiedWhatsappList(true);
            setTimeout(() => setCopiedWhatsappList(false), 3000);
          };

          const handleCopyEmailBroadcast = () => {
            const emailList = emailSubscribers.map((s) => s.email).filter(Boolean).join(', ');
            navigator.clipboard.writeText(emailList);
            setCopiedEmailList(true);
            setTimeout(() => setCopiedEmailList(false), 3000);
          };

          const activeEmailList = Array.from(
            new Set(
              emailSubscribers
                .map((s) => (s.email || '').trim())
                .filter((e) => e.includes('@'))
            )
          );

          const emailBccBatches: string[][] = [];
          const BCC_BATCH_SIZE = 50;
          for (let i = 0; i < activeEmailList.length; i += BCC_BATCH_SIZE) {
            emailBccBatches.push(activeEmailList.slice(i, i + BCC_BATCH_SIZE));
          }

          const buildPersonalizedSubscriberMessage = (sub?: { name?: string; city?: string }) => {
            const raw = broadcastMessageDraft.trim();
            if (!raw) {
              const greetingName = sub?.name?.trim() ? sub.name.trim().split(/\s+/)[0] : 'Participante';
              return `Olá, ${greetingName}! Aqui é a equipe do ${config.editionTitle || '1º Simpósio de Saúde Mental'} ${config.regionTitle || 'da Microrregião de Carangola'} (SUS Carangola/MG).\n\n`;
            }
            return applyWhatsAppTemplateVariables(
              raw,
              {
                name: sub?.name?.trim() || 'Participante',
                city: sub?.city || 'Carangola'
              },
              config
            );
          };

          const buildGmailComposeUrl = (params: {
            to?: string;
            bcc?: string;
            subject: string;
            body: string;
          }) => {
            const q = new URLSearchParams();
            q.set('view', 'cm');
            q.set('fs', '1');
            if (params.to) q.set('to', params.to);
            if (params.bcc) q.set('bcc', params.bcc);
            q.set('su', params.subject);
            q.set('body', params.body);
            return `https://mail.google.com/mail/?${q.toString()}`;
          };

          const buildMailtoComposeUrl = (params: {
            to?: string;
            bcc?: string;
            subject: string;
            body: string;
          }) => {
            const targetTo = params.to ? encodeURIComponent(params.to) : '';
            const parts: string[] = [];
            if (params.bcc) parts.push(`bcc=${encodeURIComponent(params.bcc)}`);
            parts.push(`subject=${encodeURIComponent(params.subject)}`);
            parts.push(`body=${encodeURIComponent(params.body.slice(0, 1800))}`);
            return `mailto:${targetTo}?${parts.join('&')}`;
          };

          const handleCopyBroadcastText = async () => {
            const text = buildPersonalizedSubscriberMessage();
            try {
              await navigator.clipboard.writeText(text);
              setCopiedBroadcastMessage(true);
              setTimeout(() => setCopiedBroadcastMessage(false), 3000);
            } catch {
              // ignore clipboard errors
            }
          };

          return (
            <div className={`rounded-2xl border p-6 space-y-6 transition-colors ${theme.card}`}>
              
              {/* Header */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold text-[#ea7a38] uppercase tracking-wider mb-1 font-mono flex items-center gap-1.5">
                    <MessageCircle className="w-4 h-4 text-[#ea7a38]" />
                    <span>Comunicação Direta com os Profissionais da RAPS</span>
                  </div>
                  <h3 className={`text-lg font-bold ${theme.textHeading}`}>
                    Base de Assinantes de Newsletter & WhatsApp (Alimentada pela Inscrição)
                  </h3>
                  <p className={`text-xs ${theme.textMuted}`}>
                    Participantes que aceitaram receber novidades, avisos urgentes e informativos oficiais da RAPS microrregional.
                  </p>
                </div>

                {/* Quick Broadcast Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyWhatsappBroadcast}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer shadow-xs active:scale-95 ${
                      copiedWhatsappList
                        ? 'bg-emerald-700 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                    title="Copiar telefones com DDD formatados para colar na lista de transmissão do WhatsApp"
                  >
                    {copiedWhatsappList ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Telefones Copiados!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copiar Telefones WhatsApp</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyEmailBroadcast}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer shadow-xs active:scale-95 ${
                      copiedEmailList
                        ? 'bg-[#0f4b59] text-white'
                        : 'bg-[#0a3641] hover:bg-[#0f4b59] text-white'
                    }`}
                    title="Copiar e-mails de todos os contatos para colar no cliente de e-mail institucional"
                  >
                    {copiedEmailList ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>E-mails Copiados!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copiar E-mails</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={handleExportSubscribers}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl transition-all cursor-pointer shadow-2xs active:scale-95 border border-stone-200"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span>Exportar Excel</span>
                  </button>
                </div>
              </div>

              {subscriberActionFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold ${
                    subscriberActionFeedback.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {subscriberActionFeedback.message}
                </div>
              )}

              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className={`p-4 rounded-xl border ${theme.subCard}`}>
                  <div className="text-[11px] font-bold text-stone-500 uppercase tracking-wider font-mono">Total de Assinantes</div>
                  <div className={`text-2xl font-black mt-1 font-mono ${theme.textHeading}`}>{activeSubscribers.length}</div>
                  <div className="text-[11px] text-stone-400 mt-0.5">Contatos ativos</div>
                </div>

                <div className={`p-4 rounded-xl border ${theme.subCard}`}>
                  <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider font-mono flex items-center gap-1">
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp Ativo</span>
                  </div>
                  <div className="text-2xl font-black mt-1 font-mono text-emerald-600">{whatsappSubscribers.length}</div>
                  <div className="text-[11px] text-stone-400 mt-0.5">Aptos para lista de transmissão</div>
                </div>

                <div className={`p-4 rounded-xl border ${theme.subCard}`}>
                  <div className="text-[11px] font-bold text-blue-700 uppercase tracking-wider font-mono flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5" />
                    <span>E-mail / Boletim</span>
                  </div>
                  <div className="text-2xl font-black mt-1 font-mono text-blue-600">{emailSubscribers.length}</div>
                  <div className="text-[11px] text-stone-400 mt-0.5">Recebem comunicados e PDFs</div>
                </div>

                <div className={`p-4 rounded-xl border ${theme.subCard}`}>
                  <div className="text-[11px] font-bold text-[#ea7a38] uppercase tracking-wider font-mono flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Via Inscrição SUS</span>
                  </div>
                  <div className="text-2xl font-black mt-1 font-mono text-[#ea7a38]">{registrationOriginSubscribers.length}</div>
                  <div className="text-[11px] text-stone-400 mt-0.5">Alimentados pelo formulário</div>
                </div>
              </div>

              {/* Central de Mensagem Única (Escreva 1 vez — vale para WhatsApp & E-mail!) */}
              <div className="rounded-2xl border-2 border-[#0a3641]/20 bg-gradient-to-br from-emerald-50/40 via-white to-sky-50/50 p-4 sm:p-5 space-y-3.5 shadow-2xs">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border-b border-stone-200/80 pb-3">
                  <div>
                    <h4 className="text-sm sm:text-base font-extrabold text-[#0a3641] flex items-center gap-2">
                      <Send className="w-4 h-4 text-[#ea7a38] shrink-0" />
                      <span>Escreva a Mensagem 1 Única Vez (Vale para WhatsApp e E-mail)</span>
                    </h4>
                    <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                      <strong>Você não precisa escrever um por um:</strong> digite seu comunicado abaixo uma única vez. Ele já entra pronto ao clicar em <strong>WhatsApp</strong> ou <strong>E-mail</strong> em qualquer contato da lista (trocando o nome automaticamente), ou dispare de uma só vez por <strong>E-mail em CCO</strong> ou <strong>Lista de Transmissão</strong>.
                    </p>
                  </div>

                  {/* Quick Presets */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        updateBroadcastSubject(
                          `Lembrete · ${config.editionTitle || '1º Simpósio de Saúde Mental'} (${config.eventDate || '08/12/2026'})`
                        );
                        updateBroadcastMessage(
                          `Olá, {primeiro_nome}! 👋\n\nLembramos que o *${config.editionTitle || '1º Simpósio de Saúde Mental'} ${config.regionTitle || 'da Microrregião de Carangola'}* acontecerá no dia *${config.eventDate || '08 de Dezembro de 2026'}*, das *${config.eventHours || '07h30 às 16h30'}*, na *${config.locationName || 'UEMG Carangola'}*.\n\nAguardamos você no credenciamento!`
                        );
                      }}
                      className="px-2.5 py-1 text-[11px] font-bold text-[#0a3641] bg-white hover:bg-stone-100 border border-stone-300 rounded-lg cursor-pointer"
                    >
                      Lembrete do Evento
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateBroadcastSubject(
                          `Certificados Liberados · ${config.editionTitle || '1º Simpósio de Saúde Mental'}`
                        );
                        updateBroadcastMessage(
                          `Olá, {primeiro_nome}! 🎓\n\nObrigado por participar do *${config.editionTitle || '1º Simpósio de Saúde Mental'} ${config.regionTitle || 'da Microrregião de Carangola'}* (SUS Carangola/MG).\n\nOs *Certificados Oficiais de ${config.certificateWorkload || 8} horas* já estão disponíveis para emissão no portal:\nhttps://simposio-saude-mental-carangola.vercel.app/#certificado\n\nBasta informar o seu número de inscrição para baixar o PDF!`
                        );
                      }}
                      className="px-2.5 py-1 text-[11px] font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
                    >
                      Certificados Liberados
                    </button>
                    <button
                      type="button"
                      onClick={() => updateBroadcastMessage('')}
                      className="px-2.5 py-1 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                    >
                      Limpar
                    </button>
                  </div>
                </div>

                {/* Subject + Body Inputs */}
                <div className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="subscribers-email-subject"
                      className="block text-[11px] font-extrabold text-[#0a3641] uppercase tracking-wider font-mono mb-1"
                    >
                      Assunto do E-mail
                    </label>
                    <input
                      id="subscribers-email-subject"
                      type="text"
                      value={broadcastEmailSubject}
                      onChange={(e) => updateBroadcastSubject(e.target.value)}
                      placeholder="Ex: Comunicado Oficial · 1º Simpósio de Saúde Mental de Carangola"
                      className="w-full px-3 py-2 text-xs font-semibold text-stone-900 bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0a3641]/30"
                    />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="subscribers-broadcast-message"
                        className="text-[11px] font-extrabold text-[#0a3641] uppercase tracking-wider font-mono"
                      >
                        Mensagem Única (usada no WhatsApp e no E-mail)
                      </label>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[10px] font-semibold text-stone-500 mr-0.5">Inserir:</span>
                        {['{primeiro_nome}', '{nome}', '{municipio}'].map((token) => (
                          <button
                            key={token}
                            type="button"
                            onClick={() =>
                              updateBroadcastMessage(
                                `${broadcastMessageDraft}${
                                  broadcastMessageDraft && !broadcastMessageDraft.endsWith(' ') ? ' ' : ''
                                }${token}`
                              )
                            }
                            className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-white hover:bg-stone-100 text-stone-700 rounded border border-stone-300 cursor-pointer"
                          >
                            +{token}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      id="subscribers-broadcast-message"
                      rows={4}
                      value={broadcastMessageDraft}
                      onChange={(e) => updateBroadcastMessage(e.target.value)}
                      placeholder="Escreva aqui o comunicado uma única vez... Ex: Olá {primeiro_nome}! Informamos que o Simpósio começa às 07h30 na UEMG Carangola."
                      className="w-full p-3 text-xs sm:text-sm text-stone-900 bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 leading-relaxed resize-y"
                    />
                  </div>
                </div>

                {/* Mass Dispatch Actions (Email CCO + WhatsApp Broadcast) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {emailBccBatches.length <= 1 ? (
                      <a
                        href={
                          activeEmailList.length > 0
                            ? buildGmailComposeUrl({
                                bcc: activeEmailList.join(','),
                                subject: broadcastEmailSubject,
                                body: buildPersonalizedSubscriberMessage()
                              })
                            : undefined
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          if (activeEmailList.length === 0) e.preventDefault();
                        }}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold text-white rounded-xl transition-all shadow-xs ${
                          activeEmailList.length > 0
                            ? 'bg-blue-700 hover:bg-blue-600 cursor-pointer'
                            : 'bg-stone-300 cursor-not-allowed'
                        }`}
                        title="Abre o Gmail já preenchido com todos os assinantes em Cópia Oculta (CCO), assunto e mensagem"
                      >
                        <Mail className="w-4 h-4" />
                        <span>Enviar E-mail p/ Todos ({activeEmailList.length} em CCO)</span>
                      </a>
                    ) : (
                      emailBccBatches.map((batch, idx) => (
                        <a
                          key={idx}
                          href={buildGmailComposeUrl({
                            bcc: batch.join(','),
                            subject: broadcastEmailSubject,
                            body: buildPersonalizedSubscriberMessage()
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-white bg-blue-700 hover:bg-blue-600 rounded-xl transition-all shadow-xs cursor-pointer"
                          title={`Abrir Gmail em CCO com o Lote ${idx + 1} (${batch.length} e-mails)`}
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>
                            E-mail CCO Lote {idx + 1} ({idx * BCC_BATCH_SIZE + 1}–{idx * BCC_BATCH_SIZE + batch.length})
                          </span>
                        </a>
                      ))
                    )}

                    {activeEmailList.length > 0 && (
                      <a
                        href={buildMailtoComposeUrl({
                          bcc: activeEmailList.slice(0, BCC_BATCH_SIZE).join(','),
                          subject: broadcastEmailSubject,
                          body: buildPersonalizedSubscriberMessage()
                        })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#0a3641] bg-white hover:bg-stone-100 border border-stone-300 rounded-xl transition-colors cursor-pointer"
                        title="Abrir no aplicativo de e-mail padrão do celular ou computador (Outlook / Mail / Gmail App)"
                      >
                        <Mail className="w-3.5 h-3.5 text-blue-700" />
                        <span>App de E-mail (CCO)</span>
                      </a>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyBroadcastText}
                    className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer shrink-0 ${
                      copiedBroadcastMessage
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-300'
                    }`}
                    title="Copia esta mensagem pronta para colar na sua Lista de Transmissão do WhatsApp"
                  >
                    {copiedBroadcastMessage ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Mensagem Copiada!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar Mensagem (Transmissão WhatsApp)</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Search & Filter Toolbar */}
              <div className={`grid grid-cols-1 sm:grid-cols-12 gap-3 p-3.5 rounded-xl border transition-colors ${theme.subCard}`}>
                <div className="sm:col-span-8 relative">
                  <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${theme.textMuted}`} />
                  <input
                    type="text"
                    value={subscriberSearch}
                    onChange={(e) => setSubscriberSearch(e.target.value)}
                    placeholder="Pesquisar por nome, e-mail, telefone ou município..."
                    className={`w-full pl-9 pr-3 py-1.5 text-xs rounded-md border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                  />
                </div>

                <div className="sm:col-span-4">
                  <select
                    value={subscriberFilter}
                    onChange={(e) => setSubscriberFilter(e.target.value as 'all' | 'whatsapp' | 'email' | 'cancelled')}
                    className={`w-full px-3 py-1.5 text-xs rounded-md border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                  >
                    <option value="all">Assinantes Ativos ({activeSubscribers.length})</option>
                    <option value="whatsapp">Apenas WhatsApp Ativo ({whatsappSubscribers.length})</option>
                    <option value="email">Apenas E-mail / Boletim ({emailSubscribers.length})</option>
                    <option value="cancelled">Cancelados / Tombstones ({cancelledSubscribers.length})</option>
                  </select>
                </div>
              </div>

              {/* Paginação superior — Assinantes */}
              {renderPaginationBar({
                currentPage: safeSubscribersPage,
                totalPages: totalSubscriberPages,
                totalItems: filteredSubList.length,
                pageSize: subscribersPerPage,
                itemLabel: 'assinante(s)',
                onPageChange: setSubscribersPage,
                onPageSizeChange: setSubscribersPerPage,
                compact: true
              })}

              {/* Mobile & Tablet View: Subscriber Cards */}
              <div className="block lg:hidden space-y-3">
                {filteredSubList.length === 0 ? (
                  <div className={`p-8 text-center text-xs rounded-xl border ${theme.subCard} ${theme.textMuted}`}>
                    Nenhum assinante encontrado.
                  </div>
                ) : (
                  paginatedSubList.map((s) => {
                    const cleanPhone = s.phone ? s.phone.replace(/\D/g, '') : '';
                    const isTombstone = s.status === 'unsubscribed';
                    const isDeleting = deletingSubscriberId === s.id;
                    return (
                      <div key={s.id} className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm text-[#0a3641]">{s.name || 'Nome não informado'}</div>
                            {s.role && <div className="text-[11px] text-stone-500">{s.role}</div>}
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            isTombstone
                              ? 'bg-rose-100 text-rose-800 border border-rose-300'
                              : s.receiveWhatsapp === true
                              ? 'bg-emerald-100 text-emerald-800'
                              : s.receiveEmail === true
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-stone-200 text-stone-700'
                          }`}>
                            {isTombstone
                              ? 'Cancelado (Tombstone)'
                              : s.receiveWhatsapp === true
                              ? 'WhatsApp Ativo'
                              : s.receiveEmail === true
                              ? 'Apenas E-mail'
                              : 'Sem Canal Ativo'}
                          </span>
                        </div>

                        <div className="text-xs font-mono text-stone-600 space-y-0.5">
                          <div><strong>E-mail:</strong> {s.email}</div>
                          <div><strong>Tel / WhatsApp:</strong> {s.phone || 'Não informado'}</div>
                          <div><strong>Município:</strong> {s.city || 'Carangola'}</div>
                        </div>

                        <div className="pt-2 border-t border-stone-200 flex items-center justify-between">
                          <span className="text-[10px] font-mono text-stone-400">
                            Cadastrado em: {s.subscribedAt}
                          </span>
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {!isTombstone && s.receiveWhatsapp === true && cleanPhone && (
                              <button
                                type="button"
                                onClick={() =>
                                  setWhatsappComposerTarget({
                                    name: s.name || 'Participante',
                                    phone: s.phone || cleanPhone,
                                    email: s.email,
                                    city: s.city
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 hover:bg-emerald-200 rounded-lg transition-colors cursor-pointer"
                                title="Abrir WhatsApp já preenchido com a mensagem escrita acima"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>WhatsApp</span>
                              </button>
                            )}
                            {!isTombstone && s.email && s.email.includes('@') && (
                              <a
                                href={buildGmailComposeUrl({
                                  to: s.email.trim(),
                                  subject: broadcastEmailSubject,
                                  body: buildPersonalizedSubscriberMessage(s)
                                })}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-blue-800 bg-blue-100 hover:bg-blue-200 rounded-lg transition-colors cursor-pointer"
                                title={`Enviar e-mail no Gmail para ${s.email} já com a mensagem escrita acima`}
                              >
                                <Mail className="w-3.5 h-3.5" />
                                <span>E-mail</span>
                              </a>
                            )}
                            <button
                              type="button"
                              disabled={isTombstone || isDeleting}
                              onClick={() => handleDeleteSubscriberClick(s.id)}
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                              title={isTombstone ? 'Assinante já cancelado (tombstone)' : 'Excluir assinante imediatamente'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop View: Full Table */}
              <div className="hidden lg:block overflow-x-auto rounded-xl border border-stone-200">
                <table className="w-full text-left text-xs">
                  <thead className={`border-b font-bold uppercase tracking-wider font-mono ${theme.tableHead}`}>
                    <tr>
                      <th className="py-3 px-4">Nome & Função</th>
                      <th className="py-3 px-4">E-mail</th>
                      <th className="py-3 px-4">WhatsApp / Telefone</th>
                      <th className="py-3 px-4">Município</th>
                      <th className="py-3 px-4">Canais Aceitos</th>
                      <th className="py-3 px-4">Origem</th>
                      <th className="py-3 px-4 text-right">Ação Direta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredSubList.length === 0 ? (
                      <tr>
                        <td colSpan={7} className={`py-8 text-center ${theme.textMuted}`}>
                          Nenhum assinante encontrado para a pesquisa.
                        </td>
                      </tr>
                    ) : (
                      paginatedSubList.map((s) => {
                        const cleanPhone = s.phone ? s.phone.replace(/\D/g, '') : '';
                        const isTombstone = s.status === 'unsubscribed';
                        const isDeleting = deletingSubscriberId === s.id;
                        return (
                          <tr key={s.id} className="hover:bg-stone-50 transition-colors">
                            <td className="py-3 px-4">
                              <div className="font-bold text-stone-900">{s.name || 'Não informado'}</div>
                              {s.role && <div className={`text-[11px] ${theme.textMuted}`}>{s.role}</div>}
                            </td>
                            <td className="py-3 px-4 font-mono text-stone-600">{s.email}</td>
                            <td className="py-3 px-4 font-mono font-medium text-stone-800">{s.phone || '-'}</td>
                            <td className="py-3 px-4 text-stone-700">{s.city || 'Carangola'}</td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5">
                                {isTombstone ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                    Cancelado (Tombstone)
                                  </span>
                                ) : (
                                  <>
                                    {s.receiveWhatsapp === true && (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                        <MessageCircle className="w-2.5 h-2.5" />
                                        <span>WhatsApp</span>
                                      </span>
                                    )}
                                    {s.receiveEmail === true && (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                        <Mail className="w-2.5 h-2.5" />
                                        <span>E-mail</span>
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-stone-100 text-stone-600 border border-stone-200">
                                {s.origin === 'inscricao' || s.role ? 'Ficha de Inscrição' : 'Boletim do Portal'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {!isTombstone && s.receiveWhatsapp === true && cleanPhone ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setWhatsappComposerTarget({
                                        name: s.name || 'Participante',
                                        phone: s.phone || cleanPhone,
                                        email: s.email,
                                        city: s.city
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                                    title="Abrir WhatsApp já preenchido com a mensagem escrita acima"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>WhatsApp</span>
                                  </button>
                                ) : null}
                                {!isTombstone && s.email && s.email.includes('@') ? (
                                  <a
                                    href={buildGmailComposeUrl({
                                      to: s.email.trim(),
                                      subject: broadcastEmailSubject,
                                      body: buildPersonalizedSubscriberMessage(s)
                                    })}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer"
                                    title={`Enviar e-mail no Gmail para ${s.email} já com a mensagem escrita acima`}
                                  >
                                    <Mail className="w-3.5 h-3.5 text-blue-700" />
                                    <span>E-mail</span>
                                  </a>
                                ) : null}
                                <button
                                  type="button"
                                  disabled={isTombstone || isDeleting}
                                  onClick={() => handleDeleteSubscriberClick(s.id)}
                                  className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                  title={isTombstone ? 'Assinante já cancelado (tombstone)' : 'Excluir assinante imediatamente'}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Paginação inferior — Assinantes */}
              {renderPaginationBar({
                currentPage: safeSubscribersPage,
                totalPages: totalSubscriberPages,
                totalItems: filteredSubList.length,
                pageSize: subscribersPerPage,
                itemLabel: 'assinante(s)',
                onPageChange: setSubscribersPage,
                onPageSizeChange: setSubscribersPerPage
              })}

            </div>
          );
        })()}

        {/* TAB 5: CUSTOMIZADOR PARA PRÓXIMOS EVENTOS */}
        {activeTab === 'customizer' && (
          <div className="space-y-6">
            <div className={`rounded-2xl border p-6 space-y-6 transition-colors ${theme.card}`}>
                <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4 ${isDarkMode ? 'border-[#133540]' : 'border-stone-200'}`}>
                  <div>
                    <h3 className={`text-lg font-bold flex items-center gap-2 ${theme.textHeading}`}>
                      <Settings className="w-5 h-5 text-[#d96522]" />
                      <span>Customizador para Próximos Eventos do SUS</span>
                    </h3>
                    <p className={`text-xs mt-1 ${theme.textMuted}`}>
                      Reutilize esta mesma plataforma para futuros simpósios, conferências de saúde ou jornadas microrregionais. Altere título, data, local e carga horária com 1 clique!
                    </p>
                  </div>

                  {configSavedSuccess && (
                    <div className="bg-emerald-100 text-emerald-800 text-xs px-3.5 py-1.5 rounded-lg font-bold flex items-center gap-1.5 animate-pulse">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Configurações Salvas com Sucesso!</span>
                    </div>
                  )}
                </div>

                {configSaveError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-900"
                  >
                    {configSaveError}
                  </div>
                )}

                <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                    Título Principal do Evento *
                  </label>
                  <input
                    type="text"
                    required
                    value={customConfig.editionTitle}
                    onChange={(e) => setCustomConfig({ ...customConfig, editionTitle: e.target.value })}
                    className={`w-full px-3.5 py-2 text-sm rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                  />
                </div>

                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                    Subtítulo / Região *
                  </label>
                  <input
                    type="text"
                    required
                    value={customConfig.regionTitle}
                    onChange={(e) => setCustomConfig({ ...customConfig, regionTitle: e.target.value })}
                    className={`w-full px-3.5 py-2 text-sm rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                  />
                </div>
              </div>

              <div>
                <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                  Lema / Descrição do Tema *
                </label>
                <textarea
                  rows={2}
                  required
                  value={customConfig.subtitle}
                  onChange={(e) => setCustomConfig({ ...customConfig, subtitle: e.target.value })}
                  className={`w-full px-3.5 py-2 text-sm rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                    Data Resumida *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 08 de dezembro"
                    value={customConfig.eventDate}
                    onChange={(e) => setCustomConfig({ ...customConfig, eventDate: e.target.value })}
                    className={`w-full px-3.5 py-2 text-sm rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                  />
                </div>

                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                    Horário do Evento *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 8h30 às 16h"
                    value={customConfig.eventHours}
                    onChange={(e) => setCustomConfig({ ...customConfig, eventHours: e.target.value })}
                    className={`w-full px-3.5 py-2 text-sm rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                  />
                </div>

                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                    Carga Horária no Certificado (Horas) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={120}
                    value={customConfig.certificateWorkload}
                    onChange={(e) => setCustomConfig({ ...customConfig, certificateWorkload: parseInt(e.target.value) || 8 })}
                    className={`w-full px-3.5 py-2 text-sm font-mono rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                    Nome do Local / Auditório *
                  </label>
                  <input
                    type="text"
                    required
                    value={customConfig.locationName}
                    onChange={(e) => setCustomConfig({ ...customConfig, locationName: e.target.value })}
                    className={`w-full px-3.5 py-2 text-sm rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                  />
                </div>

                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                    Endereço Completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={customConfig.locationAddress}
                    onChange={(e) => setCustomConfig({ ...customConfig, locationAddress: e.target.value })}
                    className={`w-full px-3.5 py-2 text-sm rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                    Limite Máximo de Vagas *
                  </label>
                  <input
                    type="number"
                    required
                    min={10}
                    value={customConfig.maxSpots}
                    onChange={(e) => setCustomConfig({ ...customConfig, maxSpots: parseInt(e.target.value) || 200 })}
                    className={`w-full px-3.5 py-2 text-sm font-mono rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                  />
                </div>

                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                    E-mail Oficial de Contato
                  </label>
                  <input
                    type="email"
                    value={customConfig.contactEmail}
                    onChange={(e) => setCustomConfig({ ...customConfig, contactEmail: e.target.value })}
                    className={`w-full px-3.5 py-2 text-sm rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                  />
                </div>

                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                    Telefone da Organização
                  </label>
                  <input
                    type="text"
                    value={customConfig.contactPhone}
                    onChange={(e) => setCustomConfig({ ...customConfig, contactPhone: e.target.value })}
                    className={`w-full px-3.5 py-2 text-sm rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-stone-800">
                    Inscrições Públicas no Portal
                  </div>
                  <div className="text-[11px] text-stone-600 mt-0.5">
                    {customConfig.isRegistrationOpen
                      ? 'Abertas: novos participantes conseguem enviar o formulário público.'
                      : 'Encerradas (Lotado): formulário público bloqueado em todo o portal.'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCustomConfig({
                      ...customConfig,
                      isRegistrationOpen: !customConfig.isRegistrationOpen
                    })
                  }
                  className={`px-3.5 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer shrink-0 ${
                    customConfig.isRegistrationOpen
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-rose-600 hover:bg-rose-700 text-white'
                  }`}
                >
                  {customConfig.isRegistrationOpen ? 'Status: Abertas (Clique para Encerrar)' : 'Status: Encerradas (Lotado)'}
                </button>
              </div>

              <div>
                <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                  Organização Responsável *
                </label>
                <input
                  type="text"
                  required
                  value={customConfig.organizer}
                  onChange={(e) => setCustomConfig({ ...customConfig, organizer: e.target.value })}
                  className={`w-full px-3.5 py-2 text-sm rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                />
              </div>

              {/* Integração com Google Forms & Planilhas */}
              <div className="p-4 rounded-xl border border-purple-200/80 bg-purple-50/50 dark:bg-purple-950/20 dark:border-purple-800/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span className="text-xs font-bold text-purple-900 dark:text-purple-300 uppercase tracking-wider">
                      Integração de Inscrições: Google Forms & Excel
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsGoogleFormsModalOpen(true)}
                    className="text-xs font-bold text-purple-700 hover:text-purple-900 dark:text-purple-300 underline underline-offset-2 cursor-pointer"
                  >
                    Abrir Central de Sincronização (.xlsx)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={`block text-xs font-bold mb-1 ${isDarkMode ? 'text-stone-300' : 'text-stone-700'}`}>
                      Link Público do Google Forms (Divulgação)
                    </label>
                    <input
                      type="url"
                      placeholder="https://forms.gle/..."
                      value={customConfig.googleFormsUrl || ''}
                      onChange={(e) => setCustomConfig({ ...customConfig, googleFormsUrl: e.target.value })}
                      className={`w-full px-3.5 py-2 text-sm rounded-lg border focus:outline-none focus:ring-1 transition-colors ${theme.input}`}
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-white dark:bg-[#06151c] border border-stone-200 dark:border-[#1a414e] mt-auto">
                    <div className="text-xs font-bold text-stone-800 dark:text-stone-200">
                      Fluxo Unificado para o Participante
                    </div>
                    <div className="text-[11px] text-stone-500 mt-0.5 leading-snug">
                      O usuário final visualiza apenas o formulário oficial do Simpósio. A unificação das respostas do Google Forms/Excel é 100% gerenciada aqui pelo gestor.
                    </div>
                  </div>
                </div>
              </div>

              <div className={`flex flex-wrap items-center justify-between gap-4 pt-4 border-t transition-colors ${isDarkMode ? 'border-[#133540]' : 'border-stone-200'}`}>
                <button
                  type="button"
                  onClick={handleResetConfigClick}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    isDarkMode
                      ? 'bg-[#102a33] hover:bg-[#163742] text-stone-200 border border-[#1a414e]'
                      : 'text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Restaurar Padrão do 1º Simpósio</span>
                </button>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-[#0a3641] hover:bg-[#0f4b59] rounded-xl shadow-sm transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#ea7a38]" />
                  <span>Salvar Alterações para o Evento</span>
                </button>
              </div>

            </form>
            </div>
          </div>
        )}



      </div>

      {/* Crachá Modal */}
      <BadgeModal
        registration={selectedBadgeAttendee}
        config={config}
        onClose={() => setSelectedBadgeAttendee(null)}
      />

      {/* Modal: Adicionar Novo Documento PDF */}
      {isAddMaterialModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs overflow-y-auto">
          <div className={`relative w-full max-w-lg rounded-2xl shadow-2xl border p-6 space-y-4 my-8 ${theme.modalBg}`}>
            <div className="flex items-center justify-between border-b pb-3 border-stone-200">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#ea7a38]/20 flex items-center justify-center text-[#ea7a38]">
                  <FileUp className="w-4 h-4" />
                </div>
                <div>
                  <h3 className={`text-base font-bold ${theme.textHeading}`}>
                    Adicionar Novo Documento PDF
                  </h3>
                  <p className={`text-[11px] ${theme.textMuted}`}>
                    Publicar material de apoio na Área de Downloads
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isSavingMaterial}
                onClick={() => setIsAddMaterialModalOpen(false)}
                className={`text-sm font-bold cursor-pointer ${theme.textMuted} hover:text-rose-500 disabled:opacity-40`}
              >
                ✕
              </button>
            </div>

            {!firebaseSyncState?.isVerifiedAdmin && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center justify-between gap-2">
                <span>
                  <strong>Aviso:</strong> Conecte sua conta oficial (<span className="font-mono">farmaciademinas.marketing@gmail.com</span>) para que o PDF apareça em outros celulares e no link compartilhado.
                </span>
                {onConnectFirebaseAdmin && (
                  <button
                    type="button"
                    onClick={() => onConnectFirebaseAdmin()}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0a3641] text-white font-bold shrink-0 cursor-pointer hover:bg-[#0f4b59]"
                  >
                    Conectar
                  </button>
                )}
              </div>
            )}

            {materialError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{materialError}</span>
              </div>
            )}

            <form onSubmit={handleCreateMaterial} className="space-y-3.5">
              
              {/* File Upload Drop Area */}
              <div>
                <label className="block text-xs font-bold mb-1.5 text-stone-700">
                  Arquivo (PDF, DOCX até 15 MB) *
                </label>
                <div className={`relative border-2 border-dashed rounded-xl p-4 text-center transition-all ${
                  newMaterialForm.fileName
                    ? 'border-emerald-500/70 bg-emerald-50/50'
                    : 'border-stone-300 hover:border-[#0a3641] bg-stone-50/60'
                }`}>
                  <input
                    type="file"
                    accept=".pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.zip,application/zip"
                    disabled={isSavingMaterial}
                    onChange={handleFileUpload}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                  />
                  {isReadingFile ? (
                    <div className="space-y-1.5 py-2">
                      <Loader2 className="w-6 h-6 mx-auto animate-spin text-[#0a3641]" />
                      <div className="text-xs font-bold text-[#0a3641]">
                        Lendo arquivo...
                      </div>
                    </div>
                  ) : newMaterialForm.fileName ? (
                    <div className="space-y-1">
                      <div className="flex items-center justify-center gap-2">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Arquivo Carregado ({newMaterialForm.format})!</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setNewMaterialForm({
                              ...newMaterialForm,
                              fileUrl: '',
                              fileName: '',
                              size: '1.2 MB'
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 hover:bg-rose-200 border border-rose-300 transition-colors cursor-pointer z-10"
                          title="Remover anexo selecionado"
                        >
                          <Trash2 className="w-3 h-3 text-rose-600" />
                          <span>Remover anexo</span>
                        </button>
                      </div>
                      <div className={`text-xs font-semibold truncate px-2 ${theme.textHeading}`}>
                        {newMaterialForm.fileName}
                      </div>
                      <div className={`text-[11px] font-mono ${theme.textMuted}`}>
                        Formato: <strong>{newMaterialForm.format}</strong> · Tamanho: <strong>{newMaterialForm.size}</strong> · Clique para trocar
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5 py-2">
                      <Upload className="w-7 h-7 mx-auto text-[#0a3641]" />
                      <div className={`text-xs font-bold ${theme.textHeading}`}>
                        Clique ou arraste seu arquivo PDF ou DOCX aqui
                      </div>
                      <div className={`text-[11px] ${theme.textMuted}`}>
                        Suporta arquivos no formato PDF e DOCX até 15 MB (salvos na nuvem com pré-visualização pública)
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Optional External URL Alternative */}
              <div>
                <label className="block text-[11px] font-bold mb-1 text-stone-600 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[#0a3641]" />
                  <span>Ou cole um Link Direto do Documento (opcional, ex.: Google Drive / Portal SUS)</span>
                </label>
                <input
                  type="url"
                  disabled={isSavingMaterial}
                  placeholder="https://..."
                  value={newMaterialForm.externalUrl}
                  onChange={(e) =>
                    setNewMaterialForm({
                      ...newMaterialForm,
                      externalUrl: e.target.value,
                      fileUrl: e.target.value ? '' : newMaterialForm.fileUrl,
                      fileName: e.target.value ? '' : newMaterialForm.fileName,
                      size: e.target.value ? 'Link Externo' : newMaterialForm.size
                    })
                  }
                  className={`w-full px-3 py-1.5 text-xs rounded-lg border focus:outline-none focus:ring-1 focus:ring-[#ea7a38] ${theme.inputModal}`}
                />
              </div>

              {/* Título do Documento */}
              <div>
                <label className="block text-xs font-bold mb-1 text-stone-700">
                  Título do Documento *
                </label>
                <input
                  type="text"
                  required
                  disabled={isSavingMaterial}
                  placeholder="Ex: Fluxograma Microrregional de Urgências e Emergências da RAPS"
                  value={newMaterialForm.title}
                  onChange={(e) => setNewMaterialForm({ ...newMaterialForm, title: e.target.value })}
                  className={`w-full px-3 py-2 text-xs rounded-lg border focus:outline-none focus:ring-1 focus:ring-[#ea7a38] ${theme.inputModal}`}
                />
              </div>

              {/* Categoria, Formato e Páginas */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1 text-stone-700">
                    Categoria *
                  </label>
                  <select
                    disabled={isSavingMaterial}
                    value={newMaterialForm.category}
                    onChange={(e) => setNewMaterialForm({ ...newMaterialForm, category: e.target.value as DownloadMaterial['category'] })}
                    className={`w-full px-3 py-2 text-xs rounded-lg border focus:outline-none focus:ring-1 focus:ring-[#ea7a38] ${theme.inputModal}`}
                  >
                    <option value="Fluxograma">Fluxograma</option>
                    <option value="Apostila">Apostila</option>
                    <option value="Legislação">Legislação / Portaria</option>
                    <option value="Apresentação">Apresentação / Slides</option>
                    <option value="Cartilha">Cartilha</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1 text-stone-700">
                    Formato *
                  </label>
                  <select
                    disabled={isSavingMaterial}
                    value={newMaterialForm.format}
                    onChange={(e) => setNewMaterialForm({ ...newMaterialForm, format: e.target.value as DownloadMaterial['format'] })}
                    className={`w-full px-3 py-2 text-xs rounded-lg border focus:outline-none focus:ring-1 focus:ring-[#ea7a38] ${theme.inputModal}`}
                  >
                    <option value="PDF">PDF (Portátil)</option>
                    <option value="DOCX">DOCX (Word Editável)</option>
                    <option value="ZIP">ZIP (Arquivo)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1 text-stone-700">
                    Nº de Páginas *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    required
                    disabled={isSavingMaterial}
                    value={newMaterialForm.pages}
                    onChange={(e) => setNewMaterialForm({ ...newMaterialForm, pages: parseInt(e.target.value) || 1 })}
                    className={`w-full px-3 py-2 text-xs font-mono rounded-lg border focus:outline-none focus:ring-1 focus:ring-[#ea7a38] ${theme.inputModal}`}
                  />
                </div>
              </div>

              {/* Autoria / Órgão */}
              <div>
                <label className="block text-xs font-bold mb-1 text-stone-700">
                  Autoria / Órgão Expedidor *
                </label>
                <input
                  type="text"
                  required
                  disabled={isSavingMaterial}
                  placeholder="Ex: Colegiado Gestor da RAPS / Secretaria de Saúde de Carangola"
                  value={newMaterialForm.author}
                  onChange={(e) => setNewMaterialForm({ ...newMaterialForm, author: e.target.value })}
                  className={`w-full px-3 py-2 text-xs rounded-lg border focus:outline-none focus:ring-1 focus:ring-[#ea7a38] ${theme.inputModal}`}
                />
              </div>

              {/* Descrição / Resumo */}
              <div>
                <label className="block text-xs font-bold mb-1 text-stone-700">
                  Descrição e Resumo Técnico *
                </label>
                <textarea
                  required
                  rows={3}
                  disabled={isSavingMaterial}
                  placeholder="Descreva o objetivo do documento, principais protocolos abordados e para quais equipes da microrregião ele é direcionado..."
                  value={newMaterialForm.description}
                  onChange={(e) => setNewMaterialForm({ ...newMaterialForm, description: e.target.value })}
                  className={`w-full px-3 py-2 text-xs rounded-lg border focus:outline-none focus:ring-1 focus:ring-[#ea7a38] ${theme.inputModal}`}
                />
              </div>

              {/* Cloud Upload Progress */}
              {isSavingMaterial && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#0a3641]">
                    <span>Enviando documento para a nuvem...</span>
                    <span className="font-mono">{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#ea7a38] transition-all duration-200"
                      style={{ width: `${Math.max(8, uploadProgress)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  disabled={isSavingMaterial}
                  onClick={() => setIsAddMaterialModalOpen(false)}
                  className={`px-3.5 py-2 text-xs cursor-pointer ${theme.textMuted} hover:text-stone-900 disabled:opacity-40`}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isReadingFile || isSavingMaterial}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#d96522] to-[#ea7a38] hover:brightness-105 active:scale-95 rounded-xl shadow-sm transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSavingMaterial ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Salvando na Nuvem...</span>
                    </>
                  ) : (
                    <>
                      <FileUp className="w-3.5 h-3.5" />
                      <span>Publicar Documento PDF</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Google Forms & Excel Integration Modal */}
      <GoogleFormsSyncModal
        isOpen={isGoogleFormsModalOpen}
        onClose={() => setIsGoogleFormsModalOpen(false)}
        config={config}
        onUpdateConfig={onUpdateConfig}
        registrations={registrations}
        isCloudAdminConnected={Boolean(firebaseSyncState?.isVerifiedAdmin)}
        onBatchImportRegistrations={async (imported) => {
          if (!onBatchImportRegistrations) return;
          const report = await onBatchImportRegistrations(imported);
          if (report) {
            setBatchImportReport(report);
          }
          return report;
        }}
      />

      {/* WhatsApp Editable Message & Dual-Account Composer Modal */}
      <WhatsAppComposerModal
        isOpen={Boolean(whatsappComposerTarget)}
        onClose={() => setWhatsappComposerTarget(null)}
        target={whatsappComposerTarget}
        config={config}
        defaultEmailSubject={broadcastEmailSubject}
        onTemplateUpdated={(tpl) => setBroadcastMessageDraft(tpl)}
      />

      {/* Delete Attendee Confirmation Modal */}
      {attendeeToDelete && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md bg-white rounded-2xl p-5 sm:p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900 leading-tight">
                  Excluir Inscrição de Participante
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Ação administrativa do Gestor do SUS
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-1.5">
              <div><strong className="text-stone-700">Nome:</strong> <span className="font-semibold text-stone-900">{attendeeToDelete.fullName}</span></div>
              <div><strong className="text-stone-700">Código:</strong> <span className="font-mono text-[#0a3641] font-bold">{attendeeToDelete.code}</span></div>
              <div><strong className="text-stone-700">CPF:</strong> <span className="font-mono">{attendeeToDelete.cpf}</span></div>
              <div><strong className="text-stone-700">Município:</strong> {attendeeToDelete.city}</div>
              <div><strong className="text-stone-700">Categoria:</strong> {attendeeToDelete.professionalRole}</div>
              <div><strong className="text-stone-700">Instituição:</strong> {attendeeToDelete.institution}</div>
            </div>

            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200/80 text-xs text-rose-800 leading-relaxed font-medium">
              ⚠️ <strong>Atenção:</strong> O gestor tem autorização para deletar qualquer participante, mesmo que ele tenha se cadastrado pelo portal. Esta exclusão remove os dados da listagem e <strong>libera imediatamente 1 vaga</strong> na contagem oficial do auditório.
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setAttendeeToDelete(null)}
                className="px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = attendeeToDelete.id;
                  const name = attendeeToDelete.fullName;
                  const code = attendeeToDelete.code;
                  if (onDeleteRegistration) {
                    onDeleteRegistration(id);
                  }
                  setAttendeeToDelete(null);
                  setAttendeeDeleteNotice(`A inscrição de "${name}" (${code}) foi excluída com sucesso! 1 vaga foi liberada no auditório.`);
                  setTimeout(() => setAttendeeDeleteNotice(null), 4500);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 active:scale-95 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Sim, Deletar Participante</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Post Confirmation Modal */}
      {postToDelete && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl p-5 sm:p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900">Excluir Postagem do Mural</h3>
                <p className="text-xs text-stone-500">Moderação do Mural Comunitário SUS</p>
              </div>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed bg-stone-50 p-3 rounded-xl border border-stone-200">
              Deseja remover a publicação de <strong>{postToDelete.authorName}</strong> ({postToDelete.city})? Os gráficos de postagens serão atualizados em tempo real.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setPostToDelete(null)}
                className="px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={Boolean(busyPostId)}
                onClick={async () => {
                  const target = postToDelete;
                  setPostToDelete(null);
                  await handleDeletePostImmediate(target);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Confirmar Exclusão</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Material Confirmation Modal */}
      {materialToDelete && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl p-5 sm:p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900">Remover Documento PDF</h3>
                <p className="text-xs text-stone-500">Biblioteca Técnica SUS</p>
              </div>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed bg-stone-50 p-3 rounded-xl border border-stone-200">
              Deseja realmente remover o documento <strong>"{materialToDelete.title}"</strong>? Ele deixará de ficar disponível para download público.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setMaterialToDelete(null)}
                className="px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = materialToDelete;
                  await onDeleteMaterial?.(target.id);
                  setMaterialToDelete(null);
                  setMaterialNotice({
                    type: 'success',
                    text: `Documento "${target.title}" removido com sucesso.`
                  });
                  setTimeout(() => setMaterialNotice(null), 4000);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Confirmar Remoção</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
