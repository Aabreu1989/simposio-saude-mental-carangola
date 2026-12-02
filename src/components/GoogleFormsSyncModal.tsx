/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import {
  X,
  FileSpreadsheet,
  Upload,
  Link,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  FileCheck,
  Users,
  Settings,
  ExternalLink,
  Shield,
  Sparkles,
  Info,
  ChevronDown,
  ChevronUp,
  Globe,
  Loader2
} from 'lucide-react';
import { Registration, EventConfig } from '../types.ts';
import type { AdminBatchImportResult } from '../services/firebaseDb.ts';
import {
  parseExcelOrCsvFile,
  fetchAndParseGoogleSheetsUrl,
  mapRowsToRegistrations,
  ColumnMapping,
  ParseResult
} from '../utils/googleFormsIntegration.ts';

interface GoogleFormsSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: EventConfig;
  onUpdateConfig: (newConfig: EventConfig) => void;
  registrations: Registration[];
  onBatchImportRegistrations: (
    imported: Registration[]
  ) => Promise<AdminBatchImportResult | void> | void;
  isCloudAdminConnected?: boolean;
}

interface MappingFieldMeta {
  key: keyof ColumnMapping;
  label: string;
  hint?: string;
  required?: boolean;
  highlight?: boolean;
}

const CORE_MAPPING_FIELDS: MappingFieldMeta[] = [
  { key: 'fullNameCol', label: 'Nome Completo', required: true },
  { key: 'emailCol', label: 'E-mail' },
  { key: 'cpfCol', label: 'CPF' },
  { key: 'phoneCol', label: 'Telefone / WhatsApp' },
  { key: 'cityCol', label: 'Município' },
  { key: 'roleCol', label: 'Cargo / Categoria Profissional' },
  { key: 'institutionCol', label: 'Instituição / Unidade de Saúde' },
  { key: 'susCareLevelCol', label: 'Nível de Atenção SUS / Vínculo' },
  { key: 'axisCol', label: 'Eixo Temático de Interesse' }
];

const EXTENDED_MAPPING_FIELDS: MappingFieldMeta[] = [
  {
    key: 'linkedinCol',
    label: 'LinkedIn / Currículo Lattes (campo linkedin)',
    hint: 'Salvo no campo unificado LinkedIn da plataforma',
    highlight: true
  },
  {
    key: 'lattesCol',
    label: 'Currículo Lattes / Outra Rede (coluna separada)',
    hint: 'Se existir coluna separada, é unificada automaticamente no campo LinkedIn',
    highlight: true
  },
  { key: 'instagramCol', label: 'Instagram (@usuario)' },
  { key: 'cnsCol', label: 'CNS (Cartão Nacional de Saúde)' },
  { key: 'ageGroupCol', label: 'Faixa Etária' },
  { key: 'educationLevelCol', label: 'Escolaridade / Formação' },
  { key: 'referralSourceCol', label: 'Como Soube do Evento' },
  { key: 'accessibilityCol', label: 'Acessibilidade / Necessidades Especiais' },
  { key: 'acceptEmailCol', label: 'Aceita Novidades por E-mail (LGPD)' },
  { key: 'acceptWhatsappCol', label: 'Aceita Avisos por WhatsApp (LGPD)' },
  { key: 'timestampCol', label: 'Carimbo de Data/Hora (Google Forms)' }
];

function formatImportErrorReason(rawError: string): string {
  if (!rawError) return 'Erro desconhecido ao gravar no Firestore.';
  if (rawError.includes('ADMIN_AUTH_REQUIRED')) {
    return 'Sessão Google do gestor desconectada. Conecte sua conta oficial do gestor no topo do Painel e tente novamente.';
  }
  if (rawError.includes('COLISAO_REGISTRATION_ID')) {
    return 'Já existe uma inscrição com este identificador no banco de dados.';
  }
  if (rawError.includes('SOBREESCRITA_PROIBIDA')) {
    return 'Conflito de assinante vinculado detectado — registro protegido contra sobrescrita.';
  }
  return rawError;
}

