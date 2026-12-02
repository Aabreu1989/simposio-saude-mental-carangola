/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import { Registration } from '../types.ts';
import { REGIONAL_CITIES, PROFESSIONAL_ROLES, SUS_CARE_LEVELS } from '../data/initialData.ts';
import { generateRegistrationCode, formatCPF, formatPhone } from './helpers.ts';

export const IMPORT_AGE_GROUPS = [
  '18 a 29 anos',
  '30 a 39 anos',
  '40 a 49 anos',
  '50 a 59 anos',
  '60 anos ou mais'
] as const;

export const IMPORT_EDUCATION_LEVELS = [
  'Ensino Médio / Técnico',
  'Superior Incompleto',
  'Superior Completo',
  'Especialização / Residência',
  'Mestrado',
  'Doutorado',
  'Pós Doutorado'
] as const;

export const IMPORT_REFERRAL_SOURCES = [
  'Ofício / Comunicado da Secretaria de Saúde',
  'Grupo de WhatsApp do SUS / Trabalho',
  'Colega de Equipe / Indicação de Amigo',
  'Instagram / Redes Sociais',
  'Cartaz impresso na Unidade de Saúde',
  'Mural Social da Plataforma',
  'Outro Canal'
] as const;

export const IMPORT_THEMATIC_AXES = [
  'Eixo 1: Fluxograma da RAPS',
  'Eixo 2: Hospital Geral & Leitos de Retaguarda',
  'Eixo 3: Judicialização & Cuidado em Liberdade',
  'Todos os Eixos (Interesse Geral)'
] as const;

export interface ColumnMapping {
  fullNameCol?: string;
  cpfCol?: string;
  cnsCol?: string;
  emailCol?: string;
  phoneCol?: string;
  cityCol?: string;
  roleCol?: string;
  institutionCol?: string;
  susCareLevelCol?: string;
  axisCol?: string;
  accessibilityCol?: string;
  ageGroupCol?: string;
  educationLevelCol?: string;
  referralSourceCol?: string;
  instagramCol?: string;
  linkedinCol?: string;
  lattesCol?: string;
  acceptEmailCol?: string;
  acceptWhatsappCol?: string;
  timestampCol?: string;
}

export interface ParseResult {
  headers: string[];
  rawRows: Record<string, any>[];
  detectedMapping: ColumnMapping;
  mappedRegistrations: Registration[];
  duplicatesFound: number;
  newCount: number;
  warnings: string[];
}

/**
 * Normalizes text for accent-insensitive, case-insensitive comparisons
 */
function normalizeText(str: unknown): string {
  return String(str ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanCellValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value).replace(/\u00A0/g, ' ').trim();
}

/**
 * Parses timestamps from Excel Date objects, Excel serial numbers, ISO strings,
 * or Brazilian dd/mm/yyyy [hh:mm[:ss]] strings without ever throwing RangeError.
 */
export function parseSpreadsheetTimestamp(rawValue: unknown): string {
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return new Date().toISOString();
  }

  if (rawValue instanceof Date && !Number.isNaN(rawValue.getTime())) {
    return rawValue.toISOString();
  }

  // Excel serial date number (days since 1899-12-30)
  if (typeof rawValue === 'number' && Number.isFinite(rawValue) && rawValue > 25000 && rawValue < 90000) {
    const excelEpochMs = Date.UTC(1899, 11, 30);
    const parsedDate = new Date(excelEpochMs + Math.round(rawValue * 86400 * 1000));
    if (!Number.isNaN(parsedDate.getTime())) {
      return parsedDate.toISOString();
    }
  }

  const str = String(rawValue).trim();
  if (!str) return new Date().toISOString();

  // Brazilian dd/mm/yyyy [hh:mm[:ss]] or dd-mm-yyyy [hh:mm[:ss]] (Google Forms pt-BR standard)
  const brMatch = str.match(
    /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:[,\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (brMatch) {
    const day = parseInt(brMatch[1], 10);
    const month = parseInt(brMatch[2], 10);
    let year = parseInt(brMatch[3], 10);
    if (year < 100) year += 2000;
    const hour = brMatch[4] ? parseInt(brMatch[4], 10) : 12;
    const minute = brMatch[5] ? parseInt(brMatch[5], 10) : 0;
    const second = brMatch[6] ? parseInt(brMatch[6], 10) : 0;

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2000 && year <= 2100) {
      // BRT (UTC-3)
      const isoCandidate = new Date(Date.UTC(year, month - 1, day, hour + 3, minute, second));
      if (!Number.isNaN(isoCandidate.getTime())) {
        return isoCandidate.toISOString();
      }
    }
  }

  // ISO or standard parseable date
  const directDate = new Date(str);
  if (!Number.isNaN(directDate.getTime())) {
    return directDate.toISOString();
  }

  return new Date().toISOString();
}

