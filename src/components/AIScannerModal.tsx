import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Camera,
  Check,
  FileText,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, COPY, STORAGE_LABELS, UNIT_LABELS } from '../i18n';
import type {
  FoodCategory,
  FoodUnit,
  FridgeItem,
  Language,
  ScannedItemDraft,
  StorageLocation,
} from '../types';
import { getTodayISO } from '../utils/expiration';
import { apiUrl, tr } from '../utils/api';

interface AIScannerModalProps {
  open: boolean;
  lang: Language;
  activeMemberId: string;
  onClose: () => void;
  onSaveItems: (items: FridgeItem[]) => void;
}

type ScanTab = 'photo' | 'barcode' | 'text';

export function AIScannerModal({
  open,
  lang,
  activeMemberId,
  onClose,
  onSaveItems,
}: AIScannerModalProps) {
  const t = COPY[lang].scanner;
  const [tab, setTab] = useState<ScanTab>('photo');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<ScannedItemDraft[]>([]);

  // Barcode state
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanLoopRef = useRef<number | null>(null);

  // Text parse state
  const [textInput, setTextInput] = useState('');

  // Photo preview
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const stopCamera = () => {
    if (scanLoopRef.current) {
      cancelAnimationFrame(scanLoopRef.current);
      scanLoopRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setError(null);
      setCameraNotice(null);
      setLoading(false);
    }
    return () => stopCamera();
  }, [open]);

  if (!open) return null;

  const lookupBarcode = async (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/scan/barcode'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ barcode: clean, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || data.message || 'Lookup failed');
        return;
      }
      if (data.found && data.item) {
        setDrafts((prev) => [...prev, { ...data.item, cost: 0 }]);
        setBarcodeInput('');
      } else {
        setError(data.message || data.error || 'Not found');
        // Provide a blank editable row so the user can fill in manually right away
        setDrafts((prev) => [
          ...prev,
          {
            name: '',
            category: 'other',
            quantity: 1,
            unit: 'pack',
            storageLocation: 'fridge',
            printedExpirationDate: '',
            needsExpirationConfirmation: false,
            notes: `Barcode: ${clean}`,
            cost: 0,
          },
        ]);
      }
    } catch {
      setError(
        tr(
          lang,
          'Ошибка сети. Проверьте подключение и попробуйте снова.',
          'Помилка мережі. Перевірте підключення та спробуйте ще раз.',
          'Network error. Please check your connection and try again.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const startBarcodeCamera = async () => {
    setCameraNotice(null);
    setError(null);
    const hasBarcodeDetector = 'BarcodeDetector' in window;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNotice(t.cameraUnsupported);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      if (!hasBarcodeDetector) {
        setCameraNotice(t.cameraUnsupported);
        return;
      }
      // @ts-expect-error BarcodeDetector is experimental in standard TS DOM lib
      const detector = new window.BarcodeDetector({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
      });

      const tick = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0 && codes[0].rawValue) {
            const val = String(codes[0].rawValue);
            setBarcodeInput(val);
            stopCamera();
            void lookupBarcode(val);
            return;
          }
        } catch {
          // Ignore single frame errors
        }
        scanLoopRef.current = requestAnimationFrame(tick);
      };
      scanLoopRef.current = requestAnimationFrame(tick);
    } catch {
      setCameraNotice(
        tr(
          lang,
          'Не удалось открыть камеру. Разрешите доступ к камере или введите штрихкод вручную.',
          'Не вдалося відкрити камеру. Дозвольте доступ до камери або введіть штрихкод вручну.',
          'Unable to access camera. Allow camera permission or enter barcode manually.'
        )
      );
      stopCamera();
    }
  };

  const handlePhotoFile = async (file: File) => {
    setError(null);
    setLoading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('read error'));
        reader.readAsDataURL(file);
      });
      setPhotoPreview(base64);
      const mimeType =
        file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';

      const res = await fetch(apiUrl('/api/scan/image'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'AI scan failed');
        return;
      }
      const items = (data.items || []) as Array<Partial<ScannedItemDraft>>;
      if (items.length === 0) {
        setError(
          tr(
            lang,
            'Продукты на фото не обнаружены. Попробуйте более чёткий снимок или добавьте вручную.',
            'Продукти на фото не виявлено. Спробуйте чіткіший знімок або додайте вручну.',
            'No groceries detected in the photo. Try a clearer image or add manually.'
          )
        );
        return;
      }
      setDrafts((prev) => [
        ...prev,
        ...items.map((it) => ({
          name: it.name || '',
          category: (it.category as FoodCategory) || 'other',
          quantity: Number(it.quantity) || 1,
          unit: (it.unit as FoodUnit) || 'pcs',
          storageLocation: (it.storageLocation as StorageLocation) || 'fridge',
          printedExpirationDate: it.printedExpirationDate || '',
          needsExpirationConfirmation: Boolean(it.needsExpirationConfirmation || it.printedExpirationDate),
          notes: it.notes || '',
          cost: 0,
        })),
      ]);
    } catch {
      setError(
        tr(
          lang,
          'Ошибка соединения при распознавании фото. Вы можете добавить продукт вручную.',
          'Помилка зʼєднання під час розпізнавання фото. Ви можете додати продукт вручну.',
          'Network error during photo scan. You can add items manually.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleTextParse = async () => {
    if (!textInput.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/scan/text'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textInput.trim(), lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Parse failed');
        return;
      }
      const items = (data.items || []) as Array<Partial<ScannedItemDraft>>;
      setDrafts((prev) => [
        ...prev,
        ...items.map((it) => ({
          name: it.name || '',
          category: (it.category as FoodCategory) || 'other',
          quantity: Number(it.quantity) || 1,
          unit: (it.unit as FoodUnit) || 'pcs',
          storageLocation: (it.storageLocation as StorageLocation) || 'fridge',
          printedExpirationDate: it.printedExpirationDate || '',
          needsExpirationConfirmation: Boolean(it.needsExpirationConfirmation || it.printedExpirationDate),
          notes: it.notes || '',
          cost: 0,
        })),
      ]);
      setTextInput('');
    } catch {
      setError(
        tr(
          lang,
          'Нет соединения с сервером AI. Проверьте сеть.',
          'Немає зʼєднання з сервером AI. Перевірте мережу.',
          'Unable to reach AI server. Check your connection.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const updateDraft = (index: number, patch: Partial<ScannedItemDraft>) => {
    setDrafts((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));
  };

  const removeDraft = (index: number) => {
    setDrafts((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveAll = () => {
    const valid = drafts.filter((d) => d.name.trim().length > 0);
    if (valid.length === 0) return;
    const now = new Date().toISOString();
    const today = getTodayISO();
    const created: FridgeItem[] = valid.map((d, idx) => ({
      id: `scan-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      name: d.name.trim(),
      category: d.category,
      quantity: Math.max(0.1, Number(d.quantity) || 1),
      unit: d.unit,
      purchaseDate: today,
      expirationDate: d.printedExpirationDate || '',
      storageLocation: d.storageLocation,
      cost: Math.max(0, Number(d.cost) || 0),
      notes: d.notes || '',
      addedByMemberId: activeMemberId,
      createdAt: now,
      updatedAt: now,
    }));
    onSaveItems(created);
    setDrafts([]);
    setPhotoPreview(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0C1A14] border border-black/10 dark:border-white/10 max-h-[92vh] flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-black/6 dark:border-white/8 flex items-center justify-between shrink-0">
          <h2 className="font-display text-lg font-semibold text-[#0D1913] dark:text-white">
            {t.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={COPY[lang].common.close}
            className="w-9 h-9 rounded-xl hover:bg-black/6 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-emerald-100/70 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-5 flex-1">
          {/* Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06]">
            {([
              { id: 'photo' as ScanTab, label: t.tabPhoto, Icon: Camera },
              { id: 'barcode' as ScanTab, label: t.tabBarcode, Icon: Barcode },
              { id: 'text' as ScanTab, label: t.tabText, Icon: FileText },
            ]).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  stopCamera();
                  setTab(id);
                  setError(null);
                }}
                className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  tab === id
                    ? 'bg-white dark:bg-[#132920] text-[#0D1913] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-emerald-100/65'
                }`}
              >
                <Icon size={15} />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          {/* Photo Tab */}
          {tab === 'photo' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-emerald-100/70">{t.photoHint}</p>
              <label className="block rounded-2xl border border-dashed border-emerald-500/40 bg-emerald-500/[0.04] hover:bg-emerald-500/[0.08] p-6 text-center cursor-pointer transition-colors">
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handlePhotoFile(f);
                    e.target.value = '';
                  }}
                />
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Preview"
                    className="max-h-40 mx-auto rounded-xl object-contain mb-3"
                  />
                ) : (
                  <Upload size={26} className="mx-auto text-emerald-600 dark:text-emerald-400 mb-2" />
                )}
                <div className="text-sm font-semibold text-[#0D1913] dark:text-white">
                  {t.uploadPhoto}
                </div>
              </label>
            </div>
          )}

          {/* Barcode Tab */}
          {tab === 'barcode' && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder={t.barcodePlaceholder}
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 font-mono text-sm text-[#0D1913] dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => void lookupBarcode(barcodeInput)}
                  disabled={loading || !barcodeInput.trim()}
                  className="min-h-[42px] px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-50 text-[#05110B] text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  {t.lookupBarcode}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cameraActive ? stopCamera : () => void startBarcodeCamera()}
                  className="min-h-[40px] px-4 rounded-xl border border-black/10 dark:border-white/12 text-xs font-medium text-[#0D1913] dark:text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <Camera size={15} />
                  {cameraActive ? t.stopCamera : t.startCamera}
                </button>
              </div>

              {cameraActive && (
                <div className="rounded-2xl overflow-hidden bg-black aspect-video relative">
                  <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                  <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-16 border-2 border-[#22C55E]/80 rounded-xl pointer-events-none" />
                </div>
              )}

              {cameraNotice && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-amber-300">
                  {cameraNotice}
                </div>
              )}
            </div>
          )}

          {/* Smart Text Tab */}
          {tab === 'text' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-emerald-100/70">{t.textHint}</p>
              <textarea
                rows={3}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={t.textPlaceholder}
                className="w-full p-3.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white resize-none"
              />
              <button
                type="button"
                onClick={() => void handleTextParse()}
                disabled={loading || !textInput.trim()}
                className="min-h-[42px] px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-50 text-[#05110B] text-sm font-semibold cursor-pointer"
              >
                {t.parseText}
              </button>
            </div>
          )}

          {loading && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-sm font-medium">
              <Loader2 size={17} className="animate-spin" />
              {t.analyzing}
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-700 dark:text-red-300 text-xs">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Review & Confirm Detected Items */}
          {drafts.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-black/6 dark:border-white/8">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[#0D1913] dark:text-white">
                  {t.reviewTitle} ({drafts.length})
                </h3>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{t.expirationWarning}</span>
              </div>

              <div className="space-y-3">
                {drafts.map((d, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-black/[0.02] dark:bg-white/[0.03] border border-black/8 dark:border-white/8 space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={d.name}
                        onChange={(e) => updateDraft(idx, { name: e.target.value })}
                        placeholder={tr(lang, 'Название продукта', 'Назва продукту', 'Product name')}
                        className="flex-1 min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#11241B] border border-black/10 dark:border-white/10 text-sm font-medium text-[#0D1913] dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => removeDraft(idx)}
                        aria-label="Remove row"
                        className="w-9 h-9 rounded-xl hover:bg-red-500/15 text-red-500 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <select
                        value={d.category}
                        onChange={(e) => updateDraft(idx, { category: e.target.value as FoodCategory })}
                        className="min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#11241B] border border-black/10 dark:border-white/10 text-xs text-[#0D1913] dark:text-white"
                      >
                        {(Object.keys(CATEGORY_LABELS[lang]) as FoodCategory[]).map((c) => (
                          <option key={c} value={c}>
                            {CATEGORY_LABELS[lang][c]}
                          </option>
                        ))}
                      </select>

                      <select
                        value={d.storageLocation}
                        onChange={(e) =>
                          updateDraft(idx, { storageLocation: e.target.value as StorageLocation })
                        }
                        className="min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#11241B] border border-black/10 dark:border-white/10 text-xs text-[#0D1913] dark:text-white"
                      >
                        {(Object.keys(STORAGE_LABELS[lang]) as StorageLocation[]).map((s) => (
                          <option key={s} value={s}>
                            {STORAGE_LABELS[lang][s]}
                          </option>
                        ))}
                      </select>

                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={d.quantity}
                        onChange={(e) => updateDraft(idx, { quantity: Number(e.target.value) || 1 })}
                        className="min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#11241B] border border-black/10 dark:border-white/10 font-mono tabular-nums text-xs text-[#0D1913] dark:text-white"
                      />

                      <select
                        value={d.unit}
                        onChange={(e) => updateDraft(idx, { unit: e.target.value as FoodUnit })}
                        className="min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#11241B] border border-black/10 dark:border-white/10 text-xs text-[#0D1913] dark:text-white"
                      >
                        {(Object.keys(UNIT_LABELS[lang]) as FoodUnit[]).map((u) => (
                          <option key={u} value={u}>
                            {UNIT_LABELS[lang][u]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-slate-500 dark:text-emerald-100/60 mb-1">
                          {tr(lang, 'Срок годности (введите вручную)', 'Термін придатності (введіть вручну)', 'Expiration date (manual entry)')}
                        </label>
                        <input
                          type="date"
                          value={d.printedExpirationDate}
                          onChange={(e) =>
                            updateDraft(idx, {
                              printedExpirationDate: e.target.value,
                              needsExpirationConfirmation: false,
                            })
                          }
                          className={`w-full min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#11241B] border font-mono text-xs text-[#0D1913] dark:text-white ${
                            d.needsExpirationConfirmation
                              ? 'border-amber-500'
                              : 'border-black/10 dark:border-white/10'
                          }`}
                        />
                        {d.needsExpirationConfirmation && (
                          <span className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 block">
                            {t.confirmDateWarning}
                          </span>
                        )}
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 dark:text-emerald-100/60 mb-1">
                          {tr(lang, 'Стоимость (примерно)', 'Вартість (орієнтовно)', 'Approx. cost')}
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={d.cost || ''}
                          onChange={(e) => updateDraft(idx, { cost: Number(e.target.value) || 0 })}
                          placeholder="0"
                          className="w-full min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#11241B] border border-black/10 dark:border-white/10 font-mono text-xs text-[#0D1913] dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-6 py-4 border-t border-black/6 dark:border-white/8 flex items-center justify-end gap-2 shrink-0 bg-white dark:bg-[#0C1A14]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl border border-black/10 dark:border-white/12 text-sm font-medium text-[#0D1913] dark:text-white cursor-pointer"
          >
            {COPY[lang].common.cancel}
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={drafts.filter((d) => d.name.trim()).length === 0}
            className="min-h-[42px] px-5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-45 text-[#05110B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          >
            <Check size={16} />
            {t.saveAll}
          </button>
        </div>
      </div>
    </div>
  );
}
