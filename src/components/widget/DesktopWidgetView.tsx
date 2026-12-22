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

export function DesktopWidgetView() {
  const [data, setData] = useState<WidgetSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<WidgetTab>('roadmap');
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

  async function quickBook(item: WidgetRoadmapItem, opts?: {runningNo?: string; date?: string; autoSuggest?: boolean}) {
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
      if (!res.ok) throw new Error(json.error || 'จองเลขไม่สำเร็จ');
      setData(json as WidgetSummaryResponse);
      setEditingKey('');
      showToast(`บันทึกเลขเอกสาร ${item.docId} แล้ว`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'จองเลขไม่สำเร็จ');
    } finally {
      setBookingKey('');
    }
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

  return (
    <div className="dw-root">
      <header className="dw-titlebar">
        <div className="dw-brand">
          <span className="dw-brand-dot" aria-hidden="true" />
          <span className="dw-brand-title">WorkWorkWork</span>
          {collapsed && (
            <span className="dw-brand-sub">
              {memoLatest ? `ล่าสุด ${memoLatest.latestNo}` : ''}
              {activeCase ? ` · ครบ ${activeCase.bookedCount}/${activeCase.totalSlots}` : ''}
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
            <RefreshCw size={14} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className={`dw-icon-btn${alwaysOnTop ? ' is-active' : ''}`}
            title={alwaysOnTop ? 'ยกเลิกปักหมุดบนสุด' : 'ปักหมุดลอยบนสุด'}
            aria-label="ปักหมุดบนสุด"
            onClick={() => void togglePin()}
          >
            {alwaysOnTop ? <Pin size={14} strokeWidth={1.75} /> : <PinOff size={14} strokeWidth={1.75} />}
          </button>
          <button
            type="button"
            className="dw-icon-btn"
            title={collapsed ? 'กาง Widget' : 'พับเป็นแถบจิ๋ว'}
            aria-label={collapsed ? 'กาง Widget' : 'พับเป็นแถบจิ๋ว'}
            onClick={() => void toggleCollapse()}
          >
            {collapsed ? <Maximize2 size={14} strokeWidth={1.75} /> : <Minimize2 size={14} strokeWidth={1.75} />}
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
            <ExternalLink size={14} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="dw-icon-btn"
            title="ซ่อน Widget (กด Ctrl+Shift+W เพื่อเรียกกลับมา)"
            aria-label="ซ่อน Widget"
            onClick={hideWidget}
          >
            <X size={14} strokeWidth={1.75} />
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
              <Hash size={13} strokeWidth={1.75} />
              <span>ลายแทงจองเลข</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'tasks'}
              className={`dw-tab${tab === 'tasks' ? ' is-active' : ''}`}
              onClick={() => setTab('tasks')}
            >
              <ClipboardList size={13} strokeWidth={1.75} />
              <span>งานค้าง / รายวัน</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'shortcuts'}
              className={`dw-tab${tab === 'shortcuts' ? ' is-active' : ''}`}
              onClick={() => setTab('shortcuts')}
            >
              <Zap size={13} strokeWidth={1.75} />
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
                  <section className="dw-card">
                    <div className="dw-card-head">
                      <span className="dw-card-title">เลขล่าสุดในสมุดคุม</span>
                      <span className="dw-brand-sub">คลิกเพื่อคัดลอกเลขถัดไป</span>
                    </div>
                    <div className="dw-latest-grid">
                      {topTracks.map(t => (
                        <button
                          key={t.track}
                          type="button"
                          className="dw-latest-box"
                          onClick={() => void copyText(t.track, `${t.prefix}${t.nextNo}`)}
                        >
                          <span className="dw-latest-label">{t.label}</span>
                          <span className="dw-latest-val">{t.latestNo}</span>
                          <span className="dw-latest-next">ถัดไป {t.nextNo}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                <section className="dw-card">
                  <div className="dw-card-head">
                    <span className="dw-card-title">ลายแทงเลขที่จัดซื้อจัดจ้าง</span>
                    {activeCase && (
                      <span className={`dw-pill${activeCase.bookedCount === activeCase.totalSlots ? ' is-done' : ''}`}>
                        <span
                          className={`dw-dot ${activeCase.bookedCount === activeCase.totalSlots ? 'is-green' : 'is-amber'}`}
                        />
                        {activeCase.bookedCount}/{activeCase.totalSlots} ฉบับ
                      </span>
                    )}
                  </div>

                  {data && data.cases.length > 0 ? (
                    <>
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
                            [{c.bookedCount}/{c.totalSlots}] {c.title}
                          </option>
                        ))}
                      </select>

                      {activeCase && (
                        <div className="dw-roadmap-list">
                          {activeCase.roadmap.map(item => {
                            const isEditing = editingKey === item.key;
                            const isBusy = bookingKey === item.key;
                            return (
                              <div
                                key={item.key}
                                className={`dw-roadmap-row${item.booked ? ' is-booked' : ''}`}
                              >
                                <div className="dw-roadmap-top">
                                  <div className="dw-roadmap-left">
                                    <span className={`dw-dot ${item.booked ? 'is-green' : 'is-amber'}`} />
                                    <span className="dw-doc-badge">{item.docId}</span>
                                    <span className="dw-doc-label" title={item.label}>
                                      {item.label}
                                    </span>
                                  </div>
                                  <div style={{display: 'flex', gap: 4, flex: 'none'}}>
                                    {item.booked ? (
                                      <button
                                        type="button"
                                        className="dw-btn"
                                        title="คัดลอกเลขที่หนังสือ"
                                        onClick={() => void copyText(item.key, item.formattedNo)}
                                      >
                                        {copiedKey === item.key ? (
                                          <Check size={11} strokeWidth={2} />
                                        ) : (
                                          <Copy size={11} strokeWidth={1.75} />
                                        )}
                                        คัดลอก
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        className="dw-btn is-primary"
                                        disabled={isBusy}
                                        onClick={() => void quickBook(item, {autoSuggest: true})}
                                      >
                                        <Sparkles size={11} strokeWidth={1.75} />
                                        {isBusy ? 'กำลังจอง…' : 'จองเลข'}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="dw-btn"
                                      onClick={() => {
                                        if (isEditing) {
                                          setEditingKey('');
                                        } else {
                                          setEditingKey(item.key);
                                          setEditNum(item.runningNo);
                                          setEditDate(item.date || new Date().toISOString().slice(0, 10));
                                        }
                                      }}
                                    >
                                      {isEditing ? 'ปิด' : 'แก้'}
                                    </button>
                                  </div>
                                </div>

                                <div className="dw-roadmap-meta">
                                  <span className="dw-num-text">
                                    {item.booked ? item.formattedNo : 'ยังไม่จองเลข'}
                                  </span>
                                  <span>{item.dateDisplay || 'ยังไม่ระบุวันที่'}</span>
                                </div>

                                {isEditing && (
                                  <div className="dw-inline-editor">
                                    <input
                                      type="text"
                                      className="dw-inline-input"
                                      style={{width: 84}}
                                      placeholder="เลขรัน"
                                      value={editNum}
                                      onChange={e => setEditNum(e.target.value)}
                                    />
                                    <input
                                      type="date"
                                      className="dw-inline-input"
                                      style={{flex: 1}}
                                      value={editDate}
                                      onChange={e => setEditDate(e.target.value)}
                                    />
                                    <button
                                      type="button"
                                      className="dw-btn is-primary"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void quickBook(item, {
                                          runningNo: editNum,
                                          date: editDate,
                                          autoSuggest: false,
                                        })
                                      }
                                    >
                                      บันทึก
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="dw-brand-sub" style={{padding: '12px 0', textAlign: 'center'}}>
                      {loading ? 'กำลังโหลดข้อมูล…' : 'ยังไม่มีงานจัดซื้อจัดจ้างในระบบ'}
                    </div>
                  )}
                </section>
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
                    <div className="dw-roadmap-list">
                      {data.dueTasks.map(task => (
                        <button
                          key={task.id}
                          type="button"
                          className="dw-task-row"
                          onClick={() => openInMain(`/?view=procurement&coreCase=${task.id}`)}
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
                              ยังไม่จองเลข: เอกสาร {task.missingDocIds.join(', ')}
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
                    <div className="dw-roadmap-list">
                      {data.byDate.map(group => (
                        <div key={group.date} className="dw-roadmap-row is-booked">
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
                    <ShoppingCart size={16} strokeWidth={1.75} />
                    <span>จัดซื้อจัดจ้าง</span>
                  </button>
                  <button
                    type="button"
                    className="dw-shortcut-btn"
                    onClick={() => openInMain('/?view=editor')}
                  >
                    <FilePlus2 size={16} strokeWidth={1.75} />
                    <span>สร้างหนังสือใหม่</span>
                  </button>
                  <button
                    type="button"
                    className="dw-shortcut-btn"
                    onClick={() => openInMain('/?view=cases')}
                  >
                    <FolderOpen size={16} strokeWidth={1.75} />
                    <span>แฟ้มงานสารบรรณ</span>
                  </button>
                  <button
                    type="button"
                    className="dw-shortcut-btn"
                    onClick={() => openInMain('/?view=register')}
                  >
                    <Plus size={16} strokeWidth={1.75} />
                    <span>ทะเบียนรับ–ส่งหนังสือ</span>
                  </button>
                </div>
              </section>
            )}
          </main>

          <footer className="dw-footer">
            <span className="dw-toast">{toast || 'คีย์ลัดเรียก/ซ่อน: Ctrl+Shift+W'}</span>
            <span>ซิงก์สดทุก 30 วินาที</span>
          </footer>
        </>
      )}
    </div>
  );
}
