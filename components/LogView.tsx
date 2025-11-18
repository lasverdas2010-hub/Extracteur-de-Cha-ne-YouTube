import React, { useRef, useEffect } from 'react';

interface LogViewProps {
  logs: string[];
  title: string;
}

const LogView: React.FC<LogViewProps> = ({ logs, title }) => {
  const logContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div className="w-full">
      <h2 className="text-lg font-semibold text-slate-200 mb-2">{title}</h2>
      <div 
        ref={logContainerRef}
        className="w-full h-64 bg-slate-950 border border-slate-700 rounded-md p-3 text-sm font-mono overflow-y-auto"
      >
        {logs.map((log, index) => {
          const isSubLog = log.includes(' -> ');
          const isError = log.toUpperCase().includes('ERROR') || log.toUpperCase().includes('FAILED');
          
          let logClasses = "whitespace-pre-wrap animate-fade-in ";
          if (isError) {
            logClasses += "text-red-400 ";
          } else {
            logClasses += "text-slate-400 ";
          }
          if (isSubLog) {
            logClasses += "pl-4 text-slate-500";
            if(isError) logClasses += " !text-red-500"; // Make sub-log errors slightly different
          }

          return (
            <p key={index} className={logClasses}>
              {log}
            </p>
          );
        })}
      </div>
    </div>
  );
};

export default LogView;