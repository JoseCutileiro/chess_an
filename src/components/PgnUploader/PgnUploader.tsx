import { useRef, useState, type DragEvent } from 'react';
import { readTextFile } from '../../utils/readTextFile';
import { Icon } from '../Layout/Icon';

interface Props {
  text: string;
  error: string | null;
  onText: (text: string) => void;
  onError: (message: string) => void;
  onAnalyse: (text: string) => void;
}

export function PgnUploader({ text, error, onText, onError, onAnalyse }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const content = await readTextFile(file);
      onAnalyse(content);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : 'This file could not be read.');
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void openFile(file);
    else onText(event.dataTransfer.getData('text/plain'));
  };

  return (
    <form
      className={`panel grid gap-3 p-4 ${dragging ? 'outline-2 outline-accent' : ''}`}
      onSubmit={(event) => {
        event.preventDefault();
        onAnalyse(text);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <input
        ref={input}
        type="file"
        accept=".pgn,.txt,application/x-chess-pgn,text/plain"
        className="hidden"
        aria-label="PGN file"
        onChange={(event) => {
          void openFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <label className="grid gap-2 font-medium">
        Paste a PGN, or drop a .pgn file here
        <textarea
          className="field min-h-44 font-mono text-sm font-normal"
          value={text}
          onChange={(event) => onText(event.target.value)}
          placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'pgn-error' : undefined}
        />
      </label>
      {error && <p id="pgn-error" role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary min-h-12 flex-1 text-base">Analyse game</button>
        <button type="button" className="btn min-h-12" onClick={() => input.current?.click()}>
          <Icon name="upload" />
          Choose file
        </button>
      </div>
    </form>
  );
}
