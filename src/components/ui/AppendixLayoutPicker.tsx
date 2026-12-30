"use client";

import { Sparkles } from "lucide-react";
import {
  APPENDIX_LAYOUT_OPTIONS,
  resolvePhotosPerPage,
  type AppendixLayout,
  type PhotoSheetMode,
} from "@/lib/appendix-layout";

function LayoutThumb({ layout, active }: { layout: AppendixLayout; active: boolean }) {
  const stroke = active ? "var(--t-accent, #1F5B48)" : "var(--t-border-strong, #94A3B8)";
  const fill = active ? "rgba(31, 91, 72, 0.16)" : "rgba(148, 163, 184, 0.22)";

  if (layout === "auto") {
    return (
      <div
        aria-hidden="true"
        style={{
          width: 28,
          height: 36,
          borderRadius: 4,
          border: `1.5px dashed ${stroke}`,
          display: "grid",
          placeItems: "center",
          color: stroke,
          flexShrink: 0,
        }}
      >
        <Sparkles size={14} strokeWidth={1.75} />
      </div>
    );
  }

  let rects: Array<[number, number, number, number]> = [];
  switch (layout) {
    case "1-per-page":
      rects = [[4, 5, 20, 26]];
      break;
    case "stack":
      rects = [
        [4, 5, 20, 11.5],
        [4, 19.5, 20, 11.5],
      ];
      break;
    case "columns":
      rects = [
        [4, 7, 9, 22],
        [15, 7, 9, 22],
      ];
      break;
    case "3-stack":
      rects = [
        [4, 4, 20, 7.5],
        [4, 14, 20, 7.5],
        [4, 24, 20, 7.5],
      ];
      break;
    case "3-top1-bottom2":
      rects = [
        [4, 5, 20, 11.5],
        [4, 19.5, 9, 11.5],
        [15, 19.5, 9, 11.5],
      ];
      break;
    case "4-grid":
      rects = [
        [4, 5, 9, 11.5],
        [15, 5, 9, 11.5],
        [4, 19.5, 9, 11.5],
        [15, 19.5, 9, 11.5],
      ];
      break;
    case "6-grid-2x3":
      rects = [
        [4, 4, 9, 7.5],
        [15, 4, 9, 7.5],
        [4, 14, 9, 7.5],
        [15, 14, 9, 7.5],
        [4, 24, 9, 7.5],
        [15, 24, 9, 7.5],
      ];
      break;
    case "6-grid-3x2":
      rects = [
        [3.5, 6, 5.8, 10.5],
        [11.1, 6, 5.8, 10.5],
        [18.7, 6, 5.8, 10.5],
        [3.5, 19.5, 5.8, 10.5],
        [11.1, 19.5, 5.8, 10.5],
        [18.7, 19.5, 5.8, 10.5],
      ];
      break;
  }

  return (
    <svg
      width="28"
      height="36"
      viewBox="0 0 28 36"
      aria-hidden="true"
      style={{ flexShrink: 0, display: "block" }}
    >
      <rect
        x="0.75"
        y="0.75"
        width="26.5"
        height="34.5"
        rx="3"
        fill="var(--t-paper, #FFFFFF)"
        stroke={stroke}
        strokeWidth="1.25"
      />
      {rects.map(([x, y, w, h], idx) => (
        <rect
          key={idx}
          x={x}
          y={y}
          width={w}
          height={h}
          rx="1.2"
          fill={fill}
          stroke={stroke}
          strokeWidth="0.9"
        />
      ))}
    </svg>
  );
}

interface AppendixLayoutPickerProps {
  value: AppendixLayout;
  onChange: (layout: AppendixLayout) => void;
  photoCount?: number;
  mode?: PhotoSheetMode;
  label?: string;
}

export function AppendixLayoutPicker({
  value,
  onChange,
  photoCount = 0,
  mode = "appendix",
  label = "รูปแบบการจัดวางรูปภาพต่อแผ่น A4",
}: AppendixLayoutPickerProps) {
  const perPage = resolvePhotosPerPage(value, photoCount, mode);
  const estimatedSheets = photoCount > 0 ? Math.ceil(photoCount / perPage) : 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--t-text, #1E293B)" }}>
          {label}
        </span>
        {photoCount > 0 && (
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              fontVariantNumeric: "tabular-nums",
              color: "var(--t-accent, #1F5B48)",
            }}
          >
            {photoCount} รูป · {perPage} รูป/แผ่น ({estimatedSheets} แผ่น A4)
          </span>
        )}
      </div>

      <div
        role="radiogroup"
        aria-label={label}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(126px, 1fr))",
          gap: 6,
        }}
      >
        {APPENDIX_LAYOUT_OPTIONS.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              title={opt.hint}
              onClick={() => onChange(opt.id)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "7px 8px",
                borderRadius: 8,
                border: active
                  ? "1.5px solid var(--t-accent, #1F5B48)"
                  : "1px solid var(--t-border, #CBD5E1)",
                background: active
                  ? "var(--t-accent-soft, rgba(31, 91, 72, 0.08))"
                  : "var(--t-surface, #F2F4F7)",
                color: "var(--t-text, #1E293B)",
                textAlign: "left",
                cursor: "pointer",
                minHeight: 48,
              }}
            >
              <LayoutThumb layout={opt.id} active={active} />
              <span
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 1,
                  minWidth: 0,
                  lineHeight: 1.2,
                }}
              >
                <span
                  style={{
                    fontSize: 12.5,
                    fontWeight: active ? 700 : 600,
                    color: active ? "var(--t-accent, #1F5B48)" : "var(--t-text, #1E293B)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {opt.shortLabel}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    color: "var(--t-text-muted, #64748B)",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {opt.perPageLabel}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
