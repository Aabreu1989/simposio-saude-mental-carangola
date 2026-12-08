/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Registration, EventConfig } from '../types.ts';
import {
  formatCPF,
  getCertificateDesign,
  sanitizeCertificateBannerUrl,
  formatCertificateBodyText
} from './helpers.ts';
import { sanitizeSignatureImageUrl } from './signatureProcessor.ts';

const escapeHtml = (value: unknown): string => {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const safeCssColor = (color: string | undefined, fallback: string): string => {
  const clean = (color || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(clean) ? clean : fallback;
};

/**
 * Generates a 100% self-contained, pure-Hex/RGBA A4 Landscape (1122x794 / 297x210mm) HTML document
 * matching CertificateSheet pixel-for-pixel, with zero Tailwind v4 oklch() stylesheets so both
 * html2pdf.js (real PDF export) and window.print() work reliably across every device and browser.
 */
export const generateCertificateHTML = (
  attendee: Registration,
  config: EventConfig,
  options?: { embedForPdfCapture?: boolean }
): string => {
  const cpfDigits = (attendee.cpf || '').replace(/\D/g, '');
  const hasValidCpf = cpfDigits.length === 11 && cpfDigits !== '00000000000';
  const formattedCpf = hasValidCpf ? formatCPF(attendee.cpf) : attendee.code;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const design = getCertificateDesign(config);
  const bodyText = formatCertificateBodyText(design.bodyTemplate, config);
  const rawBadgeLabel = (design.badgeLabel || '').trim();
  const visibleBadgeLabel = /^certificado oficial de participa[cç][aã]o$/i.test(rawBadgeLabel)
    ? ''
    : rawBadgeLabel;

  const primaryColor = safeCssColor(design.primaryColor, '#083543');
  const accentColor = safeCssColor(design.accentColor, '#ea7a38');
  const secondaryColor = safeCssColor(design.secondaryColor, '#0e7b86');
  const backgroundColor = safeCssColor(design.backgroundColor, '#faf7f1');

  const safeCleanBanner = design.showBannerImage
    ? sanitizeCertificateBannerUrl(design.bannerImageUrl)
    : '';
  const bannerSrc = safeCleanBanner
    ? safeCleanBanner.startsWith('http')
      ? safeCleanBanner
      : `${origin}${safeCleanBanner}`
    : '';

  const sig1Raw = sanitizeSignatureImageUrl(design.signature1ImageUrl);
  const sig2Raw = sanitizeSignatureImageUrl(design.signature2ImageUrl);
  const sig3Raw = sanitizeSignatureImageUrl(design.signature3ImageUrl);
  const resolveSigSrc = (raw: string) =>
    raw ? (raw.startsWith('data:') || raw.startsWith('http') ? raw : `${origin}${raw}`) : '';
  const sig1Src = resolveSigSrc(sig1Raw);
  const sig2Src = resolveSigSrc(sig2Raw);
  const sig3Src = resolveSigSrc(sig3Raw);

  const signers = [
    {
      name: design.signature1Name || 'Gisella Loiola Consensa',
      role: design.signature1Role || 'Secretária Municipal de Saúde',
      org: design.signature1Org || 'Secretaria Municipal de Saúde · Carangola/MG',
      src: sig1Src
    },
    {
      name: design.signature2Name || 'Christine Vianna',
      role: design.signature2Role || 'Arteterapeuta · Supervisora Clínico-Institucional da RAPS',
      org: design.signature2Org || 'Rede de Atenção Psicossocial · Carangola/MG',
      src: sig2Src
    },
    {
      name: design.signature3Name || 'Camila Oliveira Carneiro Lima',
      role: design.signature3Role || 'Fisioterapeuta · Superintendente de Saúde Mental',
      org: design.signature3Org || 'Superintendência de Saúde Mental · Carangola/MG',
      src: sig3Src
    }
  ];

  const fontStack =
    design.fontFamily === 'serif'
      ? 'Georgia, "Times New Roman", Times, serif'
      : '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

  const isClassic = design.layoutTheme === 'institutional_classic';
  const isModernClean = design.layoutTheme === 'modern_clean';
  const isRapsWaves = !isClassic && !isModernClean;
  const outerBorderCss =
    design.borderStyle === 'double'
      ? `6px solid ${primaryColor}`
      : design.borderStyle === 'classic'
        ? `4px solid ${primaryColor}`
        : '1px solid rgba(8, 53, 67, 0.18)';

  const nameFontSize = attendee.fullName.length > 36 ? '21px' : '25px';
  const embedMode = Boolean(options?.embedForPdfCapture);

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Certificado Oficial - ${escapeHtml(attendee.fullName)} - ${escapeHtml(attendee.code)}</title>
  <style>
    @page {
      size: 297mm 210mm;
      size: A4 landscape !important;
      margin: 0 !important;
    }
    *, *:before, *:after {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      font-family: ${fontStack};
      color: #1e293b;
      background: ${embedMode ? backgroundColor : '#ece7de'};
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .screen-control-bar {
      position: sticky;
      top: 0;
      z-index: 1000;
      background: ${primaryColor};
      color: #ffffff;
      padding: 10px 20px;
      display: ${embedMode ? 'none' : 'flex'};
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.16);
      border-bottom: 3px solid ${accentColor};
    }
    .screen-control-bar .title {
      font-size: 13px;
      font-weight: 700;
    }
    .screen-control-bar .actions {
      display: flex;
      gap: 10px;
    }
    .btn-action {
      background: ${accentColor};
      color: #ffffff;
      border: none;
      padding: 7px 16px;
      border-radius: 7px;
      font-weight: 700;
      font-size: 12px;
      cursor: pointer;
    }
    .btn-secondary {
      background: rgba(255, 255, 255, 0.16);
      border: 1px solid rgba(255, 255, 255, 0.35);
    }
    .certificate-sheet {
      width: 1122px;
      height: 794px;
      margin: ${embedMode ? '0' : '16px auto'};
      background-color: ${backgroundColor};
      border: ${outerBorderCss};
      position: relative;
      overflow: hidden;
      font-family: ${fontStack};
      color: #1e293b;
      box-shadow: ${embedMode ? 'none' : '0 16px 40px rgba(8, 53, 67, 0.16)'};
    }
    @media print {
      @page {
        size: A4 landscape !important;
        margin: 0 !important;
      }
      .screen-control-bar {
        display: none !important;
      }
      html, body {
        width: 297mm !important;
        height: 210mm !important;
        margin: 0 !important;
        padding: 0 !important;
        background: ${backgroundColor} !important;
        overflow: hidden !important;
      }
      .certificate-sheet {
        width: 297mm !important;
        height: 210mm !important;
        margin: 0 !important;
        box-shadow: none !important;
        page-break-inside: avoid !important;
        page-break-after: avoid !important;
        break-inside: avoid !important;
      }
    }
  </style>
</head>
<body>
  <div class="screen-control-bar">
    <div class="title">🎓 Certificado Oficial de Participação · ${escapeHtml(attendee.fullName)} (${escapeHtml(attendee.code)})</div>
    <div class="actions">
      <button class="btn-action" onclick="window.print()">🖨️ Salvar como PDF / Imprimir (A4 Paisagem)</button>
      <button class="btn-action btn-secondary" onclick="window.close()">✕ Fechar</button>
    </div>
  </div>

  <div id="cert-sheet-capture" class="certificate-sheet">
    ${
      isRapsWaves
        ? embedMode
          ? `<div style="position:absolute;top:0;right:0;bottom:0;left:0;width:1122px;height:794px;background-image:url('${escapeHtml(origin)}/assets/certificado-fundo-aquarela-carangola.jpg');background-size:cover;background-position:center;background-repeat:no-repeat;pointer-events:none;z-index:0;"></div>`
          : `<img src="${escapeHtml(origin)}/assets/certificado-fundo-aquarela-carangola.jpg" alt="" style="position:absolute;top:0;right:0;bottom:0;left:0;width:100%;height:100%;object-fit:cover;pointer-events:none;z-index:0;" />`
        : ''
    }

    ${isClassic ? `
      <div style="position:absolute;top:14px;right:14px;bottom:14px;left:14px;border:2px solid ${accentColor};border-radius:8px;pointer-events:none;z-index:0;"></div>
      <div style="position:absolute;top:20px;right:20px;bottom:20px;left:20px;border:1px solid ${primaryColor};opacity:0.25;border-radius:6px;pointer-events:none;z-index:0;"></div>
    ` : ''}

    ${isModernClean ? `
      <div style="position:absolute;top:0;bottom:0;left:0;width:10px;background:linear-gradient(180deg, ${primaryColor} 0%, ${secondaryColor} 55%, ${accentColor} 100%);z-index:0;"></div>
      <div style="position:absolute;top:0;left:0;right:0;height:5px;background:linear-gradient(90deg, ${primaryColor} 0%, ${secondaryColor} 60%, ${accentColor} 100%);z-index:0;"></div>
    ` : ''}

    ${isRapsWaves && design.borderStyle !== 'minimal' ? `
      <div style="position:absolute;top:12px;right:12px;bottom:12px;left:12px;border:${design.borderStyle === 'double' ? `2px solid ${accentColor}` : `1px solid ${primaryColor}`};opacity:${design.borderStyle === 'double' ? '0.55' : '0.22'};border-radius:10px;pointer-events:none;z-index:1;"></div>
    ` : ''}

    ${design.showWatermark ? `
      <div style="position:absolute;top:0;right:0;bottom:0;left:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:1;opacity:0.035;">
        <span style="font-size:170px;font-weight:900;letter-spacing:0.18em;text-transform:uppercase;color:${primaryColor};">${escapeHtml(design.watermarkText || 'SUS')}</span>
      </div>
    ` : ''}

    ${!isRapsWaves && design.showBottomWaves ? `
      <div style="position:absolute;left:0;right:0;bottom:0;height:54px;pointer-events:none;z-index:1;line-height:0;">
        <svg viewBox="0 0 1200 60" preserveAspectRatio="none" style="width:100%;height:100%;display:block;">
          <path d="M0,26 C240,0 460,54 740,22 C940,0 1090,34 1200,18 L1200,60 L0,60 Z" fill="${accentColor}" fill-opacity="0.88" />
          <path d="M0,34 C280,14 520,58 820,30 C1010,12 1120,40 1200,28 L1200,60 L0,60 Z" fill="${primaryColor}" fill-opacity="0.94" />
          <path d="M0,45 C320,32 600,56 920,38 C1080,30 1150,48 1200,42 L1200,60 L0,60 Z" fill="${secondaryColor}" fill-opacity="0.85" />
        </svg>
      </div>
    ` : ''}

    <div style="position:relative;z-index:2;width:100%;height:100%;padding:16px 38px 16px 40px;display:flex;flex-direction:column;justify-content:flex-start;gap:8px;">
      ${bannerSrc ? `
        <div style="width:${isRapsWaves ? '780px' : '100%'};height:38px;border-radius:8px;overflow:hidden;border:1px solid #d8d1c4;margin-bottom:6px;">
          <img src="${escapeHtml(bannerSrc)}" alt="Banner" style="width:100%;height:100%;object-fit:cover;display:block;" />
        </div>
      ` : ''}

      <!-- 1. Header -->
      <div style="padding-right:${isRapsWaves ? '260px' : '0px'};">
        <div style="display:flex;align-items:center;gap:14px;">
          <div style="width:94px;height:94px;border-radius:50%;background-color:#ffffff;border:1.5px solid rgba(14,123,134,0.28);box-shadow:0 3px 10px rgba(8,53,67,0.09);padding:0;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">
            <img src="${escapeHtml(origin)}/assets/logo-sus-oficial.jpg" alt="SUS - Sistema Único de Saúde" style="width:94px;height:94px;border-radius:50%;object-fit:cover;display:block;" />
          </div>

          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:6px;">
              <div style="min-width:0;">
                <div style="font-size:10.5px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#334155;margin-bottom:2px;">${escapeHtml(design.institutionTopLine)}</div>
                <div style="font-size:12.5px;font-weight:800;color:${primaryColor};line-height:1.18;">${escapeHtml(design.institutionName)}</div>
                <div style="font-size:10.5px;color:#334155;font-weight:600;">${escapeHtml(design.institutionSub)}</div>
              </div>
            </div>

            <div>
              <div style="font-size:21.5px;font-weight:900;line-height:1.15;letter-spacing:-0.02em;color:${primaryColor};">
                <span>${escapeHtml(config.editionTitle || '1º Simpósio de Saúde Mental')}</span>
                <span style="color:${secondaryColor};font-weight:800;"> ${escapeHtml(config.regionTitle || 'da Microrregião de Carangola')}</span>
              </div>
              <svg viewBox="0 0 460 18" preserveAspectRatio="none" style="width:440px;height:11px;display:block;margin-top:6px;">
                <path d="M2,13 C125,3 295,12 456,2 C335,17 155,14 2,13 Z" fill="${accentColor}" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <!-- 2. Diploma Declaration -->
      <div style="margin-top:4px;">
        <div style="display:flex;align-items:center;justify-content:center;gap:14px;margin-bottom:8px;text-align:center;">
          <h1 style="margin:0;font-size:50px;font-weight:900;letter-spacing:0.16em;text-transform:uppercase;color:${primaryColor};line-height:1.0;">${escapeHtml(design.mainTitle || 'CERTIFICADO')}</h1>
          ${visibleBadgeLabel !== '' ? `<span style="display:inline-block;background-color:#084955;color:#ffffff;font-size:10.5px;font-weight:800;letter-spacing:0.07em;text-transform:uppercase;padding:${embedMode ? '2px 14px 7px 14px' : '4.5px 14px'};border-radius:999px;">${escapeHtml(visibleBadgeLabel)}</span>` : ''}
        </div>

        <div style="padding-right:${isRapsWaves ? '245px' : '0px'};">
          <div style="font-size:11.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.13em;color:${secondaryColor};margin-bottom:4px;">
            ${escapeHtml(design.preNameText || 'Certificamos formalmente que')}
          </div>

          <!-- Participant Name + Dedicated Accent Bar BELOW (never overlapping letters) -->
          <div style="margin-bottom:11px;">
            <div style="display:inline-block;max-width:100%;">
              <div style="font-size:${nameFontSize};font-weight:900;color:${primaryColor};letter-spacing:0.01em;line-height:1.2;">
                ${escapeHtml(attendee.fullName.toUpperCase())}
              </div>
              <div style="width:100%;height:3px;background:linear-gradient(90deg, ${accentColor} 0%, ${secondaryColor} 100%);margin-top:${embedMode ? '9px' : '5px'};border-radius:999px;"></div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
            ${
              hasValidCpf
                ? `<span style="display:inline-block;background-color:rgba(255,255,255,0.94);border:1px solid rgba(8,53,67,0.18);border-radius:7px;padding:${embedMode ? '2px 12px 7px 12px' : '4.5px 12px'};font-size:12px;line-height:1.3;color:#1e293b;margin-right:8px;margin-bottom:4px;">
              CPF: <strong style="color:${primaryColor};font-family:'Courier New',Courier,monospace;">${escapeHtml(formattedCpf)}</strong>
            </span>`
                : ''
            }
            <span style="display:inline-block;background-color:rgba(255,255,255,0.94);border:1px solid rgba(8,53,67,0.18);border-radius:7px;padding:${embedMode ? '2px 12px 7px 12px' : '4.5px 12px'};font-size:12px;line-height:1.3;color:#1e293b;margin-right:8px;margin-bottom:4px;">
              Profissão: <strong style="color:${primaryColor};">${escapeHtml(attendee.professionalRole)}</strong>
            </span>
            <span style="display:inline-block;background-color:rgba(255,255,255,0.94);border:1px solid rgba(8,53,67,0.18);border-radius:7px;padding:${embedMode ? '2px 12px 7px 12px' : '4.5px 12px'};font-size:12px;line-height:1.3;color:#1e293b;margin-bottom:4px;">
              Município: <strong style="color:${primaryColor};">${escapeHtml(attendee.city)} - MG</strong>
            </span>
          </div>

          <div style="border-left:4px solid ${secondaryColor};padding:2px 0 2px 16px;">
            <p style="margin:0;font-size:14.5px;line-height:1.46;color:#0f172a;font-weight:500;">${escapeHtml(bodyText)}</p>
            ${design.footerQuote && design.footerQuote.trim() !== '' ? `<p style="margin:5px 0 0 0;font-size:12.5px;font-style:italic;font-weight:600;color:${secondaryColor};">“${escapeHtml(design.footerQuote)}”</p>` : ''}
          </div>
        </div>
      </div>

      <!-- 3. Eixos Temáticos (Refined Scientific Institutional Panel — 100% crisp in PDF & Print) -->
      ${design.showThematicAxes ? `
        <div style="width:100%;max-width:860px;margin:12px auto 0 auto;">
          <div style="background-color:rgba(255,255,255,0.93);border:1.2px solid rgba(8,53,67,0.16);border-radius:12px;padding:11px 22px 13px 22px;">
            <div style="display:flex;align-items:center;justify-content:center;margin-bottom:10px;">
              <div style="flex:1;height:1px;background:linear-gradient(90deg, transparent 0%, rgba(14,123,134,0.38) 100%);"></div>
              <div style="padding:0 14px;font-size:10.5px;font-weight:800;letter-spacing:0.16em;text-transform:uppercase;color:${primaryColor};line-height:1.2;white-space:nowrap;">
                Eixos Temáticos do Simpósio
              </div>
              <div style="flex:1;height:1px;background:linear-gradient(90deg, rgba(14,123,134,0.38) 0%, transparent 100%);"></div>
            </div>
            <div style="display:flex;flex-direction:row;align-items:center;justify-content:space-between;">
              <div style="flex:1 1 33.33%;display:flex;align-items:center;justify-content:center;padding:2px 10px;border-right:1px solid rgba(8,53,67,0.12);">
                <div style="width:34px;height:34px;border-radius:50%;background-color:#e2f3f4;border:1px solid #b5e1e4;display:flex;align-items:center;justify-content:center;flex-shrink:0;margin-right:10px;">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#084955" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="4" rx="1"/><rect x="3" y="16" width="6" height="4" rx="1"/><rect x="15" y="16" width="6" height="4" rx="1"/><path d="M12 7v4M6 16v-3a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3"/></svg>
                </div>
                <div style="text-align:left;line-height:1.25;">
                  <div style="font-size:9.5px;font-weight:800;letter-spacing:0.08em;color:${secondaryColor};text-transform:uppercase;">Eixo 1</div>
                  <div style="font-size:12.5px;font-weight:800;color:${primaryColor};margin-top:1px;">Fluxograma da RAPS</div>
                </div>
              </div>
              <div style="flex:1 1 33.33%;display:flex;align-items:center;justify-content:center;padding:2px 10px;border-right:1px solid rgba(8,53,67,0.12);">
                <div style="width:34px;height:34px;border-radius:50%;background-color:#fdebd9;border:1px solid #f7cfa6;display:flex;align-items:center;justify-content:center;flex-shrink:0;margin-right:10px;">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#b45309" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V7l7-4 7 4v14M12 9v6M9 12h6"/></svg>
                </div>
                <div style="text-align:left;line-height:1.25;">
                  <div style="font-size:9.5px;font-weight:800;letter-spacing:0.08em;color:${accentColor};text-transform:uppercase;">Eixo 2</div>
                  <div style="font-size:12.5px;font-weight:800;color:${primaryColor};margin-top:1px;">Hospital Geral &amp; Leitos</div>
                </div>
              </div>
              <div style="flex:1 1 33.33%;display:flex;align-items:center;justify-content:center;padding:2px 10px;">
                <div style="width:34px;height:34px;border-radius:50%;background-color:#ede8f5;border:1px solid #d5c8eb;display:flex;align-items:center;justify-content:center;flex-shrink:0;margin-right:10px;">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#4c3575" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M5 7h14M6 7l-2.5 6a3 3 0 0 0 5 0L6 7zM18 7l-2.5 6a3 3 0 0 0 5 0L18 7zM8 21h8"/></svg>
                </div>
                <div style="text-align:left;line-height:1.25;">
                  <div style="font-size:9.5px;font-weight:800;letter-spacing:0.08em;color:#5a3e85;text-transform:uppercase;">Eixo 3</div>
                  <div style="font-size:12.5px;font-weight:800;color:${primaryColor};margin-top:1px;">Judicialização &amp; Liberdade</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ` : ''}

      <!-- 4. Three Official Signatures (Seated cleanly on lines without colliding with printed names) -->
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:18px;width:100%;max-width:${isRapsWaves ? '775px' : '100%'};margin-top:16px;">
        ${signers
          .map(
            (signer, idx) => `
          <div style="flex:1 1 33.33%;min-width:0;text-align:center;padding:0 4px;">
            <div style="height:56px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:0px;position:relative;z-index:2;">
              ${
                signer.src
                  ? `<img src="${escapeHtml(signer.src)}" alt="Assinatura ${idx + 1}" style="width:auto;height:auto;max-height:${signer.src.includes('assinatura-camila-lima') ? '60px' : '56px'};max-width:210px;display:block;${embedMode ? '' : 'mix-blend-mode:multiply;'}margin-bottom:${signer.src.includes('assinatura-gisella-consensa') ? '-9px' : signer.src.includes('assinatura-camila-lima') ? '-13px' : '-1px'};" />`
                  : ''
              }
            </div>
            <div style="width:100%;max-width:232px;height:1.6px;background-color:${primaryColor};margin:0 auto 7px auto;opacity:0.85;position:relative;z-index:1;"></div>
            <div style="font-size:13px;font-weight:800;color:${primaryColor};line-height:1.22;">${escapeHtml(signer.name)}</div>
            <div style="font-size:11px;font-weight:700;color:${secondaryColor};line-height:1.24;margin-top:2px;">${escapeHtml(signer.role)}</div>
            <div style="font-size:9.8px;font-weight:600;color:#334155;line-height:1.22;margin-top:1.5px;">${escapeHtml(signer.org)}</div>
          </div>`
          )
          .join('')}
      </div>
    </div>
  </div>
</body>
</html>`;
};

const preloadImageUrl = (url: string): Promise<void> =>
  new Promise<void>((resolve) => {
    if (!url || typeof Image === 'undefined') {
      resolve();
      return;
    }
    const img = new Image();
    const timer = setTimeout(resolve, 4000);
    const finish = () => {
      clearTimeout(timer);
      resolve();
    };
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(finish).catch(finish);
      } else {
        finish();
      }
    };
    img.onerror = finish;
    img.src = url;
  });

const waitForDocumentImages = async (doc: Document, extraUrls: string[] = []): Promise<void> => {
  const imgs = Array.from(doc.querySelectorAll('img'));
  await Promise.all([
    ...extraUrls.map((u) => preloadImageUrl(u)),
    ...imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 4000);
          const finish = () => {
            clearTimeout(timer);
            resolve();
          };
          if (img.complete && img.naturalWidth > 0) {
            if (typeof img.decode === 'function') {
              img.decode().then(finish).catch(finish);
            } else {
              finish();
            }
            return;
          }
          img.onload = () => {
            if (typeof img.decode === 'function') {
              img.decode().then(finish).catch(finish);
            } else {
              finish();
            }
          };
          img.onerror = finish;
        })
    )
  ]);

  if (doc.fonts && typeof doc.fonts.ready?.then === 'function') {
    await Promise.race([doc.fonts.ready, new Promise<void>((r) => setTimeout(r, 1500))]);
  }
};

/**
 * Exports a genuine, high-resolution, single-page A4 Landscape (297mm x 210mm) PDF by capturing
 * the isolated pure-Hex off-screen iframe directly with html2canvas + jsPDF (NEVER cloning back
 * into the parent Tailwind v4 oklch() document.body as html2pdf.js does!).
 */
export const exportCertificateToRealPdf = async (
  attendee: Registration,
  config: EventConfig
): Promise<string> => {
  const cleanName = attendee.fullName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '_');
  const filename = `certificado_sus_${cleanName}_${attendee.code}.pdf`;
  const activeDesign = getCertificateDesign(config);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '1122px';
  iframe.style.height = '794px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      throw new Error('Não foi possível inicializar o documento PDF.');
    }

    const html = generateCertificateHTML(attendee, config, { embedForPdfCapture: true });
    doc.open();
    doc.write(html);
    doc.close();

    const isRapsWaves =
      activeDesign.layoutTheme !== 'institutional_classic' &&
      activeDesign.layoutTheme !== 'modern_clean';
    const bgUrls = isRapsWaves
      ? [`${origin}/assets/certificado-fundo-aquarela-carangola.jpg`]
      : [];

    await waitForDocumentImages(doc, bgUrls);

    // Allow two animation frames inside the iframe so layout & decoded images settle completely
    await new Promise<void>((resolve) => {
      const win = iframe.contentWindow || window;
      win.requestAnimationFrame(() => win.requestAnimationFrame(() => resolve()));
    });

    const captureTarget = doc.getElementById('cert-sheet-capture');
    if (!captureTarget) {
      throw new Error('Elemento do certificado não encontrado para geração de PDF.');
    }

    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
      import('html2canvas'),
      import('jspdf')
    ]);

    const canvas = await html2canvas(captureTarget, {
      scale: 2.5, // ~240 DPI real print quality (2805x1985 px — crisp on A4 landscape & safe on iOS/Android)
      useCORS: true,
      allowTaint: false,
      logging: false,
      backgroundColor: activeDesign.backgroundColor || '#faf7f1',
      width: 1122,
      height: 794,
      windowWidth: 1122,
      windowHeight: 794,
      x: 0,
      y: 0,
      scrollX: 0,
      scrollY: 0
    });

    if (!canvas || canvas.width === 0 || canvas.height === 0) {
      throw new Error('Falha ao renderizar o canvas do certificado A4 paisagem.');
    }

    const imgData = canvas.toDataURL('image/jpeg', 0.96);

    // Strict single-page ISO A4 Landscape (297mm wide x 210mm tall, /MediaBox [0 0 841.89 595.28])
    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
      compress: true
    });

    pdf.setProperties({
      title: `Certificado Oficial - ${attendee.fullName}`,
      subject: `${config.editionTitle} ${config.regionTitle} · Certificado A4 Paisagem (${config.certificateWorkload}h)`,
      author: 'Prefeitura Municipal de Carangola · Secretaria Municipal de Saúde (SUS)',
      creator: 'Portal Oficial do 1º Simpósio de Saúde Mental da Microrregião de Carangola'
    });

    pdf.addImage(imgData, 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
    pdf.save(filename);

    return filename;
  } finally {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 500);
  }
};

export const openCertificatePrintWindow = (
  attendee: Registration,
  config: EventConfig
): boolean => {
  try {
    const html = generateCertificateHTML(attendee, config);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1122px';
    iframe.style.height = '794px';
    iframe.style.left = '-10000px';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      return false;
    }

    doc.open();
    doc.write(html);
    doc.close();

    waitForDocumentImages(doc)
      .catch(() => {})
      .finally(() => {
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } finally {
            setTimeout(() => {
              if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
            }, 3000);
          }
        }, 150);
      });

    return true;
  } catch (err) {
    console.warn('Could not open iframe print:', err);
    return false;
  }
};

export const downloadCertificateHTML = (
  attendee: Registration,
  config: EventConfig
): void => {
  const html = generateCertificateHTML(attendee, config);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const cleanName = attendee.fullName.toLowerCase().replace(/[^a-z0-9]/g, '_');
  link.download = `certificado_sus_${cleanName}_${attendee.code}.html`;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    if (link.parentNode) link.parentNode.removeChild(link);
    URL.revokeObjectURL(url);
  }, 10000);
};
