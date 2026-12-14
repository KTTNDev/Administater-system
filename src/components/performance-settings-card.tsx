'use client';

import {Cpu, Gauge, MemoryStick} from 'lucide-react';
import {usePerformanceMode, type PerformanceMode} from '@/lib/low-spec-client';

const OPTIONS: Array<{value: PerformanceMode; label: string; detail: string}> = [
  {
    value: 'auto',
    label: 'อัตโนมัติ (แนะนำ)',
    detail: 'เปิดโหมดประหยัดให้อัตโนมัติเมื่อเครื่องมี RAM ≤ 4 GB หรือ CPU ≤ 4 คอร์',
  },
  {
    value: 'lite',
    label: 'ประหยัด RAM / CPU ตลอดเวลา',
    detail: 'ปิดเอฟเฟกต์เบลอ/เงาหนัก และลดการเรนเดอร์ซ้ำระหว่างพิมพ์ เหมาะกับเครื่องสเปกต่ำ',
  },
  {
    value: 'full',
    label: 'โหมดปกติ (เอฟเฟกต์ครบ)',
    detail: 'เปิดเอฟเฟกต์ความโปร่งแสงและการเคลื่อนไหวเต็มรูปแบบ (เหมาะกับเครื่อง RAM 8 GB ขึ้นไป)',
  },
];

export function PerformanceSettingsCard() {
  const {mode, lowSpec, hw, setMode} = usePerformanceMode();

  return (
    <section className="panel settings-card" style={{display: 'flex', flexDirection: 'column', gap: 14}}>
      <div className="section-title">
        <h2>
          <Gauge size={20} strokeWidth={1.75} />
          ประสิทธิภาพและโหมดประหยัดเครื่อง
        </h2>
        <span className={`badge ${lowSpec ? 'success' : 'neutral'}`}>
          {lowSpec ? 'โหมดประหยัด RAM/CPU ทำงานอยู่' : 'โหมดปกติ'}
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 10,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <div
          style={{
            background: '#FFFFFF',
            border: '1px solid #CBD5E1',
            borderRadius: 10,
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <MemoryStick size={18} strokeWidth={1.75} color="#05386B" />
          <div>
            <div style={{fontSize: 11.5, color: '#64748B'}}>หน่วยความจำ (เบราว์เซอร์ตรวจพบ)</div>
            <div style={{fontSize: 14, fontWeight: 700, color: '#0F172A'}}>
              {hw.memoryGb !== null ? `${hw.memoryGb} GB RAM` : 'จำกัด Heap อัตโนมัติ'}
            </div>
          </div>
        </div>

        <div
          style={{
            background: '#FFFFFF',
            border: '1px solid #CBD5E1',
            borderRadius: 10,
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <Cpu size={18} strokeWidth={1.75} color="#05386B" />
          <div>
            <div style={{fontSize: 11.5, color: '#64748B'}}>หน่วยประมวลผล</div>
            <div style={{fontSize: 14, fontWeight: 700, color: '#0F172A'}}>
              {hw.cpuCores !== null ? `${hw.cpuCores} คอร์` : 'ปรับอัตโนมัติ'}
            </div>
          </div>
        </div>
      </div>

      <div role="radiogroup" aria-label="เลือกโหมดประสิทธิภาพ" style={{display: 'flex', flexDirection: 'column', gap: 8}}>
        {OPTIONS.map(opt => {
          const active = mode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setMode(opt.value)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 2,
                padding: '10px 13px',
                borderRadius: 10,
                border: `1px solid ${active ? '#05386B' : '#CBD5E1'}`,
                background: active ? '#EFF6FF' : '#FFFFFF',
                color: '#0F172A',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <strong style={{fontSize: 13.5, color: active ? '#05386B' : '#0F172A'}}>{opt.label}</strong>
              <span style={{fontSize: 12, color: '#475569'}}>{opt.detail}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
