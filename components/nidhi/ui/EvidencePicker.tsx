'use client';

export function EvidencePicker({
  refName = 'evidenceRef',
  hashName = 'evidenceHash',
  refLabel,
  hashLabel,
  evidenceRef,
  evidenceHash,
  onRefChange,
  onHashChange,
  required = true,
  disabled = false,
  helperText,
}: {
  refName?: string;
  hashName?: string;
  refLabel: string;
  hashLabel: string;
  evidenceRef: string;
  evidenceHash: string;
  onRefChange: (val: string) => void;
  onHashChange: (val: string) => void;
  required?: boolean;
  disabled?: boolean;
  helperText?: string;
}) {
  return (
    <div className="workspace-form-grid workspace-field--full">
      <label className="workspace-field">
        <span>{refLabel}</span>
        <input
          name={refName}
          className="form-control"
          value={evidenceRef}
          onChange={(e) => onRefChange(e.target.value)}
          required={required}
          disabled={disabled}
        />
      </label>
      <label className="workspace-field">
        <span>{hashLabel}</span>
        <input
          name={hashName}
          className="form-control"
          pattern="[a-fA-F0-9]{64}"
          value={evidenceHash}
          onChange={(e) => onHashChange(e.target.value)}
          required={required}
          disabled={disabled}
        />
      </label>
      {helperText && <p className="workspace-cell-secondary workspace-field--full">{helperText}</p>}
    </div>
  );
}
