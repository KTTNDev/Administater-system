/** Physical styles shared by Core preview, Chromium PDF and measured editable DOCX. */
export const procurementLayoutStyles=`
.procurement-document{color:#000;font-size:16pt;line-height:1.05}
.procurement-document p{margin-bottom:3pt}
.procurement-heading{margin:0 0 8pt;break-inside:avoid}
.procurement-heading h1{font-size:18pt;line-height:1.15;text-align:center;margin:0 10mm 3pt 0;font-weight:700}
.procurement-heading>p{text-align:center;margin:0 10mm 0 0}
.procurement-heading .center-emblem{margin-bottom:3pt}
.procurement-document .body-subheading{text-align:left;text-decoration:underline;text-decoration-thickness:0.65pt;text-underline-offset:2pt;margin-top:6pt;margin-bottom:0;break-after:avoid}
.procurement-document .body-text{text-indent:0;line-height:1.05;margin-top:0;margin-bottom:0}
.procurement-document .document-table{font-size:16pt;margin:5pt 0;break-inside:auto}
.procurement-document .document-table th,.procurement-document .document-table td{border-color:#000;background:transparent;padding:2pt 3pt}
.procurement-document tr{break-inside:avoid}.procurement-document thead{display:table-header-group}
.procurement-tor .body-text{text-indent:10mm}
.procurement-tor .tor-sub-heading{margin-left:10mm;margin-top:4pt;text-decoration:none;font-weight:700}
.procurement-tor .tor-level1-item{margin-left:10mm;text-indent:0}
.procurement-tor .tor-sub-item{margin-left:20mm;text-indent:0}
.procurement-tor .procurement-tor-items{width:100%;margin-left:0}
.procurement-tor .tor-signatures{display:block;margin-top:3mm}
.procurement-tor .tor-signatures .signature{margin-left:auto;width:112mm;text-align:center}
.procurement-tor .tor-signatures .signature .signature-role-line{white-space:nowrap}
.procurement-tor .tor-signatures .sign-space{height:1.5lh}
.procurement-tor .tor-signatures.tor-committee{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3mm 4mm;margin-top:4mm;break-inside:avoid;page-break-inside:avoid}
.procurement-tor .tor-signatures.tor-committee .signature{margin-left:0;width:100%;min-width:0}
.procurement-tor .tor-signatures.tor-committee .signature:first-child:nth-last-child(odd){grid-column:1/-1;width:94mm;justify-self:center}
.procurement-tor .tor-signatures.tor-committee .sign-space{height:1.8lh}
.procurement-auto-fit{table-layout:fixed;width:100%}
.procurement-auto-fit th,.procurement-auto-fit td{overflow-wrap:break-word;word-break:break-word;padding:2.5pt 4pt;line-height:1.14}
.procurement-auto-fit td.money{white-space:nowrap}
.procurement-tor-items th{background:#f2f2f2;font-weight:700;text-align:center}
.procurement-tor-items th:first-child,.procurement-tor-items td:first-child{text-align:center}
.procurement-tor-items td:nth-child(n+3){text-align:center}
.procurement-metadata{display:grid;grid-template-columns:1fr 1fr;gap:8mm;margin:6pt 0;break-inside:avoid}
.procurement-metadata p{margin:0;line-height:1.05;white-space:pre-wrap}
.procurement-items th:first-child,.procurement-items td:first-child{text-align:center}
.procurement-items tr:not(.procurement-total) td:nth-child(3),.procurement-items tr:not(.procurement-total) td:nth-child(4){text-align:center}
.procurement-items td:nth-child(n+5),.procurement-items td.money{text-align:right;white-space:nowrap}
.procurement-items .procurement-total td:first-child{text-align:right}
.procurement-items .procurement-total td:only-child{text-align:center}
.procurement-items .procurement-total td.procurement-words{text-align:center;vertical-align:middle}
.procurement-po .procurement-heading{margin-bottom:4pt}
.procurement-po .procurement-metadata{margin:3pt 0}
.procurement-po .document-table{margin:3pt 0}
.procurement-po .body-subheading{margin-top:3pt}
.procurement-po .body-text{margin-bottom:0;line-height:1}
.procurement-po .document-table th,.procurement-po .document-table td{padding:1pt 3pt}
.procurement-po .procurement-metadata p{line-height:1}
.procurement-po .po-signatures{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4mm 6mm;margin-top:3mm;break-inside:avoid;page-break-inside:avoid}
.procurement-po .po-signatures .signature{margin:0;width:100%;min-width:0;text-align:center}
.procurement-po .po-signatures .signature .signature-role-line{white-space:nowrap}
.procurement-po .po-signatures .sign-space{height:1.8lh}
.procurement-table-caption{text-align:center;font-weight:700;margin-right:var(--center-inset,10mm)}
.procurement-signatures{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5mm 8mm;break-inside:avoid;page-break-inside:avoid}
.procurement-signatures .signature{margin:0;width:100%;min-width:0;text-align:center}
.procurement-signatures .signature:only-child{grid-column:2}
.procurement-signatures .signature p{margin:0;line-height:1.05}
.procurement-signatures .sign-space{height:4lh}
.procurement-inspection .procurement-heading{margin-bottom:12mm}
.procurement-inspection .procurement-heading>p{text-align:right;margin-right:45mm;margin-top:6mm}
.procurement-inspection .body-text{text-indent:25mm;margin-bottom:6pt}
.procurement-inspection .body-text:has(.procurement-checkbox){text-indent:0;margin-left:25mm}
.procurement-inspection .body-text.procurement-subcheck{margin-left:38mm}
.procurement-inspection .procurement-check-label{text-indent:0;margin:6mm 0 4mm 25mm}
.procurement-inspection .procurement-disburse-line{text-indent:0;margin:0 0 4mm 29mm}
.procurement-inspection .body-text:has(.procurement-checkbox){margin-bottom:4mm}
.procurement-inspection .inspection-signatures{display:block;margin-top:6mm}
.procurement-inspection .inspection-signatures .signature{margin-left:56mm;width:104mm;text-align:center}
.procurement-inspection .inspection-signatures .signature .signature-role-line{white-space:nowrap;text-align:left!important}
.procurement-inspection .inspection-signatures .sign-space{height:3lh}
.procurement-inspection .inspection-footnote{margin-top:8mm;margin-left:16mm;break-inside:avoid}
.procurement-inspection .inspection-footnote p{margin:0 0 2pt;text-indent:0;line-height:1.15}
.procurement-inspection .inspection-footnote .inspection-footnote-cont{padding-left:20mm}
.procurement-inspection:has(.inspection-committee) .procurement-heading{margin-bottom:5mm}
.procurement-inspection:has(.inspection-committee) .procurement-check-label{margin:3mm 0 2mm 25mm}
.procurement-inspection:has(.inspection-committee) .procurement-disburse-line{margin:0 0 2mm 29mm}
.procurement-inspection:has(.inspection-committee) .body-text:has(.procurement-checkbox){margin-bottom:2mm}
.procurement-inspection:has(.inspection-committee) .inspection-footnote{margin-top:5mm}
.procurement-inspection .inspection-committee{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2mm 6mm;margin-top:3mm}
.procurement-inspection .inspection-committee .signature{margin-left:0;width:100%}
.procurement-inspection .inspection-committee .signature .signature-role-line{text-align:center!important}
.procurement-inspection .inspection-committee .signature:first-child:nth-last-child(odd){grid-column:1/-1;width:96mm;justify-self:center}
.procurement-inspection .inspection-committee .sign-space{height:1.8lh}
.procurement-checkbox{display:inline-block;white-space:nowrap}
.procurement-photo-sheet{gap:3mm}
.procurement-photo-sheet .procurement-heading{margin:0}
.procurement-photo-caption{text-align:center;margin:0 var(--center-inset,10mm) 0 0;flex:none}
.procurement-photo-grid{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr);grid-auto-rows:minmax(0,1fr);gap:4mm}
.procurement-photo-grid figure{min-height:0;min-width:0;margin:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2mm}
.procurement-photo-frame{flex:0 1 auto;min-height:0;width:100%;display:flex;justify-content:center;align-items:center}
.procurement-photo-frame .appendix-img-wrap{max-width:100%;max-height:100%}
.procurement-photo-frame img{display:block;width:100%;height:auto;max-height:72mm;object-fit:contain}
.procurement-photo-sheet:not(.photo-columns) .procurement-photo-grid:has(figure:only-child) .procurement-photo-frame img,.procurement-photo-sheet.photo-layout-1 .procurement-photo-frame img{max-height:148mm}
.procurement-photo-sheet.photo-layout-2-cols .procurement-photo-frame img{max-height:132mm}
.procurement-photo-sheet.photo-layout-3-stack .procurement-photo-grid{grid-template-columns:minmax(0,1fr);gap:2.5mm}
.procurement-photo-sheet.photo-layout-3-stack .procurement-photo-frame img{max-height:44mm}
.procurement-photo-sheet.photo-layout-3-top1-bottom2 .procurement-photo-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:3mm 5mm}
.procurement-photo-sheet.photo-layout-3-top1-bottom2 .procurement-photo-grid figure:first-child{grid-column:1/-1}
.procurement-photo-sheet.photo-layout-3-top1-bottom2 .procurement-photo-frame img,.procurement-photo-sheet.photo-layout-4 .procurement-photo-frame img{max-height:68mm}
.procurement-photo-sheet.photo-layout-6-2x3 .procurement-photo-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:2.5mm 4mm}
.procurement-photo-sheet.photo-layout-6-2x3 .procurement-photo-frame img{max-height:43mm}
.procurement-photo-sheet.photo-layout-6-3x2 .procurement-photo-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:3mm 3.5mm}
.procurement-photo-sheet.photo-layout-6-3x2 .procurement-photo-frame img{max-height:66mm}
.procurement-photo-sheet.photo-layout-6-2x3 .procurement-photo-grid figcaption,.procurement-photo-sheet.photo-layout-6-3x2 .procurement-photo-grid figcaption{font-size:13.5pt;line-height:1.05}
.procurement-photo-sheet:has(.inspection-committee) .procurement-photo-frame img{max-height:58mm}
.procurement-photo-sheet:not(.photo-columns):has(.inspection-committee) .procurement-photo-grid:has(figure:only-child) .procurement-photo-frame img,.procurement-photo-sheet.photo-layout-1:has(.inspection-committee) .procurement-photo-frame img{max-height:122mm}
.procurement-photo-sheet.photo-layout-2-cols:has(.inspection-committee) .procurement-photo-frame img{max-height:108mm}
.procurement-photo-sheet.photo-layout-3-stack:has(.inspection-committee) .procurement-photo-frame img{max-height:36mm}
.procurement-photo-sheet.photo-layout-3-top1-bottom2:has(.inspection-committee) .procurement-photo-frame img,.procurement-photo-sheet.photo-layout-4:has(.inspection-committee) .procurement-photo-frame img{max-height:56mm}
.procurement-photo-sheet.photo-layout-6-2x3:has(.inspection-committee) .procurement-photo-frame img{max-height:35mm}
.procurement-photo-sheet.photo-layout-6-3x2:has(.inspection-committee) .procurement-photo-frame img{max-height:54mm}
.procurement-photo-grid figcaption{flex:none;font-size:16pt;line-height:1.05;text-align:center}
.photo-columns .procurement-photo-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.photo-columns:not(.photo-layout-6-3x2) .procurement-photo-grid:has(figure:only-child){grid-template-columns:minmax(0,1fr)}
.procurement-photo-certification{flex:none;break-inside:avoid}
.procurement-photo-certification>.body-text{text-align:center;text-align-last:center;text-indent:0;margin-left:56mm;width:104mm;padding-right:12mm}
.procurement-photo-certification:has(.inspection-committee)>.body-text{margin-left:0;width:100%;padding-right:0;text-align:center;text-align-last:center}
.procurement-photo-sheet .photo-signatures{display:block;margin-top:2mm}
.procurement-photo-sheet .photo-signatures .signature{margin-left:56mm;width:104mm;text-align:center}
.procurement-photo-sheet .photo-signatures .signature .signature-role-line{white-space:nowrap}
.procurement-photo-sheet .photo-signatures .sign-space{height:2.2lh}
.procurement-photo-sheet .photo-signatures.inspection-committee{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2mm 6mm}
.procurement-photo-sheet .photo-signatures.inspection-committee .signature{margin-left:0;width:100%}
.procurement-photo-sheet .photo-signatures.inspection-committee .signature:first-child:nth-last-child(odd){grid-column:1/-1;width:88mm;justify-self:center}
.procurement-photo-sheet .photo-signatures.inspection-committee .sign-space{height:1.5lh}
.procurement-photo-placeholder{min-height:30mm;display:grid;place-items:center;text-align:center;border:1px dashed #777}
`;
