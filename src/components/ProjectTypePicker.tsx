import { useId } from "react";
import { AppWindow, Check, Gamepad2, Globe, PanelsTopLeft } from "lucide-react";
import { PROJECT_TYPES, type ProjectType } from "../lib/project-types";
const ICONS = { website: Globe, "web-system": PanelsTopLeft, app: AppWindow, game: Gamepad2 };
export default function ProjectTypePicker({
  value,
  onChange,
}: {
  value: ProjectType | null;
  onChange: (type: ProjectType) => void;
}) {
  const descriptionId = useId();
  return (
    <div
      role="radiogroup"
      aria-label="What are you building?"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
    >
      {PROJECT_TYPES.map((item) => {
        const Icon = ICONS[item.value],
          selected = value === item.value;
        return (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={item.title}
            aria-describedby={`${descriptionId}-${item.value}`}
            onClick={() => onChange(item.value)}
            className={`relative rounded-[14px] border p-4 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent ${selected ? "border-accent bg-accent/10" : "border-white/10 bg-white/[.025] hover:bg-white/[.05]"}`}
          >
            <Icon className="mb-3 h-5 w-5 text-label2" />
            {selected && <Check className="absolute top-4 right-4 h-4 w-4 text-accent" />}
            <span className="block text-sm font-semibold">{item.title}</span>
            <span id={`${descriptionId}-${item.value}`} className="mt-1 block text-xs leading-relaxed text-label2">
              {item.description}
            </span>
          </button>
        );
      })}
    </div>
  );
}
