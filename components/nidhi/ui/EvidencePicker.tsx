'use client';

export function EvidencePicker({
  refName = 'sourceDocumentRef',
  refLabel,
  evidenceRef,
  onRefChange,
  required = true,
  disabled = false,
  helperText,
}: {
  refName?: string;
  refLabel: string;
  evidenceRef: string;
  onRefChange: (val: string) => void;
  required?: boolean;
  disabled?: boolean;
  helperText?: string;
}) {
  return (
    <div className="workspace-form-grid workspace-field--full">
      <label className="workspace-field workspace-field--full">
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
      {helperText && <p className="workspace-cell-secondary workspace-field--full">{helperText}</p>}
    </div>
  );
}
