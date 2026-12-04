import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { renderAsync } from 'docx-preview';
import { ProjectFile } from '../../types/project.js';
import { formatDate, cn, resolveDocumentUrl } from '../../lib/utils.js';
import {
  X,
  Download,
  ExternalLink,
  Loader2,
  FileText,
  Maximize2,
  Minimize2,
  RotateCw,
} from 'lucide-react';

export interface DocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  file: ProjectFile | null;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  isOpen,
  onClose,
  file,
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const docxContainerRef = useRef<HTMLDivElement>(null);

  const isPdf = Boolean(
    file && (file.fileType === 'pdf' || file.fileName.toLowerCase().endsWith('.pdf'))
  );
  const isDocx = Boolean(
    file && (file.fileType === 'word' || file.fileName.toLowerCase().endsWith('.docx') || file.fileName.toLowerCase().endsWith('.doc'))
  );

  // Format file size
  const formatFileSize = (bytes: number): string => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const effectiveUrl = file ? resolveDocumentUrl(file.fileUrl) : '';

  const loadDocument = useCallback(async () => {
    if (!file) return;

    setIsLoading(true);
    setErrorMsg(null);
    if (blobUrl) {
      URL.revokeObjectURL(blobUrl);
      setBlobUrl(null);
    }

    try {
      if (isPdf) {
        const response = await fetch(effectiveUrl);
        if (!response.ok) {
          throw new Error(`Server returned HTTP ${response.status}`);
        }
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          throw new Error('Server returned JSON error instead of PDF data');
        }
        const blob = await response.blob();
        const pdfBlob = new Blob([blob], { type: 'application/pdf' });
        const url = URL.createObjectURL(pdfBlob);
        setBlobUrl(url);
        setIsLoading(false);
        return;
      }

      if (isDocx) {
        const response = await fetch(effectiveUrl);
        if (!response.ok) {
          throw new Error(`Failed to load document (HTTP ${response.status})`);
        }
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          throw new Error('Server returned JSON error instead of Word document');
        }
        const blob = await response.blob();

        if (docxContainerRef.current) {
          docxContainerRef.current.innerHTML = '';
          await renderAsync(blob, docxContainerRef.current, undefined, {
            inWrapper: true,
            ignoreWidth: false,
            ignoreHeight: false,
            className: 'docx-rendered-wrapper',
          });
        }
        setIsLoading(false);
      } else {
        setIsLoading(false);
      }
    } catch (err: any) {
      console.warn('Document preview error:', err);
      setIsLoading(false);
      setBlobUrl(null);
      setErrorMsg(
        file.fileName.toLowerCase().endsWith('.doc')
          ? 'Older .doc format is best viewed with Microsoft Word or Google Docs.'
          : 'Could not render in-browser preview. Please download the document or retry.'
      );
    }
  }, [file, isPdf, isDocx, effectiveUrl]);

  useEffect(() => {
    if (!isOpen || !file) {
      setIsLoading(true);
      setErrorMsg(null);
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
        setBlobUrl(null);
      }
      return;
    }

    loadDocument();

    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [isOpen, file?.id, file?.fileUrl, loadDocument]);

  // Handle escape key and lock body scroll
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !file) return null;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={file.fileName}
      className={cn('fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200', isFullscreen ? 'p-0' : 'p-3 sm:p-6 md:p-8')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'relative flex flex-col bg-white shadow-2xl overflow-hidden border border-slate-200 transition-all duration-300 w-full min-w-0 my-auto',
          isFullscreen
            ? 'h-full max-w-none rounded-none'
            : 'max-w-6xl h-[90dvh] rounded-3xl'
        )}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6 bg-gradient-to-br from-[#070F2B] via-[#121637] to-[#1B1A55] text-white shrink-0">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className={cn('w-12 h-14 rounded-2xl flex items-center justify-center font-bold text-xs shrink-0 border',
              isPdf ? 'bg-rose-400/10 text-rose-200 border-rose-300/20' : 'bg-blue-400/10 text-blue-200 border-blue-300/20')}>
              {isPdf ? 'PDF' : 'DOC'}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-indigo-200/80 mb-1">Document preview</p>
              <h3 className="text-sm sm:text-base font-bold text-white truncate" title={file.fileName}>{file.fileName}</h3>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300 mt-1">
                <span>{formatFileSize(file.fileSize)}</span>
                <span className="h-1 w-1 rounded-full bg-indigo-300/50" aria-hidden="true" />
                <span>Uploaded {formatDate(file.createdAt)}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <a href={blobUrl || effectiveUrl} target="_blank" rel="noopener noreferrer" title="Open in new tab"
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-50 rounded-xl border border-slate-200 transition">
              <ExternalLink className="w-3.5 h-3.5" /><span className="hidden md:inline">Open in tab</span>
            </a>
            <a href={blobUrl || effectiveUrl} download={file.fileName} title="Download file"
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1B1A55] to-[#535C91] hover:opacity-90 rounded-xl transition shadow-sm">
              <Download className="w-3.5 h-3.5" /><span className="hidden sm:inline">Download</span>
            </a>
            <button type="button" onClick={() => setIsFullscreen(!isFullscreen)} aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'} aria-pressed={isFullscreen}
              className="p-2 text-slate-300 hover:text-white hover:bg-white/15 rounded-xl border border-white/15 transition cursor-pointer"
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button type="button" onClick={onClose} aria-label="Close document preview" title="Close viewer (Esc)"
            className="p-2 rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300">
            <X className="w-5 h-5" />
          </button>
          </div>
        </div>

        {/* Modal Viewer Body */}
        <div className="relative flex-1 bg-[#f0f3f9] overflow-hidden flex flex-col items-center justify-center min-h-0 p-2 sm:p-4">
          {/* Loading Overlay */}
          {isLoading && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-50/90 backdrop-blur-xs">
              <Loader2 className="w-9 h-9 text-[#535C91] animate-spin mb-3" />
              <p className="text-sm font-semibold text-slate-700">Loading document preview...</p>
              <p className="text-xs text-slate-400 mt-1">{file.fileName}</p>
            </div>
          )}

          {/* Error / Fallback State */}
          {errorMsg && (
            <div className="my-auto flex flex-col items-center text-center p-8 bg-white border border-slate-200 rounded-2xl max-w-md shadow-sm m-4">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-[#535C91] mb-3">
                <FileText className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 mb-1">{file.fileName}</h4>
              <p role="alert" className="text-xs text-slate-500 mb-4">{errorMsg}</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => loadDocument()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Retry Preview
                </button>
                <a
                  href={blobUrl || effectiveUrl}
                  download={file.fileName}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#535C91] hover:bg-[#434b7a] rounded-xl transition shadow-xs"
                >
                  <Download className="w-4 h-4" />
                  Download Document
                </a>
              </div>
            </div>
          )}

          {/* PDF Viewer using Blob URL */}
          {isPdf && !errorMsg && blobUrl && (
            <iframe
              src={`${blobUrl}#toolbar=1&navpanes=0&view=FitH`}
              title={file.fileName}
              className="w-full h-full min-h-0 rounded-xl border border-slate-200 bg-white shadow-sm"
            />
          )}

          {/* Word Viewer Container */}
          {isDocx && !errorMsg && (
            <div className="w-full h-full overflow-auto overscroll-contain p-2 sm:p-4 flex justify-center">
              <div
                ref={docxContainerRef}
                className="docx-viewer-container bg-white shadow-md rounded-xl p-6 sm:p-12 max-w-4xl w-full min-h-full"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
