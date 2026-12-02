/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Registration, EventConfig, PushNotificationItem } from '../types.ts';

export type WhatsAppSendChannel = 'web' | 'app' | 'business_android' | 'auto';

export interface WhatsAppAccountOption {
  id: 'conta1' | 'conta2';
  label: string;
  channel: WhatsAppSendChannel;
}

export const WHATSAPP_CHANNEL_LABELS: Record<WhatsAppSendChannel, { short: string; hint: string }> = {
  web: {
    short: 'WhatsApp Web (Navegador)',
    hint: 'Abre direto em web.whatsapp.com no navegador (ideal para a 2ª conta no PC).'
  },
  app: {
    short: 'App WhatsApp (Desktop / Pessoal)',
    hint: 'Abre direto o aplicativo WhatsApp instalado no computador ou celular.'
  },
  business_android: {
    short: 'WhatsApp Business (Android)',
    hint: 'No Android, direciona para o app WhatsApp Business; em outros sistemas, abre o seletor padrão.'
  },
  auto: {
    short: 'Perguntar ao Aparelho (Padrão)',
    hint: 'Usa api.whatsapp.com para o celular ou navegador escolher qual WhatsApp abrir.'
  }
};

export const DEFAULT_WHATSAPP_ACCOUNTS: WhatsAppAccountOption[] = [
  {
    id: 'conta1',
    label: 'WhatsApp 1 (App / Pessoal)',
    channel: 'app'
  },
  {
    id: 'conta2',
    label: 'WhatsApp 2 (Web / Institucional)',
    channel: 'web'
  }
];

/**
 * Standardizes a Brazilian phone number to 55XXXXXXXXXXX format
 */
export function cleanPhoneNumber(rawPhone?: string): string {
  if (!rawPhone) return '';
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';

  // If starts with 55 and has 12 or 13 digits, keep as is
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }

  // If 10 or 11 digits (e.g. 32999998888), prepend 55
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }

  return digits;
}

/**
 * Generates a direct WhatsApp click-to-chat URL for the chosen sending channel
 */
export function createWhatsAppChatUrl(
  phone: string,
  message: string,
  channel: WhatsAppSendChannel = 'auto',
  userAgent?: string
): string {
  const cleanPhone = cleanPhoneNumber(phone);
  const encodedText = encodeURIComponent(message);
  const query = cleanPhone ? `phone=${cleanPhone}&text=${encodedText}` : `text=${encodedText}`;

  if (channel === 'web') {
    return `https://web.whatsapp.com/send?${query}`;
  }

  if (channel === 'app') {
    return `whatsapp://send?${query}`;
  }

  if (channel === 'business_android') {
    const ua =
      userAgent !== undefined
        ? userAgent
        : typeof navigator !== 'undefined'
        ? navigator.userAgent
        : '';
    if (/android/i.test(ua)) {
      return `intent://send?${query}#Intent;scheme=whatsapp;package=com.whatsapp.w4b;end`;
    }
    return `https://api.whatsapp.com/send?${query}`;
  }

  return `https://api.whatsapp.com/send?${query}`;
}

/**
 * Generates a WhatsApp general broadcast/share URL (no specific recipient)
 */
export function createWhatsAppBroadcastUrl(
  message: string,
  channel: WhatsAppSendChannel = 'auto'
): string {
  return createWhatsAppChatUrl('', message, channel);
}

/**
 * Replaces dynamic placeholders ({nome}, {primeiro_nome}, {codigo}, {municipio}, {evento}, {data}, {horario}, {local})
 */
export function applyWhatsAppTemplateVariables(
  template: string,
  target: {
    name?: string;
    code?: string;
    city?: string;
  },
  config?: EventConfig
): string {
  const fullName = (target.name || 'Participante').trim();
  const firstName = fullName.split(/\s+/)[0] || fullName;
  const eventTitle = config
    ? `${config.editionTitle || '1º Simpósio de Saúde Mental'} ${config.regionTitle || ''}`.trim()
    : '1º Simpósio de Saúde Mental da Microrregião de Carangola';

  return template
    .replace(/\{nome\}/gi, fullName)
    .replace(/\{primeiro_nome\}/gi, firstName)
    .replace(/\{codigo\}/gi, target.code || '')
    .replace(/\{municipio\}/gi, target.city || 'Carangola')
    .replace(/\{evento\}/gi, eventTitle)
    .replace(/\{data\}/gi, config?.eventFullDate || config?.eventDate || '08 de Dezembro de 2026')
    .replace(/\{horario\}/gi, config?.eventHours || '7h30 às 16h30')
    .replace(/\{local\}/gi, config?.locationName || 'UEMG Carangola');
}

