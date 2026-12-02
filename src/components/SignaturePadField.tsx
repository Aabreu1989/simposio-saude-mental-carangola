/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  PenTool,
  Upload,
  Trash2,
  Check,
  RotateCcw,
  Undo2,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import {
  SIGNATURE_INK_PALETTE,
  type SignatureInkTone,
  type SignatureStroke,
  buildPressureSignatureSvgDataUrl,
  getSignatureQualityBadge,
  processUploadedSignatureFile
} from '../utils/signatureProcessor.ts';

interface SignaturePadFieldProps {
  label: string;
  signerName: string;
  value?: string;
  onChange: (dataUrl: string) => void;
}

const PAD_WIDTH = 640;
const PAD_HEIGHT = 180;

export const SignaturePadField: React.FC<SignaturePadFieldProps> = ({
  label,
  signerName,
  value,
  onChange
}) => {
  const [isDrawingOpen, setIsDrawingOpen] = useState(false);
  const [inkTone, setInkTone] = useState<SignatureInkTone>('pen_blue');
  const [strokes, setStrokes] = useState<SignatureStroke[]>([]);
  const [isProcessingUpload, setIsProcessingUpload] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isPointerDownRef = useRef(false);
  const activeStrokeRef = useRef<SignatureStroke>([]);
  const strokesRef = useRef<SignatureStroke[]>([]);

  const qualityBadge = getSignatureQualityBadge(value);

  const redrawCanvas = useCallback(
    (allStrokes: SignatureStroke[], tone: SignatureInkTone) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Subtle paper signature baseline guide (not exported in SVG!)
      ctx.save();
      ctx.strokeStyle = 'rgba(8, 53, 67, 0.18)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(28, canvas.height - 34);
      ctx.lineTo(canvas.width - 28, canvas.height - 34);
      ctx.stroke();
      ctx.restore();

      const color = SIGNATURE_INK_PALETTE[tone].hex;
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (const stroke of allStrokes) {
        if (stroke.length === 0) continue;
        if (stroke.length === 1) {
          ctx.beginPath();
          ctx.arc(stroke[0].x, stroke[0].y, 2, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        let prevMidX = stroke[0].x;
        let prevMidY = stroke[0].y;
        let smoothWidth = 2.6;

        for (let i = 1; i < stroke.length; i++) {
          const p0 = stroke[i - 1];
          const p1 = stroke[i];
          const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
          const dt = Math.max(1, p1.t - p0.t);
          const velocity = dist / dt;
          const hasStylusPressure =
            typeof p1.pressure === 'number' && p1.pressure > 0 && p1.pressure !== 0.5;
          const targetWidth = hasStylusPressure
            ? 1.5 + Math.min(1, p1.pressure!) * 2.7
            : Math.max(1.45, Math.min(3.5, 3.3 - velocity * 0.95));
          smoothWidth = smoothWidth * 0.65 + targetWidth * 0.35;

          const midX = i === stroke.length - 1 ? p1.x : (p0.x + p1.x) / 2;
          const midY = i === stroke.length - 1 ? p1.y : (p0.y + p1.y) / 2;

          ctx.lineWidth = smoothWidth;
          ctx.beginPath();
          ctx.moveTo(prevMidX, prevMidY);
          ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
          ctx.stroke();

          prevMidX = midX;
          prevMidY = midY;
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!isDrawingOpen) return;
    redrawCanvas(strokesRef.current, inkTone);
  }, [isDrawingOpen, inkTone, redrawCanvas]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
      t: performance.now(),
      pressure: e.pointerType === 'pen' ? e.pressure : undefined
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isPointerDownRef.current = true;
    const pt = getCanvasPoint(e);
    activeStrokeRef.current = [pt];
    redrawCanvas([...strokesRef.current, activeStrokeRef.current], inkTone);
    setErrorMsg(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPointerDownRef.current || !canvasRef.current) return;
    const pt = getCanvasPoint(e);
    const current = activeStrokeRef.current;
    const last = current[current.length - 1];
    // Thin out micro-jitter (< 1.4px) to keep vector SVG ultra-smooth and compact
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 1.4) return;
    current.push(pt);
    redrawCanvas([...strokesRef.current, current], inkTone);
  };

  const handlePointerUp = () => {
    if (!isPointerDownRef.current) return;
    isPointerDownRef.current = false;
    if (activeStrokeRef.current.length > 0) {
      const next = [...strokesRef.current, activeStrokeRef.current];
      strokesRef.current = next;
      setStrokes(next);
      activeStrokeRef.current = [];
      redrawCanvas(next, inkTone);
    }
  };

  const handleUndoStroke = () => {
    const next = strokesRef.current.slice(0, -1);
    strokesRef.current = next;
    setStrokes(next);
    redrawCanvas(next, inkTone);
  };

  const handleClearCanvas = () => {
    strokesRef.current = [];
    activeStrokeRef.current = [];
    setStrokes([]);
    redrawCanvas([], inkTone);
  };

  const handleApplyDrawnSignature = () => {
    const svgDataUrl = buildPressureSignatureSvgDataUrl(strokesRef.current, inkTone);
    if (!svgDataUrl) {
      setErrorMsg('Faça a assinatura no quadro antes de aplicar.');
      return;
    }
    onChange(svgDataUrl);
    setIsDrawingOpen(false);
    setErrorMsg(null);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsProcessingUpload(true);
    setErrorMsg(null);
    try {
      const processed = await processUploadedSignatureFile(file, inkTone);
      onChange(processed);
      setIsDrawingOpen(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar a imagem da assinatura.');
    } finally {
      setIsProcessingUpload(false);
    }
  };

  return (
    <div className="pt-2 border-t border-stone-200/80 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-[10px] font-bold text-[#0a3641] flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-[#ea7a38] shrink-0" />
          <span>Assinatura em Alta Resolução ({label})</span>
        </span>
        {qualityBadge && (
          <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">
            {qualityBadge}
          </span>
        )}
      </div>

      {/* Preview box simulating authentic ink blended into cream watercolor certificate paper */}
      <div className="h-16 rounded-lg bg-[#faf7f1] border border-dashed border-stone-300 flex flex-col items-center justify-end pb-2 px-3 relative overflow-hidden">
        {value ? (
          <img
            src={value}
            alt={`Assinatura de ${signerName}`}
            style={{ mixBlendMode: 'multiply', marginBottom: '-3px' }}
            className="max-h-12 max-w-[230px] object-contain relative z-10"
          />
        ) : (
          <span className="text-[10.5px] text-stone-400 mb-1.5">
            Espaço limpo acima da linha — suba PDF/imagem ou assine na tela
          </span>
        )}
        <div className="w-40 h-[1.5px] bg-[#083543]/65 relative z-0" />
      </div>

      {/* Ink Tone Selector (applies to both Screen Vector Drawing and White-Paper Photo Upload) */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-stone-200">
        <span className="text-[10px] font-bold text-stone-600">Tinta da caneta:</span>
        <div className="flex items-center gap-1.5">
          {(Object.keys(SIGNATURE_INK_PALETTE) as SignatureInkTone[]).map((toneKey) => {
            const meta = SIGNATURE_INK_PALETTE[toneKey];
            const active = inkTone === toneKey;
            return (
              <button
                key={toneKey}
                type="button"
                onClick={() => setInkTone(toneKey)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all cursor-pointer ${
                  active
                    ? 'bg-stone-100 border-[#0a3641] text-[#0a3641] ring-1 ring-[#0a3641]/30'
                    : 'bg-white border-stone-200 text-stone-500 hover:text-stone-800'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                  style={{ backgroundColor: meta.hex }}
                />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setIsDrawingOpen((prev) => {
              const next = !prev;
              if (next) {
                strokesRef.current = [];
                setStrokes([]);
              }
              return next;
            });
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-white bg-[#0a3641] hover:bg-[#028090] rounded-lg transition-colors cursor-pointer"
        >
          <PenTool className="w-3 h-3 text-[#ea7a38]" />
          <span>{isDrawingOpen ? 'Fechar Quadro' : 'Assinar na Tela (Vetor SVG)'}</span>
        </button>

        <button
          type="button"
          disabled={isProcessingUpload}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-[#0a3641] bg-white hover:bg-stone-100 border border-stone-300 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
        >
          <Upload className="w-3 h-3 text-[#028090]" />
          <span>{isProcessingUpload ? 'Removendo fundo (300+ DPI)...' : 'Subir PDF / Foto / SVG'}</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf,image/png,image/jpeg,image/webp,image/svg+xml,.svg"
          className="hidden"
          onChange={handleUploadFile}
        />

        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            title="Remover imagem de assinatura"
            className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer ml-auto"
          >
            <Trash2 className="w-3 h-3" />
            <span>Remover</span>
          </button>
        )}
      </div>

      <p className="text-[10px] text-stone-500 leading-snug">
        <strong>Aceita PDF (mesmo com fundo branco), Foto em papel branco (JPG/PNG) ou SVG:</strong> o sistema recorta as bordas e <strong>remove o fundo branco automaticamente</strong> deixando apenas a assinatura manuscrita transparente em <strong>300+ DPI</strong> sobre a linha. Depois clique em <em>Salvar Design do Certificado</em>.
      </p>

      {/* Interactive High-Precision Vector Drawing Pad */}
      {isDrawingOpen && (
        <div className="p-2.5 rounded-xl bg-white border-2 border-[#0a3641]/30 space-y-2 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-stone-600">
            <span>Assine sobre a linha guia (salva em Vetor SVG · resolução infinita):</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={handleUndoStroke}
                className="inline-flex items-center gap-1 text-stone-600 hover:text-stone-900 cursor-pointer disabled:opacity-35"
              >
                <Undo2 className="w-3 h-3" />
                <span>Desfazer</span>
              </button>
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={handleClearCanvas}
                className="inline-flex items-center gap-1 text-stone-600 hover:text-stone-900 cursor-pointer disabled:opacity-35"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Limpar</span>
              </button>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            width={PAD_WIDTH}
            height={PAD_HEIGHT}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ touchAction: 'none' }}
            className="w-full h-32 bg-[#faf7f1] border border-stone-300 rounded-lg cursor-crosshair block"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsDrawingOpen(false)}
              className="px-3 py-1.5 text-[11px] font-semibold text-stone-600 hover:text-stone-900 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={handleApplyDrawnSignature}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg cursor-pointer disabled:opacity-40"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Aplicar em Vetor HD (SVG)</span>
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-700 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
};