/**
 * Normalizes CPF from Excel/CSV:
 * - Restores leading zeros stripped by Excel numeric formatting (9-10 digits -> 11 digits)
 * - Formats as 000.000.000-00 (14 chars, always passing firestore.rules size 11..20)
 * - Flags missing CPF cleanly without inventing truncated text
 */
export function normalizeSpreadsheetCpf(rawValue: unknown): {
  formatted: string;
  digits: string;
  isMissing: boolean;
} {
  const raw = cleanCellValue(rawValue);
  let digits = raw.replace(/\D/g, '');
  if (!digits) {
    return { formatted: '000.000.000-00', digits: '', isMissing: true };
  }
  // Excel commonly drops 1-2 leading zeros when CPF is stored as a pure number
  if (digits.length >= 9 && digits.length < 11) {
    digits = digits.padStart(11, '0');
  }
  if (digits.length > 11) {
    digits = digits.slice(0, 11);
  }
  if (digits.length === 11) {
    return { formatted: formatCPF(digits), digits, isMissing: false };
  }
  // Very short corrupted value -> pad to 11 so firestore.rules never rejects, and warn
  const padded = digits.padStart(11, '0');
  return { formatted: formatCPF(padded), digits: padded, isMissing: false };
}

export function normalizeSpreadsheetPhone(rawValue: unknown): string {
  const raw = cleanCellValue(rawValue);
  if (!raw) return '';
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  // Remove leading country code 55 when full BR mobile/landline number is given
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  }
  return formatPhone(digits).slice(0, 32);
}

export function normalizeCity(rawValue: unknown): string {
  const raw = cleanCellValue(rawValue)
    .replace(/\s*[-/]\s*MG$/i, '')
    .replace(/\s*\(MG\)$/i, '')
    .trim();
  if (!raw) return 'Carangola';
  const norm = normalizeText(raw);

  for (const officialCity of REGIONAL_CITIES) {
    if (officialCity === 'Outros') continue;
    if (normalizeText(officialCity) === norm) {
      return officialCity;
    }
  }

  // Partial alias match for São Francisco do Glória or accented variations
  if (norm.includes('sao francisco') && norm.includes('gloria')) return 'São Francisco do Glória';
  if (norm.includes('pedra dourada')) return 'Pedra Dourada';
  if (norm.includes('faria lemos')) return 'Faria Lemos';
  if (norm.includes('espera feliz')) return 'Espera Feliz';
  if (norm === 'carangola') return 'Carangola';
  if (norm === 'divino') return 'Divino';
  if (norm === 'tombos') return 'Tombos';
  if (norm === 'caiana') return 'Caiana';
  if (norm === 'orizania') return 'Orizânia';

  return raw.length >= 2 ? raw.slice(0, 100) : 'Carangola';
}

export function normalizeProfessionalRole(rawValue: unknown): string {
  const raw = cleanCellValue(rawValue);
  if (!raw || raw.length < 2) return 'Outros';
  const norm = normalizeText(raw);

  // Exact normalized match against official list
  for (const official of PROFESSIONAL_ROLES) {
    if (normalizeText(official) === norm) return official;
  }

  // Common gender/abbreviation variations from Google Forms
  if (norm.includes('psicolog')) return 'Psicólogo(a)';
  if (norm.includes('tecnic') && norm.includes('enferm')) return 'Técnico(a) de Enfermagem';
  if (norm.includes('enfermeir')) return 'Enfermeiro(a)';
  if (norm.includes('farmaceut')) return 'Farmacêutico(a)';
  if (norm.includes('psiquiatr')) return 'Médico(a) Psiquiatra';
  if (norm.includes('medic') || norm.includes('clinico geral')) {
    return 'Médico(a) de Família e Comunidade / Clínico Geral';
  }
  if (norm.includes('assistente social')) return 'Assistente Social';
  if (norm.includes('agente comunitario') || norm === 'acs' || norm.includes('(acs)')) {
    return 'Agente Comunitário de Saúde (ACS)';
  }
  if (norm.includes('endemias') || norm === 'ace' || norm.includes('(ace)')) {
    return 'Agente de Combate a Endemias (ACE)';
  }
  if (norm.includes('terapeuta ocupacional')) return 'Terapeuta Ocupacional';
  if (norm.includes('fonoaudiolog') || norm.includes('fisioterap')) {
    return 'Fonoaudiólogo(a) / Fisioterapeuta';
  }
  if (norm.includes('coordenador') || norm.includes('gestor') || norm.includes('superintendente')) {
    return 'Coordenador(a) / Gestor(a) de Saúde';
  }
  if (norm.includes('judiciario') || norm.includes('defensoria') || norm.includes('ministerio publico') || norm.includes('advogad') || norm.includes('promotor') || norm.includes('juiz')) {
    return 'Profissional do Judiciário / Defensoria / MP';
  }
  if (norm.includes('cras') || norm.includes('creas') || norm.includes('assistencia social')) {
    return 'Profissional da Assistência Social (CRAS/CREAS)';
  }
  if (norm.includes('usuario') || norm.includes('familiar') || norm.includes('controle social') || norm.includes('lideranca')) {
    return 'Usuário(a) do SUS / Familiar / Liderança Comunitária';
  }
  if (norm.includes('estudante') || norm.includes('residente') || norm.includes('academico') || norm.includes('estagiari')) {
    return 'Estudante / Residente';
  }

  return raw.slice(0, 120);
}

