import { languages, type Language } from "ns-language-classifier/policy";
import { title } from "./displayName";

export type TargetProps = {
  target: Language;
  setTarget: (value: Language) => void;
};

export function Target({ target, setTarget }: TargetProps) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Learning</span>
      <select className="rounded-lg border bg-card px-2 py-1.5" value={target}
        onChange={event => setTarget(event.target.value as Language)}>
        {languages.map(language => <option key={language} value={language}>{title(language)}</option>)}
      </select>
    </label>
  );
}
