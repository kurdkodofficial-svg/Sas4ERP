import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Upload,
  ArrowUpRight,
  Square,
  Pencil,
  Highlighter,
  Type,
  Hash,
  Undo2,
  Trash2,
  Download,
  Image as ImageIcon,
  Check,
  Grid
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { getUIText } from '../utils/langHelper';

interface SiteAnnotationStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type AnnotationTool = 'arrow' | 'rect' | 'pen' | 'highlight' | 'pin' | 'text';

interface Point {
  x: number;
  y: number;
}

interface AnnotationItem {
  id: string;
  tool: AnnotationTool;
  color: string;
  strokeWidth: number;
  start?: Point;
  end?: Point;
  points?: Point[];
  text?: string;
  pinNumber?: number;
}

const PALETTE = [
  { id: 'crimson', hex: '#DC2626', label: 'Red' },
  { id: 'amber', hex: '#D97706', label: 'Amber' },
  { id: 'emerald', hex: '#059669', label: 'Green' },
  { id: 'blue', hex: '#2563EB', label: 'Blue' },
  { id: 'ink', hex: '#141416', label: 'Ink' },
];

const CANVAS_W = 1040;
const CANVAS_H = 620;

export const SiteAnnotationStudioModal: React.FC<SiteAnnotationStudioModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { language } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [tool, setTool] = useState<AnnotationTool>('arrow');
  const [color, setColor] = useState<string>('#DC2626');
  const [strokeWidth, setStrokeWidth] = useState<number>(4);
  const [annotations, setAnnotations] = useState<AnnotationItem[]>([]);
  const [draftItem, setDraftItem] = useState<AnnotationItem | null>(null);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
  const [bgFileName, setBgFileName] = useState<string>('');
  const [pendingTextPos, setPendingTextPos] = useState<Point | null>(null);
  const [textDraft, setTextDraft] = useState<string>('');
  const [exportFlash, setExportFlash] = useState<boolean>(false);

  const drawArrow = (
    ctx: CanvasRenderingContext2D,
    from: Point,
    to: Point,
    strokeColor: string,
    width: number
  ) => {
    const headLen = Math.max(14, width * 4.2);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);

    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.fillStyle = strokeColor;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x - headLen * 0.65 * Math.cos(angle), to.y - headLen * 0.65 * Math.sin(angle));
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(
      to.x - headLen * Math.cos(angle - Math.PI / 6),
      to.y - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      to.x - headLen * Math.cos(angle + Math.PI / 6),
      to.y - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const renderItem = useCallback((ctx: CanvasRenderingContext2D, item: AnnotationItem) => {
    ctx.save();
    if (item.tool === 'arrow' && item.start && item.end) {
      drawArrow(ctx, item.start, item.end, item.color, item.strokeWidth);
    } else if (item.tool === 'rect' && item.start && item.end) {
      const x = Math.min(item.start.x, item.end.x);
      const y = Math.min(item.start.y, item.end.y);
      const w = Math.abs(item.end.x - item.start.x);
      const h = Math.abs(item.end.y - item.start.y);
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.strokeWidth;
      ctx.lineJoin = 'round';
      ctx.strokeRect(x, y, w, h);
    } else if (item.tool === 'highlight' && item.start && item.end) {
      const x = Math.min(item.start.x, item.end.x);
      const y = Math.min(item.start.y, item.end.y);
      const w = Math.abs(item.end.x - item.start.x);
      const h = Math.abs(item.end.y - item.start.y);
      ctx.fillStyle = `${item.color}38`;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = `${item.color}88`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);
    } else if (item.tool === 'pen' && item.points && item.points.length > 1) {
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(item.points[0].x, item.points[0].y);
      for (let i = 1; i < item.points.length; i += 1) {
        ctx.lineTo(item.points[i].x, item.points[i].y);
      }
      ctx.stroke();
    } else if (item.tool === 'pin' && item.start) {
      const radius = 15;
      ctx.beginPath();
      ctx.arc(item.start.x, item.start.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = item.color;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(item.pinNumber ?? 1), item.start.x, item.start.y + 0.5);
    } else if (item.tool === 'text' && item.start && item.text) {
      const fontSize = Math.max(15, item.strokeWidth * 4 + 4);
      ctx.font = `700 ${fontSize}px "Vazirmatn", "Plus Jakarta Sans", sans-serif`;
      const metrics = ctx.measureText(item.text);
      const padX = 10;
      const padY = 6;
      const boxW = metrics.width + padX * 2;
      const boxH = fontSize + padY * 2;
      const bx = item.start.x - padX;
      const by = item.start.y - fontSize - padY + 3;

      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 7);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fillText(item.text, item.start.x, item.start.y);
    }
    ctx.restore();
  }, []);

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#FAF9F6';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    if (bgImage) {
      const scale = Math.min(CANVAS_W / bgImage.width, CANVAS_H / bgImage.height);
      const drawW = bgImage.width * scale;
      const drawH = bgImage.height * scale;
      const offsetX = (CANVAS_W - drawW) / 2;
      const offsetY = (CANVAS_H - drawH) / 2;
      ctx.drawImage(bgImage, offsetX, offsetY, drawW, drawH);
    } else {
      // Subtle engineering blueprint dot grid
      ctx.strokeStyle = 'rgba(20, 20, 22, 0.06)';
      ctx.lineWidth = 1;
      for (let x = 32; x < CANVAS_W; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CANVAS_H);
        ctx.stroke();
      }
      for (let y = 32; y < CANVAS_H; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_W, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(20, 20, 22, 0.28)';
      ctx.font = '600 14px "Vazirmatn", "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        getUIText(language, {
          ku: 'وێنەی پڕۆژە، نەخشە یان فاکتۆر باربکە — یان ڕاستەوخۆ هێڵ و تێبینی لێرە بکێشە',
          ar: 'ارفع صورة المشروع أو المخطط أو الفاتورة — أو ابدأ الرسم والتعليق مباشرة هنا',
          en: 'Upload a site photo, blueprint, or invoice — or sketch annotations directly on this grid',
        }),
        CANVAS_W / 2,
        CANVAS_H / 2
      );
    }

    annotations.forEach((item) => renderItem(ctx, item));
    if (draftItem) {
      renderItem(ctx, draftItem);
    }
  }, [annotations, draftItem, bgImage, language, renderItem]);

  useEffect(() => {
    if (isOpen) {
      redrawCanvas();
    }
  }, [isOpen, redrawCanvas]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingTextPos) {
          setPendingTextPos(null);
          setTextDraft('');
        } else {
          onClose();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setAnnotations((prev) => prev.slice(0, -1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose, pendingTextPos]);

  if (!isOpen) return null;

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);

    if (tool === 'pin') {
      const nextPin = annotations.filter((a) => a.tool === 'pin').length + 1;
      setAnnotations((prev) => [
        ...prev,
        {
          id: `ann-${Date.now()}`,
          tool: 'pin',
          color,
          strokeWidth,
          start: pt,
          pinNumber: nextPin,
        },
      ]);
      return;
    }

    if (tool === 'text') {
      setPendingTextPos(pt);
      setTextDraft('');
      return;
    }

    setIsDrawing(true);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === 'pen') {
      setDraftItem({
        id: `ann-${Date.now()}`,
        tool: 'pen',
        color,
        strokeWidth,
        points: [pt],
      });
    } else {
      setDraftItem({
        id: `ann-${Date.now()}`,
        tool,
        color,
        strokeWidth,
        start: pt,
        end: pt,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !draftItem) return;
    const pt = getCanvasPoint(e);

    if (draftItem.tool === 'pen') {
      setDraftItem((prev) =>
        prev ? { ...prev, points: [...(prev.points || []), pt] } : null
      );
    } else {
      setDraftItem((prev) => (prev ? { ...prev, end: pt } : null));
    }
  };

  const handlePointerUp = () => {
    if (!isDrawing || !draftItem) return;
    setIsDrawing(false);

    const isValid =
      draftItem.tool === 'pen'
        ? (draftItem.points?.length || 0) > 1
        : Boolean(
            draftItem.start &&
              draftItem.end &&
              Math.hypot(draftItem.end.x - draftItem.start.x, draftItem.end.y - draftItem.start.y) > 4
          );

    if (isValid) {
      setAnnotations((prev) => [...prev, draftItem]);
    }
    setDraftItem(null);
  };

  const handleCommitText = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = textDraft.trim();
    if (clean && pendingTextPos) {
      setAnnotations((prev) => [
        ...prev,
        {
          id: `ann-${Date.now()}`,
          tool: 'text',
          color,
          strokeWidth,
          start: pendingTextPos,
          text: clean,
        },
      ]);
    }
    setPendingTextPos(null);
    setTextDraft('');
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setBgImage(img);
        setBgFileName(file.name);
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    const stamp = new Date().toISOString().split('T')[0];
    a.href = url;
    a.download = `SAS4ERP_Annotated_${stamp}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setExportFlash(true);
    setTimeout(() => setExportFlash(false), 2200);
  };

  const tools: { id: AnnotationTool; icon: React.ReactNode; label: string }[] = [
    {
      id: 'arrow',
      icon: <ArrowUpRight className="w-4 h-4" />,
      label: getUIText(language, { ku: 'تیر', ar: 'سهم', en: 'Arrow' }),
    },
    {
      id: 'rect',
      icon: <Square className="w-4 h-4" />,
      label: getUIText(language, { ku: 'چوارگۆشە', ar: 'إطار', en: 'Box' }),
    },
    {
      id: 'highlight',
      icon: <Highlighter className="w-4 h-4" />,
      label: getUIText(language, { ku: 'دیاریکردن', ar: 'تظليل', en: 'Highlight' }),
    },
    {
      id: 'pen',
      icon: <Pencil className="w-4 h-4" />,
      label: getUIText(language, { ku: 'قەڵەم', ar: 'قلم', en: 'Draw' }),
    },
    {
      id: 'pin',
      icon: <Hash className="w-4 h-4" />,
      label: getUIText(language, { ku: 'خاڵی ژمارەدار', ar: 'نقطة مرقمة', en: 'Pin' }),
    },
    {
      id: 'text',
      icon: <Type className="w-4 h-4" />,
      label: getUIText(language, { ku: 'تێبینی', ar: 'نص', en: 'Label' }),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Visual Markup & Site Photo Annotator"
    >
      <div className="bg-white border border-black/[0.08] rounded-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,0,0,0.3)]">
        {/* Top Studio Bar */}
        <div className="px-5 py-3.5 border-b border-black/[0.07] flex items-center justify-between gap-4 bg-[#FAF9F6]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#141416] text-white flex items-center justify-center shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-neutral-950 truncate">
                {getUIText(language, {
                  ku: 'ستۆدیۆی تێبینی و دیاریکردن لەسەر وێنە و نەخشە',
                  ar: 'استوديو التعليق وتحديد الملاحظات على الصور والمخططات',
                  en: 'Visual Markup & Site Photo Studio',
                })}
              </h2>
              <p className="text-xs text-neutral-500 truncate">
                {bgFileName
                  ? `${bgFileName} · ${annotations.length} ${getUIText(language, { ku: 'تێبینی', ar: 'ملاحظة', en: 'marks' })}`
                  : getUIText(language, {
                      ku: 'گونجاو بۆ وێنەی پڕۆژە، ڕاپۆرتی HSE، نەخشەی ئەندازیاری و فاکتۆرەکان',
                      ar: 'مناسب لصور المواقع وتقارير السلامة والمخططات الهندسية والفواتير',
                      en: 'Mark up site photos, HSE reports, engineering blueprints, and invoices',
                    })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadImage}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-3.5 rounded-xl bg-white hover:bg-neutral-50 text-neutral-800 border border-black/[0.09] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{getUIText(language, { ku: 'بارکردنی وێنە', ar: 'رفع صورة', en: 'Upload Photo' })}</span>
            </button>
            <button
              type="button"
              onClick={handleExportPng}
              className="h-9 px-4 rounded-xl bg-[#141416] hover:bg-[#27272A] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              {exportFlash ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Download className="w-3.5 h-3.5" />}
              <span>
                {exportFlash
                  ? getUIText(language, { ku: 'داگیرا', ar: 'تم الحفظ', en: 'Saved PNG' })
                  : getUIText(language, { ku: 'داگرتنی PNG', ar: 'تنزيل PNG', en: 'Export PNG' })}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-white hover:bg-neutral-100 text-neutral-600 border border-black/[0.08] flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label="Close Studio"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Skiper Segmented Toolbar */}
        <div className="px-5 py-2.5 border-b border-black/[0.07] bg-white flex flex-wrap items-center justify-between gap-3">
          {/* Tools */}
          <div className="inline-flex items-center bg-black/[0.04] p-1 rounded-xl border border-black/[0.05] gap-0.5 flex-wrap">
            {tools.map((item) => {
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTool(item.id)}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-neutral-950 border border-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-neutral-600 hover:text-neutral-950'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Colors & Stroke & History */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1.5">
              {PALETTE.map((swatch) => (
                <button
                  key={swatch.id}
                  type="button"
                  onClick={() => setColor(swatch.hex)}
                  aria-label={swatch.label}
                  className={`w-6 h-6 rounded-full transition cursor-pointer ${
                    color === swatch.hex ? 'ring-2 ring-offset-2 ring-neutral-900 scale-105' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                />
              ))}
            </div>

            <div className="h-5 w-px bg-black/[0.08]" />

            <div className="inline-flex items-center gap-1 text-xs">
              {[2, 4, 7].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setStrokeWidth(w)}
                  className={`h-7 px-2 rounded-lg text-[11px] font-mono tabular-nums font-semibold transition cursor-pointer ${
                    strokeWidth === w
                      ? 'bg-[#141416] text-white'
                      : 'bg-black/[0.04] text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  {w}px
                </button>
              ))}
            </div>

            <div className="h-5 w-px bg-black/[0.08]" />

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
                disabled={annotations.length === 0}
                className="h-8 px-2.5 rounded-lg bg-white hover:bg-neutral-50 border border-black/[0.08] text-xs font-medium text-neutral-700 inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{getUIText(language, { ku: 'گەڕانەوە', ar: 'تراجع', en: 'Undo' })}</span>
              </button>
              {bgImage && (
                <button
                  type="button"
                  onClick={() => {
                    setBgImage(null);
                    setBgFileName('');
                  }}
                  className="h-8 px-2.5 rounded-lg bg-white hover:bg-neutral-50 border border-black/[0.08] text-xs font-medium text-neutral-700 inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>{getUIText(language, { ku: 'تۆڕی بەتاڵ', ar: 'شبكة فارغة', en: 'Blank Grid' })}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setAnnotations([])}
                disabled={annotations.length === 0}
                className="h-8 px-2.5 rounded-lg bg-white hover:bg-rose-50 border border-black/[0.08] text-xs font-medium text-rose-700 inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{getUIText(language, { ku: 'پاککردنەوە', ar: 'مسح', en: 'Clear' })}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Canvas Workspace */}
        <div className="flex-1 bg-[#F3F2EE] p-4 overflow-auto flex flex-col items-center justify-center relative">
          <div className="w-full max-w-[1040px] bg-white border border-black/[0.09] rounded-xl overflow-hidden shadow-xs relative">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="w-full h-auto block touch-none cursor-crosshair"
            />

            {pendingTextPos && (
              <form
                onSubmit={handleCommitText}
                className="absolute inset-x-4 bottom-4 sm:inset-x-auto sm:start-1/2 sm:-translate-x-1/2 bg-white border border-black/[0.12] rounded-xl shadow-lg p-2.5 flex items-center gap-2 z-20"
              >
                <input
                  type="text"
                  autoFocus
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  placeholder={getUIText(language, {
                    ku: 'تێبینی بنووسە و Enter دابگرە...',
                    ar: 'اكتب الملاحظة واضغط Enter...',
                    en: 'Type callout label and press Enter...',
                  })}
                  className="w-60 sm:w-72 text-xs px-3 py-2 rounded-lg border border-black/[0.1] focus:outline-none focus:ring-2 focus:ring-neutral-900"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-[#141416] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {getUIText(language, { ku: 'دانان', ar: 'إضافة', en: 'Place' })}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingTextPos(null);
                    setTextDraft('');
                  }}
                  className="px-2.5 py-2 rounded-lg text-xs text-neutral-500 hover:text-neutral-900 cursor-pointer"
                >
                  {getUIText(language, { ku: 'لابردن', ar: 'إلغاء', en: 'Cancel' })}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