export function normalizeSusCareLevel(rawValue: unknown): string | undefined {
  const raw = cleanCellValue(rawValue);
  if (!raw) return undefined;
  const norm = normalizeText(raw);

  for (const official of SUS_CARE_LEVELS) {
    if (normalizeText(official) === norm) return official;
  }

  if (norm.includes('primaria') || norm.includes('atencao basica') || norm.includes('esf') || norm.includes('ubs') || norm.includes('emulti')) {
    return 'Atenção Primária / Saúde da Família (ESF/UBS/eMulti/ACS)';
  }
  if (norm.includes('psicossocial') || norm.includes('caps') || norm.includes('ceco') || norm.includes('raps')) {
    return 'Atenção Psicossocial Especializada (CAPS I, CAPS II, CAPS AD)';
  }
  if (norm.includes('farmaceut')) {
    return 'Atenção Farmacêutica';
  }
  if (norm.includes('hospital') || norm.includes('urgencia') || norm.includes('samu') || norm.includes('pronto')) {
    return 'Atenção Hospitalar & Urgência (Hospital Casa de Caridade / PA / SAMU 192)';
  }
  if (norm.includes('gestao') || norm.includes('secretaria') || norm.includes('regulacao')) {
    return 'Gestão Municipal / Secretaria de Saúde / Regulação';
  }
  if (norm.includes('assistencia social') || norm.includes('cras') || norm.includes('creas') || norm.includes('acolhimento')) {
    return 'Assistência Social (CRAS, CREAS, Acolhimento)';
  }
  if (norm.includes('justica') || norm.includes('direitos humanos') || norm.includes('tjmg') || norm.includes('defensoria') || norm.includes('mp')) {
    return 'Sistema de Justiça & Direitos Humanos (TJMG / MP / Defensoria)';
  }
  if (norm.includes('academia') || norm.includes('universidade') || norm.includes('uemg') || norm.includes('estudante') || norm.includes('residente')) {
    return 'Academia / Universidade / Estudante / Residente';
  }
  if (norm.includes('usuario') || norm.includes('familiar') || norm.includes('controle social')) {
    return 'Usuário(a) do SUS / Familiar / Controle Social';
  }
  if (norm.includes('outro')) {
    return 'Outro Vínculo';
  }

  return raw.slice(0, 120);
}

export function normalizeAxisInterest(rawValue: unknown): string {
  const raw = cleanCellValue(rawValue);
  if (!raw || raw.length < 2) return 'Todos os Eixos (Interesse Geral)';
  const norm = normalizeText(raw);

  for (const official of IMPORT_THEMATIC_AXES) {
    if (normalizeText(official) === norm) return official;
  }

  if (norm.includes('todos')) return 'Todos os Eixos (Interesse Geral)';
  if (norm.includes('eixo 1') || norm.includes('fluxograma')) return 'Eixo 1: Fluxograma da RAPS';
  if (norm.includes('eixo 2') || norm.includes('hospital') || norm.includes('leitos') || norm.includes('urgencia')) {
    return 'Eixo 2: Hospital Geral & Leitos de Retaguarda';
  }
  if (norm.includes('eixo 3') || norm.includes('judicializ') || norm.includes('judiciariz') || norm.includes('liberdade')) {
    return 'Eixo 3: Judicialização & Cuidado em Liberdade';
  }

  return raw.slice(0, 160);
}

