import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';

interface NumericTimeInputProps {
  id: string;
  label: string;
  value: string; // HH:MM
  onChange: (nextTime: string) => void;
  rightHint?: React.ReactNode;
}

function splitTime(value: string): [string, string] {
  const [hRaw = '00', mRaw = '00'] = value.split(':');
  const h = Math.max(0, Math.min(23, Number(hRaw) || 0));
  const m = Math.max(0, Math.min(59, Number(mRaw) || 0));
  return [String(h).padStart(2, '0'), String(m).padStart(2, '0')];
}

export const NumericTimeInput: React.FC<NumericTimeInputProps> = ({
  id,
  label,
  value,
  onChange,
  rightHint,
}) => {
  const [initialHour, initialMinute] = splitTime(value);
  const [hourText, setHourText] = useState(initialHour);
  const [minuteText, setMinuteText] = useState(initialMinute);

  const hourRef = useRef<HTMLInputElement>(null);
  const minuteRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const [h, m] = splitTime(value);
    if (document.activeElement !== hourRef.current) {
      setHourText(h);
    }
    if (document.activeElement !== minuteRef.current) {
      setMinuteText(m);
    }
  }, [value]);

  const commitTime = (nextHour: number, nextMinute: number) => {
    const hh = String(Math.max(0, Math.min(23, nextHour))).padStart(2, '0');
    const mm = String(Math.max(0, Math.min(59, nextMinute))).padStart(2, '0');
    onChange(`${hh}:${mm}`);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const raw = e.clipboardData.getData('text').trim();
    const colonMatch = raw.match(/^(\d{1,2})\s*[:h.]\s*(\d{1,2})$/i);
    if (colonMatch) {
      e.preventDefault();
      const h = Math.max(0, Math.min(23, Number(colonMatch[1])));
      const m = Math.max(0, Math.min(59, Number(colonMatch[2])));
      const hh = String(h).padStart(2, '0');
      const mm = String(m).padStart(2, '0');
      setHourText(hh);
      setMinuteText(mm);
      onChange(`${hh}:${mm}`);
      return;
    }

    const fourDigits = raw.match(/^(\d{2})(\d{2})$/);
    if (fourDigits) {
      e.preventDefault();
      const h = Math.max(0, Math.min(23, Number(fourDigits[1])));
      const m = Math.max(0, Math.min(59, Number(fourDigits[2])));
      const hh = String(h).padStart(2, '0');
      const mm = String(m).padStart(2, '0');
      setHourText(hh);
      setMinuteText(mm);
      onChange(`${hh}:${mm}`);
    }
  };

  const handleHourChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
    if (digits === '') {
      setHourText('');
      return;
    }

    const [, curM] = splitTime(value);

    if (digits.length === 1) {
      const n = Number(digits);
      if (n >= 3) {
        const hh = `0${n}`;
        setHourText(hh);
        commitTime(n, Number(curM));
        window.requestAnimationFrame(() => {
          minuteRef.current?.focus();
          minuteRef.current?.select();
        });
      } else {
        setHourText(digits);
        commitTime(n, Number(curM));
      }
      return;
    }

    const clamped = Math.max(0, Math.min(23, Number(digits)));
    const hh = String(clamped).padStart(2, '0');
    setHourText(hh);
    commitTime(clamped, Number(curM));
    window.requestAnimationFrame(() => {
      minuteRef.current?.focus();
      minuteRef.current?.select();
    });
  };

  const handleHourBlur = () => {
    if (hourText === '') {
      const [h] = splitTime(value);
      setHourText(h);
      return;
    }
    const clamped = Math.max(0, Math.min(23, Number(hourText) || 0));
    const hh = String(clamped).padStart(2, '0');
    const [, curM] = splitTime(value);
    setHourText(hh);
    commitTime(clamped, Number(curM));
  };

  const handleHourKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const [curH, curM] = splitTime(value);
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = (Number(curH) + 1) % 24;
      const hh = String(next).padStart(2, '0');
      setHourText(hh);
      commitTime(next, Number(curM));
      window.requestAnimationFrame(() => hourRef.current?.select());
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (Number(curH) + 23) % 24;
      const hh = String(next).padStart(2, '0');
      setHourText(hh);
      commitTime(next, Number(curM));
      window.requestAnimationFrame(() => hourRef.current?.select());
    } else if (
      e.key === ':' ||
      e.key === '.' ||
      (e.key === 'ArrowRight' &&
        e.currentTarget.selectionStart === e.currentTarget.value.length &&
        e.currentTarget.selectionEnd === e.currentTarget.value.length)
    ) {
      e.preventDefault();
      handleHourBlur();
      minuteRef.current?.focus();
      minuteRef.current?.select();
    }
  };

  const handleMinuteChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
    if (digits === '') {
      setMinuteText('');
      return;
    }

    const [curH] = splitTime(value);

    if (digits.length === 1) {
      const n = Number(digits);
      if (n >= 6) {
        const mm = `0${n}`;
        setMinuteText(mm);
        commitTime(Number(curH), n);
      } else {
        setMinuteText(digits);
        commitTime(Number(curH), n);
      }
      return;
    }

    const clamped = Math.max(0, Math.min(59, Number(digits)));
    const mm = String(clamped).padStart(2, '0');
    setMinuteText(mm);
    commitTime(Number(curH), clamped);
  };

  const handleMinuteBlur = () => {
    if (minuteText === '') {
      const [, m] = splitTime(value);
      setMinuteText(m);
      return;
    }
    const clamped = Math.max(0, Math.min(59, Number(minuteText) || 0));
    const mm = String(clamped).padStart(2, '0');
    const [curH] = splitTime(value);
    setMinuteText(mm);
    commitTime(Number(curH), clamped);
  };

  const handleMinuteKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const [curH, curM] = splitTime(value);
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = (Number(curM) + 1) % 60;
      const mm = String(next).padStart(2, '0');
      setMinuteText(mm);
      commitTime(Number(curH), next);
      window.requestAnimationFrame(() => minuteRef.current?.select());
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (Number(curM) + 59) % 60;
      const mm = String(next).padStart(2, '0');
      setMinuteText(mm);
      commitTime(Number(curH), next);
      window.requestAnimationFrame(() => minuteRef.current?.select());
    } else if (
      (e.key === 'Backspace' && minuteText === '') ||
      (e.key === 'ArrowLeft' &&
        e.currentTarget.selectionStart === 0 &&
        e.currentTarget.selectionEnd === 0)
    ) {
      e.preventDefault();
      hourRef.current?.focus();
      hourRef.current?.select();
    }
  };

  return (
    <div className="flex flex-col gap-gutter-xs">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={`${id}-hour`}
          className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
        >
          {label}
        </label>
        {rightHint}
      </div>

      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            hourRef.current?.focus();
            hourRef.current?.select();
          }
        }}
        className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-1.5 flex items-center justify-between gap-2 focus-within:border-light-primary dark:focus-within:border-dark-primary focus-within:ring-1 focus-within:ring-light-primary dark:focus-within:ring-dark-primary cursor-text"
      >
        <div className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-light-outline dark:text-dark-outline shrink-0 mr-0.5 pointer-events-none" />
          <input
            ref={hourRef}
            id={`${id}-hour`}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={2}
            value={hourText}
            onChange={handleHourChange}
            onBlur={handleHourBlur}
            onKeyDown={handleHourKeyDown}
            onPaste={handlePaste}
            onFocus={(e) => e.currentTarget.select()}
            aria-label={`${label} (horas 00 a 23)`}
            placeholder="00"
            className="w-8 h-7 rounded-sm bg-light-surface-container dark:bg-dark-surface-container text-center font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:bg-light-primary/15 dark:focus:bg-dark-primary/20"
          />
          <span
            aria-hidden="true"
            className="font-mono text-mono-sm font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant select-none"
          >
            :
          </span>
          <input
            ref={minuteRef}
            id={`${id}-minute`}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={2}
            value={minuteText}
            onChange={handleMinuteChange}
            onBlur={handleMinuteBlur}
            onKeyDown={handleMinuteKeyDown}
            onPaste={handlePaste}
            onFocus={(e) => e.currentTarget.select()}
            aria-label={`${label} (minutos 00 a 59)`}
            placeholder="00"
            className="w-8 h-7 rounded-sm bg-light-surface-container dark:bg-dark-surface-container text-center font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:bg-light-primary/15 dark:focus:bg-dark-primary/20"
          />
        </div>

        <span className="font-mono text-[10px] text-light-outline dark:text-dark-outline select-none shrink-0">
          24h
        </span>
      </div>
    </div>
  );
};
