import { useEffect, useRef, useState } from "react";

export interface MultiSelectOption {
  value: string;
  label: string;
}

interface Props {
  id: string;
  label: string;
  options: MultiSelectOption[];
  /** Values currently picked; empty means "all". */
  selected: string[];
  onChange: (selected: string[]) => void;
}

function summary(options: MultiSelectOption[], selected: string[]): string {
  if (selected.length === 0) return "Todas";
  if (selected.length === 1) return options.find((o) => o.value === selected[0])?.label ?? "1";
  return `${selected.length} selecionadas`;
}

/** A dropdown of checkboxes, for filters that accept more than one value. */
export default function MultiSelect({ id, label, options, selected, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function toggle(value: string) {
    onChange(
      selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value],
    );
  }

  return (
    <div className="field multi-select" ref={root}>
      <span id={`${id}-label`} className="field-label">
        {label}
      </span>
      <button
        type="button"
        id={id}
        className="multi-select-button"
        aria-labelledby={`${id}-label ${id}`}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="multi-select-value">{summary(options, selected)}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="multi-select-panel" role="group" aria-label={label}>
          {options.length === 0 && <span className="muted">Nenhuma opção.</span>}
          {options.map((option) => (
            <label key={option.value} className="multi-select-option">
              <input
                type="checkbox"
                checked={selected.includes(option.value)}
                onChange={() => toggle(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
          {selected.length > 0 && (
            <button type="button" className="link-button" onClick={() => onChange([])}>
              Limpar seleção
            </button>
          )}
        </div>
      )}
    </div>
  );
}