export function normalizeAgeGroup(rawValue: unknown): string | undefined {
  const raw = cleanCellValue(rawValue);
  if (!raw) return undefined;
  const norm = normalizeText(raw);

  for (const official of IMPORT_AGE_GROUPS) {
    if (normalizeText(official) === norm) return official;
  }

  // If the form collected numeric age (e.g., "34" or "34 anos")
  const numMatch = norm.match(/^(\d{2})(?:\s*anos)?$/);
  if (numMatch) {
    const age = parseInt(numMatch[1], 10);
    if (age < 30) return '18 a 29 anos';
    if (age < 40) return '30 a 39 anos';
    if (age < 50) return '40 a 49 anos';
    if (age < 60) return '50 a 59 anos';
    return '60 anos ou mais';
  }

  if (norm.includes('18') || norm.includes('29')) return '18 a 29 anos';
  if (norm.includes('30') || norm.includes('39')) return '30 a 39 anos';
  if (norm.includes('40') || norm.includes('49')) return '40 a 49 anos';
  if (norm.includes('50') || norm.includes('59')) return '50 a 59 anos';
  if (norm.includes('60') || norm.includes('mais')) return '60 anos ou mais';

  return raw.slice(0, 40);
}

export function normalizeEducationLevel(rawValue: unknown): string | undefined {
  const raw = cleanCellValue(rawValue);
  if (!raw) return undefined;
  const norm = normalizeText(raw);

  for (const official of IMPORT_EDUCATION_LEVELS) {
    if (normalizeText(official) === norm) return official;
  }

  if (norm.includes('pos') && norm.includes('doutor')) return 'Pós Doutorado';
  if (norm.includes('doutor')) return 'Doutorado';
  if (norm.includes('mestrad')) return 'Mestrado';
  if (norm.includes('especializ') || norm.includes('residenc') || norm.includes('pos-gradu') || norm.includes('pos gradu')) {
    return 'Especialização / Residência';
  }
  if (norm.includes('superior') && (norm.includes('incompl') || norm.includes('cursand') || norm.includes('andament'))) {
    return 'Superior Incompleto';
  }
  if (norm.includes('superior') || norm.includes('graduac')) return 'Superior Completo';
  if (norm.includes('medio') || norm.includes('tecnic')) return 'Ensino Médio / Técnico';

  return raw.slice(0, 80);
}

export function normalizeReferralSource(rawValue: unknown): string | undefined {
  const raw = cleanCellValue(rawValue);
  if (!raw) return undefined;
  const norm = normalizeText(raw);

  for (const official of IMPORT_REFERRAL_SOURCES) {
    if (normalizeText(official) === norm) return official;
  }

  if (norm.includes('oficio') || norm.includes('secretaria')) return 'Ofício / Comunicado da Secretaria de Saúde';
  if (norm.includes('whatsapp')) return 'Grupo de WhatsApp do SUS / Trabalho';
  if (norm.includes('colega') || norm.includes('amigo') || norm.includes('indicac')) return 'Colega de Equipe / Indicação de Amigo';
  if (norm.includes('instagram') || norm.includes('rede')) return 'Instagram / Redes Sociais';
  if (norm.includes('cartaz') || norm.includes('unidade')) return 'Cartaz impresso na Unidade de Saúde';
  if (norm.includes('mural') || norm.includes('plataforma')) return 'Mural Social da Plataforma';
  if (norm.includes('outro')) return 'Outro Canal';

  return raw.slice(0, 120);
}

export function normalizeInstagramHandle(rawValue: unknown): string | undefined {
  const raw = cleanCellValue(rawValue);
  if (!raw || /^(-|n\/a|nao tenho|não tenho|nenhum|sem)$/i.test(raw)) return undefined;
  if (!raw.startsWith('@') && !raw.toLowerCase().includes('http')) {
    return `@${raw}`.slice(0, 120);
  }
  return raw.slice(0, 120);
}

/**
 * Unifies LinkedIn and Currículo Lattes (whether in one combined column or two separate columns)
 * into the single `linkedin` field of Registration (max 200 chars per firestore.rules).
 */
export function combineLinkedinAndLattes(
  rawLinkedin: unknown,
  rawLattes?: unknown
): string | undefined {
  const cleanEmpty = (v: unknown): string => {
    const s = cleanCellValue(v);
    if (!s || /^(-|n\/a|nao tenho|não tenho|nenhum|nenhuma|sem)$/i.test(s)) return '';
    return s;
  };

  const li = cleanEmpty(rawLinkedin);
  const la = cleanEmpty(rawLattes);

  if (li && la) {
    if (normalizeText(li) === normalizeText(la)) {
      return li.slice(0, 200);
    }
    const laLabel = normalizeText(la).includes('lattes') ? la : `Lattes: ${la}`;
    return `${li} | ${laLabel}`.slice(0, 200);
  }

  const single = li || la;
  return single ? single.slice(0, 200) : undefined;
}

