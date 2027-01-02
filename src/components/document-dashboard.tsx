"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  FileCheck2,
  FileText,
  FolderOpen,
  LayoutGrid,
  List,
  MoreHorizontal,
  PanelRight,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { documentYear, statusLabels, type SavedDraft } from "@/lib/document";
import { toArabicDigits } from "@/lib/inventory/arabic-format";
import { template, templates, type DocumentType } from "@/lib/templates";
import type { DocumentAssets } from "@/lib/render-document";
import dynamic from "next/dynamic";
import { WorkspaceTopbarPortal } from "@/components/ui/WorkspaceTopbarPortal";
import "@/components/cases/cases-explorer.css";
import { SignedScansManager } from "./signed-scans-manager";

const DocumentQuickPreview = dynamic(() =>
  import("./document-quick-preview").then((m) => m.DocumentQuickPreview),
);

type StatusFilter = "all" | "draft" | "reviewed";
type SyncFilter = "all" | "synced" | "pending";
type SortMode = "updated-desc" | "updated-asc" | "subject" | "number";

type Props = {
  documents: SavedDraft[];
  assets: DocumentAssets;
  pending: boolean;
  onOpen: (document: SavedDraft) => void;
  onCreate: (type: DocumentType) => void;
  onOpenTemplates: () => void;
  onImport?: () => void;
  onRefresh: () => void;
  onDuplicate: (document: SavedDraft) => void;
  onDelete: (document: SavedDraft) => void;
};

const PAGE_SIZE = 24;
const formatter = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "2-digit",
  timeZone: "Asia/Bangkok",
});

function normalizeSearch(value: string) {
  return value
    .replace(/[๐-๙]/g, (digit) => String("๐๑๒๓๔๕๖๗๘๙".indexOf(digit)))
    .normalize("NFC")
    .toLocaleLowerCase("th-TH")
    .replace(/\s+/g, " ")
    .trim();
}

function searchableText(document: SavedDraft) {
  return normalizeSearch(
    [
      document.subject,
      document.number,
      document.organization,
      document.department,
      document.recipient,
      document.signer,
      document.position,
      document.reference,
      document.body,
      template(document.type).name,
      template(document.type).group,
      document.date,
      document.date ? String(documentYear(document.date, document.yearMode)) : "",
      document.caseFolderSource?.folderName || "",
    ].join(" "),
  );
}

