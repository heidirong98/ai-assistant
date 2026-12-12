import { useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import ui from "./coach-picker.module.css";

type Option = { value: string; label: string; detail?: string };

export function CoachPicker({
  name,
  title,
  value,
  options,
  onChange,
  disabled,
  variant,
}: {
  name: string;
  title: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
  variant: "lens" | "date" | "record";
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    if (!open) return;
    const dialog = menu.current!;
    const button = trigger.current!;
    dialog.showModal();

    function position() {
      const { top, right, bottom } = button.getBoundingClientRect();
      const gap = 4;
      const edge = 12;
      const below = window.innerHeight - bottom - gap - edge;
      const above = top - gap - edge;
      const up = below < dialog.scrollHeight + 2 && above > below;
      dialog.style.maxHeight = `min(55dvh, ${up ? above : below}px)`;
      dialog.style.top = `${up ? top - gap - dialog.offsetHeight : bottom + gap}px`;
      const left = Math.max(edge, right - dialog.offsetWidth);
      dialog.style.left = `${Math.min(left, window.innerWidth - edge - dialog.offsetWidth)}px`;
    }

    position();
    const selected = dialog.querySelector<HTMLButtonElement>(
      '[aria-pressed="true"]',
    );
    selected?.focus();
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [open]);

  return (
    <>
      <button
        type="button"
        className={ui.trigger}
        data-variant={variant}
        ref={trigger}
        disabled={disabled}
        aria-label={name + "，" + title}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {title}
        <ChevronDown size={14} />
      </button>
      {open && (
        <dialog
          ref={menu}
          className={ui.menu}
          data-variant={variant}
          aria-label={name}
          onClose={() => setOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget)
              event.currentTarget.close();
          }}
          onKeyDown={(event) => {
            const buttons = event.currentTarget.querySelectorAll("button");
            const index = Array.from(buttons).indexOf(
              event.target as HTMLButtonElement,
            );
            const next = {
              ArrowDown: Math.min(index + 1, buttons.length - 1),
              ArrowUp: Math.max(index - 1, 0),
              Home: 0,
              End: buttons.length - 1,
            }[event.key];
            if (next !== undefined) {
              event.preventDefault();
              buttons[next]?.focus();
            }
          }}
        >
          {options.map((option) => (
            <button
              type="button"
              key={option.value}
              aria-pressed={option.value === value}
              onClick={() => {
                menu.current?.close();
                onChange(option.value);
              }}
            >
              <span>
                {option.detail && (
                  <span className={ui.detail}>{option.detail}</span>
                )}
                {option.label}
              </span>
              {option.value === value && <Check size={16} strokeWidth={2.2} />}
            </button>
          ))}
        </dialog>
      )}
    </>
  );
}