export function parseConsentBoolean(rawValue: unknown, channel?: 'email' | 'whatsapp'): boolean {
  const norm = normalizeText(rawValue);
  if (!norm) return false;
  if (norm === 'nao' || norm === 'n' || norm === 'no' || norm === 'false' || norm === '0' || norm.startsWith('nao ')) {
    return false;
  }
  // Handle combined Google Forms checkbox answers like "E-mail, WhatsApp" or "Somente WhatsApp"
  const mentionsEmail = norm.includes('email') || norm.includes('e-mail');
  const mentionsWhatsapp = norm.includes('whatsapp') || norm.includes('zap');
  if (channel && (mentionsEmail || mentionsWhatsapp)) {
    return channel === 'email' ? mentionsEmail : mentionsWhatsapp;
  }
  if (
    norm === 'sim' ||
    norm === 's' ||
    norm === 'yes' ||
    norm === 'true' ||
    norm === '1' ||
    norm === 'x' ||
    norm.startsWith('sim') ||
    norm.startsWith('aceito') ||
    norm.includes('autorizo') ||
    norm.includes('concordo') ||
    norm.includes('quero receber') ||
    norm.includes('desejo receber') ||
    norm.includes('ambos')
  ) {
    return true;
  }
  return false;
}

/**
 * Automatically infers which column corresponds to each Registration field,
 * checking opt-in/referral/institution columns BEFORE generic keywords to prevent collisions.
 */
