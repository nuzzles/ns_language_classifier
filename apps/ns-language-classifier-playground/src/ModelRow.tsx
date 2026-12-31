import type { ReactNode } from "react";
import { names, type Id, type ViewProps } from "./detectors";

export function ModelRow({ id, selected, onSelect, children }: Omit<ViewProps, "entries"> & {
  id: Id;
  children: ReactNode;
}) {
  return (
    <tr className={selected === id ? "selected" : undefined}>
      <th scope="row">
        <button aria-pressed={selected === id} onClick={() => onSelect(id)}>{names[id]}</button>
      </th>
      {children}
    </tr>
  );
}
