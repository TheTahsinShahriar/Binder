import { useEffect, useRef } from "react";

/** A confirmation: a sheet from the bottom on a phone, a dialog on a desktop. */
export function ActionSheet({ title, message, action, onClose }: {
  title: string;
  message: string;
  action: string;
  onClose: (confirmed: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Focus the dialog, not its first button, which would open with a ring around it.
  useEffect(() => {
    ref.current?.showModal();
    ref.current?.focus();
  }, []);

  return (
    <dialog ref={ref} tabIndex={-1} className="sheet" onCancel={() => onClose(false)} onClick={(e) => e.target === ref.current && onClose(false)}>
      <div>
        <h3>{title}</h3>
        <p>{message}</p>
        <button className="destructive" onClick={() => onClose(true)}>{action}</button>
        <button className="secondary" onClick={() => onClose(false)}>Cancel</button>
      </div>
    </dialog>
  );
}