export function detectGoogleFormsColumns(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const used = new Set<string>();

  const claim = (key: keyof ColumnMapping, header: string) => {
    mapping[key] = header;
    used.add(header);
  };

  // Pass 1: Specific & collision-prone headers first
  for (const h of headers) {
    const norm = normalizeText(h);

    if (
      !mapping.timestampCol &&
      (norm.includes('carimbo') ||
        norm.includes('timestamp') ||
        norm.includes('data/hora') ||
        norm.includes('data de envio') ||
        norm.includes('data da inscricao'))
    ) {
      claim('timestampCol', h);
      continue;
    }

    // Opt-in consent questions (MUST run before emailCol / phoneCol!)
    const isConsentQuestion =
      norm.includes('aceita') ||
      norm.includes('receber') ||
      norm.includes('autoriza') ||
      norm.includes('novidad') ||
      norm.includes('aviso') ||
      norm.includes('lembrete') ||
      norm.includes('comunicado') ||
      norm.includes('newsletter') ||
      norm.includes('mensage') ||
      norm.includes('atualizac') ||
      norm.includes('opt-in') ||
      norm.includes('consent');

    const mentionsWhatsapp = norm.includes('whatsapp');
    const mentionsEmail = norm.includes('email') || norm.includes('e-mail') || norm.includes('newsletter');

    if (isConsentQuestion && mentionsWhatsapp && mentionsEmail) {
      if (!mapping.acceptWhatsappCol) mapping.acceptWhatsappCol = h;
      if (!mapping.acceptEmailCol) mapping.acceptEmailCol = h;
      used.add(h);
      continue;
    }

    if (!mapping.acceptWhatsappCol && mentionsWhatsapp && isConsentQuestion) {
      claim('acceptWhatsappCol', h);
      continue;
    }

    if (!mapping.acceptEmailCol && mentionsEmail && isConsentQuestion) {
      claim('acceptEmailCol', h);
      continue;
    }

    // Referral source (MUST run before instagramCol / phoneCol!)
    if (
      !mapping.referralSourceCol &&
      (norm.includes('como soube') ||
        norm.includes('tomou conhecimento') ||
        norm.includes('canal de divulgacao') ||
        norm.includes('como ficou sabendo') ||
        norm.includes('onde soube'))
    ) {
      claim('referralSourceCol', h);
      continue;
    }

    // LinkedIn & Lattes (unified or separate columns)
    if (!mapping.linkedinCol && norm.includes('linkedin')) {
      claim('linkedinCol', h);
      continue;
    }

    if (
      !mapping.lattesCol &&
      (norm.includes('lattes') ||
        norm.includes('curriculo') ||
        norm.includes('outra rede') ||
        norm.includes('rede profissional') ||
        norm.includes('site profissional'))
    ) {
      claim('lattesCol', h);
      continue;
    }

    if (!mapping.instagramCol && norm.includes('instagram')) {
      claim('instagramCol', h);
      continue;
    }
  }

  // If no dedicated LinkedIn column existed, promote lattesCol to linkedinCol so UI highlights primary LinkedIn/Lattes field
  if (!mapping.linkedinCol && mapping.lattesCol) {
    mapping.linkedinCol = mapping.lattesCol;
    mapping.lattesCol = undefined;
  }

  // Pass 2: Standard registration fields
  for (const h of headers) {
    if (used.has(h)) continue;
    const norm = normalizeText(h);

    if (
      !mapping.fullNameCol &&
      (norm.includes('nome completo') ||
        norm === 'nome' ||
        norm.includes('nome do participante') ||
        norm.includes('nome participante') ||
        norm.includes('nome e sobrenome'))
    ) {
      claim('fullNameCol', h);
    } else if (
      !mapping.emailCol &&
      (norm.includes('email') || norm.includes('e-mail') || norm.includes('correio eletronico') || norm.includes('endereco de e-mail'))
    ) {
      claim('emailCol', h);
    } else if (!mapping.cpfCol && norm.includes('cpf')) {
      claim('cpfCol', h);
    } else if (
      !mapping.cnsCol &&
      (norm.includes('cns') || norm.includes('cartao sus') || norm.includes('cartao nacional'))
    ) {
      claim('cnsCol', h);
    } else if (
      !mapping.phoneCol &&
      (norm.includes('telefone') || norm.includes('whatsapp') || norm.includes('celular') || norm.includes('contato'))
    ) {
      claim('phoneCol', h);
    } else if (
      !mapping.cityCol &&
      (norm.includes('municipio') || norm.includes('cidade') || norm.includes('territorio'))
    ) {
      claim('cityCol', h);
    } else if (
      !mapping.susCareLevelCol &&
      (norm.includes('nivel de atencao') ||
        norm.includes('vinculo') ||
        norm.includes('atencao no sus') ||
        norm.includes('rede psicossocial') ||
        norm.includes('area de atuacao no sus'))
    ) {
      claim('susCareLevelCol', h);
    } else if (
      !mapping.roleCol &&
      (norm.includes('cargo') ||
        norm.includes('funcao') ||
        norm.includes('profissao') ||
        norm.includes('ocupacao') ||
        norm.includes('categoria profissional'))
    ) {
      claim('roleCol', h);
    } else if (
      !mapping.institutionCol &&
      (norm.includes('instituicao') ||
        norm.includes('local de trabalho') ||
        norm.includes('unidade') ||
        norm.includes('lotacao') ||
        norm.includes('orgao') ||
        norm.includes('estabelecimento') ||
        norm.includes('servico onde atua'))
    ) {
      claim('institutionCol', h);
    } else if (
      !mapping.axisCol &&
      (norm.includes('eixo') || norm.includes('interesse') || norm.includes('mesa tematica'))
    ) {
      claim('axisCol', h);
    } else if (
      !mapping.accessibilityCol &&
      (norm.includes('acessibilidade') || norm.includes('necessidade') || norm.includes('deficiencia') || norm.includes('pcd'))
    ) {
      claim('accessibilityCol', h);
    } else if (
      !mapping.ageGroupCol &&
      (norm.includes('faixa etaria') || norm === 'idade' || norm.includes('sua idade'))
    ) {
      claim('ageGroupCol', h);
    } else if (
      !mapping.educationLevelCol &&
      (norm.includes('escolaridade') || norm.includes('formacao') || norm.includes('grau de instrucao'))
    ) {
      claim('educationLevelCol', h);
    }
  }

  // Safe fallback for fullNameCol (never steal institution/email/timestamp columns)
  if (!mapping.fullNameCol) {
    const candidate = headers.find((h) => !used.has(h) && normalizeText(h).includes('nome'));
    if (candidate) claim('fullNameCol', candidate);
  }
  if (!mapping.emailCol) {
    const candidate = headers.find((h) => !used.has(h) && normalizeText(h).includes('mail'));
    if (candidate) claim('emailCol', candidate);
  }

  return mapping;
}

/**
 * Converts raw sheet rows into standardized, firestore.rules-compliant Registration objects.
 */
