'use client';

import React, { useEffect, useRef, useState } from 'react';

interface SmartNumberInputProps {
  value: number | null;
  onChangeValue: (next: number | null) => void;
  allowDecimal?: boolean;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
}

/**
 * Smart Zero Removal input:
 * - Empty values remain genuinely empty (""), never auto-populated with 0.
 * - If displaying "0" and the user starts typing a digit, the leading zero is replaced cleanly.
 * - Supports decimal weights like 7.5, 12.5, 17.5 without resetting mid-typing.
 * - Prevents negative values and invalid characters.
 */
export const SmartNumberInput: React.FC<SmartNumberInputProps> = ({
  value,
  onChangeValue,
  allowDecimal = false,
  placeholder = '',
  ariaLabel,
  className = '',
}) => {
  const [draft, setDraft] = useState<string>(value === null || value === undefined ? '' : String(value));
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setDraft(value === null || value === undefined ? '' : String(value));
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value;

    // Strip invalid characters
    raw = allowDecimal ? raw.replace(/[^0-9.]/g, '') : raw.replace(/[^0-9]/g, '');

    if (allowDecimal) {
      // Allow only a single decimal point
      const dotIndex = raw.indexOf('.');
      if (dotIndex !== -1) {
        raw = raw.slice(0, dotIndex + 1) + raw.slice(dotIndex + 1).replace(/\./g, '');
      }
    }

    // Smart Zero Removal: if field was "0" and user typed a digit (e.g. "05" -> "5"), replace the leading 0
    if (/^0[0-9]+/.test(raw)) {
      raw = raw.replace(/^0+/, '');
      if (raw === '') raw = '0';
    }

    // Normalize leading dot like ".5" -> "0.5"
    if (allowDecimal && raw.startsWith('.')) {
      raw = `0${raw}`;
    }

    setDraft(raw);

    if (raw === '') {
      onChangeValue(null);
      return;
    }

    const parsed = allowDecimal ? parseFloat(raw) : parseInt(raw, 10);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      const clean = allowDecimal ? Math.round(parsed * 100) / 100 : Math.round(parsed);
      onChangeValue(clean);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = true;
    // Select all on focus if currently "0" so quick overwrite works seamlessly
    if (e.target.value === '0') {
      e.target.select();
    }
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    if (draft === '' || draft === '.') {
      setDraft('');
      onChangeValue(null);
      return;
    }
    const parsed = allowDecimal ? parseFloat(draft) : parseInt(draft, 10);
    if (Number.isNaN(parsed) || parsed < 0) {
      setDraft('');
      onChangeValue(null);
    } else {
      const clean = allowDecimal ? Math.round(parsed * 100) / 100 : Math.round(parsed);
      setDraft(String(clean));
      onChangeValue(clean);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  return (
    <input
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={draft}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={className}
    />
  );
};
