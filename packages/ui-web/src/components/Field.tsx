import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cx } from "../lib/util";
import { Icon, type IconName } from "./Icon";

export type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  label: string;
  /** Hide the label visually but keep it for screen readers (search fields). */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  icon?: IconName;
  /** Outlined on a card; filled (soft surface) on the page. */
  outline?: boolean;
  trailing?: ReactNode;
};

export function TextField({ label, hideLabel, hint, error, icon, outline, trailing, id, className, ...rest }: TextFieldProps) {
  const auto = useId();
  const inputId = id ?? `f${auto}`;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errId = error ? `${inputId}-err` : undefined;
  return (
    <div className={cx("tn-field", className)}>
      <label htmlFor={inputId} className={hideLabel ? "tn-sr" : "tn-field-label"}>{label}</label>
      <div className={cx("tn-field-box", outline && "tn-field-outline", !!error && "tn-invalid")}>
        {icon ? <Icon name={icon} size={20} /> : null}
        <input id={inputId} className="tn-field-input" aria-invalid={error ? true : undefined} aria-describedby={[errId, hintId].filter(Boolean).join(" ") || undefined} {...rest} />
        {trailing}
      </div>
      {error ? (
        <span id={errId} className="tn-field-error"><Icon name="warning-circle" size={14} weight="fill" />{error}</span>
      ) : hint ? (
        <span id={hintId} className="tn-field-hint">{hint}</span>
      ) : null}
    </div>
  );
}

export type AskBarProps = {
  /** Example query shown as the placeholder. */
  placeholder?: string;
  onOpen?: () => void;
  onVoice?: () => void;
};

/** The Ask bar: 58px, sparkle, example query, voice button in Dusk. Opens the Ask screen. */
export function AskBar({ placeholder = "Dinner for 6 in Westlands, halal, under KSh 2,500", onOpen, onVoice }: AskBarProps) {
  return (
    <div className="tn-ask" style={{ cursor: "default" }}>
      <button type="button" className="tn-row tn-grow tn-focus" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", minHeight: 44, textAlign: "left", color: "inherit" }} onClick={onOpen} aria-label={`Ask Tilly. For example: ${placeholder}`}>
        <Icon name="sparkle" weight="fill" size={22} className="tn-ask-spark" />
        <span className="tn-ask-q tn-ell">{placeholder}</span>
      </button>
      <button type="button" className="tn-ask-mic tn-focus" onClick={onVoice} aria-label="Ask by voice">
        <Icon name="microphone" weight="fill" size={20} />
      </button>
    </div>
  );
}
