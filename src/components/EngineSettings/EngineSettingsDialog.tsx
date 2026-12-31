import { useEffect, useRef, useState } from 'react';
import { DEPTH_OPTIONS, ENGINE_NAME, MOVE_TIME_OPTIONS, MULTIPV_OPTIONS } from '../../engine/engineConfig';
import type { EngineSettings } from '../../engine/EngineTypes';

interface Props {
  settings: EngineSettings;
  analysing: boolean;
  onApply: (settings: EngineSettings) => void;
  onClose: () => void;
}

export function EngineSettingsDialog({ settings, analysing, onApply, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(settings);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const changed =
    draft.depth !== settings.depth || draft.moveTimeMs !== settings.moveTimeMs || draft.multiPv !== settings.multiPv;

  return (
    <dialog ref={dialog} onCancel={onClose} aria-labelledby="settings-title" className="panel w-[min(28rem,calc(100vw-2rem))] p-5 text-ink">
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (changed) onApply(draft);
          onClose();
        }}
      >
        <div>
          <h2 id="settings-title" className="text-lg font-semibold">Engine settings</h2>
          <p className="text-sm text-muted">{ENGINE_NAME}, one thread, on this device.</p>
        </div>

        <label className="grid gap-1 text-sm font-medium">
          Search depth
          <select className="field" value={draft.depth} onChange={(e) => setDraft({ ...draft, depth: Number(e.target.value) })}>
            {DEPTH_OPTIONS.map((depth) => (
              <option key={depth} value={depth}>{depth}</option>
            ))}
          </select>
        </label>

        <label className="grid gap-1 text-sm font-medium">
          Time limit per position
          <select
            className="field"
            value={draft.moveTimeMs ?? ''}
            onChange={(e) => setDraft({ ...draft, moveTimeMs: e.target.value ? Number(e.target.value) : null })}
          >
            {MOVE_TIME_OPTIONS.map((ms) => (
              <option key={ms ?? 'none'} value={ms ?? ''}>
                {ms === null ? 'No limit' : `${ms / 1000} seconds`}
              </option>
            ))}
          </select>
          <span className="font-normal text-muted">If the time runs out first, the depth reached will be lower.</span>
        </label>

        <label className="grid gap-1 text-sm font-medium">
          Lines per position
          <select className="field" value={draft.multiPv} onChange={(e) => setDraft({ ...draft, multiPv: Number(e.target.value) })}>
            {MULTIPV_OPTIONS.map((lines) => (
              <option key={lines} value={lines}>{lines}</option>
            ))}
          </select>
          <span className="font-normal text-muted">
            How many of the best moves the engine works out. With 1 it cannot tell when a move was the only good one, so
            Great moves are not marked.
          </span>
        </label>

        <p className="rounded-md bg-raised p-3 text-sm">
          Greater depth and more lines take much longer and use more CPU and battery. Depth 20 and above can take several
          minutes per game.
        </p>

        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">{changed && analysing ? 'Save and re-analyse' : 'Save'}</button>
        </div>
      </form>
    </dialog>
  );
}
