/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState, useEffect } from 'react';
import { Registration, EventConfig, CertificateDesignConfig } from '../types.ts';
import {
  formatCPF,
  getCertificateDesign,
  sanitizeCertificateBannerUrl,
  formatCertificateBodyText
} from '../utils/helpers.ts';
import { sanitizeSignatureImageUrl } from '../utils/signatureProcessor.ts';

interface CertificateSheetProps {
  attendee: Registration;
  config: EventConfig;
  designOverride?: CertificateDesignConfig;
  id?: string;
}

const SHEET_WIDTH = 1122; // 297mm @ 96 DPI (A4 Landscape)
const SHEET_HEIGHT = 794; // 210mm @ 96 DPI (A4 Landscape)

/**
 * Pure Hex/RGBA A4 Landscape Certificate Sheet modeled faithfully after the official
 * Carangola Mental Health Symposium watercolor visual identity.
 * Uses fixed 1122x794 logical coordinates scaled proportionally to any viewport, and ZERO
 * Tailwind v4 oklch() color classes inside the printable canvas so html2pdf/print never fail.
 */
export const CertificateSheet: React.FC<CertificateSheetProps> = ({
  attendee,
  config,
  designOverride,
  id = 'certificado-oficial-impressao'
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const updateScale = () => {
      const w = el.clientWidth;
      if (w > 0) {
        setScale(Math.min(1, w / SHEET_WIDTH));
      }
    };

    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateScale);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  const design = designOverride
    ? {
        ...getCertificateDesign(config),
        ...designOverride,
        bannerImageUrl: sanitizeCertificateBannerUrl(designOverride.bannerImageUrl),
        signature1ImageUrl: sanitizeSignatureImageUrl(designOverride.signature1ImageUrl),
        signature2ImageUrl: sanitizeSignatureImageUrl(designOverride.signature2ImageUrl),
        signature3ImageUrl: sanitizeSignatureImageUrl(designOverride.signature3ImageUrl)
      }
    : getCertificateDesign(config);

  const bodyText = formatCertificateBodyText(design.bodyTemplate, config);

  const primaryColor = design.primaryColor || '#083543';
  const accentColor = design.accentColor || '#ea7a38';
  const secondaryColor = design.secondaryColor || '#0e7b86';
  const backgroundColor = design.backgroundColor || '#faf7f1';

  const isSerif = design.fontFamily === 'serif';
  const isClassic = design.layoutTheme === 'institutional_classic';
  const isModernClean = design.layoutTheme === 'modern_clean';
  const isRapsWaves = !isClassic && !isModernClean;

  const fontStack = isSerif
    ? 'Georgia, "Times New Roman", Times, serif'
    : '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

  const safeBannerUrl = design.showBannerImage
    ? sanitizeCertificateBannerUrl(design.bannerImageUrl)
    : '';

  const sig1Img = sanitizeSignatureImageUrl(design.signature1ImageUrl);
  const sig2Img = sanitizeSignatureImageUrl(design.signature2ImageUrl);
  const sig3Img = sanitizeSignatureImageUrl(design.signature3ImageUrl);

  const sig1Name = design.signature1Name || 'Gisella Loiola Consensa';
  const sig1Role = design.signature1Role || 'Secretária Municipal de Saúde';
  const sig1Org = design.signature1Org || 'Secretaria Municipal de Saúde · Carangola/MG';

  const sig2Name = design.signature2Name || 'Christine Vianna';
  const sig2Role = design.signature2Role || 'Arteterapeuta · Supervisora Clínico-Institucional da RAPS';
  const sig2Org = design.signature2Org || 'Rede de Atenção Psicossocial · Carangola/MG';

  const sig3Name = design.signature3Name || 'Camila Oliveira Carneiro Lima';
  const sig3Role = design.signature3Role || 'Fisioterapeuta · Superintendente de Saúde Mental';
  const sig3Org = design.signature3Org || 'Superintendência de Saúde Mental · Carangola/MG';

  const cpfDigits = (attendee.cpf || '').replace(/\D/g, '');
  const hasValidCpf = cpfDigits.length === 11 && cpfDigits !== '00000000000';
  const displayCpf = hasValidCpf ? formatCPF(attendee.cpf) : '';
  const rawBadgeLabel = (design.badgeLabel || '').trim();
  const visibleBadgeLabel = /^certificado oficial de participa[cç][aã]o$/i.test(rawBadgeLabel)
    ? ''
    : rawBadgeLabel;

  const outerBorderCss =
    design.borderStyle === 'double'
      ? `6px solid ${primaryColor}`
      : design.borderStyle === 'classic'
        ? `4px solid ${primaryColor}`
        : `1px solid rgba(8, 53, 67, 0.18)`;

  return (
    <div
      ref={wrapperRef}
      style={{
        width: '100%',
        maxWidth: `${SHEET_WIDTH}px`,
        margin: '0 auto',
        position: 'relative',
        height: `${Math.round(SHEET_HEIGHT * scale)}px`,
        overflow: 'hidden',
        borderRadius: '14px',
        boxShadow: '0 18px 45px rgba(8, 53, 67, 0.16)',
        backgroundColor
      }}
    >
      <style>{`
        #${id}, #${id} * {
          box-sizing: border-box;
          border-color: #d8d1c4;
          outline-color: ${primaryColor};
        }
      `}</style>

      <div
        id={id}
        className="print-certificate-container"
        style={{
          width: `${SHEET_WIDTH}px`,
          height: `${SHEET_HEIGHT}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          position: 'relative',
          overflow: 'hidden',
          backgroundColor,
          color: '#1e293b',
          fontFamily: fontStack,
          border: outerBorderCss,
          userSelect: 'none'
        }}
      >
        {/* 1. OFFICIAL WATERCOLOR ARTWORK PLATE (A4 LANDSCAPE) */}
        {isRapsWaves && (
          <img
            src="/assets/certificado-fundo-aquarela-carangola.jpg"
            alt=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              pointerEvents: 'none',
              zIndex: 0
            }}
          />
        )}

        {/* Fallback vector accents for Classic or Modern Clean themes */}
        {isClassic && (
          <>
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: '14px',
                border: `2px solid ${accentColor}`,
                borderRadius: '8px',
                pointerEvents: 'none',
                zIndex: 0
              }}
            />
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: '20px',
                border: `1px solid ${primaryColor}`,
                opacity: 0.25,
                borderRadius: '6px',
                pointerEvents: 'none',
                zIndex: 0
              }}
            />
          </>
        )}

        {isModernClean && (
          <>
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: 0,
                width: '10px',
                background: `linear-gradient(180deg, ${primaryColor} 0%, ${secondaryColor} 55%, ${accentColor} 100%)`,
                pointerEvents: 'none',
                zIndex: 0
              }}
            />
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '5px',
                background: `linear-gradient(90deg, ${primaryColor} 0%, ${secondaryColor} 60%, ${accentColor} 100%)`,
                pointerEvents: 'none',
                zIndex: 0
              }}
            />
          </>
        )}

        {/* Optional Inner Decorative Frame on Watercolor theme when borderStyle is double/classic */}
        {isRapsWaves && design.borderStyle !== 'minimal' && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: '12px',
              border:
                design.borderStyle === 'double'
                  ? `2px solid ${accentColor}`
                  : `1px solid ${primaryColor}`,
              opacity: design.borderStyle === 'double' ? 0.55 : 0.22,
              borderRadius: '10px',
              pointerEvents: 'none',
              zIndex: 1
            }}
          />
        )}

        {/* Optional Watermark */}
        {design.showWatermark && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
              zIndex: 1,
              opacity: 0.035
            }}
          >
            <span
              style={{
                fontSize: '170px',
                fontWeight: 900,
                letterSpacing: '0.18em',
                textTransform: 'uppercase',
                color: primaryColor
              }}
            >
              {design.watermarkText || 'SUS'}
            </span>
          </div>
        )}

        {/* Optional Bottom Vector Waves when Classic/Modern theme has showBottomWaves enabled */}
        {!isRapsWaves && design.showBottomWaves && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: '54px',
              pointerEvents: 'none',
              zIndex: 1,
              lineHeight: 0
            }}
          >
            <svg viewBox="0 0 1200 60" preserveAspectRatio="none" style={{ width: '100%', height: '100%', display: 'block' }}>
              <path d="M0,26 C240,0 460,54 740,22 C940,0 1090,34 1200,18 L1200,60 L0,60 Z" fill={accentColor} fillOpacity="0.88" />
              <path d="M0,34 C280,14 520,58 820,30 C1010,12 1120,40 1200,28 L1200,60 L0,60 Z" fill={primaryColor} fillOpacity="0.94" />
              <path d="M0,45 C320,32 600,56 920,38 C1080,30 1150,48 1200,42 L1200,60 L0,60 Z" fill={secondaryColor} fillOpacity="0.85" />
            </svg>
          </div>
        )}

        {/* ================================================================
            FOREGROUND CONTENT LAYER (1122 x 794 exact layout)
            Leaves Top-Right Emblem (x: 840..1085, y: 20..325) &
            Bottom-Right Carangola Church (x: 895..1122, y: 550..794) clear!
           ================================================================ */}
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            width: '100%',
            height: '100%',
            padding: '16px 38px 16px 40px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-start',
            gap: '8px'
          }}
        >
          {/* Optional Custom Banner Strip */}
          {safeBannerUrl && (
            <div
              style={{
                width: isRapsWaves ? '780px' : '100%',
                height: '38px',
                borderRadius: '8px',
                overflow: 'hidden',
                border: '1px solid #d8d1c4',
                marginBottom: '6px'
              }}
            >
              <img
                src={safeBannerUrl}
                alt="Banner Institucional"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            </div>
          )}

          {/* ---------------------------------------------------------------
              SECTION 1: INSTITUTIONAL HEADER & POSTER-STYLE EVENT TITLE
             --------------------------------------------------------------- */}
          <div style={{ paddingRight: isRapsWaves ? '260px' : '0px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {/* Official SUS Emblem (94x94 — crisp & readable on screen and A4 print) */}
              <div
                style={{
                  width: '94px',
                  height: '94px',
                  borderRadius: '50%',
                  backgroundColor: '#ffffff',
                  border: '1.5px solid rgba(14, 123, 134, 0.28)',
                  boxShadow: '0 3px 10px rgba(8, 53, 67, 0.09)',
                  padding: '0px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  flexShrink: 0
                }}
              >
                <img
                  src="/assets/logo-sus-oficial.jpg"
                  alt="SUS - Sistema Único de Saúde"
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    transform: 'scale(1.04)',
                    display: 'block'
                  }}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = '/favicon-192x192.png';
                  }}
                />
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                {/* Top Authority Bar + Registry Pill */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: '10px',
                    marginBottom: '6px'
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '10.5px',
                        fontWeight: 700,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        color: '#334155',
                        marginBottom: '2px'
                      }}
                    >
                      {design.institutionTopLine}
                    </div>
                    <div
                      style={{
                        fontSize: '12.5px',
                        fontWeight: 800,
                        color: primaryColor,
                        lineHeight: 1.18
                      }}
                    >
                      {design.institutionName}
                    </div>
                    <div style={{ fontSize: '10.5px', color: '#334155', fontWeight: 600 }}>
                      {design.institutionSub}
                    </div>
                  </div>
                </div>

                {/* Event Title Block (matching the official poster hierarchy + orange swoosh) */}
                <div>
                  <div
                    style={{
                      fontSize: '21.5px',
                      fontWeight: 900,
                      lineHeight: 1.15,
                      letterSpacing: '-0.02em',
                      color: primaryColor
                    }}
                  >
                    <span>{config.editionTitle || '1º Simpósio de Saúde Mental'}</span>{' '}
                    <span style={{ color: secondaryColor, fontWeight: 800 }}>
                      {config.regionTitle || 'da Microrregião de Carangola'}
                    </span>
                  </div>
                  {/* Signature orange curved swoosh from the poster */}
                  <svg
                    viewBox="0 0 460 18"
                    preserveAspectRatio="none"
                    style={{ width: '440px', height: '11px', display: 'block', marginTop: '6px' }}
                    aria-hidden="true"
                  >
                    <path
                      d="M2,13 C125,3 295,12 456,2 C335,17 155,14 2,13 Z"
                      fill={accentColor}
                    />
                  </svg>
                </div>
              </div>
            </div>
          </div>

          {/* ---------------------------------------------------------------
              SECTION 2: MAIN CERTIFICATE DECLARATION & PARTICIPANT NAME
             --------------------------------------------------------------- */}
          <div style={{ marginTop: '4px' }}>
            {/* Centered Commanding CERTIFICADO Heading (clearly larger than participant name) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '14px',
                marginBottom: '8px',
                textAlign: 'center'
              }}
            >
              <h1
                style={{
                  margin: 0,
                  fontSize: '50px',
                  fontWeight: 900,
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                  color: primaryColor,
                  lineHeight: 1.0
                }}
              >
                {design.mainTitle || 'CERTIFICADO'}
              </h1>
              {visibleBadgeLabel !== '' && (
                <span
                  style={{
                    backgroundColor: '#084955',
                    color: '#ffffff',
                    fontSize: '10.5px',
                    fontWeight: 800,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    padding: '4.5px 14px',
                    borderRadius: '999px'
                  }}
                >
                  {visibleBadgeLabel}
                </span>
              )}
            </div>

            <div style={{ paddingRight: isRapsWaves ? '245px' : '0px' }}>
              <div
                style={{
                  fontSize: '11.5px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.13em',
                  color: secondaryColor,
                  marginBottom: '4px'
                }}
              >
                {design.preNameText || 'Certificamos formalmente que'}
              </div>

              {/* Participant Name Highlight + Dedicated Gradient Accent Bar BELOW */}
              <div style={{ marginBottom: '11px' }}>
                <div style={{ display: 'inline-block', maxWidth: '100%' }}>
                  <div
                    style={{
                      fontSize: attendee.fullName.length > 36 ? '21px' : '25px',
                      fontWeight: 900,
                      color: primaryColor,
                      letterSpacing: '0.01em',
                      lineHeight: 1.2
                    }}
                  >
                    {attendee.fullName.toUpperCase()}
                  </div>
                  <div
                    style={{
                      width: '100%',
                      height: '3px',
                      background: `linear-gradient(90deg, ${accentColor} 0%, ${secondaryColor} 100%)`,
                      marginTop: '5px',
                      borderRadius: '999px'
                    }}
                  />
                </div>
              </div>

              {/* Participant Metadata Chips */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '10px'
                }}
              >
                {hasValidCpf && (
                  <span
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.94)',
                      border: '1px solid rgba(8, 53, 67, 0.18)',
                      borderRadius: '7px',
                      padding: '4.5px 12px',
                      fontSize: '12px',
                      lineHeight: 1.3,
                      color: '#1e293b'
                    }}
                  >
                    CPF:{' '}
                    <strong style={{ color: primaryColor, fontFamily: '"Courier New", Courier, monospace' }}>
                      {displayCpf}
                    </strong>
                  </span>
                )}
                <span
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.94)',
                    border: '1px solid rgba(8, 53, 67, 0.18)',
                    borderRadius: '7px',
                    padding: '4.5px 12px',
                    fontSize: '12px',
                    lineHeight: 1.3,
                    color: '#1e293b'
                  }}
                >
                  Profissão: <strong style={{ color: primaryColor }}>{attendee.professionalRole}</strong>
                </span>
                <span
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.94)',
                    border: '1px solid rgba(8, 53, 67, 0.18)',
                    borderRadius: '7px',
                    padding: '4.5px 12px',
                    fontSize: '12px',
                    lineHeight: 1.3,
                    color: '#1e293b'
                  }}
                >
                  Município: <strong style={{ color: primaryColor }}>{attendee.city} - MG</strong>
                </span>
              </div>

              {/* Formal Text Block with the poster's iconic left teal vertical accent bar */}
              <div
                style={{
                  borderLeft: `4px solid ${secondaryColor}`,
                  padding: '2px 0 2px 16px',
                  marginBottom: design.footerQuote ? '2px' : '0px'
                }}
              >
                <p
                  style={{
                    margin: 0,
                    fontSize: '14.5px',
                    lineHeight: 1.46,
                    color: '#0f172a',
                    fontWeight: 500
                  }}
                >
                  {bodyText}
                </p>
                {design.footerQuote && design.footerQuote.trim() !== '' && (
                  <p
                    style={{
                      margin: '5px 0 0 0',
                      fontSize: '12.5px',
                      fontStyle: 'italic',
                      fontWeight: 600,
                      color: secondaryColor
                    }}
                  >
                    “{design.footerQuote}”
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* ---------------------------------------------------------------
              SECTION 3: EIXOS TEMÁTICOS (Refined Scientific Institutional Panel)
             --------------------------------------------------------------- */}
          {design.showThematicAxes && (
            <div
              style={{
                width: '100%',
                maxWidth: '860px',
                margin: '12px auto 0 auto'
              }}
            >
              <div
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.93)',
                  border: '1.2px solid rgba(8, 53, 67, 0.16)',
                  borderRadius: '12px',
                  padding: '11px 22px 13px 22px'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '10px'
                  }}
                >
                  <div
                    style={{
                      flex: 1,
                      height: '1px',
                      background: 'linear-gradient(90deg, transparent 0%, rgba(14, 123, 134, 0.38) 100%)'
                    }}
                  />
                  <div
                    style={{
                      padding: '0 14px',
                      fontSize: '10.5px',
                      fontWeight: 800,
                      letterSpacing: '0.16em',
                      textTransform: 'uppercase',
                      color: primaryColor,
                      lineHeight: 1.2,
                      whiteSpace: 'nowrap'
                    }}
                  >
                    Eixos Temáticos do Simpósio
                  </div>
                  <div
                    style={{
                      flex: 1,
                      height: '1px',
                      background: 'linear-gradient(90deg, rgba(14, 123, 134, 0.38) 0%, transparent 100%)'
                    }}
                  />
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  {/* Eixo 1 */}
                  <div
                    style={{
                      flex: '1 1 33.33%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '2px 10px',
                      borderRight: '1px solid rgba(8, 53, 67, 0.12)'
                    }}
                  >
                    <div
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        backgroundColor: '#e2f3f4',
                        border: '1px solid #b5e1e4',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginRight: '10px'
                      }}
                    >
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#084955" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="9" y="3" width="6" height="4" rx="1" />
                        <rect x="3" y="16" width="6" height="4" rx="1" />
                        <rect x="15" y="16" width="6" height="4" rx="1" />
                        <path d="M12 7v4M6 16v-3a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3" />
                      </svg>
                    </div>
                    <div style={{ textAlign: 'left', lineHeight: 1.25 }}>
                      <div style={{ fontSize: '9.5px', fontWeight: 800, letterSpacing: '0.08em', color: secondaryColor, textTransform: 'uppercase' }}>
                        Eixo 1
                      </div>
                      <div style={{ fontSize: '12.5px', fontWeight: 800, color: primaryColor, marginTop: '1px' }}>
                        Fluxograma da RAPS
                      </div>
                    </div>
                  </div>

                  {/* Eixo 2 */}
                  <div
                    style={{
                      flex: '1 1 33.33%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '2px 10px',
                      borderRight: '1px solid rgba(8, 53, 67, 0.12)'
                    }}
                  >
                    <div
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        backgroundColor: '#fdebd9',
                        border: '1px solid #f7cfa6',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginRight: '10px'
                      }}
                    >
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#b45309" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 21h18M5 21V7l7-4 7 4v14M12 9v6M9 12h6" />
                      </svg>
                    </div>
                    <div style={{ textAlign: 'left', lineHeight: 1.25 }}>
                      <div style={{ fontSize: '9.5px', fontWeight: 800, letterSpacing: '0.08em', color: accentColor, textTransform: 'uppercase' }}>
                        Eixo 2
                      </div>
                      <div style={{ fontSize: '12.5px', fontWeight: 800, color: primaryColor, marginTop: '1px' }}>
                        Hospital Geral &amp; Leitos
                      </div>
                    </div>
                  </div>

                  {/* Eixo 3 */}
                  <div
                    style={{
                      flex: '1 1 33.33%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '2px 10px'
                    }}
                  >
                    <div
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        backgroundColor: '#ede8f5',
                        border: '1px solid #d5c8eb',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginRight: '10px'
                      }}
                    >
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#4c3575" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 3v18M5 7h14M6 7l-2.5 6a3 3 0 0 0 5 0L6 7zM18 7l-2.5 6a3 3 0 0 0 5 0L18 7zM8 21h8" />
                      </svg>
                    </div>
                    <div style={{ textAlign: 'left', lineHeight: 1.25 }}>
                      <div style={{ fontSize: '9.5px', fontWeight: 800, letterSpacing: '0.08em', color: '#5a3e85', textTransform: 'uppercase' }}>
                        Eixo 3
                      </div>
                      <div style={{ fontSize: '12.5px', fontWeight: 800, color: primaryColor, marginTop: '1px' }}>
                        Judicialização &amp; Liberdade
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              SECTION 4: THREE OFFICIAL SIGNATURES (Seated cleanly on lines)
             --------------------------------------------------------------- */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '18px',
              width: '100%',
              maxWidth: isRapsWaves ? '775px' : '100%',
              marginTop: '16px'
            }}
          >
            {[
              { name: sig1Name, role: sig1Role, org: sig1Org, img: sig1Img },
              { name: sig2Name, role: sig2Role, org: sig2Org, img: sig2Img },
              { name: sig3Name, role: sig3Role, org: sig3Org, img: sig3Img }
            ].map((signer, idx) => (
              <div key={idx} style={{ flex: '1 1 33.33%', minWidth: 0, textAlign: 'center', padding: '0 4px' }}>
                <div
                  style={{
                    height: '56px',
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'center',
                    paddingBottom: '0px',
                    position: 'relative',
                    zIndex: 2
                  }}
                >
                  {signer.img ? (
                    <img
                      src={signer.img}
                      alt={`Assinatura de ${signer.name}`}
                      style={{
                        maxHeight: signer.img.includes('assinatura-camila-lima') ? '60px' : '56px',
                        maxWidth: '210px',
                        objectFit: 'contain',
                        display: 'block',
                        mixBlendMode: 'multiply',
                        marginBottom: signer.img.includes('assinatura-gisella-consensa')
                          ? '-9px'
                          : signer.img.includes('assinatura-camila-lima')
                            ? '-13px'
                            : '-1px'
                      }}
                    />
                  ) : null}
                </div>
                <div
                  style={{
                    width: '100%',
                    maxWidth: '232px',
                    height: '1.6px',
                    backgroundColor: primaryColor,
                    margin: '0 auto 7px auto',
                    opacity: 0.85,
                    position: 'relative',
                    zIndex: 1
                  }}
                />
                <div style={{ fontSize: '13px', fontWeight: 800, color: primaryColor, lineHeight: 1.22 }}>
                  {signer.name}
                </div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: secondaryColor, lineHeight: 1.24, marginTop: '2px' }}>
                  {signer.role}
                </div>
                <div style={{ fontSize: '9.8px', fontWeight: 600, color: '#334155', lineHeight: 1.22, marginTop: '1.5px' }}>
                  {signer.org}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