export const GoogleFormsSyncModal: React.FC<GoogleFormsSyncModalProps> = ({
  isOpen,
  onClose,
  config,
  onUpdateConfig,
  registrations,
  onBatchImportRegistrations,
  isCloudAdminConnected
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'sheets_sync' | 'form_settings'>('upload');

  // File Upload State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [customMapping, setCustomMapping] = useState<ColumnMapping>({});
  const [showExtendedMapping, setShowExtendedMapping] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [importReport, setImportReport] = useState<AdminBatchImportResult | null>(null);

  // Live Sheets Sync State
  const [sheetsUrl, setSheetsUrl] = useState(config.googleSheetsSyncUrl || '');
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Form Settings State
  const [googleFormsUrl, setGoogleFormsUrl] = useState(config.googleFormsUrl || '');
  const [enableGoogleFormsOption] = useState(config.enableGoogleFormsOption ?? true);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const totalMappedColumns = Object.values(customMapping).filter(Boolean).length;
  const extendedMappedCount = EXTENDED_MAPPING_FIELDS.filter((f) => Boolean(customMapping[f.key])).length;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    setIsLoadingFile(true);
    setUploadError(null);
    setSuccessMessage(null);
    setImportReport(null);

    try {
      const result = await parseExcelOrCsvFile(file, registrations);
      setParseResult(result);
      setCustomMapping(result.detectedMapping);
    } catch (err: any) {
      console.error('Erro ao ler planilha:', err);
      setUploadError(err.message || 'Falha ao processar o arquivo Excel do Google Forms.');
      setParseResult(null);
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleMappingChange = (field: keyof ColumnMapping, columnName: string) => {
    if (!parseResult) return;
    const newMapping: ColumnMapping = {
      ...customMapping,
      [field]: columnName || undefined
    };
    setCustomMapping(newMapping);
    setImportReport(null);

    // Recalculate mapping with new user column selection
    const { mapped, duplicatesCount, newCount, warnings } = mapRowsToRegistrations(
      parseResult.rawRows,
      newMapping,
      registrations
    );

    setParseResult({
      ...parseResult,
      detectedMapping: newMapping,
      mappedRegistrations: mapped,
      duplicatesFound: duplicatesCount,
      newCount,
      warnings
    });
  };

  const handleConfirmImport = async () => {
    if (!parseResult || parseResult.mappedRegistrations.length === 0 || isImporting) return;

    if (isCloudAdminConnected === false) {
      setUploadError(
        'Sessão Google do gestor desconectada. Conecte a conta Google oficial do gestor no topo do Painel antes de gravar a planilha no Firestore.'
      );
      return;
    }

    setIsImporting(true);
    setUploadError(null);
    setSuccessMessage(null);
    setImportReport(null);

    try {
      const report = await onBatchImportRegistrations(parseResult.mappedRegistrations);

      if (report) {
        setImportReport(report);

        if (report.failed.length > 0) {
          const firstReason = formatImportErrorReason(report.failed[0].error);
          setUploadError(
            report.confirmedCreated.length > 0 || report.confirmedExisting.length > 0
              ? `Importação parcial no Firestore: ${report.confirmedCreated.length} criado(s), ${report.confirmedExisting.length} já existente(s) e ${report.failed.length} rejeitado(s). Motivo principal: ${firstReason}`
              : `Nenhum registro foi gravado no Firestore (${report.failed.length} falha(s)). ${firstReason}`
          );
          return;
        }

        const totalConfirmed = report.confirmedCreated.length + report.confirmedExisting.length;
        if (totalConfirmed === 0 && report.totalAttempted === 0) {
          setSuccessMessage(
            'Verificação concluída: todos os participantes desta planilha já constavam na base oficial.'
          );
          return;
        }

        setSuccessMessage(
          `Confirmado no Firestore! ${report.confirmedCreated.length} novo(s) participante(s) integrado(s)${
            report.confirmedExisting.length > 0
              ? ` e ${report.confirmedExisting.length} já existente(s) verificado(s)`
              : ''
          } com todos os campos sincronizados.`
        );
      } else {
        setSuccessMessage(
          `Confirmado! ${parseResult.newCount} novo(s) participante(s) integrado(s) ao Simpósio.`
        );
      }

      setTimeout(() => {
        setParseResult(null);
        setSelectedFile(null);
        setImportReport(null);
        setSuccessMessage(null);
        onClose();
      }, 2200);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setUploadError(formatImportErrorReason(msg));
    } finally {
      setIsImporting(false);
    }
  };

  const handleLiveSheetsSync = async () => {
    if (!sheetsUrl.trim()) {
      setSyncError('Por favor informe a URL da planilha do Google Sheets vinculada ao formulário.');
      return;
    }

    if (isCloudAdminConnected === false) {
      setSyncError(
        'Sessão Google do gestor desconectada. Conecte a conta Google oficial do gestor no topo do Painel antes de sincronizar para o Firestore.'
      );
      return;
    }

    setIsSyncingSheets(true);
    setSyncError(null);
    setSuccessMessage(null);
    setImportReport(null);

    try {
      const result = await fetchAndParseGoogleSheetsUrl(sheetsUrl, registrations);

      if (result.mappedRegistrations.length === 0) {
        onUpdateConfig({
          ...config,
          googleSheetsSyncUrl: sheetsUrl
        });
        setSuccessMessage(
          `Planilha lida (${result.rawRows.length} linhas): todos os participantes já estão cadastrados na plataforma.`
        );
        return;
      }

      const report = await onBatchImportRegistrations(result.mappedRegistrations);

      if (report) {
        setImportReport(report);
        if (report.failed.length > 0) {
          const firstReason = formatImportErrorReason(report.failed[0].error);
          setSyncError(
            `Sincronização parcial: ${report.confirmedCreated.length} criado(s) e ${report.failed.length} rejeitado(s) no Firestore. ${firstReason}`
          );
          return;
        }
      }

      // Save URL to config only after real sync confirmation
      onUpdateConfig({
        ...config,
        googleSheetsSyncUrl: sheetsUrl
      });

      const createdCount = report ? report.confirmedCreated.length : result.newCount;
      setSuccessMessage(
        `Sincronização confirmada no Firestore! ${createdCount} nova(s) resposta(s) do Google Forms adicionada(s).`
      );

      setTimeout(() => {
        setSuccessMessage(null);
        setImportReport(null);
        onClose();
      }, 2200);
    } catch (err: any) {
      console.error('Erro ao sincronizar Google Sheets:', err);
      setSyncError(
        formatImportErrorReason(
          err.message ||
            'Falha ao conectar com a planilha. Certifique-se de que ela está pública ou publicada na Web.'
        )
      );
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleSaveFormSettings = () => {
    onUpdateConfig({
      ...config,
      googleFormsUrl: googleFormsUrl.trim(),
      enableGoogleFormsOption
    });
    setSuccessMessage('Configurações do Google Forms salvas com sucesso!');
    setTimeout(() => {
      setSuccessMessage(null);
    }, 2000);
  };

  const renderMappingSelect = (field: MappingFieldMeta) => {
    const selectedValue = customMapping[field.key] || '';
    const isMatched = Boolean(selectedValue);

    return (
      <div
        key={field.key}
        className={`rounded-lg p-2 border transition-colors ${
          field.highlight
            ? isMatched
              ? 'bg-sky-50/70 border-sky-300'
              : 'bg-sky-50/30 border-sky-200'
            : isMatched
              ? 'bg-emerald-50/40 border-emerald-200'
              : 'bg-stone-50/60 border-stone-200'
        }`}
      >
        <label className="font-bold text-stone-700 flex items-center justify-between gap-1 mb-1">
          <span className="truncate">
            {field.label}
            {field.required && <span className="text-red-600 ml-0.5">*</span>}
          </span>
          {isMatched ? (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
              OK
            </span>
          ) : (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-200/80 text-stone-500 shrink-0">
              —
            </span>
          )}
        </label>
        <select
          value={selectedValue}
          onChange={(e) => handleMappingChange(field.key, e.target.value)}
          disabled={isImporting}
          className="w-full p-1.5 border border-stone-300 rounded-md bg-white font-medium text-stone-800 text-xs focus:ring-2 focus:ring-[#0a3641] outline-none disabled:opacity-60"
        >
          <option value="">-- Não importado / Vazio --</option>
          {parseResult?.headers.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        {field.hint && (
          <p className="text-[10px] text-sky-900/80 mt-1 leading-tight">{field.hint}</p>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-stone-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-[#0a3641] via-[#0e4857] to-[#028090] text-white p-4 sm:p-6 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-white/10 flex items-center justify-center border border-white/20 shadow-inner shrink-0">
              <FileSpreadsheet className="w-6 h-6 text-[#ea7a38]" />
            </div>
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-[#ea7a38]/20 border border-[#ea7a38]/40 text-[#f6aa7a] text-[11px] font-mono uppercase font-bold tracking-wider mb-1">
                Integração Multicanal SUS · 20 Campos + Unificação LinkedIn/Lattes
              </div>
              <h2 className="text-lg sm:text-2xl font-black text-white tracking-tight">
                Integração Google Forms &amp; Planilhas Excel
              </h2>
              <p className="text-xs sm:text-sm text-stone-200 mt-0.5 leading-snug">
                Importa todos os campos do Google Forms para o Firestore com normalização de categorias, proteção LGPD e unificação de LinkedIn/Lattes.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isImporting || isSyncingSheets}
            className="p-2 text-stone-300 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer shrink-0 disabled:opacity-40"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-stone-200 bg-stone-50 px-4 sm:px-6 gap-2 sm:gap-4 overflow-x-auto shrink-0">
          <button
            onClick={() => setActiveTab('upload')}
            className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all ${
              activeTab === 'upload'
                ? 'border-[#ea7a38] text-[#0a3641] bg-white shadow-2xs rounded-t-lg'
                : 'border-transparent text-stone-600 hover:text-stone-900'
            }`}
          >
            <Upload className="w-4 h-4 text-[#ea7a38]" />
            <span>Upload de Excel (.xlsx / .csv)</span>
          </button>

          <button
            onClick={() => setActiveTab('sheets_sync')}
            className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all ${
              activeTab === 'sheets_sync'
                ? 'border-[#ea7a38] text-[#0a3641] bg-white shadow-2xs rounded-t-lg'
                : 'border-transparent text-stone-600 hover:text-stone-900'
            }`}
          >
            <Link className="w-4 h-4 text-[#028090]" />
            <span>Sincronizar via Google Sheets</span>
          </button>

          <button
            onClick={() => setActiveTab('form_settings')}
            className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all ${
              activeTab === 'form_settings'
                ? 'border-[#ea7a38] text-[#0a3641] bg-white shadow-2xs rounded-t-lg'
                : 'border-transparent text-stone-600 hover:text-stone-900'
            }`}
          >
            <Settings className="w-4 h-4 text-purple-600" />
            <span>Configurações do Formulário Externo</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {/* Cloud Admin Disconnected Warning */}
          {isCloudAdminConnected === false && activeTab !== 'form_settings' && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-3 text-xs sm:text-sm">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold block">Sessão Google do Gestor não conectada à nuvem</strong>
                <span>
                  Você já pode carregar e revisar o mapeamento da planilha abaixo, mas para gravar definitivamente os participantes no Firestore é necessário clicar em <strong>"Conectar Conta Google"</strong> no topo do Painel.
                </span>
              </div>
            </div>
          )}

          {/* Success Banner */}
          {successMessage && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-3 animate-fade-in shadow-xs">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span className="text-sm font-bold">{successMessage}</span>
            </div>
          )}

          {/* Detailed Failure Report from Firestore */}
          {importReport && importReport.failed.length > 0 && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-rose-800 text-sm">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  Relatório de Pendências no Firestore ({importReport.failed.length} de {importReport.totalAttempted})
                </span>
              </div>
              <div className="max-h-36 overflow-y-auto divide-y divide-rose-200/70 bg-white/70 rounded-lg border border-rose-200/80">
                {importReport.failed.map((item, idx) => (
                  <div key={`${item.id}_${idx}`} className="p-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="font-bold text-stone-900">
                      {item.fullName} <span className="font-mono text-stone-500">[{item.code}]</span>
                    </span>
                    <span className="text-rose-700">{formatImportErrorReason(item.error)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 1: Upload Excel/CSV from Google Forms */}
          {activeTab === 'upload' && (
            <div className="space-y-5">
              <div className="p-3.5 bg-amber-50/70 border border-amber-200/80 rounded-xl flex items-start gap-3 text-amber-900 text-xs sm:text-sm leading-relaxed">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold">Como baixar do Google Forms:</strong> No seu Google Forms, clique na aba <em>&quot;Respostas&quot;</em> &gt; ícone verde de planilha &gt; <em>Arquivo &gt; Fazer o download &gt; Microsoft Excel (.xlsx)</em> (ou baixe em <em>.csv</em>). Colunas de <strong>LinkedIn</strong> e <strong>Currículo Lattes</strong> (juntas ou separadas) são unificadas automaticamente no campo <strong>LinkedIn</strong> da plataforma.
                </div>
              </div>

              {/* Upload Dropzone */}
              {!parseResult && (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-stone-300 hover:border-[#ea7a38] bg-stone-50/50 hover:bg-[#ea7a38]/5 rounded-2xl p-6 sm:p-10 text-center transition-all cursor-pointer group"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    className="hidden"
                    onChange={handleFileChange}
                  />

                  <div className="w-14 h-14 mx-auto rounded-2xl bg-white border border-stone-200 group-hover:border-[#ea7a38] flex items-center justify-center text-[#ea7a38] shadow-sm mb-3 group-hover:scale-110 transition-transform">
                    {isLoadingFile ? (
                      <RefreshCw className="w-6 h-6 animate-spin text-[#0a3641]" />
                    ) : (
                      <Upload className="w-6 h-6" />
                    )}
                  </div>

                  <h3 className="text-base sm:text-lg font-bold text-[#0a3641]">
                    {isLoadingFile
                      ? 'Processando respostas da planilha...'
                      : 'Selecione ou arraste a planilha do Google Forms'}
                  </h3>
                  <p className="text-xs text-stone-500 mt-1 max-w-lg mx-auto">
                    Suporta arquivos <strong>.xlsx</strong>, <strong>.xls</strong> e <strong>.csv</strong>. Todos os 20 campos do formulário (incluindo CNS, Nível SUS, Faixa Etária, Escolaridade, Como Soube, Instagram, LinkedIn/Lattes unificados e Consentimentos LGPD) são detectados automaticamente.
                  </p>

                  <button
                    type="button"
                    className="mt-4 px-4 py-2 bg-white hover:bg-stone-100 text-[#0a3641] border border-stone-300 font-bold text-xs rounded-xl shadow-xs transition-colors"
                  >
                    Procurar no Computador
                  </button>
                </div>
              )}

              {/* Error Message */}
              {uploadError && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-start gap-3 text-sm">
                  <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Result & Mapping Preview */}
              {parseResult && (
                <div className="space-y-5 animate-fade-in">
                  {/* File Info Bar */}
                  <div className="p-4 bg-stone-100 border border-stone-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                    <div className="flex items-center gap-2 font-bold text-[#0a3641]">
                      <FileCheck className="w-4 h-4 text-emerald-600" />
                      <span>{selectedFile?.name}</span>
                      <span className="text-stone-400 font-normal">
                        ({(selectedFile?.size ? selectedFile.size / 1024 : 0).toFixed(1)} KB)
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 bg-white rounded-lg border border-stone-200 text-stone-700 font-medium text-xs">
                        {parseResult.rawRows.length} linha(s) lida(s)
                      </span>
                      <span className="px-2.5 py-1 bg-sky-100 border border-sky-200 text-sky-900 rounded-lg font-bold text-xs">
                        {totalMappedColumns} de 20 colunas mapeadas
                      </span>
                      <span className="px-2.5 py-1 bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-lg font-bold text-xs">
                        +{parseResult.newCount} novo(s) participante(s)
                      </span>
                      {parseResult.duplicatesFound > 0 && (
                        <span className="px-2.5 py-1 bg-amber-100 border border-amber-200 text-amber-800 rounded-lg font-bold text-xs">
                          {parseResult.duplicatesFound} já cadastrado(s) (ignorado)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Warnings from Parser */}
                  {parseResult.warnings && parseResult.warnings.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
                      <div className="font-bold flex items-center gap-1.5 text-amber-800">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Observações da leitura da planilha:</span>
                      </div>
                      <ul className="list-disc pl-5 space-y-0.5">
                        {parseResult.warnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Column Mapping Review — ALL 20 Fields */}
                  <div className="border border-stone-200 rounded-xl p-4 bg-white shadow-2xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs sm:text-sm font-bold text-[#0a3641] flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-[#ea7a38]" />
                        <span>Mapeamento Automático das Colunas do Google Forms</span>
                      </h4>
                      <span className="text-[11px] text-stone-500">
                        Revise ou ajuste qualquer coluna abaixo antes de gravar
                      </span>
                    </div>

                    {/* Core 9 Fields */}
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-2">
                        Dados Principais e Vínculo SUS (9 campos)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                        {CORE_MAPPING_FIELDS.map(renderMappingSelect)}
                      </div>
                    </div>

                    {/* Extended 11 Fields (LinkedIn/Lattes, Demographics & LGPD Consent) */}
                    <div className="border-t border-stone-200 pt-3">
                      <button
                        type="button"
                        onClick={() => setShowExtendedMapping((prev) => !prev)}
                        className="w-full flex items-center justify-between text-left py-1 text-xs font-bold text-[#0a3641] hover:text-[#028090] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Globe className="w-4 h-4 text-[#028090]" />
                          <span>
                            LinkedIn / Lattes (Unificados), Perfil Demográfico &amp; Consentimentos LGPD ({extendedMappedCount}/11 detectados)
                          </span>
                        </span>
                        {showExtendedMapping ? (
                          <ChevronUp className="w-4 h-4 text-stone-500" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-stone-500" />
                        )}
                      </button>

                      {showExtendedMapping && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs mt-2.5">
                          {EXTENDED_MAPPING_FIELDS.map(renderMappingSelect)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Preview Table of First 8 Entries (All Fields Visible) */}
                  <div className="border border-stone-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                    <div className="p-3 bg-stone-50 border-b border-stone-200 text-xs font-bold text-[#0a3641] flex flex-wrap items-center justify-between gap-2">
                      <span>Prévia Completa dos Participantes Prontos para Importação:</span>
                      <span className="text-stone-500 font-normal">
                        Mostrando até 8 de {parseResult.mappedRegistrations.length} novo(s)
                      </span>
                    </div>

                    {parseResult.mappedRegistrations.length === 0 ? (
                      <div className="p-6 text-center text-xs text-stone-500">
                        Nenhum novo participante para importar (todas as linhas válidas já estão cadastradas ou a coluna de Nome Completo não foi selecionada).
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-stone-100 text-stone-700 border-b border-stone-200 font-bold">
                            <tr>
                              <th className="p-2.5">Nome / CPF</th>
                              <th className="p-2.5">Contato &amp; LGPD</th>
                              <th className="p-2.5">Município</th>
                              <th className="p-2.5">Cargo / Instituição / SUS</th>
                              <th className="p-2.5">Eixo &amp; Perfil</th>
                              <th className="p-2.5">LinkedIn / Lattes &amp; Redes</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-200 text-stone-800">
                            {parseResult.mappedRegistrations.slice(0, 8).map((reg, i) => (
                              <tr key={`${reg.id}_${i}`} className="hover:bg-stone-50 align-top">
                                <td className="p-2.5">
                                  <div className="font-bold text-[#0a3641]">{reg.fullName}</div>
                                  <div className="text-[11px] font-mono text-stone-500">{reg.cpf}</div>
                                  {reg.cns && (
                                    <div className="text-[10px] font-mono text-stone-400">
                                      CNS: {reg.cns}
                                    </div>
                                  )}
                                </td>
                                <td className="p-2.5">
                                  <div className="text-stone-700 break-all">
                                    {reg.email || <span className="italic text-stone-400">(sem e-mail)</span>}
                                  </div>
                                  {reg.phone && (
                                    <div className="text-[11px] text-stone-500 font-mono">{reg.phone}</div>
                                  )}
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {reg.acceptEmailNews && (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                        E-mail ✓
                                      </span>
                                    )}
                                    {reg.acceptWhatsappNews && (
                                      <span className="px-1.5 py-0.5 rounded bg-green-50 text-green-700 border border-green-200 text-[10px] font-bold">
                                        WhatsApp ✓
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="p-2.5 whitespace-nowrap font-medium">{reg.city}</td>
                                <td className="p-2.5">
                                  <div className="font-semibold text-stone-800">{reg.professionalRole}</div>
                                  <div className="text-[11px] text-stone-500">{reg.institution}</div>
                                  {reg.susCareLevel && (
                                    <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-[#e2f0f2] text-[#0a3641] text-[10px] font-bold">
                                      {reg.susCareLevel.split('/')[0].trim()}
                                    </span>
                                  )}
                                </td>
                                <td className="p-2.5">
                                  <div className="text-[11px] font-medium text-[#0a3641]">{reg.axisInterest}</div>
                                  <div className="text-[10px] text-stone-500 mt-0.5 space-y-0.5">
                                    {reg.ageGroup && <div>Idade: {reg.ageGroup}</div>}
                                    {reg.educationLevel && <div>Formação: {reg.educationLevel}</div>}
                                    {reg.referralSource && <div>Canal: {reg.referralSource}</div>}
                                    {reg.accessibilityNeeds && reg.accessibilityNeeds !== 'Nenhuma' && (
                                      <div className="text-amber-700 font-medium">
                                        PCD/Acess.: {reg.accessibilityNeeds}
                                      </div>
                                    )}
                                  </div>
                                </td>
                                <td className="p-2.5 max-w-[220px]">
                                  {reg.linkedin ? (
                                    <div className="inline-flex items-start gap-1 text-[11px] text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded break-all">
                                      <Globe className="w-3 h-3 shrink-0 mt-0.5" />
                                      <span>{reg.linkedin}</span>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-stone-400">—</span>
                                  )}
                                  {reg.instagram && (
                                    <div className="text-[10px] text-pink-700 font-mono mt-1">
                                      IG: {reg.instagram}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      disabled={isImporting}
                      onClick={() => {
                        setParseResult(null);
                        setSelectedFile(null);
                        setUploadError(null);
                        setImportReport(null);
                      }}
                      className="w-full sm:w-auto px-4 py-2 text-xs font-bold text-stone-600 hover:text-stone-900 border border-stone-300 rounded-xl hover:bg-stone-100 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Escolher outro arquivo
                    </button>

                    <button
                      type="button"
                      onClick={handleConfirmImport}
                      disabled={isImporting || parseResult.mappedRegistrations.length === 0}
                      className="w-full sm:w-auto px-6 py-2.5 text-xs sm:text-sm font-black text-white bg-gradient-to-r from-[#d96522] via-[#ea7a38] to-[#d96522] hover:brightness-105 active:scale-95 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isImporting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-white" />
                          <span>Gravando no Firestore...</span>
                        </>
                      ) : (
                        <>
                          <Users className="w-4 h-4 text-white" />
                          <span>
                            Confirmar e Gravar {parseResult.newCount} Participante(s) no Firestore
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Live Google Sheets Sync */}
          {activeTab === 'sheets_sync' && (
            <div className="space-y-5">
              <div className="p-4 bg-sky-50 border border-sky-200 rounded-xl text-sky-950 text-xs sm:text-sm space-y-2">
                <div className="flex items-center gap-2 font-bold text-sky-900">
                  <Link className="w-4 h-4 text-sky-700" />
                  <span>Sincronização Direta com a Planilha de Respostas do Google Forms</span>
                </div>
                <p>
                  Conecte o link da planilha do Google Sheets que recebe as respostas do Google Forms. A cada clique em sincronizar, a plataforma busca automaticamente novas inscrições, normaliza todos os 20 campos (incluindo LinkedIn/Lattes unificados) e grava no Firestore sem duplicar quem já está cadastrado.
                </p>
                <div className="p-2.5 bg-white/80 rounded-lg border border-sky-200 text-xs text-stone-700">
                  <strong>Dica de Publicação:</strong> No Google Sheets, vá em <em>Arquivo &gt; Compartilhar &gt; Publicar na Web</em> e escolha o formato <strong>Valores separados por vírgula (.csv)</strong> para permitir atualização instantânea.
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold text-[#0a3641] mb-1.5">
                  Link da Planilha Google Sheets ou URL de Exportação CSV:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={sheetsUrl}
                    onChange={(e) => setSheetsUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/1BxiMVs0XR.../edit ou /export?format=csv"
                    className="flex-1 p-3 border border-stone-300 rounded-xl text-xs sm:text-sm font-mono focus:ring-2 focus:ring-[#0a3641] focus:border-[#0a3641] outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleLiveSheetsSync}
                    disabled={isSyncingSheets}
                    className="px-5 py-3 bg-[#0a3641] hover:bg-[#028090] text-white font-bold text-xs sm:text-sm rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-4 h-4 text-white ${isSyncingSheets ? 'animate-spin' : ''}`}
                    />
                    <span>{isSyncingSheets ? 'Gravando no Firestore...' : 'Sincronizar Agora'}</span>
                  </button>
                </div>
              </div>

              {syncError && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-start gap-3 text-xs sm:text-sm">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block font-bold">Não foi possível concluir a sincronização:</strong>
                    <span>{syncError}</span>
                    <p className="mt-1 text-stone-600">
                      Alternativa recomendada: use a aba <strong>Upload de Excel</strong> acima para revisar cada coluna antes de gravar.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Google Forms Integration Settings (Internal Management) */}
          {activeTab === 'form_settings' && (
            <div className="space-y-5">
              <div className="p-4 bg-purple-50 border border-purple-200 rounded-xl text-purple-950 text-xs sm:text-sm space-y-2">
                <div className="flex items-center gap-2 font-bold text-purple-900">
                  <Settings className="w-4 h-4 text-purple-700" />
                  <span>Integração de Planilhas Google Forms</span>
                </div>
                <p>
                  O participante final realiza sua inscrição unicamente pelo formulário oficial do Simpósio.
                  Esta seção permite ao gestor vincular e gerenciar a importação de respostas coletadas pelo Google Forms ou planilhas externas para unificação automática da base de dados.
                </p>
              </div>

              {/* Google Forms URL */}
              <div>
                <label className="block text-xs sm:text-sm font-bold text-[#0a3641] mb-1">
                  Link de Referência do Formulário Google Forms:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={googleFormsUrl}
                    onChange={(e) => setGoogleFormsUrl(e.target.value)}
                    placeholder="https://forms.gle/exemplo-simposio-carangola ou https://docs.google.com/forms/..."
                    className="flex-1 p-3 border border-stone-300 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-[#0a3641] outline-none"
                  />
                  {googleFormsUrl && (
                    <a
                      href={googleFormsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-3 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Testar Link</span>
                    </a>
                  )}
                </div>
                <span className="text-[11px] text-stone-500 mt-1 block">
                  Link interno de controle do formulário para a coordenação do evento.
                </span>
              </div>

              {/* Unified Experience Status Notice */}
              <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 font-bold text-xs">
                  SUS
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-[#0a3641]">
                    Fluxo Único e Transparente para o Participante
                  </div>
                  <div className="text-xs text-stone-600 mt-0.5">
                    O público geral acessa apenas uma ficha de inscrição oficial. A sincronização de planilhas é 100% interna e transparente.
                  </div>
                </div>
              </div>

              {/* Save Button */}
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleSaveFormSettings}
                  className="px-6 py-2.5 bg-[#0a3641] hover:bg-[#028090] text-white text-xs sm:text-sm font-bold rounded-xl transition-all shadow-xs cursor-pointer"
                >
                  Salvar Preferências dos Formulários
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="bg-stone-50 border-t border-stone-200 p-3 sm:p-4 px-4 sm:px-6 flex items-center justify-between text-xs text-stone-500 shrink-0">
          <div className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-[#0a3641]" />
            <span>Compatibilidade completa com Lei Geral de Proteção de Dados (LGPD) e SUS</span>
          </div>

          <button
            onClick={onClose}
            disabled={isImporting || isSyncingSheets}
            className="px-4 py-1.5 font-bold text-stone-700 hover:text-stone-900 transition-colors cursor-pointer disabled:opacity-40"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
