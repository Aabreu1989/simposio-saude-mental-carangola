/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  MessageCircle,
  Send,
  Copy,
  Check,
  Settings2,
  Bookmark,
  RotateCcw,
  Trash2,
  Link2,
  Smartphone,
  Globe,
  Info,
  Mail
} from 'lucide-react';
import { EventConfig, Registration } from '../types.ts';
import {
  DEFAULT_WHATSAPP_ACCOUNTS,
  WHATSAPP_CHANNEL_LABELS,
  WhatsAppAccountOption,
  WhatsAppSendChannel,
  applyWhatsAppTemplateVariables,
  cleanPhoneNumber,
  createWhatsAppChatUrl,
  formatGreetingWhatsAppMessage,
  formatRegistrationWhatsAppMessage
} from '../utils/whatsapp.ts';

export interface WhatsAppRecipientTarget {
  name: string;
  phone: string;
  email?: string;
  code?: string;
  city?: string;
  registration?: Registration;
}

interface WhatsAppComposerModalProps {
  isOpen: boolean;
  onClose: () => void;
  target: WhatsAppRecipientTarget | null;
  config: EventConfig;
  defaultEmailSubject?: string;
  onTemplateUpdated?: (template: string) => void;
}

const STORAGE_ACCOUNTS_KEY = 'simposio_wa_accounts_v1';
const STORAGE_SELECTED_ACCOUNT_KEY = 'simposio_wa_selected_account_v1';
export const STORAGE_CUSTOM_TEMPLATE_KEY = 'simposio_wa_custom_template_v1';
export const STORAGE_USE_CUSTOM_DEFAULT_KEY = 'simposio_wa_use_custom_default_v1';
export const STORAGE_EMAIL_SUBJECT_KEY = 'simposio_email_broadcast_subject_v1';

const loadSavedAccounts = (): WhatsAppAccountOption[] => {
  if (typeof localStorage === 'undefined') return DEFAULT_WHATSAPP_ACCOUNTS;
  try {
    const raw = localStorage.getItem(STORAGE_ACCOUNTS_KEY);
    if (!raw) return DEFAULT_WHATSAPP_ACCOUNTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length !== 2) return DEFAULT_WHATSAPP_ACCOUNTS;
    const validChannels: WhatsAppSendChannel[] = ['web', 'app', 'business_android', 'auto'];
    return parsed.map((item, idx) => ({
      id: idx === 0 ? 'conta1' : 'conta2',
      label:
        typeof item?.label === 'string' && item.label.trim()
          ? item.label.trim().slice(0, 60)
          : DEFAULT_WHATSAPP_ACCOUNTS[idx].label,
      channel: validChannels.includes(item?.channel)
        ? item.channel
        : DEFAULT_WHATSAPP_ACCOUNTS[idx].channel
    }));
  } catch {
    return DEFAULT_WHATSAPP_ACCOUNTS;
  }
};

const loadSelectedAccountId = (): 'conta1' | 'conta2' => {
  if (typeof localStorage === 'undefined') return 'conta1';
  try {
    return localStorage.getItem(STORAGE_SELECTED_ACCOUNT_KEY) === 'conta2' ? 'conta2' : 'conta1';
  } catch {
    return 'conta1';
  }
};

const loadSavedTemplate = (): string => {
  if (typeof localStorage === 'undefined') return '';
  try {
    return localStorage.getItem(STORAGE_CUSTOM_TEMPLATE_KEY) || '';
  } catch {
    return '';
  }
};

const loadUseCustomDefault = (): boolean => {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_USE_CUSTOM_DEFAULT_KEY) === 'true';
  } catch {
    return false;
  }
};

