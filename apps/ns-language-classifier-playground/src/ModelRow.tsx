import type { ReactNode } from "react";
import { names, origin, type Id, type ViewProps } from "./detectors";

export function Origin({ id }: { id: Id }) {
  return <span className="origin" data-origin={origin(id)}>{origin(id)}</span>;
}

export function ModelRow({ id, selected, onSelect, children }: Omit<ViewProps, "entries"> & {
  id: Id;
  children: ReactNode;
}) {
  return (
    <tr className={selected === id ? "selected" : undefined}>
      <th scope="row">
        <button aria-pressed={selected === id} onClick={() => onSelect(id)}>
          {names[id]} <Origin id={id} />
        </button>
      </th>
      {children}
    </tr>
  );
}