export function DocumentDashboard({
  documents,
  assets,
  pending,
  onOpen,
  onCreate,
  onOpenTemplates,
  onImport,
  onRefresh,
  onDuplicate,
  onDelete,
}: Props) {
  const [peekId, setPeekId] = useState<string | null>(null);
  const peekDocument = documents.find((d) => d.id === peekId);
  const searchRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<DocumentType | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [syncFilter, setSyncFilter] = useState<SyncFilter>("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [caseFolderFilter, setCaseFolderFilter] = useState("all");
  const [sortMode, setSortMode] = useState<SortMode>("updated-desc");
  const [viewMode, setViewMode] = useState<"grid" | "list">("list");
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [scanDocument, setScanDocument] = useState<SavedDraft | null>(null);
  const [cardMenuId, setCardMenuId] = useState<string | null>(null);

  useEffect(() => {
    const close = () => setCardMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  const years = useMemo(() => {
    const map = new Map<number, number>();
    for (const d of documents) {
      const y = documentYear(d.date, d.yearMode);
      if (y > 0) map.set(y, (map.get(y) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[0] - a[0]);
  }, [documents]);

  const typeCounts = useMemo(() => {
    const map = new Map<DocumentType, number>();
    for (const d of documents) map.set(d.type, (map.get(d.type) ?? 0) + 1);
    return templates
      .map((t) => ({ type: t.id, name: t.name, count: map.get(t.id) ?? 0 }))
      .filter((t) => t.count > 0);
  }, [documents]);

  const draftCount = useMemo(() => documents.filter((d) => d.status === "draft").length, [documents]);
  const reviewedCount = useMemo(() => documents.filter((d) => d.status === "reviewed").length, [documents]);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === "Escape" && document.activeElement === searchRef.current) {
        setQuery("");
        searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(
    () => setPage(1),
    [query, typeFilter, statusFilter, syncFilter, yearFilter, caseFolderFilter, sortMode],
  );

  const filtered = useMemo(() => {
    const terms = normalizeSearch(query).split(" ").filter(Boolean);
    return documents
      .filter((document) => {
        if (terms.length) {
          const content = searchableText(document);
          if (terms.some((term) => !content.includes(term))) return false;
        }
        if (typeFilter !== "all" && document.type !== typeFilter) return false;
        if (statusFilter !== "all" && document.status !== statusFilter) return false;
        const isSynced = document.syncedVersion === document.version;
        if (syncFilter === "synced" && !isSynced) return false;
        if (syncFilter === "pending" && isSynced) return false;
        if (yearFilter !== "all" && String(documentYear(document.date, document.yearMode)) !== yearFilter) return false;
        if (caseFolderFilter === "in-folder" && !document.caseFolderSource?.caseId) return false;
        if (caseFolderFilter === "standalone" && document.caseFolderSource?.caseId) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortMode === "updated-asc") return +new Date(a.updatedAt) - +new Date(b.updatedAt);
        if (sortMode === "subject") return a.subject.localeCompare(b.subject, "th");
        if (sortMode === "number") return (a.number || "~").localeCompare(b.number || "~", "th", { numeric: true });
        return +new Date(b.updatedAt) - +new Date(a.updatedAt);
      });
  }, [documents, query, sortMode, statusFilter, syncFilter, typeFilter, yearFilter, caseFolderFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selectedDoc = useMemo(() => {
    if (selectedId) {
      const found = filtered.find((d) => d.id === selectedId);
      if (found) return found;
    }
    return visible[0] ?? null;
  }, [filtered, visible, selectedId]);

  useEffect(() => setPage((current) => Math.min(current, pageCount)), [pageCount]);

  const hasFilter =
    Boolean(query.trim()) ||
    typeFilter !== "all" ||
    statusFilter !== "all" ||
    syncFilter !== "all" ||
    yearFilter !== "all" ||
    caseFolderFilter !== "all";

  function clearFilters() {
    setQuery("");
    setTypeFilter("all");
    setStatusFilter("all");
    setSyncFilter("all");
    setYearFilter("all");
    setCaseFolderFilter("all");
  }

  return (
    <div className="cfe-root">
      <WorkspaceTopbarPortal hideModuleTitle>
        <div className="cfe-topbar-bar">
          <div className="cfe-breadcrumb" role="navigation" aria-label="เส้นทางเอกสารของฉัน">
            <button
              type="button"
              className={`cfe-crumb-btn${!hasFilter ? " is-current" : ""}`}
              onClick={clearFilters}
            >
              <FileText size={14} strokeWidth={1.75} />
              <span>เอกสารของฉัน</span>
            </button>
            {yearFilter !== "all" && (
              <>
                <ChevronRight size={13} strokeWidth={1.75} className="cfe-crumb-sep" />
                <span className="cfe-crumb-btn is-current">ปีงบ {yearFilter}</span>
              </>
            )}
            {typeFilter !== "all" && (
              <>
                <ChevronRight size={13} strokeWidth={1.75} className="cfe-crumb-sep" />
                <span className="cfe-crumb-btn is-current">{template(typeFilter).name}</span>
              </>
            )}
          </div>

          <div className="cfe-topbar-actions">
            <button type="button" className="cfe-btn-primary" onClick={onOpenTemplates}>
              <Plus size={14} strokeWidth={2} />
              <span>สร้างเอกสาร</span>
            </button>
            {onImport && (
              <button type="button" className="cfe-btn-ghost" onClick={onImport}>
                <Upload size={13} strokeWidth={1.75} />
                <span>นำเข้า Word</span>
              </button>
            )}

            <div className="cfe-view-toggle" role="group" aria-label="รูปแบบการแสดงผล">
              <button
                type="button"
                className={viewMode === "grid" ? "is-active" : ""}
                title="มุมมองการ์ด (Grid)"
                onClick={() => setViewMode("grid")}
              >
                <LayoutGrid size={14} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className={viewMode === "list" ? "is-active" : ""}
                title="มุมมองรายการ (List)"
                onClick={() => setViewMode("list")}
              >
                <List size={14} strokeWidth={1.75} />
              </button>
            </div>

            <button
              type="button"
              className={`cfe-icon-btn${inspectorOpen ? " is-active" : ""}`}
              title="สลับแผงรายละเอียด"
              onClick={() => setInspectorOpen((v) => !v)}
            >
              <PanelRight size={14} strokeWidth={1.75} />
            </button>

            <button
              type="button"
              className="cfe-icon-btn"
              title="รีเฟรชรายการ"
              disabled={pending}
              onClick={onRefresh}
            >
              <RefreshCw size={14} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </WorkspaceTopbarPortal>

      <div className="cfe-body">
        <aside className="cfe-rail" aria-label="หมวดหมู่เอกสาร">
          <div className="cfe-rail-group">
            <button
              type="button"
              className={`cfe-rail-item${!hasFilter ? " is-active" : ""}`}
              onClick={clearFilters}
            >
              <span className="cfe-rail-item-left">
                <FolderOpen size={14} strokeWidth={1.75} />
                <span className="cfe-rail-item-label">เอกสารทั้งหมด</span>
              </span>
              <span className="cfe-rail-count">{documents.length}</span>
            </button>
          </div>

          {years.length > 0 && (
            <div className="cfe-rail-group">
              <div className="cfe-rail-heading">ปีงบประมาณ</div>
              {years.map(([y, count]) => (
                <button
                  key={y}
                  type="button"
                  className={`cfe-rail-item${yearFilter === String(y) ? " is-active" : ""}`}
                  onClick={() => setYearFilter((prev) => (prev === String(y) ? "all" : String(y)))}
                >
                  <span className="cfe-rail-item-left">
                    <Calendar size={13} strokeWidth={1.75} />
                    <span className="cfe-rail-item-label">ปีงบประมาณ {y}</span>
                  </span>
                  <span className="cfe-rail-count">{count}</span>
                </button>
              ))}
            </div>
          )}

          <div className="cfe-rail-group">
            <div className="cfe-rail-heading">สถานะ</div>
            <button
              type="button"
              className={`cfe-rail-item${statusFilter === "draft" ? " is-active" : ""}`}
              onClick={() => setStatusFilter((prev) => (prev === "draft" ? "all" : "draft"))}
            >
              <span className="cfe-rail-item-left">
                <span className="cfe-status-dot" style={{ background: "#F59E0B" }} />
                <span className="cfe-rail-item-label">ฉบับร่าง</span>
              </span>
              <span className="cfe-rail-count">{draftCount}</span>
            </button>
            <button
              type="button"
              className={`cfe-rail-item${statusFilter === "reviewed" ? " is-active" : ""}`}
              onClick={() => setStatusFilter((prev) => (prev === "reviewed" ? "all" : "reviewed"))}
            >
              <span className="cfe-rail-item-left">
                <span className="cfe-status-dot is-active" />
                <span className="cfe-rail-item-label">ตรวจแล้ว</span>
              </span>
              <span className="cfe-rail-count">{reviewedCount}</span>
            </button>
          </div>

          {typeCounts.length > 0 && (
            <div className="cfe-rail-group">
              <div className="cfe-rail-heading">ประเภทหนังสือ</div>
              {typeCounts.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  className={`cfe-rail-item${typeFilter === t.type ? " is-active" : ""}`}
                  onClick={() => setTypeFilter((prev) => (prev === t.type ? "all" : t.type))}
                >
                  <span className="cfe-rail-item-left">
                    <FileText size={13} strokeWidth={1.75} />
                    <span className="cfe-rail-item-label">{t.name}</span>
                  </span>
                  <span className="cfe-rail-count">{t.count}</span>
                </button>
              ))}
            </div>
          )}
        </aside>

        <section className="cfe-main" aria-label="รายการเอกสาร">
          <div className="cfe-toolbar">
            <div className="cfe-search-wrap">
              <Search size={13} strokeWidth={1.75} className="cfe-search-icon" />
              <input
                ref={searchRef}
                type="search"
                aria-label="ค้นหาเอกสาร"
                placeholder="ค้นหาเรื่อง เลขที่หนังสือ หรือเนื้อหา (กด /)"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <select
              aria-label="แหล่งที่มา"
              value={caseFolderFilter}
              onChange={(e) => setCaseFolderFilter(e.target.value)}
              style={{ width: "auto", minWidth: 118 }}
            >
              <option value="all">ทุกแหล่งที่มา</option>
              <option value="standalone">เอกสารเดี่ยว</option>
              <option value="in-folder">อยู่ในแฟ้มงาน</option>
            </select>

            <select
              aria-label="เรียงลำดับเอกสาร"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              style={{ width: "auto", minWidth: 116 }}
            >
              <option value="updated-desc">แก้ไขล่าสุด</option>
              <option value="updated-asc">เก่าสุดก่อน</option>
              <option value="subject">ตามชื่อเรื่อง</option>
              <option value="number">ตามเลขหนังสือ</option>
            </select>

            <span className="cfe-toolbar-meta">{filtered.length} ฉบับ</span>

            {hasFilter && (
              <button type="button" className="cfe-btn-ghost" onClick={clearFilters}>
                ล้างตัวกรอง
              </button>
            )}
          </div>

          <div className="cfe-canvas">
            {visible.length === 0 ? (
              <div className="cfe-empty">
                <FileText size={36} strokeWidth={1.5} style={{ opacity: 0.45 }} />
                <h3>{documents.length === 0 ? "ยังไม่มีเอกสารในระบบ" : "ไม่พบเอกสารที่ตรงกับตัวกรอง"}</h3>
                <div style={{ display: "flex", gap: 8 }}>
                  {hasFilter ? (
                    <button type="button" className="cfe-btn-ghost" onClick={clearFilters}>
                      ล้างตัวกรอง
                    </button>
                  ) : (
                    <>
                      <button type="button" className="cfe-btn-primary" onClick={() => onCreate("internal")}>
                        + บันทึกข้อความ
                      </button>
                      <button type="button" className="cfe-btn-ghost" onClick={onOpenTemplates}>
                        เลือกแบบฟอร์มทั้งหมด
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : viewMode === "grid" ? (
              <div className="cfe-grid">
                {visible.map((doc) => {
                  const isSelected = selectedDoc?.id === doc.id;
                  const tpl = template(doc.type);
                  return (
                    <div
                      key={doc.id}
                      className={`cfe-card${isSelected ? " is-selected" : ""}`}
                      onClick={() => setSelectedId(doc.id)}
                      onDoubleClick={() => onOpen(doc)}
                    >
                      <div className="cfe-card-top">
                        <div className="cfe-card-icon-wrap">
                          <span className="cfe-card-pill">{tpl.name}</span>
                          <span
                            className="cfe-status-dot"
                            style={{ background: doc.status === "reviewed" ? "#16A34A" : "#F59E0B" }}
                          />
                        </div>
                        <div className="cfe-menu-anchor">
                          <button
                            type="button"
                            className="cfe-card-more"
                            aria-label="ตัวเลือกเพิ่มเติม"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCardMenuId((prev) => (prev === doc.id ? null : doc.id));
                            }}
                          >
                            <MoreHorizontal size={14} strokeWidth={1.75} />
                          </button>
                          {cardMenuId === doc.id && (
                            <div className="cfe-dropdown" onClick={(e) => e.stopPropagation()}>
                              <button type="button" onClick={() => { setCardMenuId(null); onOpen(doc); }}>
                                <FolderOpen size={13} strokeWidth={1.75} />
                                <span>เปิดแก้ไข</span>
                              </button>
                              <button type="button" onClick={() => { setCardMenuId(null); setPeekId(doc.id); }}>
                                <Eye size={13} strokeWidth={1.75} />
                                <span>พรีวิว A4</span>
                              </button>
                              <button type="button" onClick={() => { setCardMenuId(null); setScanDocument(doc); }}>
                                <FileCheck2 size={13} strokeWidth={1.75} />
                                <span>ฉบับเซ็นแล้ว</span>
                              </button>
                              <button type="button" onClick={() => { setCardMenuId(null); onDuplicate(doc); }}>
                                <Copy size={13} strokeWidth={1.75} />
                                <span>ทำสำเนา</span>
                              </button>
                              <div className="cfe-dropdown-sep" />
                              <button
                                type="button"
                                className="is-danger"
                                onClick={() => { setCardMenuId(null); onDelete(doc); }}
                              >
                                <Trash2 size={13} strokeWidth={1.75} />
                                <span>ลบเอกสาร</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="cfe-card-title" title={doc.subject}>
                        {doc.subject || "(ไม่มีชื่อเรื่อง)"}
                      </div>
                      <div className="cfe-card-sub">
                        {doc.number ? `ที่ ${toArabicDigits(doc.number)}` : "ยังไม่ระบุเลข"} ·{" "}
                        {formatter.format(new Date(doc.updatedAt))}
                      </div>
                      <div className="cfe-card-foot">
                        <span className="cfe-card-pill">{statusLabels[doc.status]}</span>
                        {doc.attachmentFiles.length > 0 && (
                          <span className="cfe-card-pill">
                            <Paperclip size={10} /> {doc.attachmentFiles.length}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="cfe-list-wrap">
                <table className="cfe-list-table">
                  <thead>
                    <tr>
                      <th>เรื่อง</th>
                      <th style={{ width: 112 }}>ประเภท</th>
                      <th style={{ width: 118 }}>เลขที่หนังสือ</th>
                      <th style={{ width: 92 }}>อัปเดต</th>
                      <th style={{ width: 92, textAlign: "right" }}>จัดการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((doc) => {
                      const isSelected = selectedDoc?.id === doc.id;
                      const tpl = template(doc.type);
                      return (
                        <tr
                          key={doc.id}
                          className={isSelected ? "is-selected" : ""}
                          onClick={() => setSelectedId(doc.id)}
                          onDoubleClick={() => onOpen(doc)}
                        >
                          <td>
                            <div className="cfe-list-name-cell">
                              <span
                                className="cfe-status-dot"
                                style={{ background: doc.status === "reviewed" ? "#16A34A" : "#F59E0B" }}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div className="cfe-list-title">{doc.subject || "(ไม่มีชื่อเรื่อง)"}</div>
                                {doc.caseFolderSource?.folderName && (
                                  <div className="cfe-list-sub">แฟ้ม: {doc.caseFolderSource.folderName}</div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            <span className="cfe-card-pill">{tpl.name}</span>
                          </td>
                          <td style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                            {doc.number ? toArabicDigits(doc.number) : "—"}
                          </td>
                          <td style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                            {formatter.format(new Date(doc.updatedAt))}
                          </td>
                          <td style={{ textAlign: "right", whiteSpace: "nowrap" }} onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: "inline-flex", gap: 4 }}>
                              <button
                                type="button"
                                className="cfe-icon-btn"
                                style={{ width: 26, height: 26 }}
                                title="พรีวิว A4"
                                onClick={() => setPeekId(doc.id)}
                              >
                                <Eye size={13} strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                className="cfe-icon-btn"
                                style={{ width: 26, height: 26 }}
                                title="ทำสำเนา"
                                onClick={() => onDuplicate(doc)}
                              >
                                <Copy size={12} strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                className="cfe-icon-btn"
                                style={{ width: 26, height: 26, color: "var(--t-danger-text, #DC2626)" }}
                                title="ลบเอกสาร"
                                onClick={() => onDelete(doc)}
                              >
                                <Trash2 size={12} strokeWidth={1.75} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {pageCount > 1 && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  padding: "10px 0 4px",
                  fontSize: 12,
                  color: "var(--t-muted, #64748B)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <button
                  type="button"
                  className="cfe-btn-ghost"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={13} /> ก่อนหน้า
                </button>
                <span>
                  หน้า {page} / {pageCount}
                </span>
                <button
                  type="button"
                  className="cfe-btn-ghost"
                  disabled={page >= pageCount}
                  onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                >
                  ถัดไป <ChevronRight size={13} />
                </button>
              </div>
            )}
          </div>
        </section>

        {inspectorOpen && (
          <aside className="cfe-inspector" aria-label="รายละเอียดเอกสาร">
            {selectedDoc ? (
              <>
                <div className="cfe-inspector-head">
                  <div className="cfe-inspector-title-row">
                    <span className="cfe-card-pill" style={{ flexShrink: 0 }}>
                      {template(selectedDoc.type).name}
                    </span>
                    <h3 className="cfe-inspector-title">{selectedDoc.subject || "(ไม่มีชื่อเรื่อง)"}</h3>
                  </div>
                  <div className="cfe-inspector-actions">
                    <button
                      type="button"
                      className="cfe-btn-primary"
                      style={{ flex: 1, justifyContent: "center" }}
                      onClick={() => onOpen(selectedDoc)}
                    >
                      <FolderOpen size={13} strokeWidth={1.75} />
                      <span>เปิดแก้ไข</span>
                    </button>
                    <button
                      type="button"
                      className="cfe-btn-ghost"
                      onClick={() => setPeekId(selectedDoc.id)}
                      title="พรีวิว A4"
                    >
                      <Eye size={13} strokeWidth={1.75} />
                      <span>พรีวิว</span>
                    </button>
                    <button
                      type="button"
                      className="cfe-icon-btn"
                      onClick={() => setScanDocument(selectedDoc)}
                      title="แนบฉบับเซ็นแล้ว"
                    >
                      <FileCheck2 size={13} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                <div className="cfe-inspector-body">
                  <div className="cfe-meta-grid">
                    <div className="cfe-meta-row">
                      <span>เลขที่หนังสือ</span>
                      <strong style={{ fontVariantNumeric: "tabular-nums" }}>
                        {selectedDoc.number ? toArabicDigits(selectedDoc.number) : "—"}
                      </strong>
                    </div>
                    <div className="cfe-meta-row">
                      <span>สถานะ</span>
                      <strong>{statusLabels[selectedDoc.status]}</strong>
                    </div>
                    <div className="cfe-meta-row">
                      <span>ผู้ลงนาม</span>
                      <strong>{selectedDoc.signer || "—"}</strong>
                    </div>
                    <div className="cfe-meta-row">
                      <span>อัปเดตล่าสุด</span>
                      <strong style={{ fontVariantNumeric: "tabular-nums" }}>
                        {formatter.format(new Date(selectedDoc.updatedAt))}
                      </strong>
                    </div>
                    {selectedDoc.caseFolderSource?.folderName && (
                      <div className="cfe-meta-row">
                        <span>แฟ้มงาน</span>
                        <strong>{selectedDoc.caseFolderSource.folderName}</strong>
                      </div>
                    )}
                  </div>

                  <div className="cfe-inspector-section">
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="cfe-btn-ghost"
                        style={{ flex: 1, justifyContent: "center" }}
                        onClick={() => onDuplicate(selectedDoc)}
                      >
                        <Copy size={12} strokeWidth={1.75} /> ทำสำเนา
                      </button>
                      <button
                        type="button"
                        className="cfe-btn-ghost"
                        style={{ color: "var(--t-danger-text, #DC2626)" }}
                        onClick={() => onDelete(selectedDoc)}
                      >
                        <Trash2 size={12} strokeWidth={1.75} /> ลบ
                      </button>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="cfe-inspector-empty">
                <FileText size={28} strokeWidth={1.5} style={{ opacity: 0.4 }} />
                <span>เลือกเอกสารเพื่อดูรายละเอียด</span>
              </div>
            )}
          </aside>
        )}
      </div>

      {peekDocument && (
        <DocumentQuickPreview
          document={peekDocument}
          assets={assets}
          onClose={() => setPeekId(null)}
          onEdit={() => {
            setPeekId(null);
            onOpen(peekDocument);
          }}
        />
      )}

      {scanDocument && (
        <SignedScansManager
          document={scanDocument}
          onClose={() => setScanDocument(null)}
          onChanged={onRefresh}
        />
      )}
    </div>
  );
}
