'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileText,
  Layers,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {LinkedCoreDraft} from '@/lib/procurement/core/bindings';
import {procurementFetch} from '@/lib/procurement/storage/client-request';

type ViewMode = 'single' | 'all';

interface PreviewEntry {
  html?: string;
  error?: string;
  loading: boolean;
  height: number;
  pages: number;
}

export function FullscreenPreviewModal({
  open,
  caseId,
  links,
  docTitles,
  activeDocId,
  initialMode = 'single',
  onSelectDoc,
  onEditDoc,
  onDownloadDoc,
  onClose,
}: {
  open: boolean;
  caseId: string;
  links: LinkedCoreDraft[];
  docTitles: Record<string, string>;
  activeDocId: string;
  initialMode?: ViewMode;
  onSelectDoc: (docId: string) => void;
  onEditDoc: (docId: string) => void;
  onDownloadDoc: (docId: string, kind: 'pdf' | 'docx') => void;
  onClose: () => void;
}) {
  const readyLinks = useMemo(() => links.filter(l => Boolean(l.draft)), [links]);
  const [mode, setMode] = useState<ViewMode>(initialMode);
  const [zoom, setZoom] = useState<number>(1);
  const [cache, setCache] = useState<Record<string, PreviewEntry>>({});
  const cacheRef = useRef<Record<string, PreviewEntry>>({});
  cacheRef.current = cache;

  const currentDocId = readyLinks.some(l => l.doc_id === activeDocId)
    ? activeDocId
    : (readyLinks[0]?.doc_id ?? activeDocId);
  const currentIdx = readyLinks.findIndex(l => l.doc_id === currentDocId);
  const prevLink = currentIdx > 0 ? readyLinks[currentIdx - 1] : undefined;
  const nextLink = currentIdx >= 0 && currentIdx < readyLinks.length - 1 ? readyLinks[currentIdx + 1] : undefined;

  useEffect(() => {
    if (open) setMode(initialMode);
  }, [open, initialMode]);

  // Keyboard shortcuts: Esc to close, Left/Right arrows to step in single mode
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (mode === 'single' && e.key === 'ArrowLeft' && prevLink) {
        e.preventDefault();
        onSelectDoc(prevLink.doc_id);
      } else if (mode === 'single' && e.key === 'ArrowRight' && nextLink) {
        e.preventDefault();
        onSelectDoc(nextLink.doc_id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, mode, prevLink, nextLink, onSelectDoc, onClose]);

  // Listen to iframe height measurements from sarabun-preview
  useEffect(() => {
    if (!open) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (data?.source !== 'sarabun-preview' || !Number.isFinite(data.height) || data.height <= 0) return;
      const iframes = Array.from(document.querySelectorAll<HTMLIFrameElement>('iframe[data-fs-key]'));
      const matched = iframes.find(f => f.contentWindow === event.source);
      const key = matched?.dataset.fsKey;
      if (!key) return;
      setCache(prev => {
        const cur = prev[key];
        if (!cur || (cur.height === data.height && cur.pages === data.pages)) return prev;
        return {...prev, [key]: {...cur, height: data.height, pages: data.pages || cur.pages}};
      });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open]);

  // Fetch preview HTML for needed documents (1 in single mode, batched 3-at-a-time in all mode)
  useEffect(() => {
    if (!open || !readyLinks.length) return;
    const targets =
      mode === 'all'
        ? readyLinks
        : readyLinks.filter(l => l.doc_id === currentDocId);
    let cancelled = false;

    async function loadOne(link: LinkedCoreDraft) {
      if (!link.draft) return;
      const key = `${link.doc_id}:${link.draft.version}`;
      if (cacheRef.current[key]?.html) return;
      setCache(prev => ({
        ...prev,
        [key]: prev[key] ?? {loading: true, height: 1123, pages: 1},
      }));
      try {
        const res = await procurementFetch('/api/procurement/preview-html', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            caseId,
            docId: link.doc_id,
            expectedVersions: {[link.doc_id]: link.draft.version},
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'โหลดตัวอย่างเอกสารไม่สำเร็จ');
        }
        const html = await res.text();
        if (!cancelled) {
          setCache(prev => ({
            ...prev,
            [key]: {...(prev[key] ?? {height: 1123, pages: 1}), html, loading: false, error: undefined},
          }));
        }
      } catch (err) {
        if (!cancelled) {
          setCache(prev => ({
            ...prev,
            [key]: {
              ...(prev[key] ?? {height: 1123, pages: 1}),
              loading: false,
              error: err instanceof Error ? err.message : String(err),
            },
          }));
        }
      }
    }

    (async () => {
      const batchSize = 3;
      for (let i = 0; i < targets.length; i += batchSize) {
        if (cancelled) break;
        await Promise.all(targets.slice(i, i + batchSize).map(loadOne));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, mode, currentDocId, caseId, readyLinks]);

  if (!open) return null;

  const visibleLinks = mode === 'all' ? readyLinks : readyLinks.filter(l => l.doc_id === currentDocId);
  const totalPagesAll = readyLinks.reduce((sum, l) => {
    const key = l.draft ? `${l.doc_id}:${l.draft.version}` : '';
    return sum + (cache[key]?.pages || 0);
  }, 0);

  return (
    <div className="pw-fs-overlay" role="dialog" aria-modal="true" aria-label="ดูตัวอย่างเอกสารเต็มจอ">
      <header className="pw-fs-bar">
        <div className="pw-fs-bar-left">
          <div className="pw-fs-mode-group" role="tablist" aria-label="รูปแบบการดูตัวอย่าง">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              className={`pw-fs-mode-btn${mode === 'single' ? ' is-active' : ''}`}
              onClick={() => setMode('single')}
            >
              <FileText size={14} strokeWidth={1.75} />
              <span>ทีละฉบับ</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'all'}
              className={`pw-fs-mode-btn${mode === 'all' ? ' is-active' : ''}`}
              onClick={() => setMode('all')}
            >
              <Layers size={14} strokeWidth={1.75} />
              <span>รวมทุกฉบับ ({readyLinks.length})</span>
            </button>
          </div>

          {mode === 'single' && (
            <div className="pw-fs-stepper">
              <button
                type="button"
                className="pw-fs-btn"
                disabled={!prevLink}
                onClick={() => prevLink && onSelectDoc(prevLink.doc_id)}
                title="เอกสารก่อนหน้า (←)"
              >
                <ChevronLeft size={15} strokeWidth={2} />
                <span>ก่อนหน้า</span>
              </button>
              <span className="pw-fs-doc-title">
                <strong>{currentDocId}</strong>
                <span>{docTitles[currentDocId] || readyLinks[currentIdx]?.draft?.subject || ''}</span>
              </span>
              <button
                type="button"
                className="pw-fs-btn"
                disabled={!nextLink}
                onClick={() => nextLink && onSelectDoc(nextLink.doc_id)}
                title="เอกสารถัดไป (→)"
              >
                <span>ถัดไป</span>
                <ChevronRight size={15} strokeWidth={2} />
              </button>
            </div>
          )}

          {mode === 'all' && (
            <span className="pw-fs-doc-title">
              <strong>ภาพรวมทั้งชุด</strong>
              <span>
                {readyLinks.length} ฉบับ{totalPagesAll > 0 ? ` · ${totalPagesAll} หน้า` : ''}
              </span>
            </span>
          )}
        </div>

        <div className="pw-fs-bar-right">
          <div className="pw-fs-zoom">
            <button
              type="button"
              className="pw-fs-btn is-icon"
              aria-label="ย่อขนาด"
              onClick={() => setZoom(z => Math.max(0.6, Number((z - 0.1).toFixed(2))))}
            >
              <ZoomOut size={14} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className="pw-fs-btn"
              onClick={() => setZoom(1)}
              style={{minWidth: 54, justifyContent: 'center', fontVariantNumeric: 'tabular-nums'}}
              title="รีเซ็ต 100%"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="pw-fs-btn is-icon"
              aria-label="ขยายขนาด"
              onClick={() => setZoom(z => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
            >
              <ZoomIn size={14} strokeWidth={1.75} />
            </button>
          </div>

          {mode === 'single' && currentDocId && (
            <>
              <button
                type="button"
                className="pw-fs-btn is-primary"
                onClick={() => {
                  onClose();
                  onEditDoc(currentDocId);
                }}
              >
                <Edit3 size={13} strokeWidth={1.75} />
                <span>แก้ไขฉบับนี้</span>
              </button>
              <button
                type="button"
                className="pw-fs-btn"
                onClick={() => onDownloadDoc(currentDocId, 'pdf')}
              >
                <Download size={13} strokeWidth={1.75} />
                <span>PDF</span>
              </button>
              <button
                type="button"
                className="pw-fs-btn"
                onClick={() => onDownloadDoc(currentDocId, 'docx')}
              >
                <Download size={13} strokeWidth={1.75} />
                <span>Word</span>
              </button>
            </>
          )}

          <button type="button" className="pw-fs-btn" onClick={onClose} title="ปิด (Esc)">
            <X size={15} strokeWidth={2} />
            <span>ปิด</span>
          </button>
        </div>
      </header>

      <div className="pw-fs-layout">
        <aside className="pw-fs-sidebar" aria-label="สารบัญเอกสารในชุด">
          <div className="pw-fs-sidebar-head">สารบัญเอกสาร ({readyLinks.length} ฉบับ)</div>
          <div className="pw-fs-sidebar-list">
            {readyLinks.map(link => {
              const active = link.doc_id === currentDocId;
              const key = link.draft ? `${link.doc_id}:${link.draft.version}` : '';
              const pages = cache[key]?.pages;
              return (
                <button
                  key={link.doc_id}
                  type="button"
                  className={`pw-fs-nav-item${active ? ' is-active' : ''}`}
                  onClick={() => {
                    onSelectDoc(link.doc_id);
                    if (mode === 'all') {
                      document
                        .getElementById(`pw-fs-doc-${link.doc_id}`)
                        ?.scrollIntoView({behavior: 'instant', block: 'start'});
                    }
                  }}
                >
                  <span className="pw-fs-nav-num">{link.doc_id}</span>
                  <span className="pw-fs-nav-label">
                    {docTitles[link.doc_id] || link.draft?.subject || `เอกสาร ${link.doc_id}`}
                  </span>
                  {pages ? <span className="pw-fs-nav-pages">{pages} น.</span> : null}
                </button>
              );
            })}
          </div>
        </aside>

        <main className="pw-fs-stage">
          {visibleLinks.length === 0 ? (
            <div className="pw-fs-empty">ยังไม่มีร่างเอกสารในงานนี้ กรุณากด "สร้าง/อัปเดตชุดร่างเอกสาร" ก่อนดูตัวอย่าง</div>
          ) : (
            visibleLinks.map(link => {
              if (!link.draft) return null;
              const key = `${link.doc_id}:${link.draft.version}`;
              const entry = cache[key];
              const frameW = Math.floor(794 * zoom);
              const frameH = Math.ceil((entry?.height || 1123) * zoom);
              return (
                <section
                  key={link.doc_id}
                  id={`pw-fs-doc-${link.doc_id}`}
                  className="pw-fs-doc-block"
                >
                  {mode === 'all' && (
                    <div className="pw-fs-doc-head">
                      <div style={{display: 'flex', alignItems: 'center', gap: 8, minWidth: 0}}>
                        <span className="pw-fs-nav-num">{link.doc_id}</span>
                        <strong style={{fontSize: 13.5}}>
                          {docTitles[link.doc_id] || link.draft.subject}
                        </strong>
                        {entry?.pages ? (
                          <span style={{fontSize: 12, opacity: 0.7, fontVariantNumeric: 'tabular-nums'}}>
                            · {entry.pages} หน้า
                          </span>
                        ) : null}
                      </div>
                      <div style={{display: 'inline-flex', gap: 6}}>
                        <button
                          type="button"
                          className="pw-fs-btn"
                          onClick={() => {
                            onClose();
                            onEditDoc(link.doc_id);
                          }}
                        >
                          <Edit3 size={12} strokeWidth={1.75} />
                          <span>แก้ไข</span>
                        </button>
                        <button
                          type="button"
                          className="pw-fs-btn"
                          onClick={() => onDownloadDoc(link.doc_id, 'pdf')}
                        >
                          PDF
                        </button>
                        <button
                          type="button"
                          className="pw-fs-btn"
                          onClick={() => onDownloadDoc(link.doc_id, 'docx')}
                        >
                          Word
                        </button>
                      </div>
                    </div>
                  )}

                  {entry?.error ? (
                    <p className="pw-error" role="alert">{entry.error}</p>
                  ) : !entry?.html ? (
                    <div className="pw-fs-loading">กำลังจัดหน้าเอกสาร {link.doc_id}…</div>
                  ) : (
                    <div
                      className="pw-fs-paper-wrap"
                      style={{width: frameW, height: frameH}}
                    >
                      <iframe
                        data-fs-key={key}
                        title={`ตัวอย่างเต็มจอ เอกสาร ${link.doc_id}`}
                        sandbox="allow-scripts allow-modals"
                        srcDoc={entry.html}
                        style={{
                          width: 794,
                          height: entry.height || 1123,
                          border: 0,
                          transform: `scale(${zoom})`,
                          transformOrigin: 'top left',
                          background: '#FFFFFF',
                        }}
                      />
                    </div>
                  )}
                </section>
              );
            })
          )}
        </main>
      </div>
    </div>
  );
}
