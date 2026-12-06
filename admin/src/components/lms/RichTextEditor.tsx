import React, { useEffect, useRef } from 'react';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Heading2,
  Heading3,
  Pilcrow,
  Link as LinkIcon,
  Table as TableIcon,
} from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: string;
  dark?: boolean;
}

/**
 * Lightweight reusable rich-text editor supporting headings, paragraphs,
 * bold, italic, bullet/numbered lists, links, and basic tables.
 */
export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  placeholder = 'Write structured instructions here...',
  minHeight = '180px',
  dark = false,
}) => {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== value) {
      el.innerHTML = value || '';
    }
  }, [value]);

  const emitChange = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const exec = (command: string, commandValue?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, commandValue);
    emitChange();
  };

  const insertLink = () => {
    const url = window.prompt('Enter link URL (https://...)');
    if (!url) return;
    const trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed)) return;
    exec('createLink', trimmed);
  };

  const insertBasicTable = () => {
    const tableHtml =
      '<table style="width:100%;border-collapse:collapse;margin:8px 0;">' +
      '<thead><tr>' +
      '<th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Criteria</th>' +
      '<th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Weight</th>' +
      '</tr></thead><tbody><tr>' +
      '<td style="border:1px solid #cbd5e1;padding:6px;">Content & Analysis</td>' +
      '<td style="border:1px solid #cbd5e1;padding:6px;">50%</td>' +
      '</tr></tbody></table><p><br/></p>';
    exec('insertHTML', tableHtml);
  };

  const btnCls = dark
    ? 'p-1.5 rounded hover:bg-slate-800 text-slate-300 hover:text-white transition-colors'
    : 'p-1.5 rounded hover:bg-slate-200 text-slate-700 hover:text-slate-900 transition-colors';

  return (
    <div
      className={`rounded-xl border overflow-hidden ${
        dark ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-white'
      }`}
    >
      <div
        className={`flex flex-wrap items-center gap-1 px-2.5 py-1.5 border-b ${
          dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50'
        }`}
      >
        <button
          type="button"
          onClick={() => exec('formatBlock', '<h2>')}
          className={btnCls}
          title="Heading 2"
        >
          <Heading2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => exec('formatBlock', '<h3>')}
          className={btnCls}
          title="Heading 3"
        >
          <Heading3 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => exec('formatBlock', '<p>')}
          className={btnCls}
          title="Paragraph"
        >
          <Pilcrow className="w-4 h-4" />
        </button>
        <span className={`w-px h-4 mx-1 ${dark ? 'bg-slate-700' : 'bg-slate-300'}`} />
        <button
          type="button"
          onClick={() => exec('bold')}
          className={btnCls}
          title="Bold"
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => exec('italic')}
          className={btnCls}
          title="Italic"
        >
          <Italic className="w-4 h-4" />
        </button>
        <span className={`w-px h-4 mx-1 ${dark ? 'bg-slate-700' : 'bg-slate-300'}`} />
        <button
          type="button"
          onClick={() => exec('insertUnorderedList')}
          className={btnCls}
          title="Bullet List"
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => exec('insertOrderedList')}
          className={btnCls}
          title="Numbered List"
        >
          <ListOrdered className="w-4 h-4" />
        </button>
        <span className={`w-px h-4 mx-1 ${dark ? 'bg-slate-700' : 'bg-slate-300'}`} />
        <button
          type="button"
          onClick={insertLink}
          className={btnCls}
          title="Insert Link"
        >
          <LinkIcon className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={insertBasicTable}
          className={btnCls}
          title="Insert Basic Table"
        >
          <TableIcon className="w-4 h-4" />
        </button>
      </div>

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={emitChange}
        data-placeholder={placeholder}
        style={{ minHeight }}
        className={`p-3 text-sm leading-relaxed outline-none prose prose-sm max-w-none ${
          dark ? 'text-slate-100 prose-invert' : 'text-slate-800'
        }`}
      />
    </div>
  );
};
