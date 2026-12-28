'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Calendar,
  Check,
  ClipboardList,
  Copy,
  ExternalLink,
  FilePlus2,
  FolderOpen,
  Hash,
  Maximize2,
  Minimize2,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type {
  WidgetCaseSummary,
  WidgetDateGroup,
  WidgetRoadmapItem,
  WidgetTrackLatest,
} from '@/app/api/widget/summary/route';
import './widget.css';

interface WidgetSummaryResponse {
  generatedAt: string;
  latestNumbers: WidgetTrackLatest[];
  cases: WidgetCaseSummary[];
  dueTasks: WidgetCaseSummary[];
  byDate: WidgetDateGroup[];
}

interface DesktopWidgetBridge {
  setWidgetAlwaysOnTop?: (flag: boolean) => Promise<boolean>;
  setWidgetCollapsed?: (collapsed: boolean) => Promise<boolean>;
  openMainRoute?: (routeUrl: string) => Promise<void>;
  hideWidget?: () => Promise<void>;
}

function getBridge(): DesktopWidgetBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as {desktopApp?: DesktopWidgetBridge}).desktopApp;
}

type WidgetTab = 'roadmap' | 'tasks' | 'shortcuts';
type NumberFilter = 'all' | 'unbooked' | 'booked';

export function DesktopWidgetView() {
  const [data, setData] = useState<WidgetSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<WidgetTab>('roadmap');
  const [filter, setFilter] = useState<NumberFilter>('all');
  const [selectedCaseId, setSelectedCaseId] = useState('');
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [toast, setToast] = useState('');
  const [bookingKey, setBookingKey] = useState('');
  const [editingKey, setEditingKey] = useState('');
  const [editNum, setEditNum] = useState('');
  const [editDate, setEditDate] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast(cur => (cur === msg ? '' : cur));
    }, 2400);
  }, []);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/widget/summary', {cache: 'no-store'});
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'โหลดข้อมูลไม่สำเร็จ');
      }
      const json = (await res.json()) as WidgetSummaryResponse;
      setData(json);
      setSelectedCaseId(prev => {
        if (prev && json.cases.some(c => c.id === prev)) return prev;
        return json.cases[0]?.id ?? '';
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'โหลดข้อมูลไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void loadSummary();
    }, 30000);
    const onFocus = () => void loadSummary();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadSummary]);

  const activeCase = useMemo(
    () => data?.cases.find(c => c.id === selectedCaseId) ?? data?.cases[0] ?? null,
    [data, selectedCaseId],
  );

  const trackByKey = useMemo(() => {
    const map = new Map<string, WidgetTrackLatest>();
    for (const t of data?.latestNumbers ?? []) {
      map.set(t.track, t);
    }
    return map;
  }, [data]);

  const visibleRoadmap = useMemo(() => {
    const list = activeCase?.roadmap ?? [];
    if (filter === 'unbooked') return list.filter(i => !i.booked);
    if (filter === 'booked') return list.filter(i => i.booked);
    return list;
  }, [activeCase, filter]);

  async function copyText(key: string, textVal: string) {
    try {
      await navigator.clipboard.writeText(textVal);
      setCopiedKey(key);
      showToast(`คัดลอก ${textVal} แล้ว`);
      setTimeout(() => setCopiedKey(cur => (cur === key ? '' : cur)), 1500);
    } catch {
      showToast('คัดลอกไม่สำเร็จ');
    }
  }

  async function quickBook(
    item: WidgetRoadmapItem,
    opts?: {runningNo?: string; date?: string; autoSuggest?: boolean},
  ) {
    if (!activeCase || bookingKey) return;
    setBookingKey(item.key);
    try {
      const res = await fetch('/api/widget/summary', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          caseId: activeCase.id,
          key: item.key,
          ...opts,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'บันทึกเลขไม่สำเร็จ');
      setData(json as WidgetSummaryResponse);
      setEditingKey('');
      showToast(`บันทึกเลขเอกสาร ${item.docId} แล้ว`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'บันทึกเลขไม่สำเร็จ');
    } finally {
      setBookingKey('');
    }
  }

  function openInlineEditor(item: WidgetRoadmapItem) {
    if (editingKey === item.key) {
      setEditingKey('');
      return;
    }
    setEditingKey(item.key);
    setEditNum(item.runningNo);
    const fallbackDate =
      item.date ||
      activeCase?.roadmap.find(r => r.date)?.date ||
      new Date().toISOString().slice(0, 10);
    setEditDate(fallbackDate);
  }

  function openInMain(routeUrl: string) {
    const bridge = getBridge();
    if (bridge?.openMainRoute) {
      void bridge.openMainRoute(routeUrl);
    } else {
      window.open(routeUrl, '_blank', 'noopener,noreferrer');
    }
  }

  async function togglePin() {
    const next = !alwaysOnTop;
    setAlwaysOnTop(next);
    const bridge = getBridge();
    if (bridge?.setWidgetAlwaysOnTop) {
      await bridge.setWidgetAlwaysOnTop(next);
    }
    showToast(next ? 'ปักหมุดไว้บนสุดแล้ว' : 'ยกเลิกปักหมุดบนสุดแล้ว');
  }

  async function toggleCollapse() {
    const next = !collapsed;
    setCollapsed(next);
    const bridge = getBridge();
    if (bridge?.setWidgetCollapsed) {
      await bridge.setWidgetCollapsed(next);
    }
  }

  function hideWidget() {
    const bridge = getBridge();
    if (bridge?.hideWidget) {
      void bridge.hideWidget();
    } else {
      window.close();
    }
  }

  const topTracks = (data?.latestNumbers ?? []).slice(0, 3);
  const memoLatest = data?.latestNumbers.find(t => t.track === 'INTERNAL_MEMO');
  const unbookedCount = activeCase ? activeCase.totalSlots - activeCase.bookedCount : 0;

  return (
    <div className="dw-root">
      <header className="dw-titlebar">
        <div className="dw-brand">
          <span className="dw-brand-dot" aria-hidden="true" />
          <span className="dw-brand-title">สมุดออกเลข</span>
          {collapsed && (
            <span className="dw-brand-sub">
              {memoLatest ? `ล่าสุด ${memoLatest.latestNo}` : ''}
              {activeCase ? ` · ${activeCase.bookedCount}/${activeCase.totalSlots}` : ''}
            </span>
          )}
        </div>
        <div className="dw-actions">
          <button
            type="button"
            className="dw-icon-btn"
            title="รีเฟรชข้อมูลล่าสุด"
            aria-label="รีเฟรชข้อมูล"
            onClick={() => void loadSummary()}
          >
            <RefreshCw size={13} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className={`dw-icon-btn${alwaysOnTop ? ' is-active' : ''}`}
            title={alwaysOnTop ? 'ยกเลิกปักหมุดบนสุด' : 'ปักหมุดลอยบนสุด'}
            aria-label="ปักหมุดบนสุด"
            onClick={() => void togglePin()}
          >
            {alwaysOnTop ? <Pin size={13} strokeWidth={1.75} /> : <PinOff size={13} strokeWidth={1.75} />}
          </button>
          <button
            type="button"
            className="dw-icon-btn"
            title={collapsed ? 'กาง Widget' : 'พับเป็นแถบจิ๋ว'}
            aria-label={collapsed ? 'กาง Widget' : 'พับเป็นแถบจิ๋ว'}
            onClick={() => void toggleCollapse()}
          >
            {collapsed ? <Maximize2 size={13} strokeWidth={1.75} /> : <Minimize2 size={13} strokeWidth={1.75} />}
          </button>
          <button
            type="button"
            className="dw-icon-btn"
            title="เปิดโปรแกรมหลัก"
            aria-label="เปิดโปรแกรมหลัก"
            onClick={() =>
              openInMain(activeCase ? `/?view=procurement&coreCase=${activeCase.id}` : '/?view=procurement')
            }
          >
            <ExternalLink size={13} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="dw-icon-btn"
            title="ซ่อน Widget (Ctrl+Shift+W)"
            aria-label="ซ่อน Widget"
            onClick={hideWidget}
          >
            <X size={13} strokeWidth={1.75} />
          </button>
        </div>
      </header>

      {!collapsed && (
        <>
          <nav className="dw-tabs" role="tablist" aria-label="หมวด Widget">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'roadmap'}
              className={`dw-tab${tab === 'roadmap' ? ' is-active' : ''}`}
              onClick={() => setTab('roadmap')}
            >
              <Hash size={12} strokeWidth={1.75} />
              <span>ออกเลข</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'tasks'}
              className={`dw-tab${tab === 'tasks' ? ' is-active' : ''}`}
              onClick={() => setTab('tasks')}
            >
              <ClipboardList size={12} strokeWidth={1.75} />
              <span>งานค้าง</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'shortcuts'}
              className={`dw-tab${tab === 'shortcuts' ? ' is-active' : ''}`}
              onClick={() => setTab('shortcuts')}
            >
              <Zap size={12} strokeWidth={1.75} />
              <span>ทางลัด</span>
            </button>
          </nav>

          <main className="dw-body">
            {error && (
              <div className="dw-card" style={{borderColor: '#DC2626', color: '#B91C1C', fontSize: 12}}>
                {error}
              </div>
            )}

            {tab === 'roadmap' && (
              <>
                {topTracks.length > 0 && (
                  <div className="dw-latest-strip" aria-label="เลขล่าสุดในสมุดคุม">
                    {topTracks.map(t => (
                      <button
                        key={t.track}
                        type="button"
                        className="dw-latest-chip"
                        title={`คลิกเพื่อคัดลอกเลขถัดไป: ${t.prefix}${t.nextNo}`}
                        onClick={() => void copyText(t.track, `${t.prefix}${t.nextNo}`)}
                      >
                        <span className="dw-latest-chip-label">{t.label}</span>
                        <span className="dw-latest-chip-val">
                          {copiedKey === t.track ? 'คัดลอกแล้ว' : t.latestNo}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {data && data.cases.length > 0 ? (
                  <>
                    <div className="dw-toolbar">
                      <div className="dw-case-row">
                        <select
                          className="dw-select"
                          aria-label="เลือกงานจัดซื้อจัดจ้าง"
                          value={activeCase?.id ?? ''}
                          onChange={e => {
                            setSelectedCaseId(e.target.value);
                            setEditingKey('');
                          }}
                        >
                          {data.cases.map(c => (
                            <option key={c.id} value={c.id}>
                              {c.title}
                            </option>
                          ))}
                        </select>
                        {activeCase && (
                          <span
                            className={`dw-progress-pill${
                              activeCase.bookedCount === activeCase.totalSlots ? ' is-done' : ''
                            }`}
                          >
                            {activeCase.bookedCount}/{activeCase.totalSlots}
                          </span>
                        )}
                      </div>

                      {activeCase && (
                        <div className="dw-filter-row" role="group" aria-label="กรองสถานะเลข">
                          <button
                            type="button"
                            className={`dw-filter-pill${filter === 'all' ? ' is-active' : ''}`}
                            onClick={() => setFilter('all')}
                          >
                            ทั้งหมด ({activeCase.totalSlots})
                          </button>
                          <button
                            type="button"
                            className={`dw-filter-pill${filter === 'unbooked' ? ' is-active' : ''}`}
                            onClick={() => setFilter('unbooked')}
                          >
                            ยังไม่จอง ({unbookedCount})
                          </button>
                          <button
                            type="button"
                            className={`dw-filter-pill${filter === 'booked' ? ' is-active' : ''}`}
                            onClick={() => setFilter('booked')}
                          >
                            จองแล้ว ({activeCase.bookedCount})
                          </button>
                        </div>
                      )}
                    </div>

                    {activeCase && (
                      <div className="dw-num-grid">
                        {visibleRoadmap.length === 0 ? (
                          <div className="dw-card" style={{textAlign: 'center', color: 'var(--t-muted, #64748B)'}}>
                            {filter === 'unbooked' ? 'จองเลขครบทุกฉบับแล้ว' : 'ไม่มีรายการในหมวดนี้'}
                          </div>
                        ) : (
                          visibleRoadmap.map(item => {
                            const isEditing = editingKey === item.key;
                            const isBusy = bookingKey === item.key;
                            const trackInfo = trackByKey.get(item.track);
                            return (
                              <article
                                key={item.key}
                                className={`dw-num-card${isEditing ? ' is-editing' : ''}`}
                              >
                                <div className="dw-num-card-head">
                                  <span className={`dw-stage-badge dw-stage-${item.stage}`}>
                                    {item.docId}
                                  </span>
                                  <span className="dw-num-card-title" title={item.label}>
                                    {item.label}
                                  </span>
                                </div>

                                <div className={`dw-num-strip ${item.booked ? 'is-booked' : 'is-empty'}`}>
                                  <button
                                    type="button"
                                    className="dw-num-strip-main"
                                    title={item.booked ? 'คลิกเพื่อคัดลอกเลขที่หนังสือ' : 'คลิกเพื่อกรอกเลขที่และวันที่'}
                                    onClick={() => {
                                      if (item.booked) {
                                        void copyText(item.key, item.formattedNo);
                                      } else {
                                        openInlineEditor(item);
                                      }
                                    }}
                                  >
                                    {item.booked &&
                                      (copiedKey === item.key ? (
                                        <Check size={12} strokeWidth={2.2} style={{flex: 'none'}} />
                                      ) : (
                                        <Copy size={11} strokeWidth={1.75} style={{flex: 'none', opacity: 0.7}} />
                                      ))}
                                    <span className="dw-num-val">
                                      {item.booked ? item.formattedNo : 'ยังไม่จองเลข'}
                                    </span>
                                    <span className="dw-num-sep">·</span>
                                    <span className="dw-num-date">
                                      {item.dateDisplay || 'ยังไม่ลงวันที่'}
                                    </span>
                                  </button>

                                  <div className="dw-num-strip-actions">
                                    {!item.booked && !isEditing && (
                                      <button
                                        type="button"
                                        className="dw-strip-btn is-primary"
                                        disabled={isBusy}
                                        title={
                                          trackInfo
                                            ? `เสนอเลขถัดไปอัตโนมัติ (${trackInfo.prefix}${trackInfo.nextNo})`
                                            : 'เสนอเลขถัดไปอัตโนมัติ'
                                        }
                                        onClick={() => void quickBook(item, {autoSuggest: true})}
                                      >
                                        <Sparkles size={11} strokeWidth={1.75} />
                                        {isBusy ? '…' : 'จอง'}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="dw-strip-btn"
                                      onClick={() => openInlineEditor(item)}
                                    >
                                      {isEditing ? 'ปิด' : item.booked ? 'แก้' : 'กรอก'}
                                    </button>
                                  </div>
                                </div>

                                {isEditing && (
                                  <form
                                    className="dw-inline-form"
                                    onSubmit={e => {
                                      e.preventDefault();
                                      void quickBook(item, {
                                        runningNo: editNum,
                                        date: editDate,
                                        autoSuggest: false,
                                      });
                                    }}
                                    onKeyDown={e => {
                                      if (e.key === 'Escape') {
                                        e.stopPropagation();
                                        setEditingKey('');
                                      }
                                    }}
                                  >
                                    <div className="dw-inline-row">
                                      {trackInfo?.prefix && (
                                        <span className="dw-prefix-tag">{trackInfo.prefix}</span>
                                      )}
                                      <input
                                        type="text"
                                        className="dw-inline-input"
                                        style={{flex: 1, minWidth: 72}}
                                        placeholder={trackInfo ? `เลขรัน (เช่น ${trackInfo.nextNo})` : 'เลขรัน'}
                                        autoFocus
                                        value={editNum}
                                        onChange={e => setEditNum(e.target.value)}
                                      />
                                      {trackInfo && (
                                        <button
                                          type="button"
                                          className="dw-btn"
                                          title={`ใช้เลขถัดไป ${trackInfo.nextNo}`}
                                          onClick={() => setEditNum(trackInfo.nextNo)}
                                        >
                                          <Sparkles size={11} strokeWidth={1.75} />
                                          {trackInfo.nextNo}
                                        </button>
                                      )}
                                    </div>
                                    <div className="dw-inline-row">
                                      <input
                                        type="date"
                                        className="dw-inline-input"
                                        style={{flex: 1}}
                                        value={editDate}
                                        onChange={e => setEditDate(e.target.value)}
                                      />
                                      <button
                                        type="submit"
                                        className="dw-btn is-primary"
                                        disabled={isBusy}
                                      >
                                        {isBusy ? 'กำลังบันทึก…' : 'บันทึก'}
                                      </button>
                                    </div>
                                  </form>
                                )}
                              </article>
                            );
                          })
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="dw-card" style={{padding: '18px 12px', textAlign: 'center', color: 'var(--t-muted, #64748B)'}}>
                    {loading ? 'กำลังโหลดข้อมูล…' : 'ยังไม่มีงานจัดซื้อจัดจ้างในระบบ'}
                  </div>
                )}
              </>
            )}

            {tab === 'tasks' && (
              <>
                <section className="dw-card">
                  <div className="dw-card-head">
                    <span className="dw-card-title">งานที่กำลังดำเนินการ</span>
                    <span className="dw-pill">{data?.dueTasks.length ?? 0} งาน</span>
                  </div>
                  {data && data.dueTasks.length > 0 ? (
                    <div className="dw-num-grid">
                      {data.dueTasks.map(task => (
                        <button
                          key={task.id}
                          type="button"
                          className="dw-task-row"
                          onClick={() => {
                            setSelectedCaseId(task.id);
                            setTab('roadmap');
                          }}
                        >
                          <div className="dw-roadmap-top">
                            <span className="dw-doc-label">{task.title}</span>
                            <span className="dw-pill">
                              {task.bookedCount}/{task.totalSlots}
                            </span>
                          </div>
                          <div className="dw-roadmap-meta">
                            <span>{task.statusLabel}</span>
                            <span>
                              {task.exportSignDateDisplay ? `กำหนด Export ${task.exportSignDateDisplay}` : ''}
                            </span>
                          </div>
                          {task.missingDocIds.length > 0 && (
                            <div style={{fontSize: 11, color: '#B45309'}}>
                              ยังไม่จอง: {task.missingDocIds.join(', ')}
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="dw-brand-sub">ไม่มีงานค้าง</div>
                  )}
                </section>

                <section className="dw-card">
                  <div className="dw-card-head">
                    <span className="dw-card-title">สรุปเลขที่จองแยกตามวัน</span>
                    <Calendar size={13} strokeWidth={1.75} />
                  </div>
                  {data && data.byDate.length > 0 ? (
                    <div className="dw-num-grid">
                      {data.byDate.map(group => (
                        <div key={group.date} className="dw-num-card">
                          <div className="dw-roadmap-top">
                            <strong style={{fontSize: 12}}>{group.dateDisplay}</strong>
                            <span className="dw-pill">{group.items.length} ฉบับ</span>
                          </div>
                          {group.items.slice(0, 6).map((it, idx) => (
                            <div key={`${it.caseId}-${it.docId}-${idx}`} className="dw-roadmap-meta">
                              <span style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                                [{it.docId}] {it.label}
                              </span>
                              <span className="dw-num-text">{it.formattedNo}</span>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="dw-brand-sub">ยังไม่มีรายการจองเลขตามวันที่</div>
                  )}
                </section>
              </>
            )}

            {tab === 'shortcuts' && (
              <section className="dw-card">
                <div className="dw-card-head">
                  <span className="dw-card-title">ทางลัดเข้าใช้งานด่วน</span>
                  <span className="dw-pill">Ctrl+Shift+W</span>
                </div>
                <div className="dw-shortcut-grid">
                  <button
                    type="button"
                    className="dw-shortcut-btn"
                    onClick={() => openInMain('/?view=procurement')}
                  >
                    <ShoppingCart size={15} strokeWidth={1.75} />
                    <span>จัดซื้อจัดจ้าง</span>
                  </button>
                  <button
                    type="button"
                    className="dw-shortcut-btn"
                    onClick={() => openInMain('/?view=editor')}
                  >
                    <FilePlus2 size={15} strokeWidth={1.75} />
                    <span>สร้างหนังสือใหม่</span>
                  </button>
                  <button
                    type="button"
                    className="dw-shortcut-btn"
                    onClick={() => openInMain('/?view=cases')}
                  >
                    <FolderOpen size={15} strokeWidth={1.75} />
                    <span>แฟ้มงานสารบรรณ</span>
                  </button>
                  <button
                    type="button"
                    className="dw-shortcut-btn"
                    onClick={() => openInMain('/?view=register')}
                  >
                    <Plus size={15} strokeWidth={1.75} />
                    <span>ทะเบียนรับ–ส่งหนังสือ</span>
                  </button>
                </div>
              </section>
            )}
          </main>

          <footer className="dw-footer">
            <span className="dw-toast">{toast || 'คลิกที่เลขเพื่อคัดลอก · Ctrl+Shift+W'}</span>
            <span>ซิงก์สด 30 วิ</span>
          </footer>
        </>
      )}
    </div>
  );
}