/**
 * Formats a short, friendly greeting message for general contact via WhatsApp
 */
export function formatGreetingWhatsAppMessage(
  name?: string,
  config?: EventConfig
): string {
  const title = config?.editionTitle || '1º Simpósio de Saúde Mental';
  const region = config?.regionTitle || 'da Microrregião de Carangola';
  const greetingName = name?.trim() ? ` ${name.trim()}` : '';
  return (
    `Olá${greetingName}! Entramos em contato da organização do *${title} ${region}*.\n\n` +
    `📅 *Data:* ${config?.eventFullDate || config?.eventDate || '08 de Dezembro de 2026'}\n` +
    `⏰ *Horário:* ${config?.eventHours || '7h30 às 16h30'}\n` +
    `📍 *Local:* ${config?.locationName || 'UEMG Carangola'}\n\n`
  );
}

/**
 * Formats a clean registration confirmation message for WhatsApp
 */
export function formatRegistrationWhatsAppMessage(
  reg: Registration,
  config?: EventConfig,
  originUrl?: string
): string {
  const title = config?.editionTitle || '1º Simpósio de Saúde Mental';
  const region = config?.regionTitle || 'da Microrregião de Carangola';
  const eventDate = config?.eventFullDate || config?.eventDate || '08 de Dezembro de 2026';
  const eventHours = config?.eventHours || '7h30 às 16h30';
  const location = config?.locationName || 'UEMG Carangola';
  const url = originUrl || (typeof window !== 'undefined' ? window.location.origin : '');

  return (
    `*COMPROVANTE OFICIAL DE INSCRIÇÃO · SUS*\n` +
    `*${title.toUpperCase()}*\n` +
    `${region}\n\n` +
    `Olá, *${reg.fullName}*!\n` +
    `Sua inscrição no Simpósio está *CONFIRMADA* no sistema.\n\n` +
    `🎟️ *Nº do Participante / Código:* \`${reg.code}\`\n` +
    `📅 *Data:* ${eventDate}\n` +
    `⏰ *Horário:* ${eventHours}\n` +
    `📍 *Local:* ${location}\n` +
    `🏛️ *Município:* ${reg.city} - MG\n` +
    `🎯 *Eixo:* ${reg.axisInterest}\n\n` +
    `⚠️ *Instruções Importantes:*\n` +
    `1. Apresente este código \`${reg.code}\` no credenciamento para retirar seu crachá oficial.\n` +
    `2. O certificado oficial de 8 horas será emitido no portal após o evento informando seu Nº de Participante (\`${reg.code}\`).\n\n` +
    `🔗 *Acesse a programação e materiais:*\n` +
    `${url}\n\n` +
    `_Coordenação da RAPS · Sistema Único de Saúde (SUS)_`
  );
}

/**
 * Formats an official notification/alert message for WhatsApp broadcast
 */
export function formatNotificationWhatsAppMessage(
  notif: PushNotificationItem,
  config?: EventConfig,
  originUrl?: string
): string {
  const title = config?.editionTitle || '1º Simpósio de Saúde Mental';
  const url = originUrl || (typeof window !== 'undefined' ? window.location.origin : '');

  const categoryEmoji: Record<string, string> = {
    lembrete: '⏰',
    aviso: '📢',
    material: '📚',
    certificado: '🎓',
    urgente: '🚨'
  };

  const emoji = categoryEmoji[notif.category] || '📢';

  return (
    `${emoji} *COMUNICADO OFICIAL DO SIMPÓSIO · SUS*\n` +
    `*${title.toUpperCase()}*\n\n` +
    `*${notif.title.toUpperCase()}*\n\n` +
    `${notif.body}\n\n` +
    `🔗 *Acesse o portal oficial do evento:*\n` +
    `${url}\n\n` +
    `_Transmissão Oficial RAPS · Carangola - MG_`
  );
}