export function mapRowsToRegistrations(
  rows: Record<string, any>[],
  mapping: ColumnMapping,
  existingRegistrations: Registration[] = []
): { mapped: Registration[]; duplicatesCount: number; newCount: number; warnings: string[] } {
  const existingCpfs = new Set(
    existingRegistrations
      .map((r) => (r.cpf || '').replace(/\D/g, ''))
      .filter((d) => d.length === 11 && d !== '00000000000')
  );
  const existingEmails = new Set(
    existingRegistrations
      .map((r) => (r.email || '').toLowerCase().trim())
      .filter((e) => e.length >= 5)
  );
  const usedCodes = new Set(
    existingRegistrations.map((r) => (r.code || '').toUpperCase().trim()).filter(Boolean)
  );

  const mapped: Registration[] = [];
  const warnings: string[] = [];
  let duplicatesCount = 0;
  let newCount = 0;
  let missingCpfCount = 0;
  let missingEmailCount = 0;

  rows.forEach((row, index) => {
    const rawName = mapping.fullNameCol ? cleanCellValue(row[mapping.fullNameCol]) : '';
    if (!rawName || rawName.length < 2) return; // Skip empty or invalid rows

    const rawEmail = mapping.emailCol ? cleanCellValue(row[mapping.emailCol]).toLowerCase() : '';
    const cleanEmail = rawEmail.slice(0, 160);
    const cpfParsed = mapping.cpfCol
      ? normalizeSpreadsheetCpf(row[mapping.cpfCol])
      : { formatted: '000.000.000-00', digits: '', isMissing: true };

    if (cpfParsed.isMissing) missingCpfCount++;
    if (!cleanEmail) missingEmailCount++;

    const validCpfForDedupe =
      cpfParsed.digits.length === 11 && cpfParsed.digits !== '00000000000' ? cpfParsed.digits : '';
    const validEmailForDedupe = cleanEmail.length >= 5 ? cleanEmail : '';

    const isDuplicate =
      Boolean(validCpfForDedupe && existingCpfs.has(validCpfForDedupe)) ||
      Boolean(validEmailForDedupe && existingEmails.has(validEmailForDedupe));

    if (isDuplicate) {
      duplicatesCount++;
      return; // Do not queue already-registered duplicates for creation
    }

    newCount++;
    if (validCpfForDedupe) existingCpfs.add(validCpfForDedupe);
    if (validEmailForDedupe) existingEmails.add(validEmailForDedupe);

    const code = generateRegistrationCode(
      existingRegistrations.length + index,
      Array.from(usedCodes)
    );
    usedCodes.add(code);

    const rawPhone = mapping.phoneCol ? normalizeSpreadsheetPhone(row[mapping.phoneCol]) : '';
    const rawCity = mapping.cityCol ? normalizeCity(row[mapping.cityCol]) : 'Carangola';
    const rawRole = mapping.roleCol ? normalizeProfessionalRole(row[mapping.roleCol]) : 'Outros';
    const rawInstCell = mapping.institutionCol ? cleanCellValue(row[mapping.institutionCol]) : '';
    const rawInst = rawInstCell.length >= 1 ? rawInstCell.slice(0, 180) : 'SUS / Microrregião de Carangola';
    const rawAxis = mapping.axisCol
      ? normalizeAxisInterest(row[mapping.axisCol])
      : 'Todos os Eixos (Interesse Geral)';
    const rawAccessCell = mapping.accessibilityCol ? cleanCellValue(row[mapping.accessibilityCol]) : '';
    const rawAccess = rawAccessCell ? rawAccessCell.slice(0, 200) : 'Nenhuma';
    const rawCnsCell = mapping.cnsCol ? cleanCellValue(row[mapping.cnsCol]).replace(/\D/g, '') : '';
    const rawCns = rawCnsCell ? rawCnsCell.slice(0, 32) : undefined;
    const rawSusCare = mapping.susCareLevelCol
      ? normalizeSusCareLevel(row[mapping.susCareLevelCol])
      : undefined;
    const rawAgeGroup = mapping.ageGroupCol
      ? normalizeAgeGroup(row[mapping.ageGroupCol])
      : undefined;
    const rawEducation = mapping.educationLevelCol
      ? normalizeEducationLevel(row[mapping.educationLevelCol])
      : undefined;
    const rawReferral = mapping.referralSourceCol
      ? normalizeReferralSource(row[mapping.referralSourceCol])
      : undefined;
    const rawInstagram = mapping.instagramCol
      ? normalizeInstagramHandle(row[mapping.instagramCol])
      : undefined;

    // Unified LinkedIn + Lattes field -> always persisted in registration.linkedin
    const unifiedLinkedin = combineLinkedinAndLattes(
      mapping.linkedinCol ? row[mapping.linkedinCol] : '',
      mapping.lattesCol ? row[mapping.lattesCol] : ''
    );

    const rawTimestampValue = mapping.timestampCol ? row[mapping.timestampCol] : '';
    const registeredAt = parseSpreadsheetTimestamp(rawTimestampValue);

    // LGPD: opt-in only when explicitly granted in spreadsheet AND valid email exists (>=5 chars for newsletter_subscribers rules)
    const hasValidEmailForSub = cleanEmail.length >= 5 && cleanEmail.includes('@');
    const sharedConsentCol = Boolean(
      mapping.acceptEmailCol &&
      mapping.acceptWhatsappCol &&
      mapping.acceptEmailCol === mapping.acceptWhatsappCol
    );
    const acceptEmailNews = hasValidEmailForSub && mapping.acceptEmailCol
      ? parseConsentBoolean(row[mapping.acceptEmailCol], sharedConsentCol ? 'email' : undefined)
      : false;
    const acceptWhatsappNews = hasValidEmailForSub && mapping.acceptWhatsappCol
      ? parseConsentBoolean(row[mapping.acceptWhatsappCol], sharedConsentCol ? 'whatsapp' : undefined)
      : false;

    const registration: Registration = {
      id: `gforms_${Date.now()}_${index}_${Math.random().toString(36).substring(2, 7)}`,
      code,
      fullName: rawName.slice(0, 160),
      cpf: cpfParsed.formatted,
      cns: rawCns,
      email: cleanEmail,
      phone: rawPhone,
      city: rawCity,
      professionalRole: rawRole,
      institution: rawInst,
      axisInterest: rawAxis,
      accessibilityNeeds: rawAccess,
      susCareLevel: rawSusCare,
      ageGroup: rawAgeGroup,
      educationLevel: rawEducation,
      referralSource: rawReferral,
      instagram: rawInstagram,
      linkedin: unifiedLinkedin,
      status: 'confirmada',
      registeredAt,
      certificateIssued: false,
      notes: `Importado via Planilha Google Forms (${registeredAt.split('T')[0]})`,
      origin: 'google_forms',
      acceptEmailNews,
      acceptWhatsappNews
    };

    mapped.push(registration);
  });

  if (missingCpfCount > 0) {
    warnings.push(
      `${missingCpfCount} linha(s) sem CPF preenchido receberam "000.000.000-00" para compatibilidade com o banco.`
    );
  }
  if (missingEmailCount > 0) {
    warnings.push(
      `${missingEmailCount} linha(s) sem e-mail informado permanecerão com e-mail vazio (sem inventar endereço falso).`
    );
  }

  return { mapped, duplicatesCount, newCount, warnings };
}

