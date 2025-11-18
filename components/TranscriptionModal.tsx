import React, { useState, useEffect } from 'react';

interface TranscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (transcript: string) => void;
  initialTranscript: string;
  videoId: string;
  t: (key: string) => string;
}

const TranscriptionModal: React.FC<TranscriptionModalProps> = ({ isOpen, onClose, onSave, initialTranscript, videoId, t }) => {
  const [transcript, setTranscript] = useState(initialTranscript);

  useEffect(() => {
    setTranscript(initialTranscript);
  }, [initialTranscript, isOpen]);
  
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);


  if (!isOpen) return null;

  const handleSave = () => {
    onSave(transcript);
  };
  
  return (
    <div 
      className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div 
        className="bg-slate-800 border border-slate-700 rounded-xl shadow-2xl w-full max-w-2xl p-6 space-y-4 animate-fade-in"
        onClick={(e) => e.stopPropagation()} // Prevent closing when clicking inside the modal
      >
        <header>
          <h2 className="text-xl font-bold text-white">{t('modalTitle')}</h2>
          <p className="text-sm text-slate-400 truncate">{`ID: ${videoId}`}</p>
        </header>

        <textarea
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder="Paste the video transcript here..."
          className="w-full h-80 bg-slate-900 border border-slate-600 rounded-md p-3 text-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
        />
        
        <footer className="flex justify-end gap-4">
          <button 
            onClick={onClose}
            className="px-4 py-2 bg-slate-600 hover:bg-slate-700 text-white font-bold rounded-lg transition-colors"
          >
            {t('modalCancelButton')}
          </button>
          <button 
            onClick={handleSave}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors"
          >
            {t('modalSaveButton')}
          </button>
        </footer>
      </div>
    </div>
  );
};

export default TranscriptionModal;