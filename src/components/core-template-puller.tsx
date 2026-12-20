'use client';
import {useMemo, useState} from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Image as ImageIcon,
  Layers,
  LoaderCircle,
  Paperclip,
  Search,
  ShieldCheck,
  Square,
  Type,
  X,
} from 'lucide-react';
import {getAppendixImageSources} from '@/app/appendix-actions';
import {today, type Draft, type SavedDraft} from '@/lib/document';
import {isSignature} from '@/lib/floating-item';
import {template} from '@/lib/templates';
import {appConfirm} from './ui/AppDialogProvider';

interface Props {
  currentDraft: Draft;
  currentSavedId?: string;
  allDocuments: SavedDraft[];
  sources?: Record<string, string>;
  onSources?: (sources: Record<string, string>) => void;
  onApplyPatch: (patch: Partial<Draft>) => void;
}

interface PullOptions {
  includeHeader: boolean;
  includeBody: boolean;
  includeSigners: boolean;
  includeAttachments: boolean;
  includeAppendixImages: boolean;
  includeAppendixPages: boolean;
  includeFloatingOverlays: boolean;
  includeFloatingSignatures: boolean;
  clearNumberAndDate: boolean;
}

export function CoreTemplatePuller({
  currentDraft,
  currentSavedId,
  allDocuments,
  sources = {},
  onSources,
  onApplyPatch,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sameTypeOnly, setSameTypeOnly] = useState(true);
  const [selectedSource, setSelectedSource] = useState<SavedDraft | null>(null);
  const [opts, setOpts] = useState<PullOptions>({
    includeHeader: true,
    includeBody: true,
    includeSigners: true,
    includeAttachments: true,
    includeAppendixImages: true,
    includeAppendixPages: true,
    includeFloatingOverlays: true,
    includeFloatingSignatures: false,
    clearNumberAndDate: true,
  });
  const [selectedImageIds, setSelectedImageIds] = useState<Record<string, boolean>>({});
  const [selectedAttachIds, setSelectedAttachIds] = useState<Record<string, boolean>>({});
  const [loadingImages, setLoadingImages] = useState(false);
  const [appliedNote, setAppliedNote] = useState('');

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allDocuments
      .filter(doc => doc.id !== currentSavedId)
      .filter(doc => (!sameTypeOnly ? true : doc.type === currentDraft.type))
      .filter(doc =>
        !q
          ? true
          : [doc.subject, doc.number, doc.recipient, doc.department, template(doc.type).name]
              .join(' ')
              .toLowerCase()
              .includes(q),
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 40);
  }, [allDocuments, currentSavedId, sameTypeOnly, currentDraft.type, query]);

  function openSourcePicker(doc: SavedDraft) {
    setSelectedSource(doc);
    setOpts({
      includeHeader: true,
      includeBody: true,
      includeSigners: true,
      includeAttachments: doc.attachmentFiles.length > 0 || Boolean(doc.attachments.trim() || doc.additionalEnclosures.trim()),
      includeAppendixImages: doc.appendixImages.length > 0,
      includeAppendixPages: doc.appendixPages.length > 0,
      includeFloatingOverlays: doc.floatingItems.some(item => !isSignature(item)),
      includeFloatingSignatures: false,
      clearNumberAndDate: true,
    });
    const imgMap: Record<string, boolean> = {};
    for (const img of doc.appendixImages) imgMap[img.id] = true;
    setSelectedImageIds(imgMap);
    const attMap: Record<string, boolean> = {};
    for (const att of doc.attachmentFiles) attMap[att.id] = true;
    setSelectedAttachIds(attMap);
  }

  function applyPresetAll(doc: SavedDraft) {
    setOpts(prev => ({
      ...prev,
      includeHeader: true,
      includeBody: true,
      includeSigners: true,
      includeAttachments: true,
      includeAppendixImages: true,
      includeAppendixPages: true,
      includeFloatingOverlays: true,
      includeFloatingSignatures: true,
    }));
    const imgMap: Record<string, boolean> = {};
    for (const img of doc.appendixImages) imgMap[img.id] = true;
    setSelectedImageIds(imgMap);
    const attMap: Record<string, boolean> = {};
    for (const att of doc.attachmentFiles) attMap[att.id] = true;
    setSelectedAttachIds(attMap);
  }

  function applyPresetBodyOnly() {
    setOpts(prev => ({
      ...prev,
      includeHeader: false,
      includeBody: true,
      includeSigners: false,
      includeAttachments: false,
      includeAppendixImages: false,
      includeAppendixPages: false,
      includeFloatingOverlays: false,
      includeFloatingSignatures: false,
    }));
  }

  async function handleConfirmPull() {
    if (!selectedSource) return;
    const source = selectedSource;

    const chosenCount = [
      opts.includeHeader,
      opts.includeBody,
      opts.includeSigners,
      opts.includeAttachments,
      opts.includeAppendixImages,
      opts.includeAppendixPages,
      opts.includeFloatingOverlays,
      opts.includeFloatingSignatures,
    ].filter(Boolean).length;

    if (chosenCount === 0) return;

    const hasExistingContent = Boolean(
      currentDraft.subject.trim() ||
        currentDraft.body.trim() ||
        currentDraft.background.trim() ||
        currentDraft.facts.trim(),
    );

    if (hasExistingContent) {
      const ok = await appConfirm({
        title: 'ยืนยันการดึงข้อมูลจากเอกสารต้นแบบ',
        itemName: source.subject || template(source.type).name,
        description: 'ระบบจะคัดลอกเฉพาะส่วนที่คุณเลือกจากเอกสารต้นฉบับเข้ามาใส่ในฟอร์มปัจจุบัน',
        warnings: [
          'เอกสารต้นฉบับจะไม่ถูกแก้ไขหรือได้รับผลกระทบใด ๆ 100%',
          'ข้อมูลในส่วนที่เลือกของฟอร์มปัจจุบันจะถูกแทนที่ด้วยข้อมูลจากต้นแบบ',
          ...(opts.includeHeader && opts.clearNumberAndDate
            ? ['ระบบจะล้างเลขที่หนังสือและตั้งวันที่เป็นวันปัจจุบันให้อัตโนมัติ']
            : []),
        ],
        variant: 'info',
        confirmLabel: 'ดึงข้อมูลที่เลือกเข้ามาในฟอร์ม',
        cancelLabel: 'ยกเลิก',
      });
      if (!ok) return;
    }

    const clone = structuredClone(source);
    const patch: Partial<Draft> = {};

    if (opts.includeHeader) {
      patch.subject = clone.subject;
      patch.headerSubtitle = clone.headerSubtitle;
      patch.salutation = clone.salutation;
      patch.recipient = clone.recipient;
      patch.reference = clone.reference;
      patch.department = clone.department || currentDraft.department;
      patch.organization = clone.organization || currentDraft.organization;
      patch.address = clone.address || currentDraft.address;
      patch.phone = clone.phone || currentDraft.phone;
      patch.email = clone.email || currentDraft.email;
      patch.copies = clone.copies;
      patch.footerMotto = clone.footerMotto;
      patch.urgency = clone.urgency;
      patch.confidentiality = clone.confidentiality;
      patch.copyMark = clone.copyMark;
      if (opts.clearNumberAndDate) {
        patch.number = '';
        patch.date = today();
      } else {
        patch.number = clone.number;
        patch.date = clone.date;
      }
    }

    if (opts.includeBody) {
      patch.bodyMode = clone.bodyMode;
      patch.sectionHeadings = clone.sectionHeadings;
      patch.memoGuides = clone.memoGuides;
      patch.numeralStyle = clone.numeralStyle;
      patch.firstPageTop = clone.firstPageTop;
      patch.background = clone.background;
      patch.facts = clone.facts;
      patch.legalBasis = clone.legalBasis;
      patch.consideration = clone.consideration;
      patch.proposal = clone.proposal;
      patch.body = clone.body;
      patch.closing = clone.closing;
      patch.contentBlocks = clone.contentBlocks;
      if (clone.type === currentDraft.type) {
        patch.layout = clone.layout;
        if (clone.procurementForm) patch.procurementForm = clone.procurementForm;
      }
      if (clone.type === 'tor') patch.torDoc = clone.torDoc;
      if (clone.type === 'plan') patch.planDoc = clone.planDoc;
      if (clone.type === 'minutes') {
        patch.minutesMode = clone.minutesMode;
        patch.minutesPreset = clone.minutesPreset;
        patch.minutesTitle = clone.minutesTitle;
        patch.minutesAttendanceMode = clone.minutesAttendanceMode;
        patch.minutesPack = clone.minutesPack;
        patch.meetingMembers = clone.meetingMembers;
        patch.minutesTor = clone.minutesTor;
        patch.minutesIntroduction = clone.minutesIntroduction;
        patch.meetingAgenda = clone.meetingAgenda;
        patch.meetingNo = clone.meetingNo;
        patch.location = clone.location;
        patch.attendees = clone.attendees;
        patch.absentees = clone.absentees;
        patch.participants = clone.participants;
        patch.startTime = clone.startTime;
        patch.endTime = clone.endTime;
        patch.recorder = clone.recorder;
        patch.recorderPosition = clone.recorderPosition;
        patch.recorderRole = clone.recorderRole;
        patch.meetingSigners = clone.meetingSigners;
      }
    }

    if (opts.includeSigners) {
      patch.signer = clone.signer;
      patch.position = clone.position;
      patch.hideSignature = clone.hideSignature;
      patch.otherShowSignatures = clone.otherShowSignatures;
      patch.proposers = clone.proposers;
      patch.opinions = clone.opinions;
      patch.orderReceivedBy = clone.orderReceivedBy;
      patch.certificatePhotoArea = clone.certificatePhotoArea;
      patch.certificateRecipient = clone.certificateRecipient;
    }

    if (opts.includeAttachments) {
      patch.attachments = clone.attachments;
      patch.additionalEnclosures = clone.additionalEnclosures;
      patch.attachmentPhrase = clone.attachmentPhrase;
      patch.attachmentFiles = clone.attachmentFiles.filter(att => selectedAttachIds[att.id] !== false);
    }

    const pulledImages = opts.includeAppendixImages
      ? clone.appendixImages.filter(img => selectedImageIds[img.id] !== false)
      : [];
    if (opts.includeAppendixImages) {
      patch.appendixTitle = clone.appendixTitle;
      patch.appendixLayout = clone.appendixLayout;
      patch.appendixImages = pulledImages;
    }

    if (opts.includeAppendixPages) {
      patch.appendixPages = clone.appendixPages;
    }

    const pulledFloating: Draft['floatingItems'] = [];
    if (opts.includeFloatingOverlays || opts.includeFloatingSignatures) {
      for (const item of clone.floatingItems) {
        const sig = isSignature(item);
        if (sig && opts.includeFloatingSignatures) pulledFloating.push(item);
        if (!sig && opts.includeFloatingOverlays) pulledFloating.push(item);
      }
      // Preserve any existing items of the unselected kind? No — replace cleanly based on toggles
      patch.floatingItems = pulledFloating;
    }

    // Load actual image data URLs for pulled appendixImages & floating image/signature items so A4 preview renders immediately
    const imageIdsToLoad = [
      ...new Set([
        ...pulledImages.map(img => img.id),
        ...pulledFloating.filter(item => item.kind === 'image').map(item => item.image.id),
      ]),
    ].filter(id => !sources[id]);

    if (imageIdsToLoad.length > 0 && onSources) {
      setLoadingImages(true);
      try {
        const loaded = await getAppendixImageSources(imageIdsToLoad);
        onSources({...sources, ...loaded});
      } catch {
        // Non-fatal: draft still updates and images reload on next open
      } finally {
        setLoadingImages(false);
      }
    }

    onApplyPatch(patch);

    const summaryParts = [
      opts.includeHeader ? 'หัวหนังสือ' : '',
      opts.includeBody ? 'เนื้อหา' : '',
      opts.includeSigners ? 'ผู้ลงนาม' : '',
      opts.includeAttachments && (patch.attachmentFiles?.length ?? 0) > 0
        ? `ไฟล์แนบ ${patch.attachmentFiles!.length}`
        : '',
      opts.includeAppendixImages && pulledImages.length > 0
        ? `รูปภาพประกอบ ${pulledImages.length}`
        : '',
      opts.includeAppendixPages && clone.appendixPages.length > 0
        ? `หน้าแนบท้าย ${clone.appendixPages.length}`
        : '',
      pulledFloating.length > 0 ? `กล่อง/ลายเซ็นอิสระ ${pulledFloating.length}` : '',
    ].filter(Boolean);

    setAppliedNote(
      `ดึงข้อมูลต้นแบบจาก "${source.subject || template(source.type).name}" แล้ว (${summaryParts.join(' · ')})`,
    );
    setSelectedSource(null);
    setOpen(false);
  }

  if (allDocuments.length === 0) return null;

  return (
    <section
      aria-label="ดึงข้อมูลจากเอกสารเดิมมาเป็นต้นแบบ"
      style={{
        background: 'var(--t-canvas, #F2F4F7)',
        border: '1px solid #CBD5E1',
        borderRadius: 10,
        padding: '8px 12px',
        marginBottom: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap'}}>
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          aria-expanded={open}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            background: 'transparent',
            border: 'none',
            padding: 0,
            color: 'var(--t-accent-strong, #05386B)',
            fontWeight: 700,
            fontSize: '0.84rem',
            cursor: 'pointer',
          }}
        >
          <Copy size={15} strokeWidth={1.75} />
          <span>ดึงข้อมูลจากเอกสารเดิมมาเป็นต้นแบบ</span>
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            fontSize: '0.76rem',
            color: 'var(--t-muted, #475569)',
          }}
        >
          <ShieldCheck size={13} strokeWidth={1.75} color="#15803d" />
          <span>เลือกดึงได้ทั้งฉบับ (รวมไฟล์แนบและรูปภาพ) · ไม่กระทบต้นฉบับ</span>
        </span>
      </div>

      {appliedNote && !open && (
        <div
          role="status"
          style={{
            fontSize: '0.79rem',
            color: 'var(--t-ok-text, #065F46)',
            background: 'var(--t-accent-soft-bg, #ECFDF5)',
            border: '1px solid #A7F3D0',
            borderRadius: 7,
            padding: '6px 10px',
          }}
        >
          {appliedNote}
        </div>
      )}

      {open && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            paddingTop: 8,
            borderTop: '1px solid #D5DCE4',
          }}
        >
          {/* STEP 1: SEARCH & PICK SOURCE DOCUMENT */}
          {!selectedSource ? (
            <>
              <div style={{display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap'}}>
                <div
                  style={{
                    flex: '1 1 220px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    background: 'var(--t-surface, #FFFFFF)',
                    border: '1px solid #CBD5E1',
                    borderRadius: 7,
                    padding: '5px 9px',
                  }}
                >
                  <Search size={14} color="#64748b" />
                  <input
                    type="text"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="ค้นหาชื่อเรื่อง เลขที่หนังสือ หรือผู้รับ..."
                    style={{
                      flex: 1,
                      border: 'none',
                      outline: 'none',
                      background: 'transparent',
                      fontSize: '0.82rem',
                    }}
                  />
                </div>

                <label style={{display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.78rem', color: 'var(--t-ink, #334155)', margin: 0}}>
                  <input
                    type="checkbox"
                    checked={sameTypeOnly}
                    onChange={e => setSameTypeOnly(e.target.checked)}
                  />
                  <span>เฉพาะประเภทเดียวกัน ({template(currentDraft.type).name})</span>
                </label>
              </div>

              <div
                style={{
                  maxHeight: 240,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                }}
              >
                {candidates.length === 0 ? (
                  <div style={{padding: 12, textAlign: 'center', fontSize: '0.8rem', color: 'var(--t-muted, #64748b)'}}>
                    ไม่พบเอกสารต้นแบบที่ตรงกับเงื่อนไข
                  </div>
                ) : (
                  candidates.map(doc => {
                    const attCount = doc.attachmentFiles.length;
                    const imgCount = doc.appendixImages.length;
                    const pageCount = doc.appendixPages.length;
                    const floatCount = doc.floatingItems.length;
                    return (
                      <div
                        key={doc.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '7px 10px',
                          borderRadius: 8,
                          background: 'var(--t-surface, #FFFFFF)',
                          border: '1px solid #CBD5E1',
                        }}
                      >
                        <div style={{minWidth: 0, display: 'flex', alignItems: 'flex-start', gap: 8, flex: 1}}>
                          <FileText size={14} color="#05386B" style={{flexShrink: 0, marginTop: 3}} />
                          <div style={{minWidth: 0, flex: 1}}>
                            <div
                              style={{
                                fontSize: '0.82rem',
                                fontWeight: 600,
                                color: 'var(--t-ink, #0f172a)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {doc.subject || '(ไม่มีชื่อเรื่อง)'}
                            </div>
                            <div
                              style={{
                                fontSize: '0.72rem',
                                color: 'var(--t-muted, #64748b)',
                                fontVariantNumeric: 'tabular-nums',
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 6,
                                marginTop: 2,
                              }}
                            >
                              <span>
                                {template(doc.type).name}
                                {doc.number ? ` · ${doc.number}` : ''}
                                {doc.date ? ` · ${doc.date}` : ''}
                              </span>
                              {attCount > 0 && (
                                <span style={{color: 'var(--t-accent-strong, #1D4ED8)', fontWeight: 600}}>
                                  ไฟล์แนบ {attCount}
                                </span>
                              )}
                              {imgCount > 0 && (
                                <span style={{color: 'var(--t-ok-text, #047857)', fontWeight: 600}}>
                                  รูปภาพ {imgCount}
                                </span>
                              )}
                              {pageCount > 0 && (
                                <span style={{color: '#7C3AED', fontWeight: 600}}>
                                  หน้าแนบท้าย {pageCount}
                                </span>
                              )}
                              {floatCount > 0 && (
                                <span style={{color: 'var(--t-warn-text, #B45309)', fontWeight: 600}}>
                                  กล่องอิสระ {floatCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="secondary"
                          style={{padding: '4px 10px', fontSize: '0.78rem', flexShrink: 0}}
                          onClick={() => openSourcePicker(doc)}
                        >
                          เลือกส่วนที่จะดึง
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            /* STEP 2: CHOOSE EXACT PARTS TO PULL BEFORE APPLYING */
            <div
              style={{
                background: 'var(--t-surface, #FFFFFF)',
                border: '1px solid #93C5FD',
                borderRadius: 9,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8}}>
                <div style={{minWidth: 0}}>
                  <div style={{fontSize: '0.74rem', color: 'var(--t-accent-strong, #1D4ED8)', fontWeight: 700}}>
                    เลือกส่วนที่ต้องการดึงจากเอกสารต้นฉบับ
                  </div>
                  <div style={{fontSize: '0.86rem', fontWeight: 700, color: 'var(--t-ink, #0F172A)', marginTop: 2}}>
                    {selectedSource.subject || template(selectedSource.type).name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSource(null)}
                  aria-label="กลับไปเลือกเอกสารอื่น"
                  style={{border: '1px solid #CBD5E1', background: 'var(--t-surface-subtle, #F8FAFC)', borderRadius: 6, padding: '3px 7px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.76rem'}}
                >
                  <X size={13} />
                  เปลี่ยนฉบับ
                </button>
              </div>

              {/* Quick presets */}
              <div style={{display: 'flex', gap: 6, flexWrap: 'wrap'}}>
                <button
                  type="button"
                  className="secondary"
                  style={{padding: '3px 9px', fontSize: '0.76rem'}}
                  onClick={() => applyPresetAll(selectedSource)}
                >
                  ดึงทั้งฉบับ (ครบทุกส่วน)
                </button>
                <button
                  type="button"
                  className="secondary"
                  style={{padding: '3px 9px', fontSize: '0.76rem'}}
                  onClick={applyPresetBodyOnly}
                >
                  เฉพาะเนื้อหา
                </button>
              </div>

              {/* Section toggles grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 6,
                  fontSize: '0.8rem',
                }}
              >
                {(
                  [
                    ['includeHeader', 'ส่วนหัวหนังสือและผู้รับ', 'เรื่อง เรียน อ้างถึง ส่วนราชการ', FileText],
                    ['includeBody', 'เนื้อหาและโครงสร้างทั้งหมด', 'เรื่องเดิม ข้อเท็จจริง ตาราง ฟอร์มทั้งหมด', Layers],
                    [
                      'includeSigners',
                      'ผู้ลงนามและสายความเห็น',
                      selectedSource.opinions.length > 0
                        ? `ผู้ลงนาม + ความเห็น ${selectedSource.opinions.length} ท่าน`
                        : 'ชื่อ-ตำแหน่งผู้ลงนาม',
                      FileText,
                    ],
                    [
                      'includeAttachments',
                      `ไฟล์แนบ PDF (${selectedSource.attachmentFiles.length} ไฟล์)`,
                      selectedSource.attachmentFiles.length > 0
                        ? 'รวมไฟล์แนบและรายการสิ่งที่ส่งมาด้วย'
                        : 'ไม่มีไฟล์ PDF แนบในฉบับนี้',
                      Paperclip,
                    ],
                    [
                      'includeAppendixImages',
                      `รูปภาพประกอบแนบท้าย (${selectedSource.appendixImages.length} ภาพ)`,
                      selectedSource.appendixImages.length > 0
                        ? 'เลือกเฉพาะหน้า/ภาพได้ด้านล่าง'
                        : 'ไม่มีรูปภาพประกอบในฉบับนี้',
                      ImageIcon,
                    ],
                    [
                      'includeAppendixPages',
                      `หน้าเอกสารแนบท้าย (${selectedSource.appendixPages.length} หน้า)`,
                      selectedSource.appendixPages.length > 0
                        ? 'เนื้อหาหน้าเอกสารแนบท้ายทั้งหมด'
                        : 'ไม่มีหน้าเอกสารแนบท้าย',
                      FileText,
                    ],
                    [
                      'includeFloatingOverlays',
                      `กล่องข้อความ / ภาพวางอิสระ (${selectedSource.floatingItems.filter(i => !isSignature(i)).length})`,
                      'Text Box / ตราประทับ / ภาพวางตำแหน่งอิสระ',
                      Type,
                    ],
                    [
                      'includeFloatingSignatures',
                      `ลายเซ็นวางอิสระ (${selectedSource.floatingItems.filter(i => isSignature(i)).length})`,
                      'ปิดไว้เป็นค่าเริ่มต้นเพื่อไม่ให้ติดลายเซ็นเดิม',
                      Type,
                    ],
                  ] as const
                ).map(([key, label, sub, IconComp]) => {
                  const checked = opts[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setOpts(prev => ({...prev, [key]: !prev[key]}))}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 7,
                        padding: '7px 9px',
                        borderRadius: 8,
                        border: `1px solid ${checked ? '#93C5FD' : '#E2E8F0'}`,
                        background: checked ? 'var(--t-accent-soft-bg, #EFF6FF)' : 'var(--t-surface, #F8FAFC)',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      {checked ? (
                        <CheckSquare size={15} strokeWidth={1.75} color="#05386B" style={{flexShrink: 0, marginTop: 2}} />
                      ) : (
                        <Square size={15} strokeWidth={1.75} color="#64748B" style={{flexShrink: 0, marginTop: 2}} />
                      )}
                      <div style={{minWidth: 0, flex: 1}}>
                        <div style={{fontWeight: 600, color: 'var(--t-ink, #0F172A)', display: 'inline-flex', alignItems: 'center', gap: 4, fontVariantNumeric: 'tabular-nums'}}>
                          <IconComp size={12} strokeWidth={1.75} />
                          <span>{label}</span>
                        </div>
                        <div style={{fontSize: '0.72rem', color: 'var(--t-muted, #475569)', marginTop: 1}}>{sub}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Per-attachment selection when attachments enabled & > 0 */}
              {opts.includeAttachments && selectedSource.attachmentFiles.length > 0 && (
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'var(--t-surface-subtle, #F8FAFC)',
                    border: '1px solid #CBD5E1',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                  }}
                >
                  <div style={{fontSize: '0.76rem', fontWeight: 700, color: 'var(--t-ink, #334155)', fontVariantNumeric: 'tabular-nums'}}>
                    เลือกไฟล์แนบ PDF ที่ต้องการดึง ({selectedSource.attachmentFiles.filter(a => selectedAttachIds[a.id] !== false).length} / {selectedSource.attachmentFiles.length} ไฟล์)
                  </div>
                  <div style={{display: 'flex', flexWrap: 'wrap', gap: 6}}>
                    {selectedSource.attachmentFiles.map((att, idx) => {
                      const on = selectedAttachIds[att.id] !== false;
                      return (
                        <label
                          key={att.id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '4px 8px',
                            borderRadius: 6,
                            border: `1px solid ${on ? '#93C5FD' : '#CBD5E1'}`,
                            background: on ? '#FFFFFF' : '#F1F5F9',
                            fontSize: '0.75rem',
                            cursor: 'pointer',
                            margin: 0,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={e =>
                              setSelectedAttachIds(prev => ({...prev, [att.id]: e.target.checked}))
                            }
                          />
                          <span>
                            {idx + 1}. {att.description || att.name} ({att.pages} หน้า)
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Per-image / page selection when appendixImages enabled & > 0 */}
              {opts.includeAppendixImages && selectedSource.appendixImages.length > 0 && (
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'var(--t-surface-subtle, #F8FAFC)',
                    border: '1px solid #CBD5E1',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                  }}
                >
                  <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6}}>
                    <span style={{fontSize: '0.76rem', fontWeight: 700, color: 'var(--t-ink, #334155)', fontVariantNumeric: 'tabular-nums'}}>
                      เลือกรูปภาพประกอบที่ต้องการดึง ({selectedSource.appendixImages.filter(img => selectedImageIds[img.id] !== false).length} / {selectedSource.appendixImages.length} ภาพ)
                    </span>
                    <div style={{display: 'flex', gap: 5}}>
                      <button
                        type="button"
                        style={{fontSize: '0.72rem', padding: '2px 7px'}}
                        onClick={() => {
                          const all: Record<string, boolean> = {};
                          for (const img of selectedSource.appendixImages) all[img.id] = true;
                          setSelectedImageIds(all);
                        }}
                      >
                        เลือกทุกภาพ
                      </button>
                      <button
                        type="button"
                        style={{fontSize: '0.72rem', padding: '2px 7px'}}
                        onClick={() => {
                          const none: Record<string, boolean> = {};
                          for (const img of selectedSource.appendixImages) none[img.id] = false;
                          setSelectedImageIds(none);
                        }}
                      >
                        ไม่เลือก
                      </button>
                    </div>
                  </div>
                  <div style={{display: 'flex', flexWrap: 'wrap', gap: 6}}>
                    {selectedSource.appendixImages.map((img, idx) => {
                      const on = selectedImageIds[img.id] !== false;
                      return (
                        <label
                          key={img.id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '4px 8px',
                            borderRadius: 6,
                            border: `1px solid ${on ? '#86EFAC' : '#CBD5E1'}`,
                            background: on ? '#FFFFFF' : '#F1F5F9',
                            fontSize: '0.75rem',
                            cursor: 'pointer',
                            margin: 0,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={e =>
                              setSelectedImageIds(prev => ({...prev, [img.id]: e.target.checked}))
                            }
                          />
                          <span>
                            ภาพที่ {idx + 1}
                            {img.page ? ` (หน้า ${img.page})` : ''}
                            {img.caption ? ` · ${img.caption.slice(0, 28)}` : ` · ${img.name.slice(0, 24)}`}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Footer row */}
              <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, paddingTop: 4, borderTop: '1px solid #E2E8F0'}}>
                {opts.includeHeader ? (
                  <label style={{display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.78rem', color: 'var(--t-ink, #334155)', margin: 0, cursor: 'pointer'}}>
                    <input
                      type="checkbox"
                      checked={opts.clearNumberAndDate}
                      onChange={e => setOpts(prev => ({...prev, clearNumberAndDate: e.target.checked}))}
                    />
                    <span>ล้างเลขที่หนังสือและตั้งวันที่เป็นวันนี้</span>
                  </label>
                ) : (
                  <span />
                )}

                <div style={{display: 'flex', gap: 6}}>
                  <button
                    type="button"
                    className="secondary"
                    disabled={loadingImages}
                    onClick={() => setSelectedSource(null)}
                    style={{padding: '5px 10px', fontSize: '0.8rem'}}
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    className="primary"
                    disabled={loadingImages}
                    onClick={() => void handleConfirmPull()}
                    style={{padding: '5px 12px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: 5}}
                  >
                    {loadingImages ? <LoaderCircle size={13} className="spin" /> : <Copy size={13} strokeWidth={1.75} />}
                    {loadingImages ? 'กำลังโหลดรูปภาพ…' : 'ดึงข้อมูลที่เลือกเข้ามาในฟอร์ม'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