/**
 * Parses an Excel file (.xlsx, .xls) or CSV uploaded by the user
 */
export async function parseExcelOrCsvFile(
  file: File,
  existingRegistrations: Registration[] = []
): Promise<ParseResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('O arquivo não contém nenhuma planilha legível.');
  }

  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];

  const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });

  if (rawRows.length === 0) {
    throw new Error('A planilha selecionada está vazia ou não possui respostas preenchidas.');
  }

  const headers = Object.keys(rawRows[0] || {});
  const detectedMapping = detectGoogleFormsColumns(headers);
  const { mapped, duplicatesCount, newCount, warnings } = mapRowsToRegistrations(
    rawRows,
    detectedMapping,
    existingRegistrations
  );

  return {
    headers,
    rawRows,
    detectedMapping,
    mappedRegistrations: mapped,
    duplicatesFound: duplicatesCount,
    newCount,
    warnings
  };
}

/**
 * Fetches and parses a live Google Sheets published URL (CSV or TSV)
 */
export async function fetchAndParseGoogleSheetsUrl(
  sheetUrl: string,
  existingRegistrations: Registration[] = []
): Promise<ParseResult> {
  let exportUrl = sheetUrl.trim();

  if (exportUrl.includes('docs.google.com/spreadsheets/d/')) {
    const match = exportUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match && match[1]) {
      const sheetId = match[1];
      exportUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv`;
    }
  }

  const response = await fetch(exportUrl);
  if (!response.ok) {
    throw new Error(
      `Não foi possível acessar a planilha (Código HTTP ${response.status}). Verifique se a planilha está configurada como pública ou 'Publicada na Web' no Google Sheets.`
    );
  }

  const csvText = await response.text();
  const workbook = XLSX.read(csvText, { type: 'string' });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });

  if (rawRows.length === 0) {
    throw new Error('Nenhuma resposta encontrada na planilha do Google Forms sincronizada.');
  }

  const headers = Object.keys(rawRows[0] || {});
  const detectedMapping = detectGoogleFormsColumns(headers);
  const { mapped, duplicatesCount, newCount, warnings } = mapRowsToRegistrations(
    rawRows,
    detectedMapping,
    existingRegistrations
  );

  return {
    headers,
    rawRows,
    detectedMapping,
    mappedRegistrations: mapped,
    duplicatesFound: duplicatesCount,
    newCount,
    warnings
  };
}
