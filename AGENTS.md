<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Sarabun Core-First Document Architecture (Mandatory)

- **Always use the Core document system (`src/lib/document.ts`, `src/lib/templates.ts`, `src/lib/render-document.ts`, `src/lib/pdf.ts`, `src/lib/word.ts`, `documents` SQLite table, and the Core Editor `DocumentForm`) as the single source of truth** for rendering, previewing, editing, and exporting official Thai government forms across every module (including Procurement, Case Folders, and future modules).
- **Never build parallel standalone HTML/Word template renderers** that diverge from Core's layout, dotted field guides, margins, signature positioning, appendix images, or floating overlays.
- Every module that generates official documents must:
  1. Map its structured domain inputs into validated Core `Draft` objects (`documentSchema`).
  2. Persist and link generated drafts via Core bindings (e.g., `procurement_core_drafts`, `case_core_drafts`) so users can open any document directly in the Core Editor (`?view=editor`) and return seamlessly to the source module.
  3. Preserve user edits made in Core (content, floating text boxes, signatures, attachments) unless the user explicitly triggers a content sync.
  4. Render A4 Previews (`documentHtml`), PDFs (`renderPdf`), and Word `.docx` files (`renderWord`) from the Core `Draft` so Preview, PDF, and Word always match 1:1.
- **Concise Prior-Document Referencing (Thai Sarabun Principle):** Whenever a follow-up official document (such as an Order / คำสั่ง, Follow-up Memo, or Report) follows an earlier numbered document in the same workflow, **reference the prior document by its number, date, and subject** (e.g., `ตามบันทึกข้อความ... ที่ ... ลงวันที่ ... เรื่อง ...`) instead of repeating long background/purpose prose (`purposeText`, budget narrative) that was already stated in the earlier document. Keep orders and follow-up documents crisp and high-density.

## Anti-AI-Slop & Eye-Comfort UI Architecture (Mandatory)

- **Show, Don't Explain:** Never write multi-sentence instructional prose, helper callout banners, or internal architecture jargon (`Core`, `FIFO`, `Safe Clone`, `13 แบบฟอร์ม`) in user-facing headings, subtitles, or buttons. Let clean hierarchy, labels, and familiar app patterns communicate intent directly.
- **Zero Emojis in UI Chrome:** Never use Unicode emojis in interactive UI components; use `lucide-react` icons (`strokeWidth={1.75}`) and `6px` status dots exclusively.
- **Cool Slate Mist Eye-Comfort Palette:** Keep app canvas (`#E6EBF0`) and matte surfaces (`#F2F4F7`) soft and low-glare. Reserve pure `#FFFFFF` strictly for A4 Document Paper Previews, exported A4 forms, and actively focused input fields. Support Soft Dark Mode (`[data-theme="dark"]`) while keeping A4 paper white.
- **Strict Numeral Separation:** Render Western Arabic numerals (`0-9`, `tabular-nums`) across all interactive UI chrome, tables, badges, and counters; keep Thai numerals (`๐-๙`) strictly inside A4 paper previews and exported PDF/DOCX documents.
- **Lightweight, Non-Blocking UI Feedback:** Keep view transitions instant with zero artificial loading delays, zero full-screen blur overlays, and minimal CSS animations/transitions (avoid `backdrop-filter: blur`, hover lift transforms, and always-on infinite animations). Use lightweight non-blocking indicators (`BackgroundActivityPill` or inline button spinners) strictly for genuine heavy actions (saving, exporting PDF/DOCX, uploading files, or folder sync).

## Desktop `.exe` Build & Auto-Install Workflow

- Whenever building an updated Electron Windows installer (`releases/electron/WorkWorkWork-Setup-<version>.exe`), **always install the newly built `.exe` on this machine right after the build succeeds**:
  1. Stop any running `WorkWorkWork` processes and bundled `C:\Program Files\WorkWorkWork\resources\runtime\node.exe` processes.
  2. Run the newly built installer silently over the existing install directory (`Start-Process -FilePath 'D:\sarabun\releases\electron\WorkWorkWork-Setup-<version>.exe' -ArgumentList '/S /allusers /D=C:\Program Files\WorkWorkWork' -Verb RunAs -Wait -PassThru`), letting the user approve the UAC prompt.
  3. Verify the installed `DisplayVersion` in the Windows Uninstall registry matches `<version>`.