export const WhatsAppComposerModal: React.FC<WhatsAppComposerModalProps> = ({
  isOpen,
  onClose,
  target,
  config,
  defaultEmailSubject,
  onTemplateUpdated
}) => {
  const [accounts, setAccounts] = useState<WhatsAppAccountOption[]>(loadSavedAccounts);
  const [selectedAccountId, setSelectedAccountId] = useState<'conta1' | 'conta2'>(loadSelectedAccountId);
  const [showAccountConfig, setShowAccountConfig] = useState(false);

  const [savedTemplate, setSavedTemplate] = useState<string>(loadSavedTemplate);
  const [useCustomAsDefault, setUseCustomAsDefault] = useState<boolean>(loadUseCustomDefault);
  const [messageText, setMessageText] = useState<string>('');

  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [templateSavedFeedback, setTemplateSavedFeedback] = useState(false);

  // Hydrate message whenever a new recipient is opened (re-reading latest saved template from storage)
  useEffect(() => {
    if (!isOpen || !target) return;

    const latestTemplate = loadSavedTemplate();
    const latestUseDefault = loadUseCustomDefault();
    setSavedTemplate(latestTemplate);
    setUseCustomAsDefault(latestUseDefault);

    if (latestUseDefault && latestTemplate.trim()) {
      setMessageText(applyWhatsAppTemplateVariables(latestTemplate, target, config));
    } else if (target.registration) {
      setMessageText(formatRegistrationWhatsAppMessage(target.registration, config));
    } else {
      setMessageText(formatGreetingWhatsAppMessage(target.name, config));
    }

    setCopiedText(false);
    setCopiedLink(false);
    setTemplateSavedFeedback(false);
  }, [isOpen, target, config]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !target) return null;

  const activeAccount =
    accounts.find((a) => a.id === selectedAccountId) || accounts[0] || DEFAULT_WHATSAPP_ACCOUNTS[0];

  const handleSelectAccount = (id: 'conta1' | 'conta2') => {
    setSelectedAccountId(id);
    try {
      localStorage.setItem(STORAGE_SELECTED_ACCOUNT_KEY, id);
    } catch {
      // ignore storage errors
    }
  };

  const handleUpdateAccount = (
    id: 'conta1' | 'conta2',
    patch: Partial<Pick<WhatsAppAccountOption, 'label' | 'channel'>>
  ) => {
    setAccounts((prev) => {
      const next = prev.map((acc) => (acc.id === id ? { ...acc, ...patch } : acc));
      try {
        localStorage.setItem(STORAGE_ACCOUNTS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleToggleUseCustomDefault = (checked: boolean) => {
    setUseCustomAsDefault(checked);
    try {
      localStorage.setItem(STORAGE_USE_CUSTOM_DEFAULT_KEY, checked ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  };

  const handleSaveCurrentAsTemplate = () => {
    const trimmed = messageText.trim();
    if (!trimmed) return;
    // Automatically generalize recipient's exact name/code into placeholders when saving template
    let generalized = trimmed;
    if (target.name && target.name.trim().length >= 2) {
      generalized = generalized.split(target.name.trim()).join('{nome}');
    }
    if (target.code && target.code.trim().length >= 3) {
      generalized = generalized.split(target.code.trim()).join('{codigo}');
    }
    setSavedTemplate(generalized);
    setUseCustomAsDefault(true);
    try {
      localStorage.setItem(STORAGE_CUSTOM_TEMPLATE_KEY, generalized);
      localStorage.setItem(STORAGE_USE_CUSTOM_DEFAULT_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    onTemplateUpdated?.(generalized);
    setTemplateSavedFeedback(true);
    setTimeout(() => setTemplateSavedFeedback(false), 3500);
  };

  const handleInsertPlaceholder = (token: string) => {
    setMessageText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`);
  };

  const resolvedMessage = applyWhatsAppTemplateVariables(messageText, target, config);
  const sendUrl = createWhatsAppChatUrl(target.phone, resolvedMessage, activeAccount.channel);
  const webShareUrl = createWhatsAppChatUrl(target.phone, resolvedMessage, 'web');
  const formattedPhoneDisplay = target.phone || cleanPhoneNumber(target.phone);
  const emailSubject =
    (defaultEmailSubject || '').trim() ||
    `Comunicado Oficial · ${config.editionTitle || '1º Simpósio de Saúde Mental'} ${config.regionTitle || 'da Microrregião de Carangola'}`;
  const gmailDirectUrl = target.email
    ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
        target.email
      )}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(resolvedMessage)}`
    : '';

  const handleSendWhatsApp = () => {
    if (!resolvedMessage.trim()) return;
    if (activeAccount.channel === 'app' || activeAccount.channel === 'business_android') {
      // Custom URI schemes (whatsapp:// and Android intent://) work best via direct navigation / hidden link click
      const a = document.createElement('a');
      a.href = sendUrl;
      if (sendUrl.startsWith('https://')) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    window.open(sendUrl, '_blank', 'noopener,noreferrer');
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(resolvedMessage);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2500);
    } catch {
      // ignore clipboard failures
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(webShareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore clipboard failures
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Enviar mensagem pelo WhatsApp"
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0a3641] text-white flex items-center justify-between gap-3 border-b-2 border-[#ea7a38]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold leading-tight truncate">
                Enviar WhatsApp · {target.name}
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-300 font-mono mt-0.5">
                <span>{formattedPhoneDisplay}</span>
                {target.code && (
                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-[#ea7a38] font-bold">
                    {target.code}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-stone-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Fechar janela de WhatsApp"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* 1. Account Selector (2 accounts) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-[#0a3641] uppercase tracking-wider font-mono">
                1. Escolha qual conta do WhatsApp usar
              </label>
              <button
                type="button"
                onClick={() => setShowAccountConfig((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#028090] hover:text-[#0a3641] cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>{showAccountConfig ? 'Ocultar configuração' : 'Configurar 2 contas'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {accounts.map((acc) => {
                const isSelected = acc.id === activeAccount.id;
                const channelMeta = WHATSAPP_CHANNEL_LABELS[acc.channel];
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => handleSelectAccount(acc.id)}
                    className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/90 shadow-xs'
                        : 'border-stone-200 bg-stone-50 hover:border-stone-300 hover:bg-white'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {acc.channel === 'web' ? (
                        <Globe className="w-4 h-4" />
                      ) : (
                        <Smartphone className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-extrabold text-[#0a3641] truncate">
                          {acc.label}
                        </span>
                        {isSelected && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white shrink-0">
                            Ativa
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-semibold text-stone-600 mt-0.5">
                        {channelMeta.short}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Channel Hint */}
            <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200/80 text-[11px] text-sky-950 flex items-start gap-2 leading-snug">
              <Info className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
              <span>
                <strong>{activeAccount.label}:</strong> {WHATSAPP_CHANNEL_LABELS[activeAccount.channel].hint}{' '}
                Se você usa 2 contas no WhatsApp Web em perfis diferentes do navegador, clique em{' '}
                <strong>Copiar Link</strong> abaixo e cole na janela da conta desejada.
              </span>
            </div>

            {/* Collapsible Account Config */}
            {showAccountConfig && (
              <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                <div className="text-[11px] font-bold text-stone-700">
                  Personalize o nome e o modo de abertura de cada conta (salvo neste navegador):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {accounts.map((acc, idx) => (
                    <div key={acc.id} className="p-3 rounded-lg bg-white border border-stone-200 space-y-2">
                      <div className="text-[10px] font-mono font-bold uppercase text-stone-500">
                        Conta {idx + 1}
                      </div>
                      <input
                        type="text"
                        value={acc.label}
                        onChange={(e) => handleUpdateAccount(acc.id, { label: e.target.value })}
                        placeholder={`Nome da Conta ${idx + 1}`}
                        maxLength={60}
                        className="w-full px-2.5 py-1.5 text-xs font-semibold border border-stone-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0a3641]"
                      />
                      <select
                        value={acc.channel}
                        onChange={(e) =>
                          handleUpdateAccount(acc.id, {
                            channel: e.target.value as WhatsAppSendChannel
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#0a3641]"
                      >
                        <option value="app">App WhatsApp (Desktop / Pessoal)</option>
                        <option value="web">WhatsApp Web (Navegador)</option>
                        <option value="business_android">WhatsApp Business (Android)</option>
                        <option value="auto">Perguntar ao Aparelho (api.whatsapp.com)</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. Editable Message Box */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="wa-composer-textarea"
                className="text-xs font-extrabold text-[#0a3641] uppercase tracking-wider font-mono"
              >
                2. Edite o texto da mensagem
              </label>

              {/* Quick Templates */}
              <div className="flex flex-wrap items-center gap-1.5">
                {target.registration && (
                  <button
                    type="button"
                    onClick={() =>
                      setMessageText(formatRegistrationWhatsAppMessage(target.registration!, config))
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#0a3641] bg-stone-100 hover:bg-stone-200 border border-stone-200 rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Comprovante</span>
                  </button>
                )}
                {target.code && (
                  <button
                    type="button"
                    onClick={() => {
                      const firstName = (target.name || 'Participante').trim().split(/\s+/)[0];
                      const certUrl = `https://simposio-saude-mental-carangola.vercel.app/#certificado?code=${encodeURIComponent(
                        target.code!
                      )}`;
                      setMessageText(
                        `Olá, ${firstName}! 🎓\n\nObrigado por participar do *${config.editionTitle} ${config.regionTitle}* (SUS Carangola/MG).\n\nSeu *Certificado Oficial de ${config.certificateWorkload || 8} horas* está disponível para emissão com o código *${target.code}*.\n\nAcesse diretamente pelo link abaixo para baixar em PDF:\n${certUrl}\n\nQualquer dúvida, estamos à disposição!`
                      );
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
                    title="Preencher mensagem com código e link direto do certificado"
                  >
                    <span>Certificado (Link)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMessageText(formatGreetingWhatsAppMessage(target.name, config))}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#0a3641] bg-stone-100 hover:bg-stone-200 border border-stone-200 rounded-lg cursor-pointer"
                >
                  <span>Saudação Curta</span>
                </button>
                {savedTemplate.trim() && (
                  <button
                    type="button"
                    onClick={() =>
                      setMessageText(applyWhatsAppTemplateVariables(savedTemplate, target, config))
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
                  >
                    <Bookmark className="w-3 h-3 text-amber-700" />
                    <span>Meu Modelo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMessageText('')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                  title="Apagar texto para escrever do zero"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Limpar</span>
                </button>
              </div>
            </div>

            <textarea
              id="wa-composer-textarea"
              rows={8}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Digite ou edite livremente a mensagem que será enviada para o participante..."
              className="w-full p-3 text-xs sm:text-sm text-stone-900 bg-stone-50 focus:bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 leading-relaxed font-sans resize-y"
            />

            {/* Variable chips & Save Template Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-semibold text-stone-500 mr-1">Variáveis:</span>
                {['{nome}', '{primeiro_nome}', ...(target.code ? ['{codigo}'] : []), '{municipio}'].map(
                  (token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => handleInsertPlaceholder(token)}
                      className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-stone-100 hover:bg-stone-200 text-stone-700 rounded border border-stone-300 cursor-pointer"
                    >
                      +{token}
                    </button>
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveCurrentAsTemplate}
                  disabled={!messageText.trim()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-[#0a3641] bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {templateSavedFeedback ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-800">Salvo p/ próximos!</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-3.5 h-3.5 text-[#028090]" />
                      <span>Salvar p/ próximos envios</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {savedTemplate.trim() && (
              <label className="inline-flex items-center gap-2 text-[11px] text-stone-600 cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={useCustomAsDefault}
                  onChange={(e) => handleToggleUseCustomDefault(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-stone-300 text-emerald-600 focus:ring-emerald-600 cursor-pointer"
                />
                <span>
                  Abrir próximos participantes já usando <strong>Meu Modelo</strong> salvo (troca nome e código automaticamente)
                </span>
              </label>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3.5 bg-stone-50 border-t border-stone-200 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyText}
              disabled={!resolvedMessage.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-stone-700 bg-white hover:bg-stone-100 border border-stone-300 rounded-xl cursor-pointer transition-colors disabled:opacity-50"
            >
              {copiedText ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Texto copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-stone-500" />
                  <span>Copiar Texto</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              disabled={!resolvedMessage.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-stone-700 bg-white hover:bg-stone-100 border border-stone-300 rounded-xl cursor-pointer transition-colors disabled:opacity-50"
              title="Copia o link pronto do WhatsApp Web para colar em outro perfil/janela do navegador"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Link copiado!</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5 text-stone-500" />
                  <span>Copiar Link</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-bold text-stone-600 hover:text-stone-900 rounded-xl cursor-pointer"
            >
              Cancelar
            </button>

            {target.email && gmailDirectUrl && (
              <a
                href={gmailDirectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-extrabold text-white bg-[#0a3641] hover:bg-[#0f4b59] active:scale-[0.99] rounded-xl shadow-sm transition-all cursor-pointer"
                title={`Abrir Gmail com esta mesma mensagem para ${target.email}`}
              >
                <Mail className="w-4 h-4 text-[#ea7a38]" />
                <span>Enviar por E-mail</span>
              </a>
            )}

            <button
              type="button"
              onClick={handleSendWhatsApp}
              disabled={!resolvedMessage.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4" />
              <span>Enviar ({activeAccount.label})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
